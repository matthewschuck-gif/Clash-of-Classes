/**
 * Clash of Classes -- Apps Script backend
 * File 3: the site itself, served by this project (no more GitHub Pages for the app).
 *
 * clashofclasses.org is now a tiny GitHub page that shows this web app full-screen inside it,
 * so the address students know stays the same. Everything else -- the page, the data, the
 * admin sign-in -- lives here and in this Sheet.
 *
 * Page files: Index (markup), Styles + SiteCss (CSS), App (the main script), Widgets (Ticker
 * and Growth board). The page talks to the functions below with google.script.run.
 *
 * Admin sign-in: staff sign in with their school Google account and the Staff Access tab
 * (60_StaffAccess.gs). The shared admin password still works while Settings PASSWORD_SIGN_IN is
 * ON; it is stored only as a salted SHA-256 hash in Script Properties (ADMIN_PW_HASH /
 * ADMIN_PW_SALT) and is never sent to the page. Every admin change is logged with who made it.
 *
 * Saving: only with an admin session (about 6 hours). The save MERGES the events tab: rows
 * other projects added after the page loaded (Trait Dough, Mindset, Trail Journal, STAR
 * growth...) are kept instead of being overwritten by the admin's older copy.
 */

const SESSION_HOURS_ = 6;

// ── PAGE ────────────────────────────────────────────────────────────
function serveSite_(e) {
  const asked = e && e.parameter ? String(e.parameter.page || (e.parameter.tv ? 'tv' : '')).toLowerCase() : '';
  if (asked) trackServedPage_(asked); // 22_Week.gs: opens of the pages served on their own
  if (e && e.parameter && e.parameter.page === 'me') return serveMe_(); // My Climb, the student dashboard (16_Me.gs)
  if (e && e.parameter && e.parameter.page === 'pollboard') return servePollBoard_(); // the live poll screen (26_PollIdeas.gs)
  if (e && e.parameter && e.parameter.page === 'dough') return serveDough_(); // Virtual Trait Dough for teachers (39_VirtualDough.gs)
  if (e && e.parameter && (e.parameter.page === 'morning' || e.parameter.tv === 'morning')) return serveMorning_(); // Morning Clash (41_Morning.gs)
  if (e && e.parameter && e.parameter.page === 'family') return serveFamily_();
  if (e && e.parameter && e.parameter.page === 'familydoor') return serveFamilyDoor_(); // Family Night check-in (47_Families.gs)
  if (e && e.parameter && e.parameter.page === 'announce') return serveAnnounce_(); // the morning announcement, big (51_Staff.gs)
  if (e && e.parameter && e.parameter.page === 'hall') return serveHall_(); // the Hall of Fame (52_Legacy.gs)
  if (e && e.parameter && e.parameter.page === 'recap') return serveRecap_(); // the quarter recap (57_Leagues.gs)
  if (e && e.parameter && e.parameter.page === 'plinko') return servePlinko_(); // the Plinko board (46_Plinko.gs)
  if (e && e.parameter && (e.parameter.page === 'traitboard' || e.parameter.tv === 'trait')) return serveTraitBoard_(); // Trait Arcade on Vivi / the TV (72_TraitBoard.gs)
  if (e && e.parameter && e.parameter.page === 'summit') return serveSummitParty_(); // Summit Party board for the big screen (63_SummitParty.gs)
  if (e && e.parameter && e.parameter.page === 'summit-play') return serveSummitPlay_(); // Summit Party on a squad's Chromebook
  if (e && e.parameter && e.parameter.page === 'reveal') return serveReveal_(); // the Clash Bash reveal + award certificates (44_Reveal.gs) // the monthly family update (42_Family.gs)
  if (e && e.parameter && e.parameter.page === 'guides') return serveGuides_(); // one-page role guides from Settings (33_Guides.gs)
  if (e && e.parameter && e.parameter.page === 'frost') return serveFrostPage_(); // Freeze & Thaw slides + frost meter (28_Frost.gs)
  const t = HtmlService.createTemplateFromFile('Index');
  t.config = JSON.stringify(indexConfig_(e));
  // The first load rides inside the page, so it shows without a second trip to the server.
  let boot = 'null', pvSite = false;
  // Admin › Preview as a student › The site (?pv=TICKET): the page as it loads with that preview's switches.
  if (e && e.parameter && e.parameter.pv) { try { pvApplyTicket_(e.parameter.pv); pvSite = !!PV_OVERRIDES_; } catch (err) { pvSite = false; } }
  try { boot = (pvSite ? JSON.stringify(publicLoad_(false)) : cachedPublicLoad_()).replace(/</g, '\\u003c'); } catch (err) { console.warn('Boot data: ' + err.message); }
  t.boot = boot;
  return t.evaluate()
    .setTitle(getSetting_('SITE_TITLE') || 'Clash of Classes — Ephrata Middle School')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
    // clashofclasses.org shows this page inside a frame, so framing must be allowed.
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

// ── DATA ────────────────────────────────────────────────────────────
// The site data with the password taken out (anyone can open the site).
function publicLoad_(raw) {
  const res = loadAppData_('coc');
  if (res.value) {
    delete res.value.password;
    maybeCheckThaws_(); // thaws a freeze whose goals are met (14_Thaw.gs), at most every 5 minutes
    maybeGameTick_(); // map claims and engine unlocks (15_Game.gs), at most every 10 minutes
    res.value.studentLink = String(getSetting_('STUDENT_LINK') || '');
    res.value.summitOn = spOn_(); // the Summit Party tab (63_SummitParty.gs)
    res.value.siteUrl = String(getSetting_('SITE_URL') || 'https://clashofclasses.org');
    res.value.apps = programApps_(); // Trait Dough, Student of the Month, Mindset web apps
    mergeMindsetLinks_(res.value); // the Mindset Links tab fills any month the site has no link for (23_Drive.gs)
    res.value.freezes = activeFreezes_(); // read-only, from the Point Freezes tab
    try { res.value.schoolCalendar = schoolCalendar_(); } catch (e) { /* the page falls back to its built-in list */ }
    try { res.value.siteTraits = siteTraits_(); res.value.siteWheel = siteWheel_(); } catch (e) { /* the page keeps its built-in traits and wheel */ }
    try { res.value.tv = tvSettings_(); } catch (e) { /* the TV keeps its defaults */ } // 36_TV.gs
    try { res.value.season = seasonInfo_(); res.value.spotlight = spotlightPublic_(4); } catch (e) { /* none */ } // 37, 41
    try { res.value.extras = homeExtras_(); } catch (e) { /* none */ } // 50: weather, expeditions, colors day, hall
    if (!raw && Array.isArray(res.value.events)) res.value.events = res.value.events.map(publicEvent_);
  }
  return res;
}

// The program web apps the site shows inside its pages (Settings; links from the EMS Hub).
function programApps_() {
  const u = function (k) { const v = String(getSetting_(k) || '').trim(); return /^https:\/\//i.test(v) ? v : ''; };
  return { embed: String(getSetting_('EMBED_APPS') || 'ON').toUpperCase() !== 'OFF', traitdough: u('TRAIT_DOUGH_APP'), sotm: u('SOTM_APP'), mindset: u('MINDSET_APP') };
}

// The site is public. Points rows other tools write can hold a student's name (Trait Dough,
// Mindset, Trail Journal). Behavior-related types (PRIVATE_EVENT_TYPES) show only their label,
// with no name or note. Other rows named "Something: First Last" show "First L." when
// TV_SHOW_NAMES is ON, otherwise just "Something". Staff signed in as admin get the full rows.
function publicEvent_(e) {
  const out = Object.assign({}, e);
  const priv = String(getSetting_('PRIVATE_EVENT_TYPES') || 'trail_journal, trailback_panel, camp_mountaineer')
    .split(',').map(function (s) { return s.trim(); }).filter(String);
  if (priv.indexOf(String(e.type)) > -1) {
    const labels = parsePairsSetting_('EVENT_LABELS');
    out.name = (labels[e.type] || String(e.type).replace(/_/g, ' ')).replace(/^[^\w]+\s*/, '');
    out.note = '';
    return out;
  }
  const m = String(e.name || '').match(/^(.*?(?:turn-in|winner|Summit|Growth))\s*[:—-]\s*(.+)$/i);
  if (m) {
    const parts = m[2].trim().split(/\s+/);
    const short = parts.length > 1 ? parts[0] + ' ' + parts[parts.length - 1].charAt(0) + '.' : parts[0];
    out.name = String(getSetting_('TV_SHOW_NAMES')).toUpperCase() === 'ON' ? m[1] + ': ' + short : m[1];
  }
  return out;
}

/** The site's data. With a valid admin session the rows come back unfiltered. */
function clashLoad(token) {
  let admin = false;
  try { if (token) { requireAdmin_(token); admin = true; } } catch (e) { admin = false; }
  return admin ? JSON.stringify(publicLoad_(true)) : cachedPublicLoad_();
}

// ── SPEED: cache the public data until the Sheet changes ────────────
// Everyone who opens the site gets the same public data, so it's built once and kept in the
// script cache, keyed by when the Sheet last changed (the same stamp the page polls). New points
// change the stamp, so nobody sees old numbers. Big values are split across cache keys.
const CACHE_CHUNK_ = 90000;

// ── FASTER LOADS (Settings › FAST_LOAD) ──
// 1. Inside one page load (readsOnce_), each tab is read from the Sheet once and reused: My Climb used
//    to read Student Board 6 times, Poll Votes 6, events 4. A write in that window calls rowsMemoClear_().
// 2. Cached pages last 15 minutes, not 5. The keys carry the Sheet's last-changed stamp, so new points
//    still show at once; the 5-minute background tick now always re-warms them before they run out.
// 3. My Climb fetches the Safety Summit badge pictures (146 KB) only for students who see that card, once
//    per device (67_SafetySummit.gs clashSafetyArt). OFF = the old way on all three.
function fastLoadOn_() { return settingOn_('FAST_LOAD', 'ON'); }
let ROWS_MEMO_ = null;
function readsOnce_(fn) {
  if (ROWS_MEMO_ || !fastLoadOn_()) return fn();
  ROWS_MEMO_ = {};
  try { return fn(); } finally { ROWS_MEMO_ = null; }
}
function rowsMemoClear_(tab) { // after a write: that tab (or every tab) is read fresh again
  if (!ROWS_MEMO_) return;
  if (!tab) { ROWS_MEMO_ = {}; return; }
  delete ROWS_MEMO_['rows:' + tab]; delete ROWS_MEMO_['#stamp'];
}
function cacheSeconds_() { return fastLoadOn_() ? 900 : 300; }
function cachePutBig_(key, text, seconds) {
  const cache = CacheService.getScriptCache(), parts = {}, n = Math.ceil(text.length / CACHE_CHUNK_) || 1;
  for (let i = 0; i < n; i++) parts[key + ':' + i] = text.slice(i * CACHE_CHUNK_, (i + 1) * CACHE_CHUNK_);
  parts[key] = String(n);
  try { cache.putAll(parts, seconds); } catch (e) { console.warn('Cache put: ' + e.message); }
}
function cacheGetBig_(key) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get(key));
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  const got = cache.getAll(keys);
  if (keys.some(function (k) { return got[k] == null; })) return null;
  return keys.map(function (k) { return got[k]; }).join('');
}
function dataStamp_() {
  if (ROWS_MEMO_ && ROWS_MEMO_['#stamp']) return ROWS_MEMO_['#stamp']; // once per page load (FAST_LOAD)
  let s;
  try { s = getAppDataMeta_('coc').updated_at; } catch (e) { s = String(Math.floor(Date.now() / 60000)); }
  if (ROWS_MEMO_) ROWS_MEMO_['#stamp'] = s;
  return s;
}

function cachedPublicLoad_(fresh) {
  const key = 'pub-load-' + dataStamp_();
  if (!fresh) { const hit = cacheGetBig_(key); if (hit) return hit; }
  const text = JSON.stringify(publicLoad_(false));
  cachePutBig_(key, text, cacheSeconds_());
  return text;
}

// Every 5 minutes (installed by Run setup): map claims, thaw checks, and a warm cache, so no
// visitor waits for them.
function backgroundTick() {
  noteRun_('backgroundTick'); // 22_Week.gs: for Admin › System
  try { maybeCheckThaws_(); } catch (e) { noteError_('thaw check', e); }
  try { maybeGameTick_(); } catch (e) { noteError_('map claims', e); }
  try { flushUsage_(); snapshotStages_(); } catch (e) { noteError_('usage + creature snapshot', e); }
  try { flushAdminActions_(); } catch (e) { noteError_('admin actions log', e); } // 60_StaffAccess.gs
  try { maybeBackup_(); } catch (e) { noteError_('nightly backup', e); } // 61_Hardening.gs: after 2 a.m.
  try { maybeImportHomerooms_(); } catch (e) { noteError_('homeroom forms', e); } // 25_Homerooms.gs, every 30 minutes
  try { maybeFollowUpStats_(); } catch (e) { noteError_('Follow-Up LRR count', e); } // 27_FollowUpStats.gs, once a day
  try { maybeFrostCheck_(); } catch (e) { noteError_('frost check', e); } // 28_Frost.gs: monthly check + approvals
  try { maybeSyncYouSaid_(); } catch (e) { noteError_('you said we did', e); } // 30_YouSaid.gs, once a day
  try { maybeStateOfSquads_(); } catch (e) { noteError_('state of the squads', e); } // 31_StateOfSquads.gs, monthly email
  try { maybePayAvalanches_(); } catch (e) { noteError_('avalanche', e); } // 38_Avalanche.gs, hourly
  try { maybeSuggestSpotlights_(); } catch (e) { noteError_('spotlight', e); } // 41_Morning.gs, Mondays
  try { maybeDoughNudge_(); } catch (e) { noteError_('dough nudge', e); } // 39_VirtualDough.gs, Fridays
  try { maybePayFamilyPoints_(); } catch (e) { noteError_('family points', e); } // 47_Families.gs, daily
  try { maybePayArcade_(); } catch (e) { noteError_('arcade', e); } // 48_Arcade.gs, daily
  try { maybeDailyExtras_(); } catch (e) { noteError_('daily extras', e); } // 50: weather, expeditions, colors day, Family Pick
  try { maybePayCairns_(); } catch (e) { noteError_('cairn points', e); } // 58_Cairns.gs, hourly
  try { maybeMonthPoints_(); } catch (e) { noteError_('month points', e); } // 68_MonthPoints.gs: finished months wait for an OK, every 10 minutes
  try { maybeQueuePolls_(); } catch (e) { noteError_('pulse points', e); } // 06_Polls.gs, hourly: closed polls wait for a yes
  try { maybeWeeklyMapTurn_(); } catch (e) { noteError_('weekly map', e); } // 59_MapWeek.gs: Mondays from 7:00 if the trigger missed it
  try { maybeTraitSlides_(); } catch (e) { noteError_('trait slides', e); } // 72_TraitBoard.gs: the Vivi deck, every TRAIT_SLIDES_MINUTES
  try { maybeSummitCupHall_(); } catch (e) { noteError_('summit cup', e); }
  try { maybeStudentCreatures_(); } catch (e) { noteError_('student creatures', e); } // 66_Comeback.gs: daily, for Camp's kiosk // 63_SummitParty.gs: last month's winner on the Hall of Fame
  try { cachedPublicLoad_(true); cachedGame_(true); } catch (e) { noteError_('warm cache', e); }
}

function installBackgroundTick_() {
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'backgroundTick') ScriptApp.deleteTrigger(t); });
    ScriptApp.newTrigger('backgroundTick').timeBased().everyMinutes(5).create();
  } catch (e) { console.warn('Background trigger: ' + e.message); }
}

function clashMeta() { return JSON.stringify(getAppDataMeta_('coc')); }

/**
 * Admin save. sync = { seen: ['id|name', …] the page had loaded, metrics: the numbers it
 * loaded }. Events the page never saw are kept; events it saw and dropped were deleted on
 * purpose. The metrics tab is only rewritten when the page changed the numbers.
 */
function clashSave(token, valueJson, syncJson) {
  const who = requireAdmin_(token, { noLog: true }); // logged below, with what changed
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let summary = null, swing = 0;
  try {
    checkSaveSize_(valueJson); // 61_Hardening.gs: limits checked here, never only in the page
    const value = JSON.parse(valueJson);
    const sync = syncJson ? JSON.parse(syncJson) : {};
    delete value.password;
    delete value.freezes; // lives on the Point Freezes tab, not in the saved blob
    delete value.schoolCalendar; // lives on the School Calendar tab
    delete value.studentLink; // lives on Settings
    delete value.siteTraits; delete value.siteWheel; delete value.tv; delete value.season; delete value.spotlight; // live on Sheet tabs / Settings
    const key = function (e) { return e.id + '|' + e.name; };
    const seen = {};
    (sync.seen || []).forEach(function (k) { seen[k] = true; });
    const events = Array.isArray(value.events) ? value.events : [];
    // A page that loaded before signing in holds the public (shortened) names: put the real
    // name and note back on any row the admin didn't change, so a save never rewrites them.
    const stored = readEventsTab_();
    swing = checkSave_(value, stored); // whole-number points, MAX_EVENT_POINTS on new or changed rows
    const storedById = {};
    stored.forEach(function (s) { storedById[s.id] = s; });
    events.forEach(function (e) {
      const s = storedById[e.id];
      if (!s) return;
      const p = publicEvent_(s);
      if (e.name === p.name && e.name !== s.name) e.name = s.name;
      if (e.note === p.note && e.note !== s.note) e.note = s.note;
    });
    const mine = {};
    events.forEach(function (e) { mine[key(e)] = true; });
    const wasSeen = function (s) { return seen[key(s)] || seen[s.id + '|' + publicEvent_(s).name]; };
    const added = stored.filter(function (e) { return !wasSeen(e) && !mine[key(e)]; });
    // A row another project added can share an id with one the page just made: renumber it.
    const ids = {};
    let maxId = 100;
    events.forEach(function (e) { ids[e.id] = true; maxId = Math.max(maxId, Number(e.id) || 0); });
    added.forEach(function (e) { maxId = Math.max(maxId, Number(e.id) || 0); });
    added.forEach(function (e) {
      if (ids[e.id]) e.id = ++maxId;
      ids[e.id] = true;
    });
    value.events = events.concat(added);
    applyFreezes_(null, value.events, []); // an admin-added event during a freeze counts 0 too
    if (value.nextId !== undefined && Number(value.nextId) <= maxId) value.nextId = maxId + 1;
    keepAwardedMonths_(value); // 68_MonthPoints.gs: months awarded since this page loaded stay; no month twice
    const unchanged = !!sync.metrics && sameMetrics_(sync.metrics, value.metrics);
    const res = saveAppData_('coc', value, { skipMetricsTab: unchanged });
    summary = saveSummary_(stored, value.events, added);
    swing += removedSwing_(stored, events, wasSeen);
    return JSON.stringify({ saved: true, keptFromOthers: added.length, updated_at: res.updated_at });
  } finally {
    lock.releaseLock();
    if (summary !== null) { logAdminAction_(who, ACTION_LABELS_.clashSave, summary); bigChangeAlert_(who, swing, summary); } // after the lock: these take it too
  }
}

function sameMetrics_(a, b) {
  if (!a || !b) return false;
  return ['attendance', 'referral', 'grades'].every(function (k) {
    return ['BLACK', 'GOLD', 'GREY', 'PURPLE'].every(function (s) {
      return (Number(a[k] && a[k][s]) || 0) === (Number(b[k] && b[k][s]) || 0);
    });
  });
}

/** A student's poll vote: no sign-in, changes only the poll's vote counts. */
function clashVote(question, optIndex, prevIndex) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const res = loadAppData_('coc');
    const v = res.value || {};
    const poll = v.poll || {};
    const options = poll.options || [];
    optIndex = Number(optIndex);
    if (!poll.active || poll.question !== question) throw new Error('This poll is closed.');
    if (!(optIndex >= 0 && optIndex < options.length)) throw new Error('Unknown choice.');
    poll.votes = poll.votes || {};
    prevIndex = Number(prevIndex);
    if (prevIndex >= 0 && prevIndex !== optIndex) poll.votes[prevIndex] = Math.max(0, (Number(poll.votes[prevIndex]) || 1) - 1);
    if (prevIndex !== optIndex) poll.votes[optIndex] = (Number(poll.votes[optIndex]) || 0) + 1;
    v.poll = poll;
    saveAppData_('coc', v, { skipMetricsTab: true, skipEventsTab: true });
    return JSON.stringify(poll.votes);
  } finally {
    lock.releaseLock();
  }
}

/** Community Culture Stats: counts only from the Trail Journal Data Sheet, no names or text. */
function clashTrailJournalStats() {
  const id = String(getSetting_('TJ_SHEET_ID') || '').trim();
  const out = { reflections: [], panels: [] };
  if (!id) return JSON.stringify(out);
  const book = SpreadsheetApp.openById(id);
  const pick = function (tab, cols) {
    const sh = book.getSheetByName(tab);
    if (!sh || sh.getLastRow() < 2) return [];
    const data = sh.getDataRange().getValues();
    const h = data[0].map(function (x) { return String(x).trim(); });
    const idx = cols.map(function (c) { return h.indexOf(c); });
    return data.slice(1).map(function (r) {
      const o = {};
      cols.forEach(function (c, i) {
        let val = idx[i] > -1 ? r[idx[i]] : '';
        if (Object.prototype.toString.call(val) === '[object Date]') val = val.toISOString();
        o[c] = val;
      });
      return o;
    });
  };
  out.reflections = pick('reflections', ['insight_level', 'created_at']);
  out.panels = pick('panel_sessions', ['clash_squad', 'status']);
  return JSON.stringify(out);
}

// ── ADMIN SIGN-IN ───────────────────────────────────────────────────
function clashLogin(pw) {
  if (!String(pw || '')) return clashStaffSignIn(); // the Google button sends no password (60_StaffAccess.gs)
  if (!passwordSignInOn_()) throw new Error('The shared password is turned off. Use "Sign in with my school account".');
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('clash-login-fails')) || 0;
  if (fails >= 10) throw new Error('Too many tries. Wait 10 minutes.'); // the alert went out at 10 (61_Hardening.gs)
  if (!checkPassword_(String(pw || ''))) {
    cache.put('clash-login-fails', String(fails + 1), 600);
    logAdminAction_({ name: '', email: activeEmail_(), role: '', via: 'password' }, 'Refused sign-in', 'Wrong shared password');
    if (fails + 1 === 5 || fails + 1 === 10) securityAlert_('pw-fails-' + (fails + 1), (fails + 1) + ' wrong shared passwords in 10 minutes', [
      'Someone has typed the wrong shared admin password ' + (fails + 1) + ' times in the last 10 minutes' + (fails + 1 >= 10 ? '. Password sign-in is locked for 10 minutes.' : '.'),
      'If that wasn\'t one of your admins: set PASSWORD_SIGN_IN = OFF in Settings so only school-account sign-in works.']);
    throw new Error('Incorrect password.');
  }
  const who = { name: 'Shared admin password', email: activeEmail_(), role: 'Admin', via: 'password' };
  const token = newAdminSession_(who);
  logAdminAction_(who, 'Signed in', '');
  return JSON.stringify({ token: token, name: who.name, role: who.role, via: 'password' });
}

/**
 * The signed-in admin behind a token (or an error). Every call that changes something is written
 * to the Admin Actions tab with who made it; READ_ONLY_ADMIN_CALLS_ are not. opts.noLog: the
 * caller logs its own, more detailed row.
 */
function requireAdmin_(token, opts) {
  const who = adminSession_(token);
  if (!who) throw new Error('Please sign in as admin again.');
  if (!(opts && opts.noLog)) {
    const fn = adminCaller_();
    if (READ_ONLY_ADMIN_CALLS_.indexOf(fn) === -1) logAdminAction_(who, ACTION_LABELS_[fn] || fn || 'Admin action', '');
  }
  return who;
}

function clashSetPassword(token, pw) {
  requireAdmin_(token);
  if (String(pw || '').length < 10) throw new Error('Use at least 10 characters.');
  setPassword_(String(pw));
  return JSON.stringify({ ok: true });
}

function checkPassword_(pw) {
  const props = PropertiesService.getScriptProperties();
  const hash = props.getProperty('ADMIN_PW_HASH');
  if (hash) return hashPw_(pw, props.getProperty('ADMIN_PW_SALT')) === hash;
  // Not set yet: the password the site used before (in the site data, or the built-in one).
  // The first correct sign-in saves it scrambled, and the site data copy is then dropped.
  // (The old built-in password is no longer accepted: it was in the public repo.)
  let legacy = '';
  try { legacy = (loadAppData_('coc').value || {}).password || ''; } catch (e) { /* no data yet */ }
  const ok = pw && legacy && pw === legacy;
  if (ok) setPassword_(legacy || pw);
  return !!ok;
}

function setPassword_(pw) {
  const salt = Utilities.getUuid();
  const props = PropertiesService.getScriptProperties();
  props.setProperty('ADMIN_PW_SALT', salt);
  props.setProperty('ADMIN_PW_HASH', hashPw_(pw, salt));
}

function hashPw_(pw, salt) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// ── SHEET MENU ──────────────────────────────────────────────────────
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Clash of Classes')
    .addItem('Run setup (tabs + Settings)', 'setupSpreadsheet')
    .addItem('Set admin password…', 'menuSetPassword_')
    .addItem('Back up this Sheet now', 'menuBackupNow_')
    .addItem('Check Month Points now', 'menuMonthPointsNow_')
    .addItem('Open the site', 'menuOpenSite_')
    .addSubMenu(emsAiMenu_(SpreadsheetApp.getUi()))
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Trait Arcade')
      .addItem('Make a class code (class vs class)…', 'menuTraitMakeClass_')
      .addItem('Make / refresh the Vivi slides', 'menuTraitSlides_')
      .addItem('Copy the Trait Arcade cards to the sheet', 'menuTraitCardsToSheet_'))
    .addItem('Reset Summit Party (stop stuck games, no points)', 'resetSummitParty')
    .addSeparator()
    .addItem('Turn on challenge bonuses', 'menuTurnOnChallenges_')
    .addItem('Turn off challenge bonuses', 'menuTurnOffChallenges_')
    .addSeparator()
    .addItem('Today\'s poll announcement', 'menuPollAnnouncement_')
    .addItem('Turn on daily poll points', 'menuTurnOnPolls_')
    .addItem('Turn off daily poll points', 'menuTurnOffPolls_')
    .addItem('Schedule poll ideas (next 5 school days)', 'menuSchedulePollIdeas_')
    .addItem('Update Poll Insights (answers by squad and grade)', 'menuPollInsights_')
    .addItem('Open the live Poll Board (projector)', 'menuOpenPollBoard_')
    .addItem('Add the next Pulse question (from Poll Ideas)', 'menuNextPulse_')
    .addSeparator()
    .addItem('Turn on Squad Duel bonuses', 'menuTurnOnDuels_')
    .addItem('Turn off Squad Duel bonuses', 'menuTurnOffDuels_')
    .addSeparator()
    .addItem('Send shirt sale points', 'menuSendShirtPoints_')
    .addItem('Send Squad Night attendance points', 'menuSendSquadNightPoints_')
    .addSeparator()
    .addItem('Check thaw goals now', 'menuCheckThaws_')
    .addItem('Fresh start: end every freeze on a date…', 'menuFreshStart_')
    .addItem('Freeze & thaw student release (read aloud)', 'menuFreezeRelease_')
    .addSeparator()
    .addItem('Import student roster', 'menuImportRoster_')
    .addItem('Load Squad Generals from the Squad Leadership doc', 'menuImportGenerals_')
    .addItem('Import homeroom form responses', 'menuImportHomerooms_')
    .addItem('Turn on game awards', 'menuTurnOnGame_')
    .addItem('Turn off game awards', 'menuTurnOffGame_')
    .addItem('Use the building map (replaces Map Zones)', 'menuBuildingMap_')
    .addItem('Use the monthly zone rules (keeps the map)', 'menuMonthlyRules_')
    .addItem('Count LRRs + LDs for the Cafeteria now (from Follow-Up sheets)', 'menuFollowUpStats_')
    .addItem('Turn the map now (judges last week)', 'menuWeeklyMapTurn_')
    .addItem('Pay approved Cairn shout-outs now', 'menuPayCairns_')
    .addSeparator()
    .addItem('Run the frost check now (last month)', 'menuFrostCheck_')
    .addItem('Freeze & Thaw: read-aloud script', 'menuFrostAnnouncement_')
    .addItem('Freeze & Thaw: open the squad meeting slides', 'menuOpenFrostPage_')
    .addSeparator()
    .addItem('You said, we did: add new Pulse results', 'menuSyncYouSaid_')
    .addItem('Points balance check', 'menuPointsBalance_')
    .addItem('Privacy check (every public page)', 'menuPrivacyCheck_')
    .addItem('State of the Squads: preview last month', 'menuPreviewStateOfSquads_')
    .addItem('State of the Squads: send now', 'menuSendStateOfSquads_')
    .addItem('Open the role guides (one page each)', 'menuOpenGuides_')
    .addItem('Setup check', 'menuSelfCheck_')
    .addItem('Group and color the tabs', 'menuOrganizeTabs_')
    .addSeparator()
    .addItem('Clash Bash reveal show + award certificates', 'menuOpenReveal_')
    .addItem('Add this year to the Hall of Fame', 'menuHallCapture_')
    .addItem('Start Rivalry Week (1st vs 2nd, 3rd vs 4th)', 'menuStartRivalry_')
    .addItem('Friday wrap-up: preview', 'menuPreviewWrap_')
    .addItem('Friday wrap-up: send', 'menuSendWrap_')
    .addItem('New school year: preview (nothing changes)', 'menuRolloverPreview_')
    .addItem('New school year: archive and roll over…', 'menuRollover_')
    .addItem('Today\'s morning announcement', 'menuAnnouncement_')
    .addItem('Turn on the weekly digest email', 'menuTurnOnDigest_')
    .addItem('Turn off the weekly digest email', 'menuTurnOffDigest_')
    .addItem('Send me a preview of the weekly digest', 'menuPreviewDigest_')
    .addItem('Show or hide the Opponent', 'menuToggleMonster_')
    .addItem('Sync days off from the district calendar', 'menuSyncSchoolCalendar_')
    .addItem('Turn on daily calendar sync', 'menuTurnOnCalendarSync_')
    .addToUi();
}

function menuSetPassword_() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Set the Clash admin password', 'Type the new password (at least 4 characters). It is stored scrambled; nobody can read it back.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const pw = r.getResponseText();
  if (pw.length < 4) { ui.alert('Too short: use at least 4 characters.'); return; }
  setPassword_(pw);
  ui.alert('Admin password saved.');
}

// What the main page needs to know at load. seesYou: whether Google told this deployment who is
// looking. On clashofclasses.org the page sits in a frame on the public deployment, so it is false
// and "Sign in with my school account" opens staffAdminLink (the staff link + ?admin=true) in a new tab.
function indexConfig_(e) {
  const staff = String(getSetting_('STAFF_LINK') || getSetting_('STUDENT_LINK') || '').trim();
  let admin = staff.split('#')[0].replace(/([?&])page=me(&|$)/, '$1').replace(/[?&]$/, '');
  if (admin) admin += (admin.indexOf('?') > -1 ? '&' : '?') + 'admin=true';
  return { pollMs: Math.max(3, Number(getSetting_('POLL_SECONDS')) || 5) * 1000, passwordSignIn: passwordSignInOn_(),
    staffLink: staff, staffAdminLink: admin, seesYou: !!activeEmail_(), refresh: settingOn_('SITE_REFRESH', 'ON'), navIcons: settingOn_('NAV_ICONS', 'ON'), flipBoard: settingOn_('FLIP_BOARD', 'ON'), climbMap: settingOn_('NAV_CLIMB_MAP', 'ON'), extras: extrasFlags_(), openAdmin: !!(e && e.parameter && e.parameter.admin === 'true') };
}

function menuOpenSite_() {
  const url = getSetting_('SITE_URL') || ScriptApp.getService().getUrl();
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(
    '<p><a href="' + url + '" target="_blank">Open Clash of Classes</a></p>').setWidth(300).setHeight(80), 'Clash of Classes');
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_03_Web = 'e8fbb5b40c';

// One line for the Admin Actions log: which events a save added, removed or re-scored.
function saveSummary_(before, after, keptFromOthers) {
  try {
    const sq = ['BLACK', 'GOLD', 'GREY', 'PURPLE'];
    const pts = function (e) { return sq.map(function (k) { return Number(e[k] != null ? e[k] : (e.pts && e.pts[k])) || 0; }).join('/'); };
    const was = {}, now = {};
    (before || []).forEach(function (e) { was[e.id] = e; });
    (after || []).forEach(function (e) { now[e.id] = e; });
    const kept = {};
    (keptFromOthers || []).forEach(function (e) { kept[e.id] = true; });
    const added = [], removed = [], changed = [];
    Object.keys(now).forEach(function (id) {
      if (kept[id]) return;
      const e = now[id], o = was[id];
      if (!o) added.push(e.name + ' (' + pts(e) + ')');
      else if (pts(o) !== pts(e) || o.name !== e.name) changed.push(e.name + ' ' + pts(o) + ' → ' + pts(e));
    });
    Object.keys(was).forEach(function (id) { if (!now[id]) removed.push(was[id].name + ' (' + pts(was[id]) + ')'); });
    const parts = [];
    if (added.length) parts.push('Added: ' + added.slice(0, 5).join('; ') + (added.length > 5 ? ' +' + (added.length - 5) + ' more' : ''));
    if (changed.length) parts.push('Changed: ' + changed.slice(0, 5).join('; ') + (changed.length > 5 ? ' +' + (changed.length - 5) + ' more' : ''));
    if (removed.length) parts.push('Removed: ' + removed.slice(0, 5).join('; ') + (removed.length > 5 ? ' +' + (removed.length - 5) + ' more' : ''));
    return parts.length ? parts.join(' | ') + ' (points Black/Gold/Grey/Purple)' : 'No point changes (settings, wheel or page content)';
  } catch (e) { return ''; }
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_03_Web = 'eb4e1271e2';
