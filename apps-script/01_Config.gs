/**
 * Clash of Classes -- Apps Script backend
 * File 1 of 2: Config + one-time spreadsheet provisioning
 *
 * SETUP STEPS (do these once, in order -- see MIGRATION_RUNBOOK.md for the full walkthrough):
 * 1. Create a new Google Sheet in your school Workspace Drive (any name, e.g. "Clash of
 *    Classes Data").
 * 2. Open it -> Extensions -> Apps Script. This creates a bound Apps Script project.
 * 3. Paste each 0N_*.gs file from this package into the Apps Script editor as its own file
 *    (File -> New -> Script file, name it to match, e.g. "01_Config").
 * 4. Project Settings -> Script Properties, add:
 *      APP_TOKEN  = <any random string you make up> (shared token, see 02_Router.gs)
 * 5. Run `setupSpreadsheet` once from the function dropdown. Approve the permission prompts
 *    (this includes a Drive scope now, used only to read the spreadsheet's last-modified time
 *    for change detection -- see getAppDataMeta_ in 02_Router.gs). This creates the `app_data`
 *    and `events` tabs with correct headers.
 * 6. Deploy ONCE as a Web App: Execute as "Me", Who has access "Anyone". Copy the resulting
 *    /exec URL -- it goes into index.html (see 02_Router.gs header for why only ONE
 *    deployment, never a domain-restricted one).
 *
 * ARCHITECTURE NOTE -- why this differs from a typical multi-table migration:
 * Clash of Classes doesn't use several relational tables like Trail Journal did. Almost the
 * entire site's state (squads, gallery, links, theme, spin wheel, admin password, etc.) is one
 * big JSON object, called `D` in the frontend, stored as a SINGLE row in a Postgres table
 * `app_data` (columns: key, value jsonb, updated_at) under key='coc'. The Sheet replacement
 * mirrors that table 1:1 in shape (see SCHEMA.app_data below) but adds one wrinkle Trail
 * Journal never needed: Google Sheets cells cap out at 50,000 characters, and `D` can exceed
 * that once gallery photos (uploaded as base64 data-URIs, see FileReader/readAsDataURL in
 * index.html) are added. So the JSON string is CHUNKED across multiple rows instead of living
 * in one cell -- see chunk_index below and saveAppData_/loadAppData_ in 02_Router.gs.
 *
 * ONE PIECE OF `D` GETS ITS OWN TAB, ON PURPOSE: `D.events` -- the squad point ledger -- is
 * pulled OUT of the JSON blob and given a real, human-editable tab (`events`, one row per
 * event, plain columns for each squad's points). That's what makes "just edit a cell in the
 * Sheet and the site updates" actually work for scores: nobody can usefully hand-edit a number
 * buried inside an opaque chunked JSON blob, but editing a plain number in a spreadsheet column
 * is exactly the point-of-Sheets-as-a-backend experience. See readEventsTab_/writeEventsTab_ in
 * 02_Router.gs for how this splits out of, and merges back into, `D` transparently -- the
 * frontend never needed to change for this, it still just sends/receives one `D` object.
 */

const TABS = {
  APP_DATA: 'app_data',
  EVENTS: 'events',
  METRICS: 'metrics',
  HELP: 'How To Use This Sheet',
};

// Mirrors the original Postgres `app_data` table's columns (key, value, updated_at), plus
// chunk_index -- the one addition needed to get around the Sheets cell-size limit (see note
// above). There is no separate "save_id" column because the original code already stores its
// own echo-suppression id (`_saveId`) INSIDE the `value` JSON itself, not as a separate
// Postgres column -- so it survives the migration for free, no schema change needed.
//
// `events` mirrors the shape of each object already pushed into D.events by the frontend
// (see addEvent() etc. in index.html: {id, name, type, date, note, pts:{BLACK,GOLD,GREY,
// PURPLE}, multiplier}) -- just flattened into plain columns instead of a nested pts object,
// which is what makes it directly editable in the Sheets UI.
const SCHEMA = {
  [TABS.APP_DATA]: ['key', 'chunk_index', 'value_chunk', 'updated_at'],
  [TABS.EVENTS]: ['id', 'name', 'type', 'date', 'note', 'multiplier', 'BLACK', 'GOLD', 'GREY', 'PURPLE'],
  // One row per squad. Mirrors D.metrics.{attendance,referral,grades}[SQUAD] -- the current,
  // in-progress month's percentages (see the monthly-metrics ranking design in index.html:
  // rankPoints_/finalizeMonth). Editing a percentage here updates the site's live preview the
  // same way editing it in Admin -> Metrics does; it does NOT award points by itself. Points
  // only lock in when an admin clicks "Finalize This Month" on the site, same as if the
  // numbers had been typed into the Admin form instead of this tab. The month LABEL (e.g.
  // "September 2026") is intentionally not a column here -- it stays admin-entered on the site
  // since it changes far less often than the percentages do.
  [TABS.METRICS]: ['squad', 'attendance', 'referral', 'grades'],
};

// Stay safely under Sheets' 50,000-char single-cell limit.
const CHUNK_SIZE = 40000;

function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMA).forEach(function (tabName) {
    let sheet = ss.getSheetByName(tabName);
    if (!sheet) sheet = ss.insertSheet(tabName);
    const headers = SCHEMA[tabName];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  ensureMetricsRows_();
  ensureSettings_();
  ensureChallenges_();
  ensureGeneralsTabs_();
  ensurePollTabs_();
  ensurePollIdeaTabs_(); // Poll Ideas + Poll Insights (26_PollIdeas.gs)
  ensureFrostTabs_(); // Freeze Lines + Frost Log (28_Frost.gs)
  ensureYouSaidTab_(); // You Said We Did (30_YouSaid.gs)
  ensureSiteContentTabs_(); // LRG Traits + Wheel Slices (35_SiteContent.gs)
  ensureAvalancheTab_(); ensureDoughTabs_(); ensureServiceTab_(); ensureSpotlightTab_(); // 38, 39, 40, 41
  ensurePlinkoTabs_(); // Plinko Slots + Plinko Drops (46_Plinko.gs)
  ensureArcadeTab_(); // Arcade Plays (48_Arcade.gs)
  ensureWeatherTabs_(); // Weather Days + Expeditions (50_Weather.gs)
  ensureLegacyTabs_(); // Hall of Fame + Send-off Advice (52_Legacy.gs)
  ensureFamilyMoreTabs_(); // Squad Colors Days + Family Pick (53_FamilyMore.gs)
  ensureRallyTabs_(); // Helping Hands + Squad Goals + Squad Banners (54_Rally.gs)
  ensureShoutoutTabs_(); // Staff Shout-outs + Planned Events (56_Shoutouts.gs)
  ensureEventToolTabs_(); // Countdown + Flip Board Lines + Event Scores (68_EventTools.gs)
  ensureLeagueTabs_(); // Team League + Team Teachers (57_Leagues.gs)
  ensureFamilyTabs_(); // the family pieces (47_Families.gs), each OFF until turned on
  ensureFreezeTab_();
  ensureDuelTab_();
  ensureLoreTab_();
  ensureEventPageTabs_();
  ensureMayhemWeekTabs_();
  ensureShirtDesignTabs_();
  ensureSchoolCalendarTab_();
  ensureGameTabs_();
  ensureCheckinTabs_(); // 26_CheckIns.gs
  ensureMeTabs_();
  ensureHopeTabs_(); // 62_Hope.gs: My Hope
  ensureSummitPartyTabs_(); // 63_SummitParty.gs: Summit Games, Summit Party Points, Summit Live Challenges
  try { ensureShopPerks_(); } catch (e) { console.warn('Pebble Shop perks: ' + e.message); } // 19_Evolve.gs: the Pebble Shop's starting items
  ensureRosterTab_();
  ensureTourTab_(); // 20_Tour.gs
  ensureWeekTabs_(); // 22_Week.gs
  ensureStaffAccessTabs_(); // 60_StaffAccess.gs: Staff Access + Admin Actions
  ensureHardeningSettings_(); // 61_Hardening.gs: alert, limit and backup Settings rows
  ensureMindsetLinksTab_(); // 23_Drive.gs
  ensureYearPlanTab_(); // 24_YearPlan.gs
  ensureHomeroomTabs_(); // 25_Homerooms.gs
  installBackgroundTick_(); // 03_Web.gs: claims, thaws and a warm cache every 5 minutes
  installWeeklyMapTrigger_(); // 59_MapWeek.gs: the map turns Mondays at 7:00
  try { ensureCairnTab_(); ensurePollPointsTab_(); } catch (e) { console.warn('Cairn / Poll Points tabs: ' + e.message); } // 58, 06
  setupHelpTab_();
  setupMapGuideTab_(); // 18_Conquest.gs
  setupClimbGuideTab_(); // 19_Evolve.gs
  try { organizeTabs_(); } catch (e) { console.warn('Tab order: ' + e.message); } // 49_TabOrder.gs: grouped, colored, in order
  try { SpreadsheetApp.getUi().alert('Done -- app_data, events, metrics, Settings and "How To Use This Sheet" tabs are set up. Clash of Classes has no separate PII tab (unlike Trail Journal), so there is no extra sharing/protection step required here. You can now add/edit rows directly in the events and metrics tabs and the site will pick them up within a few seconds. Staff directions live in the "How To Use This Sheet" tab -- start there.'); } catch (e) { console.log("Setup done (no pop-up when run from the editor).") } // the editor's Run button can't show pop-ups
}

// ── SETTINGS TAB (Key | Value | Notes) ──────────────────────────────
// Defaults live here; Run setup adds missing rows and never overwrites a value someone set.
// Read fresh on every call, so edits show on the next page load with no redeploy.
const SETTINGS_TAB = 'Settings';
const DEFAULT_SETTINGS = [
  ['SITE_TITLE', 'Clash of Classes — Ephrata Middle School', 'Browser tab title.'],
  ['SITE_URL', 'https://clashofclasses.org', 'The address students use (the menu\'s "Open the site" link).'],
  ['POLL_SECONDS', '5', 'How often an open page checks for new points (seconds, 3 or more). Higher = fewer requests.'],
  ['TJ_SHEET_ID', '1rinTrtlmJKQrvtn5GVs-ngmaQRvkl8Nt39yOBICgggA', 'Trail Journal Data Sheet (link or ID) for the Community Culture Stats panel. Only counts are read.'],
  ['STUDENT_BOARD_TAB', 'Student Board', 'Tab that Define a Climb-er fills every hour with each student\'s positive points and badges. The My Squad page reads it.'],
  ['MY_SQUAD_LOOKUPS_PER_10MIN', '300', 'Most My Squad look-ups the whole site allows in 10 minutes (stops anyone paging through every 800#).'],
  ['BADGE_LIST', '🍞 First Trait Dough; 🍞 Trait Dough Ten; 🏆 Trait Dough Winner; ⛰️ Mindset Summit; ⛰️ Triple Summit; 📈 STAR Grower; 🚀 STAR Climber; 🙌 Shout-out; 🔥 3-Week Streak; 🔥 6-Week Streak; 🤝 Ambassador', 'Every badge, in order, so My Squad can show the ones still to earn. Keep these names the same as BOARD_BADGES on the Climb-er Settings tab (that is where the rules live).'],
  ['CHALLENGE_BONUSES', 'OFF', 'ON = a squad that reaches a challenge goal on the Challenges tab gets its Bonus Points once, automatically (checked hourly). Turn on with Clash of Classes › Turn on challenge bonuses.'],
  ['TV_SHOW_NAMES', 'ON', 'ON = the hallway TV shows a "Badge leaders" slide with first name + last initial. OFF = no student names on the TV.'],
  ['GENERALS_CODE', '', 'The code Squad Generals type with their 800# to open Generals HQ (Role = General on the MLC Roster tab). Blank = Generals HQ is closed. Change it any time.'],
  ['DAILY_POLL_POINTS', 'OFF', 'ON = after each Daily Poll day, squads get points for every student who voted (plus more for the winning side or right trivia answer). Turn on with Clash of Classes › Turn on daily poll points.'],
  ['POLL_VOTES_PER_10MIN', '1500', 'Most Pulse votes the site takes in 10 minutes (stops someone flooding it).'],
  ['FRESH_START', '', 'A date (yyyy-mm-dd). That morning every freeze that began before it ends; a Fun Freeze cashes out the tier it reached. For the January restart. Set it with Clash of Classes › Fresh start: end every freeze on a date.'],
  ['CHECKIN_DAYS', '1', 'Squad event check-in stays open this many days after the event (for students who forgot). Generals can add anyone later in Generals HQ.'],
  ['PULSE_DAYS', '3', 'How many school days a Pulse question stays open when Clash of Classes › Add the next Pulse question schedules it from the Poll Ideas tab.'],
  ['EVENT_LABELS', 'trait_dough=💵 Trait Dough, mountaineer_mindset=⛰️ Mindset, trail_journal=🏔️ Trail Journal, trailback_panel=🧭 Trailback Panel, star_growth=📈 STAR Growth, camp_mountaineer=⛺ Camp Mountaineer, daily_poll=📊 Pulse, challenge_bonus=🏁 Challenge, duel_bonus=⚔️ Squad Duel, mayhem_week=🏔️ Mayhem Week, shirt_sales=👕 Shirt Sales, squad_night=🌙 Squad Night, community_bonus=🎯 Bonus, squad_move=🏃 Move, squad_make=🎨 Make, squad_talk=🎤 Talk, staff_challenge=🧑‍🏫 Staff Challenge, pride_day=🦁 Pride Day', 'Event type = how it is labelled on the TV feed and My Squad.'],
  ['PRIVATE_EVENT_TYPES', 'trail_journal, trailback_panel, camp_mountaineer', 'Event types that are about behavior or support: the public site and TV show only their label, never a student name or note. Staff signed in as admin still see the full rows.'],
  ['DUEL_BONUSES', 'OFF', 'ON = the day after each Squad Duel ends, the winning squad(s) get its Bonus Points (checked hourly). Turn on with Clash of Classes › Turn on Squad Duel bonuses.'],
  ['PASSPORT_STAMPS', 'bills=🍞 Turn in Trait Dough; mindset=⛰️ Reach a Mindset summit; star=📈 Grow on STAR; shoutouts=🙌 Get a shout-out; ambassador=🤝 Be a Camp buddy; polls=🗳️ Vote in Daily Polls; events=🎟️ Sign up for a squad event', 'Trail Passport stamps on My Squad: key=label; … Keys: bills, mindset, star, shoutouts, ambassador, polls, events. Remove one to drop that stamp. All stamps = 🧭 Trail Passport complete.'],
  ['SIGNUP_LIMIT', '3', 'Most events any student can be signed up for at a time, Generals and Captains included (counts only events that are Open on the Sign-up Events tab). 0 = no limit.'],
  ['SELF_SIGNUPS', 'OFF', 'ON = students can sign themselves up on My Squad for events with Self Sign-up ticked (Sign-up Events tab). OFF = only Generals sign students up.'],
  ['NOMINATE_FOR', 'Squad Captain (7th grade); Squad Captain (8th grade); Trailback Panel (Vanguard); Next year\'s Squad General', 'What Generals can nominate for in Generals HQ, separated by ;. Anything with "Captain" in it shows each squad\'s vote tally.'],
  ['SHIRT_VOTING', 'OFF', 'ON = students vote on My Squad for their squad\'s Mayhem shirt design (approved designs on the Shirt Designs tab). One vote each; they can change it until you turn this OFF.'],
  ['SHIRT_DESIGNS_PER_SQUAD', '6', 'Most designs one squad\'s Generals can upload.'],
  ['SHIRT_DESIGN_FOLDER_ID', '', 'The private Drive folder for uploaded designs. Blank = made automatically on the first upload.'],
  ['SHIRT_POINTS', '2', 'Squad points per paid Mayhem shirt (Shirt Orders tab). Sent with Clash of Classes › Send shirt sale points.'],
  ['SQUAD_NIGHT_PRICE', '$5', 'Entry for Squad Night if a student isn\'t competing and didn\'t buy a shirt.'],
  ['SQUAD_NIGHT_POINTS', '1', 'Squad points per student who comes to Squad Night. Sent with Clash of Classes › Send Squad Night attendance points.'],
  ['PASSPORT_POLL_VOTES', '5', 'Daily Poll votes a student needs for the 🗳️ passport stamp.'],
  ['FUN_THAW_TIERS', '1=25, 2=50, 3=100', 'Fun Freeze: reaching the thaw goal once gets back 25% of the points frozen out, twice 50%, three times 100% ("times the goal = percent back").'],
  ['FUN_SECOND_CHANCE_DAYS', '2', 'Fun Freeze: school days a squad\'s one second chance adds to Thaw By.'],
  ['GAME_AWARDS', 'OFF', 'ON = the game layer gives points: weekly territory, round goals, the Opponent, destination tickets (checked hourly). Turn on with Clash of Classes › Turn on game awards. OFF = the map, cards and goals still show; no bonus points.'],
  ['GAME_MAP', 'ON', 'OFF hides the school map (King of the Mountain, territories, wings).'],
  ['GAME_CARDS', 'ON', 'OFF hides Chance cards.'],
  ['GAME_STREAK', 'ON', 'OFF hides Hot Streaks.'],
  ['GAME_ROUNDS', 'ON', 'OFF hides round goals.'],
  ['GAME_ENGINE', 'ON', 'OFF hides engine powers.'],
  ['OPPONENT_VISIBLE', 'ON', 'OFF hides the Opponent everywhere (one click: Clash of Classes › Show or hide the Opponent). Each Opponent also needs Show ticked on the Opponents tab.'],
  ['CLAIM_DAYS', '14', 'School map: a zone goes to the squad with the most points from its events in the last this-many days.'],
  ['MAP_STYLE', 'puzzle', 'School map look: puzzle (the building cut into rough jigsaw pieces), clean (plain areas like a floor plan) or mountain (separate hand-cut blobs).'],
  ['WING_MULTIPLIER', '2', 'School map: holding every zone in a wing pays that wing this many times.'],
  ['CHANCE_DRAWS_PER_WEEK', '1', 'Chance cards each squad\'s Generals can draw a week (engine powers can add more).'],
  ['STREAK_BANK', '2=2, 3=4, 4=7, 5=11, 6=16', 'Hot Streak: days in a row = points when banked.'],
  ['TICKETS_HELD', '3', 'Destination tickets a student can hold at once.'],
  ['TICKET_CHOICES', '3', 'Destination tickets offered per draw (the student keeps at least one).'],
  ['AVATAR_GEAR', 'boots=bills>=1; pack=bills>=5; rope=mindset>=1; lantern=shoutouts>=1; compass=star>=1; scarf=streak>=3; badge=tickets>=3; flag=passport>=1', 'My Climb: gear a student\'s climber earns. gear=thing>=number; things: bills, mindset, shoutouts, star, streak, buddy, tickets, passport.'],
  ['LRG_POINTS', 'bills=1; mindset=5; shoutouts=2; star=1; streak=2; buddy=3; tickets=3; passport=5; journal=2', 'My Climb: LRG (Life Ready Graduate) points a student earns for each thing they do. thing=points; things: bills, mindset, shoutouts, star, streak, buddy, tickets, passport, journal (Trail Journal growth, once Define a Climb-er shows it). Their creature evolves at EVOLVE_LRG.'],
  ['EVOLVE_LRG', '2=30, 3=60, 4=100', 'My Climb: the LRG points a creature needs to evolve to stages 2, 3 and 4. Each evolution lets the student pick a boost (Evolution Boosts tab).'],
  ['EVOLVE_NAMES', 'Foothills, Ridge, High Camp, Summit', 'My Climb: names for the four creature stages.'],
  ['VERSION_NAMES', 'Version 1, Version 2, Version 3', 'My Climb: names for the three looks a student can pick (Version 3 is the winter coat).'],
  ['GEAR_WORN', '3', 'My Climb: how many pieces of earned gear a student can wear on their creature at once (1-4).'],
  ['CLIFF_NAME', 'Cliff', 'My Climb: the guide\'s name (the Mountaineer mascot).'],
  ['TOUR_AUTO', 'ON', 'Cliff\'s tour (Tutorial Steps tab) plays once on each device the first time someone opens the site or My Climb. OFF = only when they tap Ask Cliff.'],
  ['TOUR_VERSION', '1', 'Change this (2, 3…) after editing the Tutorial Steps tab to show everyone the new tour once.'],
  ['CLIFF_IMAGE', '', 'My Climb: an https link to a different picture of Cliff. Blank = the built-in one.'],
  ['MARKING_PERIODS', 'MP1=2026-08-31..2026-10-30; MP2=2026-11-02..2027-01-15; MP3=2027-01-18..2027-04-02; MP4=2027-04-05..2027-06-09', 'Marking periods, from the district calendar (subject to change for closings): name=first day..last day, separated by semicolons. Squad meeting slides and the beat-our-own-MP bonus use them.'],
  ['BEAT_MP_BONUS', '50', 'Points for every squad that out-earns its own previous marking period (paid once after each marking period ends, with the game awards). 0 = off.'],
  ['DIGEST', 'OFF', 'The weekly This Week in Clash email. Turn on with Clash of Classes › Turn on the weekly digest email.'],
  ['DIGEST_EMAILS', '', 'Who gets the weekly digest email: addresses separated by commas.'],
  ['DIGEST_DAY', 'FRIDAY', 'Which weekday the digest goes out (MONDAY to FRIDAY).'],
  ['DIGEST_HOUR', '14', 'About what hour the digest goes out (24-hour clock, 5 to 20).'],
  ['LEADERBOARD_NAMES', 'OFF', 'Leaderboards page: ON adds Top Climbers, the top students per grade by LRG points, shown as First L. OFF = squad leaderboards only.'],
  ['LEADERBOARD_SIZE', '10', 'Leaderboards page: how many Top Climbers per grade (3-25).'],
  ['PITCHED_IN_DAYS', '30', 'Leaderboards page: a student counts as pitching in if they did anything in this many days.'],
  ['TRAIT_DOUGH_APP', 'https://script.google.com/a/macros/easdpa.org/s/AKfycbz1P6NEegeJfY73L3GTA8vKB0oP5M2V4l8nQigjtaRapjTPZsz-DBmlkMVlRkTXe9wH/exec', 'The Trait Dough web app (bit.ly/ems-traitdough). Its info page shows inside the site\'s Trait Dough page.'],
  ['SOTM_APP', 'https://script.google.com/a/macros/easdpa.org/s/AKfycbzt9HZ0wCw7tLXy7ZBl2ZJkCQfM5xVZzpPqyxV-NbVZL0Hm_xQBXEQyFQjJuTRPrf11/exec', 'The Student of the Month web app (bit.ly/ems-sotm). Shows inside the site\'s Student of the Month page.'],
  ['MINDSET_APP', 'https://script.google.com/a/macros/easdpa.org/s/AKfycbwuQCzZfVvgX-k3czsKI74DKnt2qF2XJslElr3HHcwnJTyCcHI4e7NxegIPDpElcowL7w/exec', 'The Grade 8 Mountaineer Mindset web app (bit.ly/ems8-mindset). Shows inside the site\'s Mindset page.'],
  ['GENERALS_DOC', 'https://docs.google.com/document/d/1OeKBx8SOrfkG4zaHuj66LllR1nS6EINA8Dk4KYmM6Zo/edit', 'The Squad Leadership doc (shared Clash drive) that lists the Generals for each squad. Menu › Load Squad Generals copies them onto MLC Roster.'],
  ['GENERALS_HANDBOOK', 'https://docs.google.com/document/d/1DL1VXqEK9OhvJRBPztQvOwadA-UcWpDCg_ZUabP7304/edit', 'The Squad General one-pager / handbook. Generals HQ › My job links to it.'],
  ['REDEMPTION_LRG', '25', 'My Climb: LRG points for each Trailback Summit (Redemption). The squad\'s points come from Trail Journal (TRAILBACK_REDEMPTION_POINTS there).'],
  ['FROST_CHECK', 'ON', 'Freeze & Thaw: ON = on the 1st, check every squad on the Freeze Lines tab for the month before (Frost Log tab). Nothing freezes until staff tick Approve. Also shows the frost meter.'],
  ['FROST_START', '2027-01', 'Freeze & Thaw: the first month that counts (yyyy-MM). Its check runs on the 1st of the next month. Earlier months are practice: the meter shows, nothing freezes.'],
  ['FROST_THAW_EVERYONE', '70', 'Freeze & Thaw: share of the squad (%) that must pitch in to thaw a Peaks freeze.'],
  ['FROST_THAW_POINTS', '150', 'Freeze & Thaw: points a frozen squad earns together (they still do not count) to thaw a Peaks freeze.'],
  ['FROST_FUN_POINTS', '100', 'Freeze & Thaw: the goal for a Fun freeze (points floor). Twice and three times it win back more (FUN_THAW_TIERS).'],
  ['SEASON_END', '2027-05-28', 'The last day squad points count toward the Clash Bash (the last school day of May; check it against the district calendar). Later points are still recorded but don\'t change the standings.'],
  ['BASH_REVEAL', '', 'Optional (yyyy-mm-dd): until this day the site shows the final standings but keeps the Clash Bash winner for the reveal. Blank = the winner shows as soon as the season ends.'],
  ['AVALANCHE', 'ON', 'Avalanche: the squad in last place charges a meter by taking part (votes, check-ins) and a General sets it off once per marking period for double points. OFF = no Avalanche.'],
  ['AVALANCHE_CHARGE', '100', 'Avalanche: votes + confirmed check-ins this marking period to fill the meter.'],
  ['AVALANCHE_DAYS', '7', 'Avalanche: how many days the double points last.'],
  ['AVALANCHE_TYPES', 'daily_poll, squad_move, squad_make, squad_talk, pride_day', 'Avalanche: the kinds of points that count double.'],
  ['VIRTUAL_DOUGH_POINTS', '1, 3, 5', 'Virtual Trait Dough: the point choices a teacher picks from.'],
  ['VIRTUAL_DOUGH_DAILY', '10', 'Virtual Trait Dough: bills each teacher can give per day.'],
  ['VIRTUAL_DOUGH_PER_STUDENT', '2', 'Virtual Trait Dough: the most bills one student can get in a day, from all teachers together.'],
  ['DOUGH_NUDGE', 'ON', 'Fridays after 1:00: each Dough Teacher with an Email gets a short note (their bills this week, squads they haven\'t given to this month). OFF = no notes.'],
  ['LAST_ARCHIVE', '', 'Filled in by Menu › New school year: the link to last year\'s archive copy of this Sheet.'],
  ['VIRTUAL_DOUGH_TRAITS', '', 'Virtual Trait Dough: the traits to pick from, comma-separated. Blank = the LRG traits (LRG Traits tab).'],
  ['SERVICE_POINTS', '5, 10, 20', 'Service submissions: the point choices staff approve with.'],
  ['SERVICE_OPEN', '3', 'Service submissions: how many a student can have waiting at once.'],
  ['SERVICE_FOLDER_ID', '', 'Service evidence uploads go to this private Drive folder (made for you the first time; staff see files in Admin › Service).'],
  ['FAMILY_CHALLENGE', 'OFF', 'Families: ON = the weekly family challenge (Family Challenges tab) shows on the family update and My Squad; students tell us they did it and staff approve it (Admin › Service).'],
  ['FAMILY_SHOUTOUTS', 'OFF', 'Families: ON = families can send a shout-out about their student from the family update page; staff approve it (Admin › Service) for points and the Spotlight.'],
  ['FAMILY_PULSE', 'OFF', 'Families: ON = the open question on the Family Pulse tab shows on the family update page; each family that answers adds FAMILY_PULSE_POINTS to its student\'s squad.'],
  ['FAMILY_CHECKIN', 'OFF', 'Families: ON = staff check families in at Family Night / Squad Night (clashofclasses.org/?page=familydoor); each family adds FAMILY_CHECKIN_POINTS.'],
  ['FAMILY_PULSE_POINTS', '1', 'Families: squad points for each family that answers the Family Pulse (paid once a day).'],
  ['FAMILY_CHECKIN_POINTS', '2', 'Families: squad points for each family checked in at an event (paid once a day).'],
  ['SEASON_LOOK', 'AUTO', 'The map and Arcade look: AUTO (winter Dec-Feb, spring Mar-Jun, fall Sep-Nov), WINTER, SPRING, FALL or OFF.'],
  ['QUIET_DAYS', '21', 'Quiet Climbers: days with nothing earned before a student shows on the staff list (Admin › System, Friday wrap-up).'],
  ['WRAP_EMAILS', '', 'Friday wrap-up: who gets it (commas). Blank = STATE_EMAILS / DIGEST_EMAILS. You preview and send it from Admin › System; it never sends by itself.'],
  ['SENDOFF_WRITE', 'OFF', '8th grade send-off: ON = 8th graders write one piece of advice on My Climb (Send-off Advice tab; tick Show to share it).'],
  ['SENDOFF_SHOW', 'OFF', '8th grade send-off: ON = 7th graders see the ticked advice on My Climb (no names).'],
  ['FAMILY_COLORS', 'OFF', 'Families: ON = the next Squad Colors Day (Squad Colors Days tab) shows on the family update, home page and announcement.'],
  ['COLORS_DAY_POINTS', '25', 'Squad Colors Day: points for the squad with the most colors (when the row\'s Points is blank). Ties share.'],
  ['FAMILY_PICK', 'OFF', 'Families: ON = Family Pick of the Month on the family update (Family Pick tab).'],
  ['CAIRN_EVENTS', 'ON', 'Cairn shout-outs (58_Cairns.gs): ON = every Cairn staff posted to the ticker gives CAIRN_POINTS to the squad of the student who wrote it, as one events row per squad per day (checked every hour). OFF = no Cairn points.'],
  ['CAIRN_POINTS', '2', 'Cairn shout-outs: squad points for each approved Cairn.'],
  ['CAIRN_SHEET', '1VUDvmkqG6F7-1PQWWc3_FWQxGz6bj_tBRdi4UuAWqP0', 'Cairn shout-outs: the Sheet the Cairn form writes to (link or ID; the incident report Sheet).'],
  ['CAIRN_TAB', 'Cairn Shoutouts', 'Cairn shout-outs: the tab on that Sheet.'],
  ['CAIRN_APPROVED', 'posted, approved', 'Cairn shout-outs: words in its Status that mean staff said yes ("Posted to Ticker"). Blank = every Cairn counts.'],
  ['CAIRN_FROM', '', 'Cairn shout-outs: only Cairns on or after this date count (yyyy-mm-dd). Blank = all of them.'],
  ['POLL_APPROVAL', 'ON', 'The Pulse (every poll): ON = when a poll closes, its squad points wait on the Poll Points tab until staff say yes (Admin › System › Waiting for a yes, or tick Approved). Only approved polls count toward the map. OFF = points go out by themselves (when DAILY_POLL_POINTS is ON).'],
  ['MAP_CYCLE', 'weekly', 'The map (59_MapWeek.gs): weekly = every area is judged on last week and changes hands only on Mondays at 7:00 AM. monthly = the old way (each rule\'s own window, any time).'],
  ['ARCADE_ON_SITE', 'ON', 'Arcade on the main site (clashofclasses.org › Arcade): ON = students play with their 800#, the same plays, tokens and points as My Climb. OFF = My Climb only.'],
  ['HELPING_HANDS', 'ON', 'Helping Hands: ON = the squad with the fewest points last week gets its points counted HELPING_HANDS_MULT times this week (added the Monday after).'],
  ['HELPING_HANDS_MULT', '1.25', 'Helping Hands: how many times the points count (1.25 = a quarter extra).'],
  ['SQUAD_GOALS', 'ON', 'Squad goals: ON = Generals (HQ) and captains (My Climb) set one weekly goal, Monday to Wednesday, that beats last week.'],
  ['SQUAD_GOAL_BONUS', '15', 'Squad goals: bonus points when a squad hits its weekly goal (added the Monday after).'],
  ['BADGES', 'ON', 'Badges on My Climb: ON = students see the milestones they\'ve earned (no points).'],
  ['SHOUTOUTS', 'ON', 'Staff shout-outs: ON = teachers write a one-line shout-out on the Virtual Trait Dough page; it shows once approved (Admin › System).'],
  ['SHOUTOUT_AUTO_APPROVE', 'OFF', 'Staff shout-outs: ON = they show straight away, no approval needed.'],
  ['SHOUTOUT_DAYS', '14', 'Staff shout-outs: days one stays on the home page.'],
  ['SHOUTOUTS_PER_DAY', '10', 'Staff shout-outs: how many one teacher can write in a day.'],
  ['RIVALRY', 'ON', 'Rivalry Week: ON = Admin › System (or the menu) can start a week of head-to-head duels; winners get RIVALRY_BONUS and a trophy.'],
  ['RIVALRY_BONUS', '30', 'Rivalry Week: points for each duel\'s winner.'],
  ['TEAM_LEAGUE', 'ON', 'Team League: ON = inside each squad, the team groups (Students tab › Team) race on how many students did something this month.'],
  ['TEAM_NAMES', 'M, O, U, N, T, S', 'Team League: the team names, as typed in the Students tab\'s Team column.'],
  ['TEAM_MIN', '3', 'Team League: a group needs this many students to be ranked.'],
  ['QUARTER_STARTS', '', 'Quarter recap (/recap): the first day of each quarter, like 2026-08-26, 2026-11-02, 2027-01-25, 2027-04-05. Blank = the last 9 weeks.'],
  ['FAMILY_PICK_POINTS', '1', 'Family Pick: squad points for each family that votes (paid once a day).'],
  ['ARCADE', 'ON', 'Arcade on My Climb: ON = students play Summit Dash, Dough Catch and Peak Stack for squad points. OFF hides it.'],
  ['ARCADE_FX', 'ON', 'Arcade game extras: ON = bursts and pops, a how-to card with 3-2-1, stars and "New best!" on game over, and Plinko sparks. OFF = plain start and end cards. Rules and scoring are the same either way.'],
  ['FAST_LOAD', 'ON', 'Faster My Climb, map and site loads: each Sheet tab is read once per load, saved pages last 15 minutes (new points still show at once), and My Climb fetches the Safety Summit badge pictures only when a student has that card. OFF = the old way.'],
  ['SITE_REFRESH', 'ON', 'Site look (Dec 2026): ON = phones get one menu bar (4 tabs + More), Squads is a ranked list, event pages show Date / Location / Format as short rows, and Edit Page buttons only show after staff sign in. OFF = the old look.'],
  ['NAV_ICONS', 'ON', 'Menu icons (Dec 2026): ON = the page tabs, the phone menu bar and the More sheet use matching line icons that light up gold on the open page. An icon an admin typed in Edit menu still wins. OFF = the emoji icons.'],
  ['FLIP_SHOW_STRIP', 'ON', 'Score strip under the flip board (Dec 2026): ON = Home shows the flip board AND the old score bars underneath it, and TV mode shows the old score bars under its board. OFF = the flip board only.'],
  ['HOME_COUNTDOWN', 'ON', 'Countdown card on Home (Dec 2026): ON = "Closing Assembly in 12 days" with a live clock and a button to the event page. Dates come from the Countdown tab, the Date on Event Pages, and Admin › Countdown. OFF = the small next-event line only.'],
  ['MINDSET_THIS_MONTH', 'ON', 'Mindset opens on this month (Dec 2026): ON = the Mindset page jumps to the current month and marks it This month. OFF = the page opens at the top.'],
  ['FLIP_FEED', 'ON', 'Flip board news lines (Dec 2026): ON = the flip board (Home and TV) also flips through the Flip Board Lines tab, map captures from the last 7 days and You Said We Did rows with Show ticked. OFF = standings, trait and announcement only.'],
  ['PROJECTOR_VIEW', 'ON', 'Projector view on event pages (Dec 2026): ON = Mayhem, Kick Off and Champs have a Projector view button: big text for a classroom screen (schedule, events, scores, countdown). OFF = no button.'],
  ['EVENT_SCORES', 'ON', 'Event results (Dec 2026): ON = each event page shows a results table from the Event Scores tab, and a blank Winner is filled by the top squad. Tick Post on a row to add it to the events tab once. OFF = no results table and nothing posts.'],
  ['ADMIN_EVENT_EDITOR', 'ON', 'Event page editor (Dec 2026): ON = Admin › System has an Event pages card to edit one page\'s fields, rows and scores; it writes to the Event Pages, Event Rows and Event Scores tabs. OFF = edit those tabs in the Sheet or Admin › Sheet.'],
  ['CLIMB_SQUAD_STATS', 'ON', 'Squad standings on the My Climb tab (Dec 2026): ON = the My Climb tab shows every squad\'s rank, points and gap, and the next event, before anyone signs in. OFF = the Open My Climb button only.'],
  ['ZONE_HISTORY', 'ON', 'Map area history (Dec 2026): ON = tap an area on the Map tab to see every time it changed hands (Map Battles tab). OFF = the map is look-only.'],
  ['EVENT_DAY_MODE', 'ON', 'Event-day mode (Dec 2026): ON = on an event\'s day (its Date on Event Pages, or a Countdown row with a Page) the site opens on that page, Home shows a Today banner and the flip board says TODAY. OFF = nothing changes on event days.'],
  ['EVENT_DAY_PAGE', '', 'Event-day page (EVENT_DAY_MODE ON): type a page (kickoff, mayhem, champs) to treat today as that event\'s day; blank = go by the dates.'],
  ['NAV_CLIMB_MAP', 'ON', 'My Climb and Map tabs (Dec 2026): ON = the menu has its own My Climb tab (opens a student\'s climb with their school account) and Map tab (the school map, live), next to Pulse right after My Squad until you set your own order in Admin › Nav order. OFF = no My Climb or Map tab; the Home page button and map stay.'],
  ['FLIP_BOARD', 'ON', 'Airport flip board (Dec 2026): ON = Home shows the squad standings as a split-flap board that flips when points change, and TV / Ticker Tape mode becomes a full departures board (standings, this month\'s trait, the next event countdown, a clock). OFF = the old score strip and ticker.'],
  ['ARCADE_LOOK', 'ON', 'Arcade look (Dec 2026): ON = game cards with cover art, ranked leaderboards, a result toast, a score pill that pops, and new start / 3-2-1 / game-over screens. Rules, plays and scoring are the same either way. OFF = the old look.'],
  ['ARCADE_DAILY', '3', 'Arcade: plays a day per student (free play included).'],
  ['ARCADE_FREE_DAILY', '1', 'Arcade: free plays a day per student before tokens are needed.'],
  ['ARCADE_TOKENS', 'dough=1, service=2, family=2, votes=5', 'Arcade tokens: dough = tokens per Trait Dough bill, service / family = per approved one, votes = poll votes for 1 token.'],
  ['ARCADE_MAX_POINTS', '3', 'Arcade: most squad points one play can earn (paid once a day, one Arcade row per squad). Only used when ARCADE_PEBBLES is OFF.'],
  ['ARCADE_PEBBLES', 'ON', 'Arcade Pebbles (48_Arcade.gs): ON = games earn Pebbles instead of squad points, and students Cash in every full ARCADE_PEBBLES_PER_POINT Pebbles for 1 point for their squad (paid that night). OFF = each game pays squad points directly (ARCADE_MAX_POINTS).'],
  ['ARCADE_PEBBLES_PER_POINT', '100', 'Arcade: how many Pebbles make 1 Clash point. Only whole points cash in; the rest stays in the pouch.'],
  ['ARCADE_PEBBLE_RATES', 'dash=120, catch=50, stack=2', 'Arcade: the score for 1 Pebble in each game (Summit Dash, Dough Catch, Peak Stack). An average game earns about 6, a strong one about 12. Bigger number = slower.'],
  ['ARCADE_CLASS_TIMES', '08:15-11:15, 12:33-14:05', 'Arcade: no games during these class times (24-hour clock, comma between times). Cash in still works. Blank = no class-time lock.'],
  ['ARCADE_PEBBLE_WHY', '', 'Arcade: the "Why Pebbles?" paragraph on the Arcade. Blank = the built-in one (cairns: small stones that stack up to mark the trail).'],
  ['ARCADE_CASHIN_WEEKLY_MAX', '', 'Arcade: the most squad points one student can cash in a week (blank = no limit). Their extra Pebbles wait in the pouch.'],
  ['COMEBACK_GOALS', 'ON', 'Camp Mountaineer comeback goals (66_Comeback.gs): a goal Camp sets when a student goes back to class shows only to that student on My Climb; meeting it counts for the comeback: N perk rule (Comeback Climber). OFF = hidden.'],
  ['SAFETY_BADGES', 'ON', 'ON = My Climb shows the student\'s Safety Summit badges, and the Perks rule "safety: 6" (SRP Elite Five) can unlock. Needs SAFETY_SUMMIT_SHEET_ID. OFF = hidden.'],
  ['SAFETY_SUMMIT_SHEET_ID', '', 'The Safety Summit Data spreadsheet ID (its Badges tab). Blank = no Safety badges on My Climb.'],
  ['STUDENT_CREATURES', 'ON', 'Once a day the Student Creatures tab (800#, squad, stage, art, Pebbles) is rewritten so the Camp Mountaineer kiosk can greet a student with their own creature. OFF = not updated.'],
  ['PEBBLE_SHOP', 'ON', 'The Pebble Shop on My Climb › Perks: perks whose Unlock When is "shop: N" cost N Pebbles (keep them above 100 so helping the squad stays cheaper). "cashed: N" perks are free for students who cash in N squad points. Edit, price or hide them on the Perks tab. OFF = the shop is hidden.'],
  ['PEBBLE_TEACHER', 'ON', 'Teachers can give Pebbles on the Virtual Trait Dough page (to students in other squads, one gift a day per student). OFF = hidden.'],
  ['PEBBLE_TEACHER_AMOUNT', '5', 'Pebbles in one teacher gift.'],
  ['PEBBLE_TEACHER_DAILY', '10', 'Pebble gifts a teacher can give in a day.'],
  ['MAP_NEWS', 'ON', 'The morning announcement (and the Morning Clash) says what moved when the map turns on Monday.'],
  ['SUMMIT_PARTY_MAX_GAMES', '4', 'Summit Party: the most games at once (preview demos do not count). With 3 or more going, the pages check in less often.'],
  ['SUMMIT_CUP', 'ON', 'The Summit Cup: every scored Summit Party game this month adds cup points by place (SUMMIT_CUP_POINTS); the month\'s winner goes on the Hall of Fame.'],
  ['SUMMIT_CUP_POINTS', '4,3,2,1', 'Summit Cup points per game by place (1st,2nd,3rd,4th).'],
  ['TRAIT_ARCADE', 'ON', 'Trait Arcade (69_TraitArcade.gs): ten games, one per Mountaineer Mindset trait, with R/U/A levels from the look-fors. OFF = hidden.'],
  ['TRAIT_OF_MONTH', '', 'Trait Arcade: the Trait of the Month game key (notyet, switchback, remix, ownit, ropeteam, signal, fuel, storm, shifting, firewall). Blank = follow the Mindset calendar (Dec = ownit).'],
  ['TRAIT_WEEK_FOCUS', 'ON', 'Trait Arcade look-for of the week: ON = each week spotlights the next look-for of the Trait of the Month, in order (week 1 = the first look-for). Its cards fill most of that game\'s runs, right answers on it pay bonus Pebbles, and squads race on it all week. OFF = no weekly look-for.'],
  ['TRAIT_WEEK_LOOKFOR', '', 'Trait Arcade: type one look-for of this month\'s trait (e.g. Responsibility) to use it this week instead of the automatic one. Blank = automatic, in order. Clear it when the week ends.'],
  ['TRAIT_WEEK_CARDS', '5', 'Trait Arcade: how many of every 8 cards in a Trait of the Month run come from the look-for of the week.'],
  ['TRAIT_WEEK_BONUS', '1', 'Trait Arcade: extra Pebbles for each right answer on the look-for of the week (still inside TRAIT_PEBBLE_DAILY).'],
  ['TRAIT_CUP_MULT', '2', 'Trait Arcade: Pebbles multiplier for the Trait of the Month game.'],
  ['TRAIT_PASS_PERCENT', '80', 'Trait Arcade: % of a level\'s cards a student needs right to pass it (R opens U, U opens A, A opens the Cup Run).'],
  ['TRAIT_RUN_CARDS', '8', 'Trait Arcade: cards in one R, U or A run.'],
  ['TRAIT_CUP_CARDS', '12', 'Trait Arcade: cards in one Cup Run (all three levels mixed).'],
  ['TRAIT_TRICKY_MIN', '2', 'Trait Arcade: tricky cards in every Apply run (when the bank has them).'],
  ['TRAIT_SECONDS_R', '9', 'Trait Arcade: seconds to answer a Recognize card.'],
  ['TRAIT_SECONDS_U', '12', 'Trait Arcade: seconds to answer an Understand card.'],
  ['TRAIT_SECONDS_A', '15', 'Trait Arcade: seconds to answer an Apply card.'],
  ['TRAIT_PEBBLE_RATE', '150', 'Trait Arcade: score for 1 Pebble (a good run is about 1,500-3,000).'],
  ['TRAIT_PASS_PEBBLES', '10', 'Trait Arcade: bonus Pebbles the first time a student passes a level.'],
  ['TRAIT_PEBBLE_DAILY', '40', 'Trait Arcade: the most Pebbles one student can earn from trait games in a day (scores still count on the boards).'],
  ['TRAIT_MIN_MS', '300', 'Trait Arcade fair play: an answer faster than this many milliseconds flags the run (score 0).'],
  ['TRAIT_CLASS_OPEN', 'ON', 'Trait Arcade: ON = trait games stay open during ARCADE_CLASS_TIMES (they are part of the Mindset lesson / Core Extension). OFF = they rest in class time like the other games.'],
  ['TRAIT_SQUAD_PER100', 'ON', 'Trait Arcade squad boards: ON = totals evened out for squad size (scaled to the average squad), so a bigger squad doesn\'t win on numbers alone. OFF = raw totals.'],
  ['TRAIT_CLASS_MIN', '3', 'Trait Arcade class vs class: players a class needs before it shows on the board.'],
  ['TRAIT_UNLOCK_ALL', 'OFF', 'Trait Arcade: ON = every level open for everyone (demo days). OFF = pass R to open U, and so on.'],
  ['TRAIT_REQUIRE_REVIEW', 'OFF', 'Trait Arcade: ON = only cards ticked Reviewed on the Trait Cards tab are played.'],
  ['TRAIT_CLIFF', 'ON', 'Trait Arcade: Cliff hosts the games (intro, cheers on streaks, a coaching tip on every miss). OFF = no Cliff.'],
  ['TRAIT_TV_SECONDS', '14', 'Trait Arcade board (clashofclasses.org/traitboard): seconds per slide.'],
  ['TRAIT_TV_REFRESH', '60', 'Trait Arcade board: seconds between fresh numbers.'],
  ['TRAIT_SLIDES_ID', '', 'Trait Arcade Vivi deck (Google Slides). Made by the menu Trait Arcade › Make / refresh the Vivi slides.'],
  ['TRAIT_SLIDES_MINUTES', '10', 'Trait Arcade Vivi deck: minutes between rewrites.'],
  ['ARCADE_PEBBLE_MAX', '15', 'Arcade: the most Pebbles one game can earn (every counted game earns at least 1).'],
  ['PLINKO_ROWS', '8', 'Plinko: rows of pegs (4 to 12). The Plinko Slots tab needs one more slot than rows.'],
  ['TV_SECONDS', '9', 'TV (clashofclasses.org/?tv=1): seconds each slide stays up.'],
  ['TV_SLIDES', 'all', 'TV: which slides run. all, or a list of: standings, podium, categories, metrics, challenges, feed, summit, map, opponent, pulse, polls.'],
  ['TV_POLL_SLIDES', 'polls, pulse, standings', 'The polls-only TV (clashofclasses.org/?tv=polls): which slides run. Same names as TV_SLIDES.'],
  ['BALANCE_DAYS', '30', 'Points balance check (menu, monthly email): how many days back it looks.'],
  ['BALANCE_MAX_SHARE', '40', 'Points balance: flag a type of points that is more than this % of every point given.'],
  ['BALANCE_LEAD_SHARE', '60', 'Points balance: flag when more than this % of the first-place lead comes from one type of points.'],
  ['BALANCE_BIG_ROW', '250', 'Points balance: flag one row that gives a squad more than this many points at once.'],
  ['YOU_SAID_MIN', '10', 'You Said We Did: a closed Pulse question gets a row once it has at least this many answers.'],
  ['STATE_OF_SQUADS', 'ON', 'ON = email the State of the Squads (last month: standings, map, Squad Monthly numbers, frost, Pulse, balance, privacy) once a month.'],
  ['STATE_DAY', '2', 'State of the Squads: the day of the month it goes out (2 = the 2nd, after the numbers are in).'],
  ['STATE_EMAILS', '', 'Who gets the State of the Squads: emails separated by commas (blank = DIGEST_EMAILS).'],
  ['FOLLOWUP_STATS', 'ON', 'Map (Cafeteria): ON = once a day, count last month: students per squad with an LRR or a Lunch Detention, from the same sheets EMS Follow-Up reads, into Squad Monthly (lrr_ld).'],
  ['LRR_SHEET', '1g8VpAeyE8md-1us58uHZxtRAKKFCTCKHhuwC8ZOpzyc', 'The Lunchtime Redirection Reflection responses sheet (link or ID), the same one EMS Follow-Up reads.'],
  ['CONSEQUENCE_SHEET', '1IVFnkQQvSvNSY_OZPMutPzkTqmJ1j5XYRoT9YvNy-v4', 'The Accountability & Intervention Log (link or ID), for Lunch Detentions.'],
  ['CONSEQUENCE_TAB', 'Master Log', 'The tab of that sheet with one row per consequence.'],
  ['LD_TYPES', 'Lunch Detention', 'Consequence Types that count as a Lunch Detention (words, comma-separated).'],
  ['HOMEROOM_AUTO_APPROVE', 'OFF', 'Homeroom form responses (Homeroom Points tab): OFF = staff tick Approved before they count; ON = they count right away (flagged ones still wait).'],
  ['EMBED_APPS', 'ON', 'ON = those three apps show inside their Clash pages (signed in with a school account). OFF = an Open button only.'],
  ['ROSTER_SHEET', 'https://docs.google.com/spreadsheets/d/1SDmwtkP9RzMZ62WVn6awZW6-6gA_wPtc6altTwoAeME/edit', 'The district roster Sheet (link or ID) with 800 Number, Email Address, First Name, Last Name, Grade Level. Clash of Classes › Import student roster copies it to the Students tab.'],
  ['STUDENT_EMAIL_PATTERN', '{800}@gomounts.org', 'My Climb sign-in when the Student Board has no Email column: how a student email is built from the 800#, e.g. {800}@easdpa.org. Blank = use the Email column only.'],
  ['SUMMIT_PARTY', 'OFF', 'Summit Party, the squad board game (63_SummitParty.gs): ON = the big-screen board (?page=summit) and the squad Chromebooks (?page=summit-play) work. OFF = both say it is closed.'],
  ['SUMMIT_PARTY_BOARD', 'trail', 'Summit Party: the board staff start with. trail = Mountain Island (sunny, a lake, pines); frost = Frostpeak at Night (snow, stars, an aurora). Staff can pick either one when they start a game.'],
  ['SUMMIT_PARTY_ROUNDS', '10', 'Summit Party: rounds in a game (every squad moves once a round). Staff can pick another number when they start.'],
  ['SUMMIT_PARTY_AUTO_ROLL', '30', 'Summit Party: seconds a squad has to roll (or pick a path) before the board rolls for it (Main Trail at forks), so a drop-in game keeps moving. 0 = never (staff press Skip).'],
  ['SUMMIT_PARTY_FLAG_COST', '20', 'Summit Party: coins to plant a Summit Flag.'],
  ['SUMMIT_PARTY_MINIGAMES', 'ALL', 'Summit Party: the Chromebook minigames in the rotation. ALL, or a list of keys: tap, react, memory, updraft, bounce, runner, slalom, stack, catch, dodge (updraft through stack come from Ridgeline).'],
  ['SUMMIT_PARTY_PRACTICE', 'ON', 'Summit Party: ON = before each Chromebook minigame, squads practice (up to 25 seconds) and tap Ready; it starts once every squad is ready. OFF = a 9-second countdown.'],
  ['SUMMIT_PARTY_RELAY', 'ON', 'Summit Party: ON = pass the Chromebook. Each minigame is split into 4 legs and the page tells the next teammate to step up. OFF = one player per squad.'],
  ['SUMMIT_PARTY_TEAMS', 'ON', 'Summit Party: ON = some minigames are 2 vs 2, 1 vs 3 (the leader against everyone), or Everyone vs Shady (all squads together). OFF = every squad for itself.'],
  ['SUMMIT_PARTY_DUELS', 'ON', 'Summit Party: ON = duel spaces (the squad picks a squad to challenge and bets coins) and a Showdown minigame when two squads tie for first. OFF = duel spaces act like blue spaces; no Showdown.'],
  ['SUMMIT_PARTY_SOUND', 'ON', 'Summit Party: ON = sound effects on the big screen (dice, coins, flags, minigames, the winner). Every page also has its own mute button.'],
  ['SUMMIT_PARTY_SOUND_CHROMEBOOK', 'ON', 'Summit Party: ON = quiet sound effects on the squad Chromebooks too. OFF = Chromebooks stay silent.'],
  ['SUMMIT_PARTY_CHASE', 'ON', 'Summit Party: ON = Trail Chase is in the minigame rotation: a live maze on the big screen; one squad is the hiker and the others steer ghosts from their Chromebooks. The big screen must be signed in as staff to score it.'],
  ['SUMMIT_PARTY_DRAW', 'ON', 'Summit Party: ON = Trail Sketch is in the minigame rotation (squads draw a word, the AI guesses). It also needs a key for the AI that is on (Clash of Classes menu › AI: Claude or Gemini); without it the game is skipped. Edit the words on the Summit Sketch Words tab.'],
  ['SUMMIT_PARTY_DRAW_MODEL', 'claude-haiku-5-5', 'Summit Party: the Claude model that guesses Trail Sketch drawings. A fast model keeps guesses quick.'],
  ['SUMMIT_PARTY_LIVE', 'ON', 'Summit Party: ON = the minigame every third round is a live Move, Make or Talk challenge (the Summit Live Challenges tab; staff tap the winner). OFF = every minigame is on the Chromebooks.'],
  ['SUMMIT_PARTY_ITEMS', 'ON', 'Summit Party: ON = items (Double Dice, Golden Compass, Sticky Paws, Zipline), item spaces and the Camp Store. OFF = no items.'],
  ['SUMMIT_PARTY_BONUS', 'ON', 'Summit Party: ON = bonus flags at the end (Minigame Champ, Coin Keeper, Trail Explorer). OFF = none.'],
  ['SUMMIT_PARTY_HYBRID', 'ON', 'Summit Party: ON = staff can pick Play on: Big screen rolls, Chromebooks play. Squads roll, pick paths and shop on the big screen (the play panel), and every minigame still goes to each squad\'s Chromebook. OFF = that choice is gone (a game started with it plays on Chromebooks).'],
  ['SUMMIT_PARTY_LIVE_SCORES', 'ON', 'Summit Party: ON = while a Chromebook minigame runs, the big screen shows race bars with each squad\'s score as it climbs (the Chromebooks send it every 2 seconds). OFF = the big screen shows only Playing / In! until the results.'],
  ['SUMMIT_PARTY_MG_BOARD', 'ON', 'Summit Party: ON = a Minigames button on the big screen shows every minigame of this game: each squad\'s score, place and coins, and its wins so far. OFF = no button.'],
  ['SUMMIT_PARTY_SEASON', 'ON', 'Summit Party: ON = every finished game writes its minigames onto the Summit Minigames tab, and a Season button on the big screen shows each squad\'s minigame wins, average place and best scores. OFF = nothing is written and no button.'],
  ['SUMMIT_PARTY_PEBBLES', 'ON', 'Summit Party pays Pebbles too (with ARCADE_PEBBLES on): every minigame by place (SUMMIT_PARTY_PEBBLES_MG) plus an end bonus by final place (SUMMIT_PARTY_PEBBLES_END), to each student who played for the squad (joined or added on its Chromebook, or typed in for a one-screen game). Paid when the game ends and is scored.'],
  ['SUMMIT_PARTY_PEBBLES_MG', '20,15,10,6', 'Summit Party: Pebbles for each minigame by place (1st,2nd,3rd,4th), by coins won in it. Ties share the better place.'],
  ['SUMMIT_PARTY_PEBBLES_END', '40,30,20,15', 'Summit Party: Pebbles at the end by final place (1st,2nd,3rd,4th), on top of the minigame Pebbles.'],
  ['SUMMIT_PARTY_POINTS', '30,20,15,10', 'Summit Party: Clash points by place (1st,2nd,3rd,4th). They wait for a yes in Admin › System › Waiting for a yes. 0 = no squad points.'],
  ['QUARTER_RECAP', 'ON', 'Quarter recap on the Tracker (57_Leagues.gs): ON = shows it. OFF = hidden.'],
  ['USAGE_TRACKING', 'ON', 'Page and visitor counts (Usage tab, 22_Week.gs): ON = counted. OFF = nothing is counted.'],
  ['HOPE', 'ON', 'My Hope on My Climb (62_Hope.gs): a goal with two pathways, a weekly 1-5 check, and the six-question Hope Scale each marking period (QUARTER_STARTS). Students see only their own; Climb-er shows staff the scores. OFF hides the Hope tab.'],
  ['MY_CLIMB_HOURS', '07:00-16:00', 'My Climb is open to students only between these times (24-hour clock). Keeps it school-focused.'],
  ['MY_CLIMB_SCHOOL_DAYS', 'ON', 'ON = My Climb is open only on school days (weekdays not on the School Calendar tab). Staff previews are never locked.'],
  ['MASCOT_ART', 'ON', 'ON = squad pages, the TV and Shady use the rendered mascot art (repo assets folder). OFF = the drawn versions. A link in Squad Themes › Mascot Image always wins. Students always customize the drawn version.'],
  ['SHIELD_LOGO_URL', 'https://raw.githubusercontent.com/matthewschuck-gif/Clash-of-Classes/ready-to-go-live/assets/shield-2026-27.png', 'The 2026-27 shield logo shown on My Climb (any https picture link).'],
  ['STAFF_LINK', '', 'The staff link: the "Anyone within EASD" deployment (usually the STUDENT_LINK without ?page=me). Staff open it signed in with their school account to use "Sign in with my school account". Blank = STUDENT_LINK.'],
  ['EDIT_ROLES', 'Admin', 'Which Staff Access roles can use Admin on this site (comma separated: Admin, Counselor, Secretary, Teacher). Admin always can.'],
  ['PASSWORD_SIGN_IN', 'ON', 'ON = the shared admin password still works (logged as "Shared admin password"). Turn OFF once your admins are on the Staff Access tab: then only Google sign-in works.'],
  ['STAFF_EMAIL_DOMAIN', 'easdpa.org', 'Only accounts in this domain can sign in as staff (student accounts are a different domain). Comma separated for more than one.'],
  ['STUDENT_LINK', '', 'The student link (the second deployment, Anyone within EASD). The site\'s My Climb button opens it with ?page=me.'],
  ['STUDENT_PREVIEW', 'ON', 'Admin › System › Preview as a student (65_Preview.gs): see My Climb, the Arcade, Summit Party (minigame tryout + a demo game against the computer) and Generals HQ as a sample student or a real 800#. OFF = the card is hidden.'],
  ['SCHOOL_START', '', 'First day of school (yyyy-mm-dd) for the home page day counts. Blank = the date set in the site\'s admin settings.'],
  ['NEXT_YEAR_START', '2027-08-30', 'The McCracken Countdown on the home page: the first day of NEXT school year (yyyy-mm-dd). It counts every calendar day until then.'],
  ['LAST_DAY', '', 'Last day of school (yyyy-mm-dd). Blank = the date set in the site\'s admin settings.'],
  ['SCHOOL_CALENDAR', '', 'Optional: the district calendar, as its Google Calendar ID or its iCal (.ics) link. Clash of Classes › Sync days off from the district calendar adds its days off to the School Calendar tab.'],
  ['SCHOOL_CALENDAR_WORDS', 'no school, holiday, break, closed, closing, conference, records day, snow, vacation day, inservice, in-service, act 80, labor day, memorial day, thanksgiving', 'An all-day district calendar event counts as a day off when its title has one of these (half days and early dismissals never do).'],];

// Writes one Settings value (used by the menu switches).
function setSettingValue_(key, value) {
  ensureSettings_();
  SETTINGS_MEMO_ = null;
  const sheet = getSheet_(SETTINGS_TAB);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) { sheet.getRange(i + 1, 2).setValues([[value]]); return; }
  }
  sheet.appendRow([key, value, '']);
}

function ensureSettings_() {
  SETTINGS_MEMO_ = null;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SETTINGS_TAB);
  if (!sheet) {
    sheet = ss.insertSheet(SETTINGS_TAB);
    sheet.getRange(1, 1, 1, 3).setValues([['Key', 'Value', 'Notes']]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  const have = {};
  sheet.getDataRange().getValues().slice(1).forEach(function (r, i) {
    let key = String(r[0]).trim();
    // Renamed keys keep their value: MONSTER_VISIBLE is OPPONENT_VISIBLE now.
    if (key === 'MONSTER_VISIBLE') { key = 'OPPONENT_VISIBLE'; sheet.getRange(i + 2, 1).setValue(key); }
    have[key] = true;
  });
  const missing = DEFAULT_SETTINGS.filter(function (d) { return !have[d[0]]; });
  if (missing.length) sheet.getRange(sheet.getLastRow() + 1, 1, missing.length, 3).setValues(missing);
}

// The Settings tab is read ONCE per request and kept here: the public page asks for settings
// hundreds of times (twice per points row), and each sheet read is a slow round trip.
// Writes through setSettingValue_ / ensureSettings_ clear it.
let SETTINGS_MEMO_ = null;
function settingsMap_() {
  if (SETTINGS_MEMO_) return SETTINGS_MEMO_;
  const map = {};
  const sheet = getSheetSafe_(SETTINGS_TAB);
  if (sheet) sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    const k = String(r[0]).trim();
    if (k && !(k in map)) map[k] = String(r[1] == null ? '' : r[1]).trim();
  });
  SETTINGS_MEMO_ = map;
  return map;
}

// Admin › Preview as a student can try switches without changing the Sheet: for that preview's own
// requests only, PV_OVERRIDES_ (65_Preview.gs) answers first. It is null for everyone else.
var PV_OVERRIDES_ = null;
function getSetting_(key) {
  if (PV_OVERRIDES_ && Object.prototype.hasOwnProperty.call(PV_OVERRIDES_, key)) return PV_OVERRIDES_[key];
  const map = settingsMap_();
  if (key in map) return key.slice(-3) === '_ID' ? extractSheetId_(map[key]) : map[key];
  const d = DEFAULT_SETTINGS.filter(function (x) { return x[0] === key; })[0];
  return d ? d[1] : '';
}

// A pasted Sheet link → just its ID.
function extractSheetId_(v) {
  const m = String(v || '').match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  return m ? m[1] : String(v || '').trim();
}

// Pre-seeds the metrics tab with one row per squad (BLACK/GOLD/GREY/PURPLE) so staff just
// overwrite numbers instead of having to know which squads to add. Only adds rows for squads
// that aren't already present, so re-running setupSpreadsheet never overwrites percentages
// someone already entered.
function ensureMetricsRows_() {
  const sheet = getSheet_(TABS.METRICS);
  const squads = ['BLACK', 'GOLD', 'GREY', 'PURPLE'];
  const data = sheet.getDataRange().getValues();
  const existing = {};
  for (let i = 1; i < data.length; i++) {
    const sq = String(data[i][0] || '').trim().toUpperCase();
    if (sq) existing[sq] = true;
  }
  const missing = squads.filter(function (sq) { return !existing[sq]; });
  if (missing.length) {
    const rows = missing.map(function (sq) { return [sq, 0, 0, 0]; });
    sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, 4).setValues(rows);
  }
}

// Human-readable directions for whoever is actually entering events/points day to day --
// deliberately plain-language, not aimed at whoever set up the Apps Script backend. Safe to
// re-run (setupSpreadsheet is idempotent): this rewrites the instructions text but never
// touches app_data or events rows.
function setupHelpTab_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(TABS.HELP);
  if (!sheet) sheet = ss.insertSheet(TABS.HELP);
  else sheet.clear();

  const rows = [
    ['Clash of Classes -- How To Use This Sheet'],
    [''],
    ['This spreadsheet is the live backend for clashofclasses.org. Two tabs matter for'],
    ['day-to-day use: "events" is where you add points for activities, and "metrics" is where'],
    ['you enter each month\'s attendance / referral / grades percentages. Changes here show up'],
    ['on the website automatically within about 5-10 seconds -- no need to tell anyone or'],
    ['refresh anything on your end.'],
    [''],
    ['The school map game (zones, ways to conquer, what owning a zone pays) has its own guide:'],
    ['the "How The Map Works" tab. Creatures, LRG points, boosts and perks: the "How My Climb Works" tab.'],
    [''],
    ['HOW TO ADD AN EVENT / GIVE POINTS'],
    ['1. Open the "events" tab (the tab bar is at the very bottom of this spreadsheet).'],
    ['2. Add a NEW ROW at the bottom of the data (do not insert rows in the middle).'],
    ['3. Fill in these columns for that row:'],
    ['     id       -- leave BLANK. The sheet fills this in automatically.'],
    ['     name     -- what the event/activity was called, e.g. "Spirit Week Kickoff"'],
    ['     type     -- a short category label, e.g. "spirit", "academic", "attendance"'],
    ['     date     -- the date of the event, format YYYY-MM-DD, e.g. 2026-09-15'],
    ['     note     -- optional, any extra context'],
    ['     multiplier -- optional, leave blank unless you specifically want to double/triple'],
    ['                   this event\'s points (e.g. enter 2 for double points)'],
    ['     BLACK / GOLD / GREY / PURPLE -- the number of points EACH squad earned for this'],
    ['                   specific event. Enter 0 for a squad that did not earn points here.'],
    ['4. That\'s it -- do not touch any other tab. The website will update on its own.'],
    [''],
    ['HOW TO FIX A MISTAKE'],
    ['- Wrong number? Just edit the number in that cell directly -- the site will pick up the'],
    ['  correction automatically, same as any other edit.'],
    ['- Need to remove an event entirely? Delete that whole row (right-click the row number ->'],
    ['  Delete row). Don\'t just clear the cells and leave a blank row behind.'],
    [''],
    ['HOW TO ENTER MONTHLY METRICS (ATTENDANCE / REFERRAL / GRADES)'],
    ['1. Open the "metrics" tab. There\'s already one row per squad (Black, Gold, Grey,'],
    ['   Purple) -- don\'t add or delete rows here, just edit the numbers.'],
    ['2. Enter each squad\'s percentage for that month in the attendance / referral / grades'],
    ['   columns (whole numbers or decimals both work, e.g. 94 or 94.5).'],
    ['3. That\'s it for entering the numbers -- the website\'s "Monthly Metrics" preview'],
    ['   updates automatically, same as the events tab.'],
    ['4. IMPORTANT: entering numbers here does NOT award points by itself. Points only lock'],
    ['   in when an admin goes to clashofclasses.org -> Admin -> Metrics tab and clicks'],
    ['   "Finalize This Month & Award Points." That is on purpose -- it means you can update'],
    ['   these numbers throughout the month as new reports come in without accidentally'],
    ['   awarding points early. The highest squad in each of the 3 metrics earns 250 points,'],
    ['   2nd place 125, 3rd place 50, and last place 0 (a tie splits the higher spot\'s points).'],
    ['5. The month LABEL (e.g. "September 2026") is entered on the website, not in this sheet'],
    ['   -- Admin -> Metrics tab -> Month Label.'],
    [''],
    ['HOW TO RESET/START A NEW SCHOOL YEAR -- IMPORTANT, READ THIS FIRST'],
    ['Do NOT reset the season by deleting all the rows in the "events" tab yourself. Because of'],
    ['how this sheet talks to the website, clearing the tab by hand will NOT actually reset the'],
    ['scores -- the website will just quietly restore the old numbers back into this tab within'],
    ['moments, and it will look like nothing happened (or like your edit got undone).'],
    [''],
    ['Instead: go to clashofclasses.org, log into Admin, and use the "Reset All Scores" button'],
    ['there. That is the only way that safely resets everything (it clears this tab AND the'],
    ['website\'s stored data together, in sync). If you\'re not sure how to get into Admin, ask'],
    ['whoever manages the site.'],
    [''],
    ['DO NOT TOUCH'],
    ['The "app_data" tab is not meant to be edited by hand -- it stores the rest of the site\'s'],
    ['settings (theme, gallery, admin password, etc.) as encoded data, not as plain readable'],
    ['numbers or text. Editing it directly can break the site. If something there needs to'],
    ['change, do it through the website\'s own Admin panel instead.'],
  ];

  sheet.getRange(1, 1, rows.length, 1).setValues(rows);
  sheet.getRange(1, 1).setFontWeight('bold').setFontSize(14).setFontColor('#490e6f');

  // Bold section headers by matching text rather than hardcoded row numbers, so this
  // doesn't silently drift out of sync if the copy above ever gets edited.
  const boldSections = ['HOW TO ADD AN EVENT / GIVE POINTS', 'HOW TO FIX A MISTAKE', 'HOW TO ENTER MONTHLY METRICS (ATTENDANCE / REFERRAL / GRADES)', 'DO NOT TOUCH'];
  const warnSections = ['HOW TO RESET/START A NEW SCHOOL YEAR -- IMPORTANT, READ THIS FIRST'];
  rows.forEach(function (r, i) {
    const text = r[0];
    if (boldSections.indexOf(text) !== -1) sheet.getRange(i + 1, 1).setFontWeight('bold');
    if (warnSections.indexOf(text) !== -1) sheet.getRange(i + 1, 1).setFontWeight('bold').setFontColor('#b91c1c');
  });

  sheet.setColumnWidth(1, 760);
  sheet.setFrozenRows(1);
  ss.setActiveSheet(sheet);
  ss.moveActiveSheet(1);
}

function getSheet_(tabName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error('Sheet tab not found: ' + tabName + ' -- run setupSpreadsheet() first.');
  return sheet;
}

// Same as getSheet_ but returns null instead of throwing when the tab doesn't exist yet.
// Used for tabs added after the initial setup (like METRICS) so that a deployment redeployed
// with newer router code doesn't immediately break every request just because the user
// hasn't re-run setupSpreadsheet() on their existing sheet yet -- it just behaves as if that
// feature's data isn't there yet, same as a brand new site.
function getSheetSafe_(tabName) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(tabName) || null;
}

function getProp_(key) {
  const v = PropertiesService.getScriptProperties().getProperty(key);
  if (!v) throw new Error('Missing Script Property: ' + key + ' -- set it in Project Settings -> Script Properties.');
  return v;
}

function nowIso_() {
  return new Date().toISOString();
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_01_Config = '05387cb37f';
