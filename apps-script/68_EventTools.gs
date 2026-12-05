/**
 * Clash of Classes -- Apps Script backend
 * File 68: event tools (Dec 2026). Every piece has its own ON/OFF row on Settings, checked here
 * (extrasFlags_), and everything it shows comes from a Sheet tab.
 *
 * COUNTDOWN tab: Show | Date | Event | Page | Note                       (HOME_COUNTDOWN)
 *   The countdown card on Home, the flip board's "Next up" line and My Climb. An Event Pages row
 *   with a Date (Mayhem, Kick Off, Champs) counts too, so a date typed there needs no second row.
 *   Page = the site page the card opens (kickoff, mayhem, champs ...; blank = no button).
 * FLIP BOARD LINES tab: Show | Message | From | Through                    (FLIP_FEED)
 *   Extra lines on the flip board (Home and TV). From / Through blank = always. The board also
 *   shows map captures from the last 7 days (Map Battles) and You Said We Did rows with Show ticked.
 * EVENT SCORES tab: Show | Page | Event | BLACK | GOLD | GREY | PURPLE | Post | Posted | Notes   (EVENT_SCORES)
 *   Each event's points, shown as a results table on its page. When the page's Winner is blank,
 *   the squad with the most points is shown as the winner. Tick Post to add the row to the events
 *   tab once, so the points count in the standings (Posted fills in). Leave Post unticked if the
 *   points are already on the events tab.
 * EVENT_DAY_MODE: on an event's day (its Date on Event Pages, or a Countdown row with a Page) the
 *   site opens on that page and Home shows a "Today" banner. EVENT_DAY_PAGE forces one page
 *   (blank = by date).
 * Admin › System › Event pages (ADMIN_EVENT_EDITOR) edits Event Pages, Event Rows and Event Scores
 * for one page at a time; it writes to those tabs, so the Sheet stays the place everything lives.
 * Map zone history (ZONE_HISTORY): tap an area on the Map tab to see every time it changed hands.
 */

const COUNTDOWN_HEADERS_ = ['Show', 'Date', 'Event', 'Page', 'Note'];
const FLIP_LINE_HEADERS_ = ['Show', 'Message', 'From', 'Through'];
const EVENT_SCORE_HEADERS_ = ['Show', 'Page', 'Event', 'BLACK', 'GOLD', 'GREY', 'PURPLE', 'Post', 'Posted', 'Notes'];
const EVENT_TITLES_ = { mayhem: 'Mountaineer Mayhem', kickoff: 'Kick-Off', champs: 'Championships' };
const EVENT_FIELD_NAMES_ = ['Subtitle', 'Date', 'Location', 'Format', 'Schedule Label', 'Intro', 'Winner', 'Winner Note', 'Winner Label',
  'Planning Doc', 'Planning Doc Label', 'Audience Expectations', 'Participant Expectations', 'Squad Night', 'Squad Night Entry'];
const EVENT_SECTIONS_ = ['Schedule', 'Events', 'Week', 'Night', 'Links'];
const MONTHS_ = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function ensureEventToolTabs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [['Countdown', COUNTDOWN_HEADERS_], ['Flip Board Lines', FLIP_LINE_HEADERS_], ['Event Scores', EVENT_SCORE_HEADERS_]].forEach(function (t) {
    if (ss.getSheetByName(t[0])) return;
    const sh = ss.insertSheet(t[0]);
    sh.getRange(1, 1, 1, t[1].length).setValues([t[1]]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
}

/** Which of the Dec 2026 pieces are on (Settings, ON/OFF). Sent with the page (indexConfig_). */
function extrasFlags_() {
  return {
    strip: settingOn_('FLIP_SHOW_STRIP', 'ON'), countdown: settingOn_('HOME_COUNTDOWN', 'ON'), mindsetNow: settingOn_('MINDSET_THIS_MONTH', 'ON'),
    feed: settingOn_('FLIP_FEED', 'ON'), projector: settingOn_('PROJECTOR_VIEW', 'ON'), scores: settingOn_('EVENT_SCORES', 'ON'),
    editor: settingOn_('ADMIN_EVENT_EDITOR', 'ON'), climbStats: settingOn_('CLIMB_SQUAD_STATS', 'ON'), zoneHistory: settingOn_('ZONE_HISTORY', 'ON'),
    eventDay: settingOn_('EVENT_DAY_MODE', 'ON'),
  };
}

/** "Friday, September 25, 2026", "Sept 25 2026", "2026-09-25" or a Sheet date -> "2026-09-25" ('' if none). */
function eventYmd_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return asYmd_(v);
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.replace(/^[A-Za-z]+day,?\s+/i, '').match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (!m) return '';
  const word = m[1].toLowerCase();
  const mi = MONTHS_.findIndex(function (x) { return word.length >= 3 && x.indexOf(word) === 0; });
  if (mi < 0) return '';
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return m[3] + '-' + p(mi + 1) + '-' + p(Number(m[2]));
}

function pageId_(v) { const s = String(v || '').trim().toLowerCase(); return /^[a-z0-9-]{1,30}$/.test(s) ? s : ''; }

function eventTitle_(page) { return EVENT_TITLES_[page] || (page.charAt(0).toUpperCase() + page.slice(1)); }

/** Everything on the countdown: [{ date, label, page }] from today on, soonest first. */
function countdownList_() {
  const today = todayYmd_(), out = [], seen = {};
  const add = function (date, label, page) {
    const k = date + '|' + label.toLowerCase();
    if (!date || !label || date < today || seen[k]) return;
    seen[k] = true; out.push({ date: date, label: label, page: page });
  };
  sheetRows_('Countdown').filter(function (r) { return ticked_(r['Show']); }).forEach(function (r) {
    add(eventYmd_(r['Date']), String(r['Event'] || '').trim().slice(0, 60), pageId_(r['Page']));
  });
  sheetRows_('Event Pages').forEach(function (r) {
    const p = pageId_(r['Page']);
    if (p && String(r['Field'] || '').trim() === 'Date') add(eventYmd_(r['Value']), eventTitle_(p), p);
  });
  return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).slice(0, 12);
}

/** Today's event page, if today is an event day (or EVENT_DAY_PAGE names one). */
function eventDay_() {
  const forced = pageId_(getSetting_('EVENT_DAY_PAGE'));
  if (forced) return { page: forced, label: eventTitle_(forced) };
  const today = todayYmd_();
  const hit = countdownList_().filter(function (c) { return c.date === today && c.page; })[0];
  return hit ? { page: hit.page, label: hit.label } : null;
}

/** Lines for the flip board: the Flip Board Lines tab, map captures this week, You Said We Did. */
function flipFeed_() {
  const today = todayYmd_(), out = [];
  sheetRows_('Flip Board Lines').filter(function (r) { return ticked_(r['Show']) && String(r['Message'] || '').trim(); }).forEach(function (r) {
    const from = eventYmd_(r['From']), to = eventYmd_(r['Through']);
    if ((from && from > today) || (to && to < today)) return;
    out.push(String(r['Message']).trim().slice(0, 140));
  });
  const since = ymdShift_(today, -7);
  sheetRows_('Map Battles').filter(function (b) { return String(b['Date'] || '').slice(0, 10) >= since && b['Zone'] && b['Taken By']; })
    .slice(-4).reverse().forEach(function (b) { out.push(squadOf_(b['Taken By']) + ' squad took ' + String(b['Zone']).trim().slice(0, 40)); });
  sheetRows_('You Said We Did').filter(function (r) { return ticked_(r['Show']) && String(r['What We Did'] || '').trim(); })
    .slice(-3).reverse().forEach(function (r) {
      const said = String(r['What You Said'] || '').trim();
      if (said) out.push('Pulse: ' + said.slice(0, 100));
      out.push('We did: ' + String(r['What We Did']).trim().slice(0, 100));
    });
  return out.slice(0, 14);
}

function eventScoreRows_() {
  return sheetRows_('Event Scores').map(function (r) {
    const pts = {};
    SQUAD_KEYS_.forEach(function (s) { pts[s] = Math.max(0, Math.round(Number(r[s]) || 0)); });
    return { row: r._row, show: ticked_(r['Show']), page: pageId_(r['Page']), event: String(r['Event'] || '').trim(), pts: pts,
      post: ticked_(r['Post']), posted: String(r['Posted'] || '').trim(), notes: String(r['Notes'] || '').trim() };
  }).filter(function (r) { return r.page && r.event; });
}

/** { kickoff: [{ event, pts }] } for rows with Show ticked. */
function eventScores_() {
  const out = {};
  eventScoreRows_().filter(function (r) { return r.show; }).forEach(function (r) { (out[r.page] = out[r.page] || []).push({ event: r.event, pts: r.pts }); });
  return out;
}

/** Posts every Event Scores row with Post ticked to the events tab, once. Daily and after an Admin save. */
function postEventScores_() {
  if (!settingOn_('EVENT_SCORES', 'ON')) return 0;
  const sh = getSheetSafe_('Event Scores');
  if (!sh) return 0;
  const col = EVENT_SCORE_HEADERS_.indexOf('Posted') + 1;
  let n = 0;
  eventScoreRows_().forEach(function (r) {
    if (!r.post || r.posted) return;
    const total = SQUAD_KEYS_.reduce(function (t, s) { return t + r.pts[s]; }, 0);
    if (!total) return;
    getSheet_('events').appendRow(['', eventTitle_(r.page) + ': ' + r.event, 'event', todayYmd_(), 'Event Scores tab', '', r.pts.BLACK, r.pts.GOLD, r.pts.GREY, r.pts.PURPLE]);
    sh.getRange(r.row, col).setValue(todayYmd_());
    n++;
  });
  return n;
}

/** Public, no names: the countdown, flip board lines, event scores and today's event page. */
function clashExtras() {
  const f = extrasFlags_();
  return JSON.stringify({
    countdown: f.countdown || f.eventDay || f.climbStats ? countdownList_() : [],
    feed: f.feed ? flipFeed_() : [],
    scores: f.scores ? eventScores_() : {},
    eventDay: f.eventDay ? eventDay_() : null,
  });
}

/** Public: every time one map area changed hands, newest first (squads only, no names). */
function clashZoneHistory(zone) {
  if (!settingOn_('ZONE_HISTORY', 'ON')) return JSON.stringify({ off: true, list: [] });
  const z = String(zone || '').trim().toLowerCase();
  if (!z) return JSON.stringify({ list: [] });
  const list = sheetRows_('Map Battles').filter(function (b) { return String(b['Zone'] || '').trim().toLowerCase() === z; }).reverse().slice(0, 30)
    .map(function (b) { return { date: String(b['Date'] || '').slice(0, 10), to: squadOf_(b['Taken By']), from: squadOf_(b['From']), rule: String(b['Rule'] || '') }; });
  return JSON.stringify({ list: list });
}

// ── Admin › System › Event pages ──
function eventEditorOn_() { if (!settingOn_('ADMIN_EVENT_EDITOR', 'ON')) throw new Error('The event page editor is OFF (Settings › ADMIN_EVENT_EDITOR).'); }

/** One page's fields, rows and scores, as the editor shows them. */
function clashEventEdit(token, page) {
  requireAdmin_(token, { noLog: true });
  eventEditorOn_();
  ensureEventPageTabs_(); ensureEventToolTabs_();
  const p = pageId_(page) || 'kickoff';
  const fields = sheetRows_('Event Pages').filter(function (r) { return pageId_(r['Page']) === p && String(r['Field'] || '').trim(); })
    .map(function (r) { return { field: String(r['Field']).trim(), value: String(r['Value'] == null ? '' : r['Value']), note: String(r['Notes'] || '') }; });
  const rows = sheetRows_('Event Rows').filter(function (r) { return pageId_(r['Page']) === p; }).map(function (r) {
    return { show: ticked_(r['Show']), section: String(r['Section'] || '').trim(), order: r['Order'] === '' ? '' : Number(r['Order']) || 0,
      heading: String(r['Heading'] || ''), details: String(r['Details'] || ''), points: String(r['Points / Who'] || ''), link: String(r['Link'] || '') };
  });
  const scores = eventScoreRows_().filter(function (r) { return r.page === p; })
    .map(function (r) { return { show: r.show, event: r.event, pts: r.pts, post: r.post, posted: r.posted, notes: r.notes }; });
  const pages = {};
  EVENT_PAGES_.forEach(function (x) { pages[x] = eventTitle_(x); });
  return JSON.stringify({ page: p, pages: pages, fieldNames: EVENT_FIELD_NAMES_, sections: EVENT_SECTIONS_, fields: fields, rows: rows, scores: scores });
}

/** Writes one page's rows on a tab: the other pages' rows stay as they were, in order. */
function replacePageRows_(name, page, objs) {
  const sh = getSheet_(name);
  const values = sh.getDataRange().getValues(), h = values[0].map(function (x) { return String(x).trim(); });
  const pi = h.indexOf('Page');
  const keep = values.slice(1).filter(function (r) { return String(r.join('')).trim() && pageId_(r[pi]) !== page; });
  const add = objs.map(function (o) { return h.map(function (k) { return k === 'Page' ? page : (o[k] == null ? '' : o[k]); }); });
  const all = keep.concat(add), had = values.length - 1;
  if (had > 0) sh.getRange(2, 1, had, h.length).clearContent();
  if (all.length) sh.getRange(2, 1, all.length, h.length).setValues(all);
}

function clashEventSave(token, page, json) {
  requireAdmin_(token);
  eventEditorOn_();
  ensureEventPageTabs_(); ensureEventToolTabs_();
  const p = pageId_(page);
  if (!p) throw new Error('Pick a page.');
  const d = JSON.parse(json || '{}'), cut = function (v, n) { return String(v == null ? '' : v).slice(0, n || 2000); };
  const fields = (d.fields || []).filter(function (f) { return String(f.field || '').trim(); }).slice(0, 60)
    .map(function (f) { return { 'Field': cut(f.field, 60).trim(), 'Value': cut(f.value), 'Notes': cut(f.note, 300) }; });
  const rows = (d.rows || []).filter(function (r) { return String(r.heading || '').trim() || String(r.details || '').trim(); }).slice(0, 200).map(function (r) {
    const sec = EVENT_SECTIONS_.filter(function (s) { return s.toLowerCase() === String(r.section || '').trim().toLowerCase(); })[0] || 'Events';
    return { 'Show': !!r.show, 'Section': sec, 'Order': r.order === '' || r.order == null ? '' : Number(r.order) || 0, 'Heading': cut(r.heading, 200),
      'Details': cut(r.details), 'Points / Who': cut(r.points, 300), 'Link': safeLink_(r.link) };
  });
  const scores = (d.scores || []).filter(function (s) { return String(s.event || '').trim(); }).slice(0, 60).map(function (s) {
    const o = { 'Show': !!s.show, 'Event': cut(s.event, 120).trim(), 'Post': !!s.post, 'Posted': cut(s.posted, 20), 'Notes': cut(s.notes, 300) };
    SQUAD_KEYS_.forEach(function (k) {
      const v = Math.round(Number(s.pts && s.pts[k]) || 0);
      if (v < 0 || v > 1000) throw new Error('Points are 0 to 1000.');
      o[k] = v;
    });
    return o;
  });
  replacePageRows_('Event Pages', p, fields);
  replacePageRows_('Event Rows', p, rows);
  replacePageRows_('Event Scores', p, scores);
  postEventScores_();
  return clashEventEdit(token, p);
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_68_EventTools = '';

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_68_EventTools = '30ca95d6b9';
