// Offline checks for the Clash of Classes Apps Script backend: fake Google services, real .gs code.
//   node tests/clash.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const dir = path.join(__dirname, '..', 'apps-script');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }

function makeSheet(name, rows) {
  const sheet = {
    rows: rows.map(r => r.slice()),
    getName: () => name,
    getLastRow() { return this.rows.length; },
    getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); },
    getDataRange() { const s = this; return { getValues: () => s.rows.map(r => r.slice()) }; },
    getRange(r, c, nr, nc) {
      const s = this; nr = nr || 1; nc = nc || 1;
      let proxy;
      const api = {
        getValues: () => { const out = []; for (let i = 0; i < nr; i++) { const row = s.rows[r - 1 + i] || []; out.push(Array.from({ length: nc }, (_, j) => row[c - 1 + j] == null ? '' : row[c - 1 + j])); } return out; },
        setValues(vals) { vals.forEach((row, i) => { s.rows[r - 1 + i] = s.rows[r - 1 + i] || []; row.forEach((v, j) => { s.rows[r - 1 + i][c - 1 + j] = v; }); }); return proxy; },
        setValue(v) { return api.setValues([[v]]); },
        clearContent() { for (let i = 0; i < nr; i++) { const row = s.rows[r - 1 + i]; if (row) for (let j = 0; j < nc; j++) row[c - 1 + j] = ''; } return proxy; },
      };
      proxy = new Proxy(api, { get: (t, p) => p in t ? t[p] : () => proxy });
      return proxy;
    },
    appendRow(row) { this.rows.push(row.slice()); },
    deleteRow(n) { this.rows.splice(n - 1, 1); },
    deleteRows(n, k) { this.rows.splice(n - 1, k); },
    setFrozenRows() {}, setColumnWidth() {}, clear() { this.rows = []; },
  };
  return sheet;
}

function world(opts) {
  opts = opts || {};
  const blob = Object.assign({ password: 'oldpw', poll: { active: true, question: 'Best squad?', options: ['A', 'B'], votes: { 0: 2 } }, metrics: { month: 'Oct' }, nextId: 103 }, opts.blob || {});
  const json = JSON.stringify(blob);
  const sheets = [
    makeSheet('app_data', [['key', 'chunk_index', 'value_chunk', 'updated_at'], ['coc', 0, json, '2026-10-01']]),
    makeSheet('events', [['id', 'name', 'type', 'date', 'note', 'multiplier', 'BLACK', 'GOLD', 'GREY', 'PURPLE'],
      [101, 'Kickoff', 'event', '2026-09-01', '', '', 10, 0, 0, 0],
      [102, 'Bill', 'trait_dough', '2026-10-01', '', '', 0, 5, 0, 0]]),
    makeSheet('metrics', [['squad', 'attendance', 'referral', 'grades'], ['BLACK', 90, 80, 70], ['GOLD', 91, 81, 71], ['GREY', 92, 82, 72], ['PURPLE', 93, 83, 73]]),
  ];
  const book = {
    getSheets: () => sheets,
    getSheetByName: n => sheets.find(s => s.getName() === n) || null,
    insertSheet(n) { const s = makeSheet(n, []); sheets.push(s); return s; },
    getId: () => 'CLASH', deleteSheet() {}, setActiveSheet() {}, moveActiveSheet() {},
  };
  const tj = { getSheetByName: n => n === 'reflections' ? makeSheet(n, [['student_name', 'insight_level', 'created_at'], ['Ann', 'High', new Date('2026-10-02T12:00:00Z')]])
    : n === 'panel_sessions' ? makeSheet(n, [['clash_squad', 'status'], ['GOLD', 'complete']]) : null };
  const cache = {};
  const props = {};
  const ctx = {
    console, JSON, Math, Date, Object, Array, String, Number,
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: id => { if (id !== '1rinTrtlmJKQrvtn5GVs-ngmaQRvkl8Nt39yOBICgggA') throw new Error('no ' + id); return tj; }, getUi: () => ({ alert() {} }),
      newDataValidation: () => { const b = new Proxy({}, { get: () => () => b }); return b; } },
    DriveApp: { getFileById: () => ({ getLastUpdated: () => new Date('2026-10-31T10:00:00Z') }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v, ttl) => { if (ttl > 21600) return; /* like Google: over 6 hours is never kept */ cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: (() => { let n = 0; return () => 'uuid-' + (++n); })(),
      computeDigest: (alg, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()).map(b => b > 127 ? b - 256 : b),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      formatDate: (d, tz, f) => { // UTC stands in for the school's time zone in tests
        const p = n => String(n).padStart(2, '0'), ymd = d.toISOString().slice(0, 10), hm = p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
        return f === 'HH:mm' ? hm : f === 'u' ? String(((d.getUTCDay() + 6) % 7) + 1) : /HH/.test(f || '') ? ymd + ' ' + hm : ymd;
      },
    },
    Session: { getScriptTimeZone: () => 'America/New_York' },
    HtmlService: {}, ContentService: {},
  };
  vm.createContext(ctx);
  const src = fs.readdirSync(dir).filter(f => f.endsWith('.gs')).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  vm.runInContext(src, ctx);
  ctx.book = book; ctx.props = props;
  if (!opts.pollApproval) ctx.pollApprovalOn_ = () => false; // older tests pay polls straight away; the approval flow has its own test
  if (!opts.weeklyMap) ctx.mapWeekly_ = () => false; // older map tests judge the monthly way; the weekly turn has its own test
  return ctx;
}

const events = w => w.book.getSheetByName('events').rows.slice(1);
const SQUADS = ['BLACK', 'GOLD', 'GREY', 'PURPLE'];
const J = x => JSON.parse(JSON.stringify(x)); // values from the sandbox → plain data
const login = (w, pw) => JSON.parse(w.clashLogin(pw)).token;

test('load leaves the password out', () => {
  const w = world();
  const v = JSON.parse(w.clashLoad()).value;
  assert.strictEqual(v.password, undefined);
  assert.strictEqual(v.events.length, 2);
  assert.deepStrictEqual(v.metrics.attendance, { BLACK: 90, GOLD: 91, GREY: 92, PURPLE: 93 });
});

test('sign-in: old site password works once and is then stored only as a hash', () => {
  const w = world();
  assert.throws(() => w.clashLogin('nope'), /Incorrect/);
  assert.ok(login(w, 'oldpw'));
  assert.ok(w.props.ADMIN_PW_HASH && w.props.ADMIN_PW_HASH !== 'oldpw');
  assert.ok(!JSON.stringify(w.props).includes('oldpw'), 'never stored as plain text');
  const t = login(w, 'oldpw');
  w.clashSetPassword(t, 'newpass-long-enough');
  assert.throws(() => w.clashLogin('oldpw'), /Incorrect/);
  assert.throws(() => w.clashLogin('ephrata2026'), /Incorrect/, 'built-in password no longer works once one is set');
  assert.ok(login(w, 'newpass-long-enough'));
});

test('too many wrong passwords locks sign-in for a while', () => {
  const w = world();
  for (let i = 0; i < 10; i++) assert.throws(() => w.clashLogin('x' + i));
  assert.throws(() => w.clashLogin('oldpw'), /Too many/);
});

test('save needs an admin session', () => {
  const w = world();
  assert.throws(() => w.clashSave('', '{}', '{}'), /sign in/);
  assert.throws(() => w.clashSave('made-up', '{}', '{}'), /sign in/);
});

test('save keeps points another project added after the page loaded, and drops ones the admin deleted', () => {
  const w = world();
  const t = login(w, 'oldpw');
  const D = JSON.parse(w.clashLoad()).value;
  const sync = { seen: D.events.map(e => e.id + '|' + e.name), metrics: { attendance: D.metrics.attendance, referral: D.metrics.referral, grades: D.metrics.grades } };
  // Meanwhile Mindset appends a row (blank id) to the events tab.
  w.book.getSheetByName('events').appendRow(['', 'Mindset Summit', 'mountaineer_mindset', '2026-10-31', '', '', 0, 0, 3, 0]);
  // The admin deletes Kickoff and adds an event with the next id (103, the id the new row will also get).
  D.events = D.events.filter(e => e.name !== 'Kickoff');
  D.events.push({ id: 103, name: 'Pep rally', type: 'event', date: '2026-10-31', note: '', pts: { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 50 } });
  const res = JSON.parse(w.clashSave(t, JSON.stringify(D), JSON.stringify(sync)));
  assert.strictEqual(res.keptFromOthers, 1);
  const rows = events(w);
  assert.deepStrictEqual(rows.map(r => r[1]).sort(), ['Bill', 'Mindset Summit', 'Pep rally']);
  const ids = rows.map(r => r[0]);
  assert.strictEqual(new Set(ids).size, ids.length, 'no duplicate ids');
  assert.strictEqual(rows.find(r => r[1] === 'Mindset Summit')[8], 3);
});

test('save leaves the metrics tab alone unless the admin changed the numbers', () => {
  const w = world();
  const t = login(w, 'oldpw');
  const D = JSON.parse(w.clashLoad()).value;
  const sync = { seen: D.events.map(e => e.id + '|' + e.name), metrics: JSON.parse(JSON.stringify({ attendance: D.metrics.attendance, referral: D.metrics.referral, grades: D.metrics.grades })) };
  // The hourly squad sync writes new numbers after the page loaded.
  w.book.getSheetByName('metrics').rows[1][1] = 99;
  w.clashSave(t, JSON.stringify(D), JSON.stringify(sync));
  assert.strictEqual(w.book.getSheetByName('metrics').rows[1][1], 99, 'sync numbers kept');
  D.metrics.grades.GOLD = 55;
  w.clashSave(t, JSON.stringify(D), JSON.stringify(sync));
  assert.strictEqual(w.book.getSheetByName('metrics').rows[2][3], 55, 'admin edit written');
});

test('save never puts the password back into the site data', () => {
  const w = world();
  const t = login(w, 'oldpw');
  const D = JSON.parse(w.clashLoad()).value;
  D.password = 'sneaky';
  w.clashSave(t, JSON.stringify(D), '{}');
  assert.ok(!w.book.getSheetByName('app_data').rows.slice(1).map(r => r[2]).join('').includes('sneaky'));
});

test('poll vote: no sign-in, moves a changed vote, closed poll refuses', () => {
  const w = world();
  assert.deepStrictEqual(JSON.parse(w.clashVote('Best squad?', 1, -1)), { 0: 2, 1: 1 });
  assert.deepStrictEqual(JSON.parse(w.clashVote('Best squad?', 0, 1)), { 0: 3, 1: 0 });
  assert.throws(() => w.clashVote('Old question', 0, -1), /closed/);
  assert.throws(() => w.clashVote('Best squad?', 5, -1), /Unknown/);
  assert.strictEqual(events(w).length, 2, 'events untouched');
});

test('old API: load has no password and save is gone', () => {
  const w = world();
  w.props.APP_TOKEN = 'tok';
  let out;
  w.respondOut_ = o => { out = o; };
  w.handleRequest_({ parameter: { action: 'load', token: 'tok' } }, 'GET');
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.data.value.password, undefined);
  w.handleRequest_({ parameter: { payload: JSON.stringify({ action: 'save', token: 'tok', value: {} }) } }, 'POST');
  assert.strictEqual(out.ok, false);
  assert.ok(/Unknown action/.test(out.error));
});

test('Trail Journal stats read counts only, no names', () => {
  const w = world();
  w.ensureSettings_();
  const s = JSON.parse(w.clashTrailJournalStats());
  assert.deepStrictEqual(s.reflections, [{ insight_level: 'High', created_at: '2026-10-02T12:00:00.000Z' }]);
  assert.deepStrictEqual(s.panels, [{ clash_squad: 'GOLD', status: 'complete' }]);
  assert.ok(!JSON.stringify(s).includes('Ann'));
});

test('Settings tab: defaults added once, edits win, pasted links become IDs', () => {
  const w = world();
  w.ensureSettings_();
  const st = w.book.getSheetByName('Settings');
  assert.ok(st.rows.length > 3);
  st.rows.find(r => r[0] === 'POLL_SECONDS')[1] = '10';
  st.rows.find(r => r[0] === 'TJ_SHEET_ID')[1] = 'https://docs.google.com/spreadsheets/d/1rinTrtlmJKQrvtn5GVs-ngmaQRvkl8Nt39yOBICgggA/edit#gid=0';
  w.ensureSettings_();
  assert.strictEqual(w.getSetting_('POLL_SECONDS'), '10');
  assert.strictEqual(w.getSetting_('TJ_SHEET_ID'), '1rinTrtlmJKQrvtn5GVs-ngmaQRvkl8Nt39yOBICgggA');
});

function addStudentTabs(w) {
  const board = w.book.insertSheet('Student Board');
  board.rows.push(['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Bills This Week', 'Trait Dough Wins', 'Mindset Summits', 'Trail Journal Growth', 'STAR Growth Points', 'Shout-outs', 'Streak (weeks)', 'Badges', 'Last Contribution', 'Updated'],
    ['8001234', 'Ann L.', 'Gold', '7', '12', '2', '1', '1', '', '4', '2', '3', '🍞 First Trait Dough, 🔥 3-Week Streak', '2026-10-30', '2026-10-31 19:00'],
    ['8005678', 'Bo K.', 'Gray', '8', '0', '0', '0', '0', '', '0', '0', '0', '', '', '2026-10-31 19:00']);
  const ch = w.book.insertSheet('Challenges');
  ch.rows.push(['Show', 'Title', 'Description', 'Event Types', 'Measure', 'Goal', 'Start', 'End', 'Bonus Points', 'Awarded'],
    [true, 'Dough Drive', 'Bills!', 'trait_dough', 'Points', 5, '2026-09-01', '2099-12-31', 50, ''],
    [true, 'Show up', '', '', 'Entries', 2, '2026-09-01', '2099-12-31', 0, ''],
    [false, 'Hidden', '', '', 'Points', 1, '', '', 10, '']);
}

test('My Squad: one student by 800#, positive counts, squad standing, their challenges', () => {
  const w = world();
  addStudentTabs(w);
  const r = JSON.parse(w.clashMyPage('800-1234'));
  assert.strictEqual(r.me.name, 'Ann L.');
  assert.strictEqual(r.me.bills, 12);
  assert.strictEqual(r.me.journal, null, 'Trail Journal hidden when blank');
  assert.deepStrictEqual(r.me.badges, ['🍞 First Trait Dough', '🔥 3-Week Streak']);
  // Events: Black 10, Gold 5 → Gold 2nd, 5 behind Black.
  assert.deepStrictEqual([r.standing.place, r.standing.ahead, r.standing.behindBy], [2, 'BLACK', 5]);
  assert.deepStrictEqual(r.challenges.map(c => c.title), ['Dough Drive', 'Show up']);
  assert.ok(r.allBadges.length >= 5);
  assert.strictEqual(JSON.parse(w.clashMyPage('8005678')).me.squad, 'GREY', 'Gray → GREY');
  assert.throws(() => w.clashMyPage('8009999'), /isn't on the list/);
  assert.throws(() => w.clashMyPage('12'), /800 number/);
  assert.ok(!w.clashMyPage('8001234').includes('8005678'), 'never sends another student');
});

test('My Squad look-ups are capped', () => {
  const w = world();
  addStudentTabs(w);
  w.ensureSettings_();
  w.setSettingValue_('MY_SQUAD_LOOKUPS_PER_10MIN', '3');
  for (let i = 0; i < 3; i++) w.clashMyPage('8001234');
  assert.throws(() => w.clashMyPage('8001234'), /busy/);
});

test('Challenges: progress from the events tab, bonuses once per squad when ON', () => {
  const w = world();
  addStudentTabs(w);
  const list = JSON.parse(w.clashChallenges());
  const dough = list.find(c => c.title === 'Dough Drive');
  assert.deepStrictEqual(dough.progress, { BLACK: 0, GOLD: 5, GREY: 0, PURPLE: 0 });
  assert.deepStrictEqual(list.find(c => c.title === 'Show up').progress, { BLACK: 1, GOLD: 1, GREY: 0, PURPLE: 0 });
  assert.ok(!list.some(c => c.title === 'Hidden'));
  w.ensureSettings_();
  assert.deepStrictEqual(J(w.checkChallengeBonuses()), ['CHALLENGE_BONUSES is OFF.']);
  w.setSettingValue_('CHALLENGE_BONUSES', 'ON');
  assert.deepStrictEqual(J(w.checkChallengeBonuses()), ['GOLD +50 for Dough Drive']);
  const bonus = events(w).filter(r => r[2] === 'challenge_bonus');
  assert.strictEqual(bonus.length, 1);
  assert.strictEqual(bonus[0][7], 50);
  assert.ok(/^GOLD \d{4}-\d{2}-\d{2}$/.test(w.book.getSheetByName('Challenges').rows[1][9]));
  assert.deepStrictEqual(J(w.checkChallengeBonuses()), [], 'never twice');
  assert.strictEqual(JSON.parse(w.clashChallenges()).find(c => c.title === 'Show up').progress.GOLD, 1, 'bonuses do not count toward challenges');
});

test('TV feed: latest points with labels; badge leaders only when TV_SHOW_NAMES is ON', () => {
  const w = world();
  addStudentTabs(w);
  w.ensureSettings_();
  let f = JSON.parse(w.clashTvFeed());
  assert.strictEqual(f.latest[0].name, 'Bill');
  assert.strictEqual(f.latest[0].label, '💵 Trait Dough');
  assert.deepStrictEqual(f.stars.map(s => s.name), ['Ann L.']);
  w.setSettingValue_('TV_SHOW_NAMES', 'OFF');
  f = JSON.parse(w.clashTvFeed());
  assert.deepStrictEqual(f.stars, []);
});

test('Generals HQ: General + code only, own squad only, everyone placed before doubling, checklist, service', () => {
  const w = world();
  addStudentTabs(w); // Ann L. (Gold), Bo K. (Grey) on the Student Board
  w.ensureSettings_();
  w.ensureGeneralsTabs_();
  const board = w.book.getSheetByName('Student Board');
  board.rows.push(['8007777', 'Gia P.', 'Gold', '8', '0', '0', '0', '0', '', '0', '0', '0', '', '', '']);
  w.book.getSheetByName('MLC Roster').rows.push(['8007777', 'Gia P.', 'Gold', 'General', ''], ['8001234', 'Ann L.', 'Gold', 'Hype Captain', ''],
    ['8005678', 'Bo K.', 'Grey', 'Vanguard', '']);
  w.book.getSheetByName('Sign-up Events').rows.push(['Dodgeball', '2026-11-20', 2, true], ['Lip Sync', '', '', false]);
  assert.throws(() => w.clashGeneralsSignIn('8007777', 'x'), /isn't open yet/);
  w.setSettingValue_('GENERALS_CODE', 'Summit');
  assert.throws(() => w.clashGeneralsSignIn('8001234', 'summit'), /don't match/, 'a Captain is not a General');
  const t = JSON.parse(w.clashGeneralsSignIn('800-7777', 'summit')).token;
  let hq = JSON.parse(w.clashGeneralsHq(t));
  assert.strictEqual(hq.squad, 'GOLD');
  assert.deepStrictEqual(hq.roster.map(s => s.name).sort(), ['Ann L.', 'Gia P.'], 'Gold only');
  assert.strictEqual(hq.notPlaced, 2);
  assert.strictEqual(hq.theme.theme, 'Hope');
  assert.deepStrictEqual(hq.leaders.map(l => l.role).sort(), ['General', 'Hype Captain']);
  hq = JSON.parse(w.clashGeneralsSignUp(t, 'Dodgeball', '8001234', false));
  assert.strictEqual(hq.notPlaced, 1);
  assert.deepStrictEqual(hq.roster[0].name, 'Gia P.', 'not-placed students are listed first');
  assert.throws(() => w.clashGeneralsSignUp(t, 'Dodgeball', '8005678', false), /isn't on your squad/);
  assert.throws(() => w.clashGeneralsSignUp(t, 'Lip Sync', '8007777', false), /closed/);
  w.clashGeneralsSignUp(t, 'Dodgeball', '8007777', false);
  w.book.getSheetByName('Student Board').rows.push(['8008888', 'Hal M.', 'Gold', '7', '0', '0', '0', '0', '', '0', '0', '0', '', '', '']);
  assert.throws(() => w.clashGeneralsSignUp(t, 'Dodgeball', '8008888', false), /full/);
  hq = JSON.parse(w.clashGeneralsSignUp(t, 'Dodgeball', '8001234', true));
  assert.strictEqual(hq.events[0].taken, 1, 'removed');
  const item = hq.mayhem[0];
  assert.strictEqual(hq.mayhem.length, 12);
  hq = JSON.parse(w.clashGeneralsChecklist(t, item.row, true));
  assert.strictEqual(hq.mayhem[0].done, true);
  const grey = JSON.parse(w.clashGeneralsHq(t)).mayhem; // still Gold's list
  assert.ok(grey.every(m => m.row !== undefined));
  w.book.getSheetByName('Squad Themes').rows[2][4] = 10; // Gold service goal
  hq = JSON.parse(w.clashGeneralsService(t, 4));
  assert.deepStrictEqual([hq.theme.goal, hq.theme.progress], [10, 4]);
  // My Squad shows public roles and the theme; Vanguard stays private.
  const ann = JSON.parse(w.clashMyPage('8001234'));
  assert.deepStrictEqual(ann.roles, ['Hype Captain']);
  assert.strictEqual(ann.theme.theme, 'Hope');
  assert.deepStrictEqual(JSON.parse(w.clashMyPage('8005678')).roles, [], 'Vanguard is not shown');
  // Nominations: own squad only, a reason required; letters saved once each and replaced on save.
  assert.throws(() => w.clashGeneralsNominate(t, 'Trailback Panel (Vanguard)', '8001234', 'short'), /why/);
  assert.throws(() => w.clashGeneralsNominate(t, 'Trailback Panel (Vanguard)', '8005678', 'Calm, fair and keeps things private.'), /your squad/);
  hq = JSON.parse(w.clashGeneralsNominate(t, 'Trailback Panel (Vanguard)', '8001234', 'Calm, fair and keeps things private.'));
  assert.deepStrictEqual(hq.nominations.map(n => n.nominee), ['Ann L.']);
  w.clashGeneralsLetter(t, 'To future Generals', 'Start early.');
  hq = JSON.parse(w.clashGeneralsLetter(t, 'To future Generals', 'Start early. Trust your Captains.'));
  assert.strictEqual(hq.letters[0].text, 'Start early. Trust your Captains.');
  assert.strictEqual(w.book.getSheetByName('General Letters').rows.length, 2, 'one row per letter, replaced on save');
  assert.throws(() => w.clashGeneralsHq('made-up'), /sign in/);
});

test('Daily Polls: one vote per 800#, results after voting, points for voters and winners once', () => {
  const w = world();
  addStudentTabs(w); // Ann L. 8001234 Gold, Bo K. 8005678 Grey
  w.ensureSettings_();
  w.ensurePollTabs_();
  const day = n => w.Utilities.formatDate(new Date(Date.now() + n * 86400000));
  const polls = w.book.getSheetByName('Daily Polls');
  polls.rows.splice(1); // drop the two samples
  polls.rows.push([true, day(0), 'This or That', 'Coke or Pepsi?', 'Coke | Pepsi', '', 1, 1, '', ''],
    [true, day(-1), 'Trivia', 'How many squads?', '3 | 4', '4', 1, 2, '', ''],
    [false, day(0), 'Trivia', 'Hidden?', 'a | b', 'a', 1, 1, '', '']);
  let d = JSON.parse(w.clashDailyPolls(''));
  assert.deepStrictEqual(d.today.map(p => p.question), ['Coke or Pepsi?']);
  assert.strictEqual(d.today[0].counts, null, 'no results before you vote');
  assert.strictEqual(d.last.question, 'How many squads?');
  assert.throws(() => w.clashPollVote('2', '8009999', 'Coke'), /isn't on the list/);
  assert.throws(() => w.clashPollVote('2', '8001234', 'Sprite'), /choices/);
  assert.throws(() => w.clashPollVote('3', '8001234', '4'), /closed/, 'yesterday is closed');
  d = JSON.parse(w.clashPollVote('2', '800-1234', 'Coke'));
  assert.strictEqual(d.today[0].voted, 'Coke');
  assert.deepStrictEqual(J(d.today[0].counts), { Coke: 1, Pepsi: 0 });
  assert.throws(() => w.clashPollVote('2', '8001234', 'Pepsi'), /already voted/);
  w.clashPollVote('2', '8005678', 'Coke');
  // Score yesterday's trivia: put two votes on it (as if cast yesterday).
  const votes = w.book.getSheetByName('Poll Votes');
  votes.rows.push(['3', day(-1), '8001234', 'GOLD', '4', ''], ['3', day(-1), '8005678', 'GREY', '3', '']);
  w.setSettingValue_('POLL_APPROVAL', 'OFF'); // the old way: points go straight out (the approval way has its own test)
  assert.deepStrictEqual(J(w.awardDailyPolls()), ['DAILY_POLL_POINTS is OFF.']);
  w.setSettingValue_('DAILY_POLL_POINTS', 'ON');
  assert.deepStrictEqual(J(w.awardDailyPolls()), ['How many squads?: BLACK +0, GOLD +3, GREY +1, PURPLE +0'], 'today\'s poll waits until tomorrow');
  const ev = events(w).filter(r => r[2] === 'daily_poll');
  assert.strictEqual(ev.length, 1);
  assert.deepStrictEqual([ev[0][7], ev[0][8]], [3, 1]);
  assert.ok(/^Awarded/.test(polls.rows[2][8]));
  assert.deepStrictEqual(J(w.awardDailyPolls()), [], 'never twice');
  const last = JSON.parse(w.clashDailyPolls('8001234')).last;
  assert.deepStrictEqual([last.answer, last.voted, J(last.winners)], ['4', '4', ['4']]);
  assert.ok(/Today's This or That: Coke or Pepsi\? Vote at clashofclasses\.org\/vote/.test(w.pollAnnouncement_()), w.pollAnnouncement_());
  assert.ok(/The answer: 4/.test(w.pollAnnouncement_()));
});

test('Pulse: open several days, live results right after a vote, no winner, a point per voter, by-grade results, live screen without 800#s, ideas bank', () => {
  const w = world({ pollApproval: true });
  addStudentTabs(w); // Ann L. 8001234 Gold 7th, Bo K. 8005678 Grey 8th
  w.ensureSettings_(); w.ensurePollTabs_();
  const day = n => w.Utilities.formatDate(new Date(Date.now() + n * 86400000));
  const polls = w.book.getSheetByName('Daily Polls');
  assert.ok(polls.rows[0].includes('Through') && w.book.getSheetByName('Poll Votes').rows[0].includes('Grade'));
  assert.ok(w.book.getSheetByName('Poll Ideas').rows.length > 30, 'the bank of school questions is seeded');
  polls.rows.splice(1);
  polls.rows.push([true, day(-1), 'Pulse', 'Best time for extra help?', 'Before school | Lunch | After school', '', 1, 5, '', '', day(1)]);
  let d = JSON.parse(w.clashDailyPolls(''));
  assert.strictEqual(d.today.length, 1, 'opened yesterday, open through tomorrow');
  assert.strictEqual(d.today[0].kind, 'Pulse');
  d = JSON.parse(w.clashPollVote('2', '8001234', 'Lunch'));
  assert.deepStrictEqual(J(d.today[0].counts), { 'Before school': 0, Lunch: 1, 'After school': 0 }, 'results the moment you vote');
  w.clashPollVote('2', '8005678', 'Lunch');
  const vote = w.book.getSheetByName('Poll Votes').rows[1];
  assert.strictEqual(vote[1], w.todayYmd_(), 'the vote is dated the day it was cast');
  assert.strictEqual(vote[6], '7', 'grade comes from the Student Board');
  // The live screen: counts and squad turnout, never an 800#.
  const live = JSON.parse(w.clashPulseLive());
  assert.strictEqual(live.live[0].total, 2);
  assert.deepStrictEqual(J(live.live[0].turnout.GOLD), { n: 1, pct: 100 });
  assert.ok(!/8001234|Ann/.test(w.clashPulseLive()));
  assert.ok(/This week's Pulse question: Best time for extra help\?.*through/.test(w.pollAnnouncement_()), w.pollAnnouncement_());
  // Not scored while open; then a point per voter and no winner points (Win Points is ignored).
  w.setSettingValue_('DAILY_POLL_POINTS', 'ON');
  assert.deepStrictEqual(J(w.awardDailyPolls()), []);
  polls.rows[1][10] = day(-1);
  assert.throws(() => w.clashPollVote('2', '8001234', 'Lunch'), /closed/);
  assert.deepStrictEqual(J(w.awardDailyPolls()), ['Waiting for a yes: Best time for extra help?: BLACK +0, GOLD +1, GREY +1, PURPLE +0']);
  assert.ok(/by grade: 7th \(Before school 0, Lunch 1, After school 0\); 8th/.test(polls.rows[1][9]), polls.rows[1][9]);
  // POLL_APPROVAL (on by default): nothing on the events tab and nothing on the map until staff say yes.
  assert.ok(/^Waiting for approval/.test(polls.rows[1][8]));
  assert.ok(!events(w).some(r => r[2] === 'daily_poll'));
  const lastWk = J(w.lastWeekBounds_(w.todayYmd_()));
  assert.deepStrictEqual(J(w.measureScores_('poll_votes', day(-30), day(0), [], false, false)), { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 }, 'unapproved votes do not count for the map');
  assert.deepStrictEqual(J(w.awardDailyPolls()), [], 'queued once');
  const t = login(w, 'oldpw');
  let ap = JSON.parse(w.clashApprovals(t));
  assert.strictEqual(ap.polls.length, 1);
  assert.deepStrictEqual([ap.polls[0].votes, ap.polls[0].pts.GOLD, ap.polls[0].pts.GREY], [2, 1, 1]);
  ap = JSON.parse(w.clashApprove(t, 'poll', ap.polls[0].row, true));
  assert.strictEqual(ap.polls.length, 0);
  assert.ok(/^Awarded/.test(polls.rows[1][8]));
  assert.deepStrictEqual(J(w.measureScores_('poll_votes', day(-30), day(0), [], false, false)), { BLACK: 0, GOLD: 1, GREY: 1, PURPLE: 0 }, 'approved votes count for the map');
  assert.ok(lastWk[0] < lastWk[1]);
  const ev = events(w).find(r => r[2] === 'daily_poll');
  assert.ok(/^Pulse: /.test(ev[1]) && !/winner/.test(ev[4]));
  assert.ok(/Our last Pulse question/.test(w.pollAnnouncement_()));
  assert.strictEqual(JSON.parse(w.clashPulseLive()).recent[0].closed, true);
  // The next idea goes on Daily Polls as a Pulse, open PULSE_DAYS school days, and is marked used.
  const r = J(w.addNextPulse_());
  assert.ok(r && r.start > w.todayYmd_() && r.through >= r.start);
  const added = polls.rows[polls.rows.length - 1];
  assert.deepStrictEqual([added[2], added[3], added[10]], ['Pulse', r.question, r.through]);
  const ideas = w.book.getSheetByName('Poll Ideas').rows, qCol = ideas[0].indexOf('Question'), usedCol = ideas[0].indexOf('Used On');
  assert.strictEqual(ideas.find(x => x[qCol] === r.question)[usedCol], r.start, 'the idea is marked used (Used On)');
  assert.notStrictEqual(J(w.addNextPulse_()).question, r.question, 'the next call takes the next idea');
  // An older Daily Polls tab gets Through, and old one-day polls still work.
  const w2 = world(); w2.ensureSettings_();
  w2.book.insertSheet('Daily Polls').rows = [['Show', 'Date', 'Kind', 'Question', 'Choices', 'Answer', 'Participation Points', 'Win Points', 'Status', 'Results'], [true, day(0), 'This or That', 'A or B?', 'A | B', '', 1, 1, '', '']];
  w2.ensurePollTabs_();
  assert.strictEqual(w2.book.getSheetByName('Daily Polls').rows[0][10], 'Through');
  assert.strictEqual(JSON.parse(w2.clashDailyPolls('')).today.length, 1);
});

test('point freeze: a frozen squad keeps its points but earns nothing new, from any project', () => {
  const w = world();
  w.ensureFreezeTab_();
  const fz = w.book.getSheetByName('Point Freezes');
  fz.rows.push(['GOLD', '2026-10-01', '2026-10-15', 'Unsportsmanlike conduct', 'Mr. S']);
  const ev = w.book.getSheetByName('events');
  // Another project adds a row during the freeze that also gives BLACK points.
  ev.rows.push([103, 'Poll', 'daily_poll', '2026-10-05', 'votes', '', 2, 4, 0, 0], [104, 'Later', 'trait_dough', '2026-10-20', '', '', 0, 7, 0, 0]);
  const totals = J(w.squadTotals_());
  assert.deepStrictEqual([totals.BLACK, totals.GOLD], [12, 7], 'GOLD: 5 + 4 frozen out, the 10-20 points count; BLACK unaffected');
  const row = ev.rows.find(r => r[0] === 103);
  assert.deepStrictEqual([row[6], row[7]], [2, 0]);
  assert.ok(/❄️ GOLD frozen: \+4 not counted/.test(row[4]) && /^votes/.test(row[4]), 'the lost-out points are noted on the row');
  assert.deepStrictEqual(J(w.squadTotals_()), totals, 'running again changes nothing');
  assert.strictEqual(w.freezeToday_('GOLD'), null, 'not frozen today (freeze ended)');
  fz.rows.push(['GREY', '2026-01-01', '', 'Open-ended', '']);
  const gf = J(w.standingFor_('GREY', totals).frozen);
  assert.deepStrictEqual([gf.until, gf.kind, gf.ready], ['', 'Peaks', false], 'blank Kind = Peaks; no sign-off yet, so not ready');
  // The leaderboard and TV get today's freezes; an admin save never stores them, and an event
  // the admin adds for GREY during the freeze is saved as 0 for GREY.
  const loaded = JSON.parse(w.clashLoad()).value;
  assert.deepStrictEqual(loaded.freezes, [{ squad: 'GREY', until: '', kind: 'Peaks' }]);
  const t = login(w, 'oldpw');
  loaded.events.push({ id: 200, name: 'Admin add', type: 'event', date: '2026-10-25', note: '', pts: { BLACK: 1, GOLD: 0, GREY: 3, PURPLE: 0 } });
  w.clashSave(t, JSON.stringify(loaded), JSON.stringify({ seen: loaded.events.map(e => e.id + '|' + e.name) }));
  const saved = ev.rows.find(r => r[0] === 200);
  assert.deepStrictEqual([saved[6], saved[8]], [1, 0]);
  assert.ok(/❄️ GREY frozen: \+3/.test(saved[4]));
  assert.ok(!w.book.getSheetByName('app_data').rows.some(r => String(r[2]).includes('freezes')), 'freezes are not saved in the blob');
});

test('lore: Squad Themes has room for each squad\'s story; nothing shows until Show Lore is ticked', () => {
  const w = world();
  w.ensureGeneralsTabs_();
  const themes = w.book.getSheetByName('Squad Themes');
  assert.deepStrictEqual(themes.rows[0].slice(6), ['Trait', 'Lore Title', 'Lore', 'Lore Image', 'Show Lore', 'Mascot', 'Mascot Name', 'Mascot Image']);
  const gold = themes.rows.find(r => r[0] === 'GOLD');
  gold[6] = 'Hope'; gold[7] = 'The Lantern Keepers'; gold[8] = 'Long ago…'; gold[9] = 'javascript:alert(1)';
  assert.strictEqual(w.squadTheme_('GOLD').lore, null, 'a draft stays hidden');
  assert.strictEqual(w.squadTheme_('GOLD').trait, '');
  gold[10] = true;
  assert.deepStrictEqual(J(w.squadTheme_('GOLD').lore), { title: 'The Lantern Keepers', text: 'Long ago…', image: '' }, 'only https images');
  assert.strictEqual(w.squadTheme_('GOLD').trait, 'Hope');
  // An older sheet without the lore columns gets them added at the end.
  const w2 = world();
  w2.book.insertSheet('Squad Themes').rows.push(['Squad', 'Theme', 'What It Means', 'Service Project', 'Service Goal', 'Service Progress'], ['GOLD', 'Hope', '', '', '', '']);
  w2.ensureGeneralsTabs_();
  assert.deepStrictEqual(w2.book.getSheetByName('Squad Themes').rows[0].slice(6), ['Trait', 'Lore Title', 'Lore', 'Lore Image', 'Show Lore', 'Mascot', 'Mascot Name', 'Mascot Image']);
});

test('Squad Duels: scores by measure, a tie means both win, bonus once the day after it ends, only when ON', () => {
  const w = world();
  w.ensureSettings_();
  w.ensureDuelTab_();
  w.ensurePollTabs_();
  const day = n => w.Utilities.formatDate(new Date(Date.now() + n * 86400000));
  const duels = w.book.getSheetByName('Squad Duels');
  duels.rows.push([true, 'Dough Duel', day(-7), day(-1), 'Entries', 'trait_dough', 'GOLD vs GREY', 25, '', ''],
    [true, 'Vote-off', day(-7), day(-1), 'Poll Votes', '', '', 10, '', ''],
    [true, 'Running', day(-1), day(5), 'Points', '', '', 5, '', '']);
  const ev = w.book.getSheetByName('events');
  ev.rows.push([110, 'b1', 'trait_dough', day(-3), '', '', 0, 1, 0, 0], [111, 'b2', 'trait_dough', day(-2), '', '', 0, 0, 3, 0],
    [112, 'old bonus', 'challenge_bonus', day(-2), '', '', 0, 0, 50, 0]);
  w.book.getSheetByName('Poll Votes').rows.push(['2', day(-3), '8001', 'PURPLE', 'x', ''], ['2', day(-3), '8002', 'PURPLE', 'y', ''], ['2', day(-20), '8003', 'GOLD', 'x', '']);
  const list = JSON.parse(w.clashDuels());
  const dough = list.find(d => d.title === 'Dough Duel');
  assert.deepStrictEqual([J(dough.squads), J(dough.scores), J(dough.leaders), dough.done], [['GOLD', 'GREY'], { GOLD: 1, GREY: 1 }, ['GOLD', 'GREY'], true], 'entries, not points; bonuses ignored; a tie');
  assert.deepStrictEqual(J(list.find(d => d.title === 'Vote-off').leaders), ['PURPLE']);
  assert.ok(list.find(d => d.title === 'Running').active);
  assert.deepStrictEqual(J(w.awardDuels()), ['DUEL_BONUSES is OFF.']);
  w.setSettingValue_('DUEL_BONUSES', 'ON');
  assert.deepStrictEqual(J(w.awardDuels()), ['Dough Duel: GOLD & GREY +25', 'Vote-off: PURPLE +10'], 'the running duel waits');
  const bonus = ev.rows.filter(r => r[2] === 'duel_bonus');
  assert.deepStrictEqual(bonus.map(r => [r[7], r[8], r[9]]), [[25, 25, ''], ['', '', 10]]);
  assert.deepStrictEqual(J(w.awardDuels()), [], 'never twice');
  assert.ok(/^Awarded .*GOLD & GREY \+25/.test(duels.rows.find(r => r[1] === 'Dough Duel')[8]));
  assert.ok(JSON.parse(w.clashTvFeed()).latest.some(e => e.label === '⚔️ Squad Duel'), 'labelled on the TV even with the old EVENT_LABELS');
});

test('Lore chapters: unlock by points / challenge / date per squad, recorded once; drafts stay hidden', () => {
  const w = world();
  addStudentTabs(w); // challenge "Dough Drive": goal 5 trait_dough points (GOLD has 5 from the base events)
  w.ensureLoreTab_();
  const lore = w.book.getSheetByName('Lore Chapters');
  lore.rows.splice(1); // drop the two draft examples
  lore.rows.push([true, 'ALL', 1, 'The Climb Begins', 'Long ago…', 'https://img/1.png', '', ''],
    [true, 'ALL', 2, 'The Ridge', 'Onward.', '', 'points: 8', ''],
    [true, 'GOLD', 3, 'Gold Light', 'Shine.', '', 'challenge: Dough Drive', ''],
    [true, 'ALL', 4, 'Future', 'Later.', '', 'date: 2099-01-01', ''],
    [false, 'ALL', 5, 'Draft', 'secret', '', '', '']);
  const gold = J(w.loreFor_('GOLD')), grey = J(w.loreFor_('GREY'));
  assert.deepStrictEqual(gold.chapters.map(c => c.title), ['The Climb Begins', 'Gold Light'], 'GOLD: 5 points < 8, challenge done');
  assert.deepStrictEqual(gold.next, { chapter: 2, hint: 'Unlocks at 8 squad points' });
  assert.deepStrictEqual(grey.chapters.map(c => c.title), ['The Climb Begins']);
  assert.ok(!JSON.stringify(gold).includes('secret'), 'unticked drafts never reach the page');
  assert.ok(/GOLD \d{4}-\d{2}-\d{2}/.test(lore.rows[3][7]), 'unlock date recorded');
  w.book.getSheetByName('events').rows.push([120, 'x', 'event', '2026-10-02', '', '', 0, 3, 0, 0]);
  assert.deepStrictEqual(J(w.loreFor_('GOLD')).chapters.map(c => c.chapter), [1, 2, 3], 'reaching 8 points unlocks chapter 2');
  assert.deepStrictEqual(J(w.recentLoreUnlocks_()).map(u => u.squad + u.chapter).sort(), ['BLACK2', 'GOLD2', 'GOLD3'], 'TV: unlocks with a rule (BLACK has 10 points), not chapter 1');
  const me = JSON.parse(w.clashMyPage('8001234'));
  assert.deepStrictEqual(me.lore.chapters.map(c => c.chapter), [1, 2, 3]);
});

test('Trail Passport: stamps from the Student Board, poll votes and sign-ups; complete when all are done', () => {
  const w = world();
  addStudentTabs(w);
  w.ensureSettings_();
  w.ensurePollTabs_();
  w.ensureGeneralsTabs_();
  w.setSettingValue_('PASSPORT_STAMPS', 'bills=🍞 Trait Dough; star=📈 STAR; polls=🗳️ Polls; events=🎟️ Event');
  w.setSettingValue_('PASSPORT_POLL_VOTES', '2');
  let p = JSON.parse(w.clashMyPage('8001234')).passport;
  assert.deepStrictEqual(p.stamps.map(s => s.done), [true, true, false, false]);
  assert.strictEqual(p.complete, false);
  w.book.getSheetByName('Poll Votes').rows.push(['1', '2026-10-01', '8001234', 'GOLD', 'a', ''], ['2', '2026-10-02', '8001234', 'GOLD', 'b', '']);
  w.book.getSheetByName('Sign-ups').rows.push(['Dodgeball', '8001234', 'Ann L.', 'GOLD', 'G', '']);
  p = JSON.parse(w.clashMyPage('8001234')).passport;
  assert.strictEqual(p.complete, true);
  assert.deepStrictEqual(JSON.parse(w.clashMyPage('8005678')).passport.stamps.map(s => s.done), [false, false, false, false]);
});

test('Event pages: Mayhem/Kick Off fields and rows from the Sheet; blanks fall back; only https links; Mayhem Week scoreboard', () => {
  const w = world();
  w.ensureEventPageTabs_();
  let d = JSON.parse(w.clashEventPages());
  assert.strictEqual(d.mayhem.fields['Date'], 'Friday, March 19, 2027');
  assert.ok(!('Location' in d.mayhem.fields), 'a blank Value keeps the Edit Page text');
  assert.ok(/15NP5-GEWObOM2HTOm46fznCmqlS/.test(d.mayhem.fields['Planning Doc']));
  assert.deepStrictEqual([d.mayhem.week.length, d.mayhem.schedule.length, d.mayhem.events.length, d.mayhem.night.length], [5, 15, 8, 8]);
  assert.ok(/Friday, March 19/.test(d.mayhem.fields['Squad Night']) && /\$5/.test(d.mayhem.fields['Squad Night Entry']));
  assert.strictEqual(d.kickoff.fields['Date'], 'Friday, September 25, 2026');
  assert.strictEqual(d.mayhem.scoreboard, null, 'no Mayhem Week points yet');
  const rows = w.book.getSheetByName('Event Rows');
  rows.rows.push([true, 'kickoff', 'Links', 1, 'Bad', '', '', 'javascript:alert(1)'], [false, 'kickoff', 'Events', 1, 'Hidden', '', '', ''],
    [true, 'kickoff', 'Events', 2, 'Squad Relay', 'Rules', '10 pts', '']);
  w.book.getSheetByName('Event Pages').rows.push(['kickoff', 'Planning Doc', 'http://not-secure.example', '']);
  const ev = w.book.getSheetByName('events');
  const now = new Date(), sy = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1; // this school year starts Aug 1 of sy
  ev.rows.push([130, 'Paper Chain Challenge', 'mayhem_week', sy + '-08-15', '', '', 3, 5, 0, 1], [131, 'Trivia', 'mayhem_week', sy + '-08-16', '', '', 0, 0, 4, 0],
    [132, 'Old', 'mayhem_week', sy + '-03-15', '', '', 9, 9, 9, 9]);
  d = JSON.parse(w.clashEventPages());
  assert.deepStrictEqual(d.kickoff.links, [], 'non-https links are dropped');
  assert.strictEqual(d.kickoff.fields['Planning Doc'], '');
  assert.deepStrictEqual(d.kickoff.events.map(e => e.heading), ['Squad Relay']);
  assert.deepStrictEqual(J(d.mayhem.scoreboard.columns), ['Paper Chain Challenge', 'Trivia'], 'only this school year');
  assert.deepStrictEqual(J(d.mayhem.scoreboard.scores['Paper Chain Challenge']), { BLACK: 3, GOLD: 5, GREY: 0, PURPLE: 1 });
  assert.ok(JSON.parse(w.clashTvFeed()).latest.some(e => e.label === '🏔️ Mayhem Week'));
});

test('Mayhem Week: 3-event limit, no two at once, self sign-up only when ON, captain votes, shirt points, Squad Night door', () => {
  const w = world();
  addStudentTabs(w); // Ann L. 8001234 Gold, Bo K. 8005678 Grey
  w.ensureSettings_();
  w.ensureGeneralsTabs_();
  w.ensureMayhemWeekTabs_();
  const evTab = w.book.getSheetByName('Sign-up Events');
  assert.deepStrictEqual(evTab.rows[0].slice(4), ['Slot', 'Type', 'Self Sign-up']);
  assert.strictEqual(evTab.rows.length - 1, 25, 'an empty tab starts with the Mayhem Week chart');
  assert.ok(evTab.rows.slice(1).every(r => r[3] === false), 'all closed until sign-ups open');
  assert.strictEqual(evTab.rows.filter(r => r[4] === 'Field Events').length, 5, 'Thursday field events share one slot');
  evTab.rows.splice(1);
  evTab.rows.push(['Mario Kart', '2027-03-15', 4, true, 'Lunch', 'Gaming', true], ['Squad Bowl', '2027-03-15', 4, true, 'Lunch', 'Brain', true],
    ['Chess', '2027-03-16', 2, true, 'Core Extension', 'Brain', true], ['Spoons', '2027-03-17', 4, true, 'Lunch', 'Table', true],
    ['Tug-o-war', '2027-03-19', 15, true, 'Squad Night', 'Active', false], ['Old event', '2026-10-01', 0, false, '', '', true]);
  assert.throws(() => w.clashStudentSignUp('8001234', 'Mario Kart'), /Generals/, 'OFF by default');
  w.setSettingValue_('SELF_SIGNUPS', 'ON');
  let su = JSON.parse(w.clashStudentSignUp('8001234', 'Mario Kart'));
  assert.strictEqual(su.count, 1);
  assert.throws(() => w.clashStudentSignUp('8001234', 'Squad Bowl'), /same time/);
  JSON.parse(w.clashStudentSignUp('8001234', 'Chess'));
  su = JSON.parse(w.clashStudentSignUp('8001234', 'Spoons'));
  assert.strictEqual(su.count, 3);
  w.setSettingValue_('SELF_SIGNUPS', 'ON');
  assert.throws(() => w.clashStudentSignUp('8001234', 'Tug-o-war'), /isn't open for sign-ups/, 'not a self sign-up event');
  w.book.getSheetByName('Sign-ups').rows.push(['Old event', '8001234', 'Ann L.', 'GOLD', 'G', '']); // closed events don't count
  const ms = JSON.parse(w.clashMyPage('8001234')).signups;
  assert.deepStrictEqual([ms.count, ms.limit, ms.events.filter(e => e.mine).map(e => e.event)], [3, 3, ['Mario Kart', 'Chess', 'Spoons']]);
  // Generals hit the same limit.
  w.book.getSheetByName('MLC Roster').rows.push(['8007777', 'Gia P.', 'Gold', 'General', ''], ['8008888', 'Hal Q.', 'Gold', 'General', '']);
  w.book.getSheetByName('Student Board').rows.push(['8007777', 'Gia P.', 'Gold', '8', '0', '0', '0', '0', '', '0', '0', '0', '', '', '']);
  w.setSettingValue_('GENERALS_CODE', 'summit');
  const t = JSON.parse(w.clashGeneralsSignIn('8007777', 'summit')).token;
  assert.throws(() => w.clashGeneralsSignUp(t, 'Tug-o-war', '8001234', false), /3 events/);
  JSON.parse(w.clashStudentSignUp('8001234', 'Spoons', true)); // drop one
  JSON.parse(w.clashGeneralsSignUp(t, 'Tug-o-war', '8001234', false));
  // Captain votes: one per General per student, tallied for the squad.
  JSON.parse(w.clashGeneralsNominate(t, 'Squad Captain (7th grade)', '8001234', 'Always helps out at lunch.'));
  assert.throws(() => w.clashGeneralsNominate(t, 'Squad Captain (7th grade)', '8001234', 'Again, really helpful.'), /already nominated/);
  const t2 = JSON.parse(w.clashGeneralsSignIn('8008888', 'summit')).token;
  const hq = JSON.parse(w.clashGeneralsNominate(t2, 'Squad Captain (7th grade)', '8001234', 'Organized and kind.'));
  assert.deepStrictEqual(hq.captainTally.map(x => [x.nominee, x.votes]), [['Ann L.', 2]]);
  // Shirts: paid ones send points once, squad filled from the Student Board.
  const shirts = w.book.getSheetByName('Shirt Orders');
  shirts.rows.push(['2027-02-01', '8001234', 'Ann L.', '', 'M', true, '', ''], ['2027-02-01', '8005678', 'Bo K.', 'GREY', 'L', false, '', '']);
  assert.deepStrictEqual(J(w.sendShirtPoints()), ['1 shirts: BLACK +0, GOLD +2, GREY +0, PURPLE +0']);
  assert.deepStrictEqual(J(w.sendShirtPoints()), ['No new paid shirts.']);
  // Door: competitor free, unpaid stranger pays, nobody twice; attendance points once.
  const admin = login(w, 'oldpw');
  assert.throws(() => w.clashDoorCheck('', '8001234'), /sign in/);
  assert.strictEqual(JSON.parse(w.clashDoorCheck(admin, '8001234')).student.entry, 'Free (competitor)');
  assert.strictEqual(JSON.parse(w.clashDoorCheck(admin, '8005678')).student.entry, 'Pay $5');
  assert.throws(() => w.clashDoorAdmit(admin, '8005678', false), /paid first/);
  w.clashDoorAdmit(admin, '8005678', true);
  const r = JSON.parse(w.clashDoorAdmit(admin, '8001234', false));
  assert.deepStrictEqual(J(r.counts), { BLACK: 0, GOLD: 1, GREY: 1, PURPLE: 0 });
  assert.throws(() => w.clashDoorAdmit(admin, '8001234', false), /already came in/);
  assert.deepStrictEqual(J(w.sendSquadNightPoints()), ['BLACK 0 → +0, GOLD 1 → +1, GREY 1 → +1, PURPLE 0 → +0']);
  assert.ok(/already sent/.test(w.sendSquadNightPoints()[0]));
});

test('Shirt designs: Generals upload to a private folder, staff approve, one changeable vote per student, own squad only', () => {
  const w = world();
  addStudentTabs(w); // Ann L. 8001234 Gold, Bo K. 8005678 Grey
  w.ensureSettings_();
  w.ensureGeneralsTabs_();
  w.ensureShirtDesignTabs_();
  const files = {};
  let folders = 0;
  w.DriveApp = {
    createFolder: () => ({ getId: () => 'FOLDER' + (++folders) + 'xxxxxxxxxxxxxxxxxxxxxxxxx', createFile: blob => { const id = 'F' + Object.keys(files).length + 'xxxxxxxxxxxxxxxxxxxxxxxxx'; files[id] = blob; return { getId: () => id }; } }),
    getFolderById: id => ({ createFile: blob => { const fid = 'F' + Object.keys(files).length + 'xxxxxxxxxxxxxxxxxxxxxxxxx'; files[fid] = blob; return { getId: () => fid }; } }),
    getFileById: id => ({ getBlob: () => files[id], getLastUpdated: () => new Date() }),
  };
  w.Utilities.base64Decode = s => Array.from(Buffer.from(s, 'base64'));
  w.Utilities.base64Encode = b => Buffer.from(b).toString('base64');
  w.Utilities.newBlob = (bytes, type, name) => ({ getBytes: () => bytes, getContentType: () => type, name });
  w.book.getSheetByName('MLC Roster').rows.push(['8007777', 'Gia P.', 'Gold', 'General', '']);
  w.book.getSheetByName('Student Board').rows.push(['8007777', 'Gia P.', 'Gold', '8', '0', '0', '0', '0', '', '0', '0', '0', '', '', '']);
  w.setSettingValue_('GENERALS_CODE', 'summit');
  const t = JSON.parse(w.clashGeneralsSignIn('8007777', 'summit')).token;
  const png = 'data:image/png;base64,' + Buffer.from('fake-png').toString('base64');
  assert.throws(() => w.clashGeneralsUploadDesign(t, 'X', 'data:text/html;base64,PGI+'), /PNG or JPG/);
  let hq = JSON.parse(w.clashGeneralsUploadDesign(t, 'Summit Lightning', png));
  hq = JSON.parse(w.clashGeneralsUploadDesign(t, 'Gold Rush', png));
  assert.deepStrictEqual(hq.designs.map(d => [d.title, d.approved]), [['Summit Lightning', false], ['Gold Rush', false]]);
  assert.strictEqual(folders, 1, 'one private folder, made on the first upload');
  const designs = w.book.getSheetByName('Shirt Designs');
  const id1 = designs.rows[1][0], id2 = designs.rows[2][0];
  assert.strictEqual(JSON.parse(w.clashShirtDesigns('8001234')).designs.length, 0, 'nothing shows before approval');
  assert.throws(() => w.clashShirtImage(id1, ''), /isn't approved/);
  assert.ok(/^data:image\/png;base64,/.test(w.clashShirtImage(id1, t)), 'the squad\'s General can see a pending design');
  designs.rows[1][6] = true; designs.rows[2][6] = true;
  assert.throws(() => w.clashShirtVote('8001234', id1), /closed/);
  w.setSettingValue_('SHIRT_VOTING', 'ON');
  let s = JSON.parse(w.clashShirtVote('8001234', id1));
  assert.deepStrictEqual([s.voted, s.designs.map(d => d.votes)], [id1, [1, 0]]);
  s = JSON.parse(w.clashShirtVote('8001234', id2));
  assert.deepStrictEqual([s.voted, s.designs.map(d => d.votes)], [id2, [0, 1]], 'a changed vote moves, not doubles');
  assert.throws(() => w.clashShirtVote('8005678', id1), /own squad/);
  assert.deepStrictEqual(JSON.parse(w.clashShirtDesigns('8005678')).designs, [], 'other squads don\'t see Gold\'s designs');
  assert.strictEqual(designs.rows[2][7], 1, 'the Votes column stays current for staff');
});

test('Privacy: the public site and TV never show a student name on behavior rows; positive rows show "First L."; admin saves keep the real names', () => {
  const w = world();
  w.ensureSettings_();
  const ev = w.book.getSheetByName('events');
  ev.rows.push([140, 'Trail Journal Growth — Jamie Doe', 'trail_journal', '2026-10-20', 'High insight reflection, staff-approved', '', 0, 1, 0, 0],
    [141, 'Trait Dough turn-in: Alex Sam Roe', 'trait_dough', '2026-10-21', '2 bill(s), team M', '', 0, 0, 2, 0],
    [142, 'Mountaineer Mindset Summit: Pat Lee', 'mountaineer_mindset', '2026-10-22', 'Oct Grit (Applying), HR 12, approved by staff', '', 1, 0, 0, 0]);
  const pub = JSON.parse(w.clashLoad()).value.events;
  const byId = id => pub.find(e => e.id === id);
  assert.deepStrictEqual([byId(140).name, byId(140).note], ['Trail Journal', ''], 'behavior row: label only');
  assert.strictEqual(byId(141).name, 'Trait Dough turn-in: Alex R.');
  assert.strictEqual(byId(142).name, 'Mountaineer Mindset Summit: Pat L.');
  assert.ok(!JSON.stringify(pub).includes('Jamie') && !JSON.stringify(pub).includes('Doe'), 'no trace of the name anywhere');
  w.setSettingValue_('TV_SHOW_NAMES', 'OFF');
  assert.strictEqual(JSON.parse(w.clashLoad()).value.events.find(e => e.id === 141).name, 'Trait Dough turn-in');
  assert.ok(!JSON.stringify(JSON.parse(w.clashTvFeed())).includes('Jamie'), 'TV feed too');
  // Admin sees the full rows.
  const t = login(w, 'oldpw');
  assert.strictEqual(JSON.parse(w.clashLoad(t)).value.events.find(e => e.id === 140).name, 'Trail Journal Growth — Jamie Doe');
  // A page that loaded publicly, then signed in and saved: real names kept, nothing duplicated.
  const D = JSON.parse(w.clashLoad()).value;
  const sync = { seen: D.events.map(e => e.id + '|' + e.name) };
  D.events.push({ id: 150, name: 'New admin event', type: 'event', date: '2026-10-25', note: '', pts: { BLACK: 5, GOLD: 0, GREY: 0, PURPLE: 0 } });
  w.clashSave(t, JSON.stringify(D), JSON.stringify(sync));
  const rows = ev.rows.slice(1);
  assert.strictEqual(rows.filter(r => r[0] === 140).length, 1, 'no duplicate row');
  assert.strictEqual(rows.find(r => r[0] === 140)[1], 'Trail Journal Growth — Jamie Doe');
  assert.strictEqual(rows.find(r => r[0] === 140)[4], 'High insight reflection, staff-approved', 'note kept');
  assert.strictEqual(rows.find(r => r[0] === 141)[1], 'Trait Dough turn-in: Alex Sam Roe');
  assert.ok(rows.some(r => r[1] === 'New admin event'));
});

test('school calendar: days off on an editable tab, synced from a district iCal feed, school-day counts', () => {
  const w = world();
  w.ensureSchoolCalendarTab_();
  const tab = w.book.getSheetByName('School Calendar');
  assert.ok(tab.rows.length > 25 && tab.rows.some(r => r[0] === '2026-11-26'), 'seeded with this year\'s days off');
  tab.rows.push(['2027-02-02', 'Snow day', '']);
  let cal = J(w.schoolCalendar_());
  assert.ok(cal.noSchool.includes('2027-02-02') && cal.noSchool.includes('2026-11-26'));
  // District feed: a snow day and a half day; only the day off is added, once.
  const ics = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270203\r\nDTEND;VALUE=DATE:20270204\r\nSUMMARY:Emergency Closing - Snow\r\nEND:VEVENT\r\n' +
    'BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270205\r\nSUMMARY:Half Day - Early Dismissal\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261126\r\nSUMMARY:Thanksgiving Holiday\r\nEND:VEVENT\r\nEND:VCALENDAR';
  w.UrlFetchApp = { fetch: () => ({ getContentText: () => ics }) };
  w.setSettingValue_('SCHOOL_CALENDAR', 'https://district.example/cal.ics');
  w.setSettingValue_('SCHOOL_START', '2026-08-31'); w.setSettingValue_('LAST_DAY', '2027-06-09');
  const added = J(w.syncSchoolCalendar_());
  assert.deepStrictEqual(added.map(a => a[0]), ['2027-02-03'], 'snow day added; half day skipped; Thanksgiving already there');
  assert.deepStrictEqual(J(w.syncSchoolCalendar_()), [], 'running again adds nothing');
  cal = J(w.schoolCalendar_());
  assert.deepStrictEqual([cal.start, cal.end], ['2026-08-31', '2027-06-09']);
  assert.ok(JSON.parse(w.clashLoad()).value.schoolCalendar.noSchool.includes('2027-02-03'), 'the page gets the list');
  // The page's counts: Mon Nov 23 - Fri Nov 27 is break, so from Sat Nov 21 the next school day is Tue Dec 1.
  const app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  const pick = name => app.slice(app.indexOf('function ' + name), app.indexOf('\n}', app.indexOf('function ' + name)) + 2);
  const page = { D: { schoolCalendar: cal }, SCHOOL_HOLIDAYS_2627: new Set(), Date, String, Set, Array };
  vm.createContext(page);
  vm.runInContext(['noSchoolDays', 'localYmd', 'countSchoolDays'].map(pick).join('\n'), page);
  assert.strictEqual(page.countSchoolDays('2026-11-22', '2026-12-01'), 1, 'only Tue Dec 1 (Mon Nov 30 is still break)');
  assert.strictEqual(page.countSchoolDays('2026-11-02', '2026-11-06'), 5, 'a full week');
  assert.strictEqual(page.countSchoolDays('2027-02-01', '2027-02-05'), 3, 'snow days off');
});

test('thaw: a Peaks Freeze needs every group goal and staff sign-off; a Fun Freeze cashes out by tier, melts at Thaw By', () => {
  const w = world();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n);
  w.ensureFreezeTab_();
  const fz = w.book.getSheetByName('Point Freezes');
  assert.deepStrictEqual(fz.rows[0].slice(5), ['Kind', 'Thaw Goals', 'Thaw By', 'Staff Sign-off', 'Thawed', 'Second Chance']);
  // Peaks: GOLD must earn 10 points together, 50% must pitch in, and have an advisor reflection.
  fz.rows.push(['GOLD', ago(3), '', 'Peaks expectations as a squad', 'Mr. S', 'Peaks', 'points: 10; everyone: 50%; Squad reflection with advisor', '', false, '', '']);
  const ev = w.book.getSheetByName('events');
  ev.rows.push([201, 'Trait Dough: Ann L.', 'trait_dough', ago(1), '', '', 0, 12, 0, 0]);
  // Two GOLD students, both pitched in since the freeze began (made-up names).
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Bills This Week', 'Trait Dough Wins', 'Mindset Summits', 'Trail Journal Growth', 'STAR Growth Points', 'Shout-outs', 'Streak (weeks)', 'Badges', 'Last Contribution', 'Updated'],
    ['8001111', 'Ann L.', 'Gold', '7', '', '', '', '', '', '', '', '', '', ago(1), ''], ['8002222', 'Ed P.', 'Gold', '8', '', '', '', '', '', '', '', '', '', ago(2), '']];
  let d = J(w.freezeDetail_('GOLD'));
  assert.strictEqual(d.kind, 'Peaks');
  assert.deepStrictEqual(d.goals.map(g => g.met), [true, true, false], '12 frozen points, everyone pitched in, staff goal waits on sign-off');
  assert.strictEqual(d.ready, false);
  w.checkThaws_();
  assert.ok(w.freezeToday_('GOLD'), 'still frozen without the sign-off');
  fz.rows[1][8] = true;
  assert.strictEqual(J(w.freezeDetail_('GOLD')).ready, true);
  w.checkThaws_();
  assert.strictEqual(w.freezeToday_('GOLD'), null, 'thawed together');
  assert.ok(/^Thawed together/.test(fz.rows[1][9]));
  assert.ok(!ev.rows.some(r => r[2] === 'freeze_thaw'), 'a Peaks thaw gives nothing back');
  // Fun: GREY's goal is 5 points; 11 frozen out = past twice the goal = 50% back.
  fz.rows.push(['GREY', ago(2), '', 'Freeze card from the Wheel', 'Mr. S', 'Fun', 'points: 5', w.ymdShift_(today, 3), false, '', '']);
  ev.rows.push([202, 'Poll', 'daily_poll', ago(1), '', '', 0, 0, 11, 0]);
  d = J(w.freezeDetail_('GREY'));
  assert.deepStrictEqual([d.kind, d.pct, d.iced, d.cash], ['Fun', 50, 11, 6]);
  assert.deepStrictEqual(d.tiers.map(t => t.reached), [true, true, false]);
  // A General cashes out: +6 back as a freeze_thaw event, and the freeze ends.
  w.CacheService.getScriptCache().put('hq-tok', JSON.stringify({ id: '8005678', name: 'Bo K.', squad: 'GREY' }));
  w.clashGeneralsHq = () => '{}';
  w.clashGeneralsCashOut('tok');
  const back = ev.rows.find(r => r[2] === 'freeze_thaw');
  assert.ok(back && back[8] === 6 && back[3] === today, 'GREY gets 6 points back today');
  assert.strictEqual(w.freezeToday_('GREY'), null);
  assert.strictEqual(J(w.squadTotals_()).GREY >= 6, true, 'the points back count (not frozen)');
  // Fun that melts: PURPLE's Thaw By passed with nothing reached.
  fz.rows.push(['PURPLE', ago(5), '', 'Freeze card', 'Mr. S', 'Fun', 'points: 50', ago(1), false, '', '']);
  w.checkThaws_();
  assert.ok(/^Melted/.test(fz.rows[3][9]) && w.freezeToday_('PURPLE') === null, 'melted at Thaw By, nothing back');
  // Second chance moves Thaw By once.
  fz.rows.push(['BLACK', ago(1), '', 'Freeze card', 'Mr. S', 'Fun', 'points: 50', today, false, '', '']);
  w.CacheService.getScriptCache().put('hq-tok2', JSON.stringify({ id: '8000001', name: 'Cy R.', squad: 'BLACK' }));
  w.clashGeneralsSecondChance('tok2');
  assert.ok(fz.rows[4][7] > today && /^Used/.test(fz.rows[4][10]));
  assert.throws(() => w.clashGeneralsSecondChance('tok2'), /already used/);
});

test('freeze update: votes thaw goal, January fresh start (Peaks ends, Fun cashes out, the day itself counts, once), student release, meeting slides', () => {
  const w = world();
  w.ensureSettings_(); w.ensureFreezeTab_(); w.ensurePollTabs_();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n);
  const fz = w.book.getSheetByName('Point Freezes'), ev = w.book.getSheetByName('events'), votes = w.book.getSheetByName('Poll Votes');
  w.book.insertSheet('Student Board').rows = [['800#', 'Squad', 'Last Contribution'], ['8001111', 'Gold', ''], ['8002222', 'Purple', '']];
  // Votes goal: poll and Pulse votes since the freeze began.
  fz.rows.push(['GOLD', ago(5), '', 'Peaks', 'Mr. S', 'Peaks', 'votes: 3; points: 1', '', false, '', '']);
  votes.rows.push([2, ago(9), '8001111', 'GOLD', 'A', ''], [2, ago(2), '8001111', 'GOLD', 'A', ''], [3, ago(1), '8001111', 'GOLD', 'B', ''], [3, ago(1), '8002222', 'PURPLE', 'B', '']);
  let d = J(w.freezeDetail_('GOLD'));
  assert.deepStrictEqual(d.goals[0], { text: 'Cast 3 poll and Pulse votes', type: 'votes', have: 2, need: 3, met: false }, 'only GOLD\'s votes since the freeze began');
  // PURPLE: a Fun Freeze with 12 points frozen (goal 5: past twice = 50%).
  fz.rows.push(['PURPLE', ago(4), '', 'Wheel', 'Mr. S', 'Fun', 'points: 5', w.ymdShift_(today, 9), false, '', '']);
  ev.rows.push([601, 'Spirit', 'event', ago(2), '', '', 0, 0, 0, 12]);
  w.readEventsTab_(); // freezes zero the row and note it
  // A freeze set on/after the fresh start is untouched.
  fz.rows.push(['GREY', today, '', 'new one', 'Mr. S', 'Peaks', '', '', false, '', '']);
  // Fresh start today: points earned today count even before the check runs.
  w.setSettingValue_('FRESH_START', today);
  ev.rows.push([602, 'Fresh day', 'event', today, '', '', 0, 4, 0, 0]);
  assert.strictEqual(w.freezeToday_('GOLD'), null, 'the window stops the day before the fresh start');
  assert.strictEqual(J(w.readEventsTab_()).find(e => e.id === 602).pts.GOLD, 4, 'fresh-start day points count for GOLD');
  const lines = J(w.checkThaws_());
  assert.ok(lines.some(l => /^GOLD: Fresh start/.test(l)) && lines.some(l => /^PURPLE: Fresh start .*cashed out 50% \(\+6\)/.test(l)), lines.join(' | '));
  assert.strictEqual(fz.rows[1][2], ago(1));
  assert.ok(/^Fresh start/.test(fz.rows[1][9]));
  const back = ev.rows.filter(r => r[2] === 'freeze_thaw');
  assert.strictEqual(back.length, 1);
  assert.strictEqual(back[0][9], 6, 'PURPLE gets 50% of 12 back');
  assert.ok(w.freezeToday_('GREY'), 'a freeze set on the fresh-start day stays');
  assert.deepStrictEqual(J(w.checkThaws_()).filter(l => /Fresh/.test(l)), [], 'once only');
  // Before the date nothing happens.
  w.setSettingValue_('FRESH_START', w.ymdShift_(today, 30));
  assert.deepStrictEqual(J(w.applyFreshStart_(null)), []);
  // The student release (read aloud) says it plainly.
  const rel = w.freezeRelease_();
  assert.ok(/no squad ever loses points/.test(rel) && /Peaks Freeze/.test(rel) && /Fun Freeze/.test(rel) && /poll and Pulse vote/.test(rel) && /starts fresh/.test(rel), rel);
  // Meeting slides data: the fresh-start slides show near FRESH_START; 2x zones listed.
  w.setSettingValue_('FRESH_START', w.ymdShift_(today, 7));
  w.ensureGameTabs_();
  const m = J(w.meetingData_('GOLD'));
  assert.ok(m.fresh && m.fresh.date === w.ymdShift_(today, 7));
  assert.ok(m.doubles.some(z => z.zone === 'Gym 2' && z.mult === 2) && m.doubles.some(z => z.zone === 'Gym 1') && !m.doubles.some(z => z.zone === '70s Hall' || z.zone === 'Media Center'));
});

test('game layer: map claims, wing bonus, chance cards + Flip Three, Hot Streak, round goals, monster, tickets, My Climb sign-in', () => {
  const w = world();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n);
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_();
  w.ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }) };
  // This test plays the rolling-window rules (the set before the monthly rules, which have their own test).
  w.writeRowsByHeader_(w.book.getSheetByName('Conquest Rules'), [
    { Show: true, Rule: 'Full Climb', Method: 'most points', Counts: '*', 'Window Days': 14 },
    { Show: true, Rule: 'Game Day', Method: 'most points', Counts: 'mayhem, gaming, field, duel_bonus', 'Window Days': 21 },
    { Show: true, Rule: 'Poll Turnout', Method: 'most points', Counts: 'daily_poll', 'Window Days': 14 },
    { Show: true, Rule: 'Trait Dough Drive', Method: 'most points', Counts: 'trait_dough', 'Window Days': 14 },
    { Show: true, Rule: 'Growth Grind', Method: 'most points', Counts: 'star_growth, mountaineer_mindset', 'Window Days': 30 },
    { Show: true, Rule: 'Shout-out Storm', Method: 'most entries', Counts: 'shout, trait_dough', 'Window Days': 14 },
    { Show: true, Rule: 'Lunch Battles', Method: 'most points', Counts: 'lunch, mayhem_week', 'Window Days': 21 },
    { Show: true, Rule: 'Siege', Method: 'most points', Counts: '*', 'Window Days': 14, 'Must Border': true, 'Defense %': 25, 'Far Attack %': 75 },
    { Show: true, Rule: 'Staff Pick', Method: 'staff pick' }]);
  const oldRule = { 'Gym 2': 'Game Day', 'Gym 1': 'Game Day', Cafeteria: 'Full Climb', 'Music Wing': 'Poll Turnout', Auditorium: 'Shout-out Storm', '50s Hall': 'Trait Dough Drive',
    '60s Hall': 'Siege', 'Media Center': 'Growth Grind', 'Front Office': 'Staff Pick', '70s Hall': 'Lunch Battles', '80s Hall': 'Siege', '90s Hall': 'Trait Dough Drive' };
  w.writeRowsByHeader_(w.book.getSheetByName('Map Zones'), J(w.sheetRows_('Map Zones')).map(r => Object.assign(r, { 'Conquer By': oldRule[r.Zone], Multiplier: '' })));
  // Students (made-up names) with emails and attendance from Climb-er.
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Bills This Week', 'Trait Dough Wins', 'Mindset Summits', 'Trail Journal Growth', 'STAR Growth Points', 'Shout-outs', 'Ambassador Buddies', 'Streak (weeks)', 'Badges', 'Last Contribution', 'Updated', 'Attendance %', 'Email'],
    ['8001111', 'Ann L.', 'Gold', '7', '4', '1', '0', '1', '', '2', '0', '0', '2', '', ago(1), '', '96', 'ann.l@easdpa.org'],
    ['8002222', 'Ed P.', 'Gold', '8', '0', '0', '0', '0', '', '0', '1', '0', '0', '', '', '', '90', 'ed.p@easdpa.org'],
    ['8003333', 'Cy R.', 'Grey', '7', '1', '0', '0', '0', '', '0', '0', '0', '0', '', ago(3), '', '', '']];
  const ev = w.book.getSheetByName('events');
  // GOLD wins the poll zone and everything overall; GREY wins the Trait Dough zones (building map).
  ev.rows.push([301, 'Daily Poll', 'daily_poll', ago(2), '', '', 0, 9, 2, 0], [302, 'Trait Dough: Cy R.', 'trait_dough', ago(1), '', '', 0, 0, 5, 0]);
  let zones = J(w.mapZones_(null, true));
  const z = name => zones.find(x => x.zone === name);
  assert.strictEqual(z('Music Wing').holder, 'GOLD');
  assert.strictEqual(z('50s Hall').holder, 'GREY');
  assert.strictEqual(z('Cafeteria').holder, 'GOLD', 'King of the Mountain (the Cafeteria) = most points overall');
  // King of the hill: a tie doesn't take it away.
  ev.rows.push([303, 'Trait Dough: Ann L.', 'trait_dough', ago(1), '', '', 0, 5, 0, 0]);
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('50s Hall').holder, 'GREY', 'tie: the holder keeps it');
  // A wing held whole pays again: give GOLD all of The Arts.
  const mz = w.book.getSheetByName('Map Zones');
  mz.rows.forEach(r => { if (r[2] === 'The Arts') r[10] = 'GOLD'; });
  w.setSettingValue_('GAME_AWARDS', 'ON');
  w.props['game-paid-week'] = 'old';
  w.gameTick();
  const terr = ev.rows.filter(r => r[2] === 'territory');
  const goldTerr = terr.find(r => r[7] > 0);
  // GOLD: Cafeteria (summit) 5x2 + Music Wing 3 + Auditorium 3 + 60s and 80s Halls 3+3 (Siege: a squad with
  // no zones lands anywhere) + The Arts again (3+3) = 28, + 1 per zone from Switchback Builders = 33.
  assert.strictEqual(goldTerr[7], 33, 'zones, the Summit doubled, the wing paid twice, +5 from the Switchback Builders engine power (5 zones)');
  w.gameTick();
  assert.strictEqual(ev.rows.filter(r => r[2] === 'territory').length, terr.length, 'paid once a week');
  // Chance cards: a General draws one a week.
  const cache = w.CacheService.getScriptCache();
  cache.put('hq-g1', JSON.stringify({ id: '8001111', name: 'Ann L.', squad: 'GOLD' }));
  w.clashGeneralsHq = () => '{}';
  const drew = JSON.parse(w.clashGeneralsDrawCard('g1')).drew;
  assert.ok(drew && drew.card);
  assert.throws(() => w.clashGeneralsDrawCard('g1'), /already drew/);
  // Flip Three: GREY flips three; a card that comes up twice busts (here every card is the same).
  const cards = w.book.getSheetByName('Chance Cards');
  cards.rows.forEach((r, i) => { if (i) r[0] = r[1] === 'Lucky Switchback'; });
  const hand = w.book.getSheetByName('Squad Hand');
  hand.rows.push(['GOLD', 'Flip Three', 'flip_three', 0, today, 'Held', '']);
  const flipped = JSON.parse(w.clashGeneralsPlayCard('g1', hand.rows.length, 'GREY')).flipped;
  assert.deepStrictEqual(flipped.map(f => f.status), ['Busted', 'Busted', 'Busted'], 'three of the same card: all bust, no points lost');
  assert.throws(() => w.clashGeneralsPlayCard('g1', hand.rows.length, 'GREY'), /isn't in your hand/);
  // Hot Streak: GOLD topped poll turnout three finished days in a row, then banks it.
  const polls = w.book.getSheetByName('Daily Polls'), votes = w.book.getSheetByName('Poll Votes');
  [3, 2, 1].forEach(n => {
    polls.rows.push([true, ago(n), 'This or That', 'Q' + n, 'A | B', '', 1, 1, '', '']);
    const id = polls.rows.length;
    votes.rows.push([id, ago(n), '8001111', 'GOLD', 'A', ''], [id, ago(n), '8002222', 'GOLD', 'B', ''], [id, ago(n), '8003333', 'GREY', 'A', '']);
  });
  const st = J(w.hotStreaks_());
  assert.strictEqual(st.GOLD.length, 3);
  assert.strictEqual(st.GREY.length, 0);
  w.clashGeneralsBankStreak('g1');
  assert.ok(ev.rows.some(r => r[2] === 'streak_bank' && r[7] === 6), '3 days banks 4 points, +2 from the Rope Team engine power (GOLD holds a whole wing)');
  assert.strictEqual(J(w.hotStreaks_()).GOLD.length, 0, 'the streak starts over after banking');
  // Round goal that ended yesterday: places get prizes once.
  const rg = w.book.getSheetByName('Round Goals');
  rg.rows.push([true, ago(10), ago(1), 'Most voters', 'voters', 8, 5, 3, '', '']);
  w.gameTick();
  const rgEv = ev.rows.find(r => r[2] === 'round_goal' && /Most voters/.test(r[1]));
  assert.ok(rgEv && rgEv[7] === 8 && rgEv[8] === 5, 'GOLD 1st, GREY 2nd');
  // The Opponent (was Monster of the Month): hidden until shown; defeated together.
  assert.strictEqual(w.monster_(), null, 'seeded monsters start hidden');
  const mon = w.book.getSheetByName('Opponents');
  mon.rows.push([true, ago(5), w.ymdShift_(today, 5), 'Test Beast', 'Grr', '', 'voters: 9', 2, '']);
  assert.ok(J(w.monster_()).defeated, '9 votes this week defeats it');
  w.gameTick();
  assert.strictEqual(ev.rows.filter(r => r[2] === 'monster').length, 1);
  w.setSettingValue_('OPPONENT_VISIBLE', 'OFF');
  assert.strictEqual(w.monster_(), null, 'one switch hides it everywhere');
  // My Climb is school-day only: 7:00 to 4:00, weekdays not on the School Calendar.
  w.ensureSchoolCalendarTab_();
  assert.strictEqual(w.climbOpen_(new Date('2026-11-02T10:00:00Z')), true, 'Monday 10:00');
  assert.strictEqual(w.climbOpen_(new Date('2026-11-02T06:30:00Z')), false, 'before 7');
  assert.strictEqual(w.climbOpen_(new Date('2026-11-02T16:00:00Z')), false, 'at 4 it closes');
  assert.strictEqual(w.climbOpen_(new Date('2026-11-07T12:00:00Z')), false, 'Saturday');
  assert.strictEqual(w.climbOpen_(new Date('2026-11-26T12:00:00Z')), false, 'Thanksgiving (School Calendar)');
  w.setSettingValue_('MY_CLIMB_HOURS', '00:00-23:59'); w.setSettingValue_('MY_CLIMB_SCHOOL_DAYS', 'OFF'); // the rest of this test runs any time
  // My Climb: Ann signs in with her school account.
  w.Session.getActiveUser = () => ({ getEmail: () => 'Ann.L@easdpa.org' });
  let me = JSON.parse(w.clashMe());
  assert.strictEqual(me.me.id, '8001111');
  const att = me.metrics.find(m => m.key === 'attendance');
  assert.deepStrictEqual([att.me, att.squadAvg], [96, 93], 'her attendance next to the GOLD average');
  assert.strictEqual(me.mascot.animal, 'Cottontail rabbit');
  w.Session.getActiveUser = () => ({ getEmail: () => 'someone@else.org' });
  assert.throws(() => w.clashMe(), /NOT_FOUND/);
  w.Session.getActiveUser = () => ({ getEmail: () => '' });
  assert.throws(() => w.clashMe(), /SIGN_IN/);
  // Staff preview needs an admin session.
  assert.throws(() => w.clashMe('8001111', 'nope'));
  const tok = login(w, 'oldpw');
  // Destination tickets: draw three, keep one; finishing it pays the squad once.
  const offer = JSON.parse(w.clashMeDrawTickets('8001111', tok)).offer;
  assert.strictEqual(offer.length, 3);
  const td = w.book.getSheetByName('Destination Tickets');
  td.rows.push([true, 'Poll Pal', 'Vote once.', 'polls: 1', 3]);
  cache.put('tickets-8001111', JSON.stringify(['Poll Pal']));
  me = JSON.parse(w.clashMeKeepTickets(['Poll Pal'], '8001111', tok));
  assert.strictEqual(me.tickets.find(t => t.ticket === 'Poll Pal').status, 'Holding');
  votes.rows.push([99, today, '8001111', 'GOLD', 'A', '']);
  me = JSON.parse(w.clashMe('8001111', tok));
  assert.strictEqual(me.tickets.find(t => t.ticket === 'Poll Pal').status, 'Completed');
  assert.ok(ev.rows.some(r => r[2] === 'destination_ticket' && r[7] === 3 && /Ann L\./.test(r[1])));
  JSON.parse(w.clashMe('8001111', tok));
  assert.strictEqual(ev.rows.filter(r => r[2] === 'destination_ticket').length, 1, 'paid once');
  // My climber: only allowed choices are saved; gear follows what she's done.
  assert.deepStrictEqual(JSON.parse(w.clashMeSaveLook({ fur: 2, eyes: 99, hat: 1 }, '8001111', tok)).look, { fur: 2, eyes: 0, mood: 0, hat: 1, accent: 0 });
  me = JSON.parse(w.clashMe('8001111', tok));
  assert.ok(me.gear.find(g => g.gear === 'boots').have && !me.gear.find(g => g.gear === 'lantern').have);
  // The public site never gets other students' numbers.
  assert.ok(!/8002222|ed\.p@/.test(w.clashGame()));
});

test('conquest: rules from the Sheet, Risk borders + defense edge, staff pick, entries, battle log, admin map editor, building swap', () => {
  const w = world();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n);
  w.ensureSettings_(); w.ensureGameTabs_();
  const ev = w.book.getSheetByName('events'), mz = w.book.getSheetByName('Map Zones');
  // A small map: West | Middle | East in a row, plus Island (not touching) joined to West by Borders.
  const zoneRows = [
    { Show: true, Zone: 'West', Wing: 'Row', 'Conquer By': 'Open', 'Weekly Points': 3, X: 0, Y: 0, W: 2, H: 2 },
    { Show: true, Zone: 'Middle', Wing: 'Row', 'Conquer By': 'Siege', 'Weekly Points': 3, X: 2, Y: 0, W: 2, H: 2 },
    { Show: true, Zone: 'East', Wing: 'Row', 'Conquer By': 'Open', 'Weekly Points': 3, X: 4, Y: 0, W: 2, H: 2, Holder: 'PURPLE' },
    { Show: true, Zone: 'Island', 'Conquer By': 'Count', 'Weekly Points': 2, X: 8, Y: 5, W: 1, H: 1, Borders: 'west' },
    { Show: true, Zone: 'Office', 'Conquer By': 'Pick', X: 0, Y: 4, W: 1, H: 1, Holder: 'BLACK' },
  ];
  w.writeRowsByHeader_(mz, zoneRows);
  w.writeRowsByHeader_(w.book.getSheetByName('Conquest Rules'), [
    { Show: true, Rule: 'Open', Method: 'most points', Counts: 'trait_dough', 'Window Days': 7 },
    { Show: true, Rule: 'Siege', Method: 'most points', Counts: '*', 'Window Days': 7, 'Must Border': true, 'Defense %': 50 }, // no Far Attack: next door only
    { Show: true, Rule: 'Count', Method: 'most entries', Counts: 'shout' },
    { Show: true, Rule: 'Pick', Method: 'staff pick' },
  ]);
  // GOLD tops Trait Dough (West, East); GREY tops everything overall and holds nothing yet.
  ev.rows.push([401, 'Trait Dough', 'trait_dough', ago(1), '', '', 0, 6, 2, 0], [402, 'Kickoff', 'event', ago(1), '', '', 0, 0, 30, 0],
    [403, 'Shout-out', 'shout', ago(1), '', '', 0, 1, 0, 0], [404, 'Shout-out', 'shout', ago(2), '', '', 0, 1, 0, 0], [405, 'Shout-out', 'shout', ago(1), '', '', 0, 0, 9, 0]);
  let zones = J(w.mapZones_(null, true));
  const z = n => zones.find(x => x.zone === n);
  assert.strictEqual(z('West').holder, 'GOLD');
  assert.strictEqual(z('East').holder, 'GOLD', 'Trait Dough: GOLD 6 beats the holder PURPLE 0');
  assert.strictEqual(z('Middle').holder, 'GREY', 'a squad with no zones can land anywhere, even a Siege zone');
  assert.strictEqual(z('Island').holder, 'GOLD', 'most entries: GOLD 2 shout-outs beats GREY 1 (even though GREY earned 9 points)');
  assert.strictEqual(z('Office').holder, 'BLACK', 'staff pick never changes on its own');
  assert.deepStrictEqual(z('Island').neighbors, ['West'], 'Borders joins zones that do not touch');
  assert.deepStrictEqual(z('Middle').neighbors.slice().sort(), ['East', 'West']);
  assert.ok(!z('West').neighbors.includes('Office'), 'boxes that do not touch are not neighbors');
  const battles = w.book.getSheetByName('Map Battles').rows.slice(1);
  assert.ok(battles.some(b => b[1] === 'East' && b[2] === 'GOLD' && b[3] === 'PURPLE' && b[4] === 'Open'), 'captures are logged');
  // Siege: GOLD (next to Middle) now out-earns GREY, but needs 50% more than GREY to take it.
  ev.rows.push([406, 'Spirit', 'event', ago(1), '', '', 0, 34, 0, 0]); // GOLD 42 vs GREY 41: not enough (needs 61.5)
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Middle').holder, 'GREY', 'defense edge: 42 is not 50% more than 41');
  ev.rows.push([407, 'Spirit 2', 'event', ago(1), '', '', 0, 20, 0, 0]); // GOLD 62 > 61.5
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Middle').holder, 'GOLD', 'past the defense edge, a neighbor takes it');
  // Must Border: BLACK holds only the Office (not next to Middle) and can't attack it however much it earns.
  w.writeRowsByHeader_(mz, zoneRows.map(r => Object.assign({}, r, r.Zone === 'West' || r.Zone === 'East' ? { Holder: 'GOLD' } : {})));
  ev.rows.push([408, 'Black Out', 'event', ago(1), '', '', 500, 0, 0, 0]);
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(z('Middle').holder, 'GOLD', 'BLACK leads but does not border Middle; GOLD is the best squad that does');
  // Far Attack: with it set, a squad from farther away can take a Siege zone, but needs the bigger lead.
  const sieges = w.book.getSheetByName('Conquest Rules');
  const farCol = sieges.rows[0].indexOf('Far Attack %');
  assert.ok(farCol > -1);
  sieges.rows.forEach(r => { if (r[1] === 'Siege') r[farCol] = 1000; });
  w.writeRowsByHeader_(mz, zoneRows.map(r => Object.assign({}, r, r.Zone === 'Middle' ? { Holder: 'GOLD' } : r.Zone === 'West' || r.Zone === 'East' ? { Holder: 'GOLD' } : {})));
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(z('Middle').holder, 'GOLD', 'BLACK 500 from afar is not 1000% more than GOLD 62');
  sieges.rows.forEach(r => { if (r[1] === 'Siege') r[farCol] = 75; });
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(z('Middle').holder, 'BLACK', 'BLACK 500 from afar is more than 75% over GOLD 62');
  // Both ways: GOLD (next door) takes it back with just the 50% edge, not the far bar.
  w.writeRowsByHeader_(mz, zoneRows.map(r => Object.assign({}, r, r.Zone === 'Middle' ? { Holder: 'BLACK' } : r.Zone === 'West' || r.Zone === 'East' ? { Holder: 'GOLD' } : {})));
  ev.rows.push([409, 'Comeback', 'event', ago(1), '', '', 0, 700, 0, 0]); // GOLD 762 > BLACK 500 x 1.5 = 750
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(z('Middle').holder, 'GOLD', 'next door only needs the Defense edge');
  // Open zone: a far squad must beat the best squad next door by the far bar.
  w.writeRowsByHeader_(mz, zoneRows.map(r => Object.assign({}, r, r.Zone === 'West' || r.Zone === 'East' ? { Holder: 'GOLD' } : {})));
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(z('Middle').holder, 'GOLD', 'BLACK 500 from afar does not beat GOLD 762 next door');
  // The page payload: grid fits the zones, rules explained, recent battles.
  const pay = J(w.mapPayload_(null));
  assert.deepStrictEqual(pay.grid, { cols: 12, rows: 8 });
  assert.ok(pay.rules.find(r => r.rule === 'Siege' && r.border && r.defense === 50 && r.far === 75 && r.zones.includes('Middle')));
  assert.ok(pay.battles.length >= 1 && pay.battles[0].zone);
  assert.strictEqual(pay.style, 'puzzle');
  // Admin map editor: needs a signed-in admin, round-trips zones and rules, a staff-set holder starts today.
  assert.throws(() => w.clashMapLoad('nope'));
  assert.throws(() => w.clashMapSave('nope', '{}'));
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const loaded = JSON.parse(w.clashMapLoad('T'));
  assert.strictEqual(loaded.zones.length, 5);
  assert.ok(loaded.building.zones.length >= 10 && loaded.methods.includes('staff pick'));
  const west = loaded.zones.find(x => x.zone === 'West');
  west.x = 1; west.zone = 'West Wing'; loaded.zones.find(x => x.zone === 'Office').holder = 'GREY';
  loaded.rules.push({ show: true, rule: 'New Idea', text: 'Most poll points', method: 'most points', counts: 'daily_poll', days: 10, border: false, defense: 0 });
  w.clashMapSave('T', JSON.stringify(loaded));
  const again = JSON.parse(w.clashMapLoad('T'));
  assert.strictEqual(again.zones.find(x => x.zone === 'West Wing').x, 1);
  assert.strictEqual(again.zones.find(x => x.zone === 'Office').holder, 'GREY');
  assert.strictEqual(again.zones.find(x => x.zone === 'Office').since, today, 'a staff-set holder starts today');
  assert.ok(again.rules.find(r => r.rule === 'New Idea' && r.days === 10));
  loaded.rules.push({ rule: 'new idea' });
  assert.throws(() => w.clashMapSave('T', JSON.stringify(loaded)), /Two rules/);
  // An older Map Zones tab (no Conquer By / Borders) gets the columns; the building swap keeps old rules.
  const w2 = world(); w2.ensureSettings_();
  const old = w2.book.insertSheet('Map Zones');
  old.rows = [['Show', 'Zone', 'Wing', 'Summit', 'Claimed By', 'Weekly Points', 'X', 'Y', 'W', 'H', 'Holder', 'Since'], [true, 'The Summit', 'Summit', true, '*', 5, 5, 0, 2, 2, 'GOLD', '2026-11-03']];
  w2.ensureGameTabs_();
  assert.deepStrictEqual(old.rows[0].slice(-4), ['Conquer By', 'Borders', 'Multiplier', 'Locked']);
  assert.strictEqual(J(w2.mapZones_(null, false))[0].holder, 'GOLD', 'old zones keep working with no Conquer By');
  w2.book.getSheetByName('Conquest Rules').rows.push([true, 'My Rule', '', 'most points', '*', 7, false, 0]);
  w2.applyBuildingMap_();
  assert.ok(old.rows.slice(1).some(r => r[1] === 'Cafeteria'));
  assert.ok(!old.rows.slice(1).some(r => r[1] === 'The Summit'));
  assert.ok(w2.book.getSheetByName('Conquest Rules').rows.some(r => r[1] === 'My Rule'));
  // The staff guide tab comes with it, headings without their marker.
  const guide = w2.book.getSheetByName('How The Map Works').rows.map(r => r[0]);
  assert.ok(guide.includes('WHAT OWNING PAYS (THE MULTIPLIERS)') && guide.some(t => /WING_MULTIPLIER/.test(t)) && guide.some(t => /Far Attack %/.test(t)));
  assert.ok(!guide.some(t => /^## /.test(t)));
  w2.setupClimbGuideTab_();
  assert.ok(w2.book.getSheetByName('How My Climb Works').rows.some(r => /EVOLUTION BOOSTS/.test(r[0])));
});

test('monthly zones: last calendar month, highest/lowest numbers from Squad Monthly (Climb-er), per 100, waits for every squad, Multiplier pays, staff challenge, menu', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_();
  w.setSettingValue_('POLL_APPROVAL', 'OFF'); // votes typed straight onto Poll Votes count here
  w.book.getSheetByName('metrics').rows.splice(1); // no metrics tab numbers: this test is about Squad Monthly
  const lm = w.monthBounds_(-1), ym = lm[0].slice(0, 7), mid = lm[0].slice(0, 8) + '15', thisMonth = w.todayYmd_();
  const ev = w.book.getSheetByName('events'), mz = w.book.getSheetByName('Map Zones');
  // A fresh setup seeds the monthly set: every building zone points at its monthly rule.
  const seeded = J(w.sheetRows_('Map Zones'));
  assert.strictEqual(seeded.find(r => r.Zone === 'Front Office')['Conquer By'], 'Staff Challenge');
  assert.strictEqual(seeded.find(r => r.Zone === 'Gym 2').Multiplier, 2, 'Pride Day: a check-in, 2x');
  assert.strictEqual(seeded.find(r => r.Zone === 'Gym 1').Multiplier, 2, 'Move · Make · Talk check-ins: 2x');
  assert.strictEqual(seeded.find(r => r.Zone === '70s Hall').Multiplier, 1.5, 'grades are a school record: 1.5x');
  assert.strictEqual(seeded.find(r => r.Zone === 'Media Center').Multiplier, 1.5);
  assert.strictEqual(seeded.find(r => r.Zone === '80s Hall').Multiplier, 1, 'points: 1x');
  assert.strictEqual(seeded.find(r => r.Zone === 'Gym 1')['Conquer By'], 'Move · Make · Talk');
  // Students on the board: GOLD 2, the rest 1 each (Students on Squad Monthly wins when filled in).
  w.book.insertSheet('Student Board').rows = [['800#', 'Squad'], ['8000001', 'Gold'], ['8000002', 'Gold'], ['8000003', 'Grey'], ['8000004', 'Black'], ['8000005', 'Purple']];
  const sm = w.book.getSheetByName('Squad Monthly');
  assert.ok(sm && sm.rows[0].includes('lrr_ld') && sm.rows[0].includes('interventions_admin'));
  let zones = J(w.mapZones_(null, true));
  const z = n => zones.find(x => x.zone === n);
  ['Cafeteria', '70s Hall', '90s Hall', 'Gym 2', '50s Hall'].forEach(n => assert.strictEqual(z(n).holder, '', n + ' waits: no numbers for the month yet'));
  // Climb-er sends last month (Month as a date cell, the way Sheets stores "2026-12"). GOLD has the most
  // LRR/LDs (6) but twice the students, so per 100 GOLD (300) beats BLACK (400).
  const H = sm.rows[0];
  const row = (sq, o) => H.map(h => h === 'Month' ? lm[0] : h === 'Squad' ? sq : o[h] === undefined ? '' : o[h]);
  sm.rows.push(row('GOLD', { lrr_ld: 6, failing: 2, interventions_teacher: 1, interventions_admin: 1, attendance: '94.5%', pride_day: 70, shout_outs: 12 }),
    row('BLACK', { lrr_ld: 4, failing: 0, interventions_teacher: 3, interventions_admin: 0, attendance: 95, pride_day: 80, shout_outs: 9 }),
    row('GREY', { lrr_ld: 5, failing: 1, interventions_teacher: 0, interventions_admin: 0, attendance: 93, pride_day: 60, shout_outs: 20 }));
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Cafeteria').holder, '', 'PURPLE has no row yet: nothing moves');
  sm.rows.push(row('PURPLE', { lrr_ld: 5, failing: 3, interventions_teacher: 2, interventions_admin: 2, attendance: 92, pride_day: 75, shout_outs: 3 }));
  // An older month never counts.
  sm.rows.push(H.map(h => h === 'Month' ? '2020-01' : h === 'Squad' ? 'PURPLE' : h === 'lrr_ld' ? 0 : ''));
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Cafeteria').holder, 'GOLD', 'fewest LRR/LDs per 100: GOLD 300 < GREY/PURPLE 500, BLACK 400');
  assert.strictEqual(z('Cafeteria').score.GOLD, 300);
  assert.strictEqual(z('70s Hall').holder, 'BLACK', 'zero failing grades is the best there is');
  assert.strictEqual(z('90s Hall').holder, 'GREY', 'teacher + admin interventions added together: GREY 0');
  assert.strictEqual(z('50s Hall').holder, 'BLACK', 'highest attendance (95 beats "94.5%")');
  assert.strictEqual(z('Gym 2').holder, 'BLACK', 'Pride Day participation');
  assert.strictEqual(z('60s Hall').holder, 'GREY', 'most shout-outs');
  assert.strictEqual(z('Cafeteria').window, ym);
  // Events in last month count; this month's do not.
  // Clash squad events: Move / Make / Talk types (Gym 1). A plain "event" row never counts there.
  ev.rows.push([501, 'Relay race', 'squad_move', mid, '', '', 0, 3, 0, 5], [502, 'Poster build', 'squad_make', mid, '', '', 0, 0, 0, 4],
    [503, 'Debate', 'squad_talk', thisMonth, '', '', 90, 0, 0, 0], [508, 'Squad trivia', 'squad_talk', mid, '', '', 0, 4, 0, 0],
    [504, 'First Friday staff challenge winner', 'staff_challenge', thisMonth, '', '', 0, 0, 1, 0], [509, 'Old staff challenge', 'staff_challenge', mid, 0, 0, 0, 0, 0, 1],
    [505, 'Big day', 'event', mid, '', '', 0, 40, 0, 0], [506, 'Huge day this month', 'event', thisMonth, '', '', 900, 0, 0, 0],
    [507, 'Trait Dough', 'trait_dough', mid, '', '', 0, 0, 0, 8]);
  // Poll + Pulse votes and a wheel spin last month (Auditorium).
  const votes = w.book.getSheetByName('Poll Votes');
  votes.rows.push([2, mid, '8000003', 'GREY', 'A', ''], [2, mid, '8000001', 'GOLD', 'A', ''], [3, mid, '8000003', 'GREY', 'B', ''], [3, thisMonth, '8000004', 'BLACK', 'B', ''], [3, thisMonth, '8000005', 'BLACK', 'B', ''], [3, thisMonth, '8000004', 'BLACK', 'B', '']);
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Gym 1').holder, 'PURPLE', 'Move · Make · Talk: PURPLE 9 beats GOLD 7 last month (BLACK\'s 90 is this month; GOLD\'s 40 "event" is not a squad event)');
  assert.strictEqual(z('Front Office').holder, 'GREY', 'this month\'s First Friday staff challenge winner takes the Front Office right away (PURPLE\'s win was last month)');
  assert.strictEqual(z('Music Wing').holder, 'GOLD', 'Full Climb = last calendar month only (BLACK\'s 900 is this month)');
  assert.strictEqual(z('Auditorium').holder, 'GREY', 'poll votes last month: GREY 2, GOLD 1 (BLACK voted this month)');
  assert.strictEqual(z('80s Hall').holder, 'PURPLE', 'Trait Dough Drive');
  // The payload says it is last month, per 100, lowest.
  const pay = J(w.mapPayload_(null));
  assert.ok(pay.rules.find(r => r.rule === 'Clean Cafeteria' && r.month && r.per100 && r.low && r.window === ym));
  assert.ok(pay.rules.find(r => r.rule === 'Staff Challenge' && r.thisMonth && !r.month));
  // Pay: weekly points x Multiplier. GREY holds 60s (3 x1), 90s (3 x1.5), Front Office (2), Auditorium (3 x2) = 15.5, rounded.
  w.ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }) };
  w.writeRowsByHeader_(w.book.getSheetByName('Engine Powers'), []);
  w.setSettingValue_('GAME_AWARDS', 'ON'); w.props['game-paid-week'] = 'old';
  w.gameTick();
  const grey = ev.rows.filter(r => r[2] === 'territory' && r[8] > 0)[0];
  assert.strictEqual(grey[8], 16, 'GREY: 60s 3 + 90s 4.5 + Front Office 2 + Auditorium 6 = 15.5 -> 16');
  // Admin map editor keeps the Multiplier, Per 100 and "last month".
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const loaded = JSON.parse(w.clashMapLoad('T'));
  assert.ok(loaded.methods.includes('lowest number'));
  assert.strictEqual(loaded.zones.find(x => x.zone === 'Gym 2').mult, 2);
  assert.ok(loaded.rules.find(r => r.rule === 'Clean Cafeteria' && r.per100 && r.days === 'last month'));
  loaded.zones.find(x => x.zone === 'Gym 1').mult = 3;
  loaded.zones.find(x => x.zone === '50s Hall').mult = 1.25;
  w.clashMapSave('T', JSON.stringify(loaded));
  const again = JSON.parse(w.clashMapLoad('T'));
  assert.strictEqual(again.zones.find(x => x.zone === 'Gym 1').mult, 3);
  assert.strictEqual(again.zones.find(x => x.zone === '50s Hall').mult, 1.25, 'any multiplier, not just whole numbers');
  assert.ok(again.rules.find(r => r.rule === 'Passing Grades' && r.per100 && r.days === 'last month' && r.method === 'lowest number'));
  // Pride Day before Climb-er sends pride_day: Pride Day rows (Admin › Add Event, Type Pride Day) decide it.
  const w3 = world(); w3.ensureSettings_(); w3.ensureGameTabs_();
  w3.book.getSheetByName('events').rows.push([701, 'Pride Day', 'pride_day', mid, '', '', 0, 1, 0, 0], [702, 'Pride Day 2', 'pride_day', mid, '', '', 0, 1, 1, 0]);
  assert.strictEqual(J(w3.mapZones_(null, false)).find(x => x.zone === 'Gym 2').holder, 'GOLD', 'GOLD 2 Pride Day rows, GREY 1');
  // The menu on an older map: rules move over, a custom rule stays, January can start everyone fresh.
  const w2 = world(); w2.ensureSettings_(); w2.ensureGameTabs_();
  const cr2 = w2.book.getSheetByName('Conquest Rules');
  w2.writeRowsByHeader_(cr2, [{ Show: true, Rule: 'Siege', Method: 'most points', Counts: '*', 'Window Days': 7 }, { Show: true, Rule: 'Mine', Method: 'most points', Counts: 'lunch' }]);
  const mz2 = w2.book.getSheetByName('Map Zones');
  w2.writeRowsByHeader_(mz2, J(w2.sheetRows_('Map Zones')).map(r => Object.assign(r, { 'Conquer By': 'Siege', Multiplier: '', Holder: 'GOLD', Since: '2026-11-01' })));
  let res = J(w2.applyMonthlyRules_(false));
  assert.strictEqual(res.zones, 12);
  let z2 = J(w2.sheetRows_('Map Zones'));
  assert.strictEqual(z2.find(r => r.Zone === '90s Hall')['Conquer By'], 'Fewest Interventions');
  assert.strictEqual(z2.find(r => r.Zone === 'Auditorium').Multiplier, 2);
  assert.strictEqual(z2.find(r => r.Zone === '90s Hall').Holder, 'GOLD', 'No = holders kept');
  assert.ok(J(w2.sheetRows_('Conquest Rules')).some(r => r.Rule === 'Mine'), 'a rule of your own stays');
  assert.strictEqual(J(w2.sheetRows_('Conquest Rules')).find(r => r.Rule === 'Siege')['Window Days'], 14, 'a same-named rule is rewritten');
  w2.applyMonthlyRules_(true);
  assert.ok(J(w2.sheetRows_('Map Zones')).every(r => r.Holder === ''), 'Yes = a clean start');
  assert.ok(w2.book.getSheetByName('How The Map Works').rows.some(r => /SQUAD MONTHLY/.test(r[0])));
  assert.strictEqual(w.ymOf_('December 2026'), '2026-12');
  assert.strictEqual(w.ymOf_('2026-1'), '2026-01');
});

test('squad event check-ins: students check in, Generals confirm / remove / add, only confirmed count; Gym 1 = participants + Move/Make/Talk points', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGeneralsTabs_(); w.ensureMayhemWeekTabs_(); w.ensureCheckinTabs_(); w.ensureGameTabs_();
  const today = w.todayYmd_(), lm = w.monthBounds_(-1), mid = lm[0].slice(0, 8) + '15';
  const evs = w.book.getSheetByName('Sign-up Events');
  assert.ok(evs.rows[0].includes('Kind'), 'Sign-up Events gains Kind');
  w.writeRowsByHeader_(evs, [
    { Event: 'Dodgeball', Date: today, Open: true, Kind: 'Move' }, { Event: 'Poster Lab', Date: w.ymdShift_(today, -5), Open: true, Kind: 'make' },
    { Event: 'No kind', Date: today, Open: true }, { Event: 'Debate', Date: mid, Kind: 'Talk' }]);
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Ed P.', 'Gold', '8'], ['8003333', 'Cy R.', 'Grey', '7']];
  let d = JSON.parse(w.clashCheckins(''));
  assert.deepStrictEqual(d.events.map(e => e.event), ['Dodgeball'], 'only a Kind event on its day (CHECKIN_DAYS 1: Poster Lab 5 days ago is closed)');
  assert.throws(() => w.clashEventCheckIn('Poster Lab', '8001111'), /isn't open/);
  assert.throws(() => w.clashEventCheckIn('Dodgeball', '8009999'), /isn't on the list/);
  d = JSON.parse(w.clashEventCheckIn('Dodgeball', '800-1111'));
  assert.strictEqual(d.events[0].status, 'waiting');
  w.clashEventCheckIn('Dodgeball', '8001111'); // twice = once
  w.clashEventCheckIn('Dodgeball', '8002222'); w.clashEventCheckIn('Dodgeball', '8003333');
  const ci = w.book.getSheetByName('Event Check-ins');
  assert.strictEqual(ci.rows.length, 4);
  assert.deepStrictEqual(J(w.eventParticipants_(today, today)), { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 }, 'nothing counts until a General confirms');
  // GOLD's General: sees only GOLD's check-ins, confirms Ann, removes Ed, can't touch GREY's.
  const cache = w.CacheService.getScriptCache();
  cache.put('hq-g', JSON.stringify({ id: '8001111', name: 'Ann L.', squad: 'GOLD' }));
  w.clashGeneralsHq = () => '{}';
  const hq = J(w.hqCheckins_('GOLD'));
  assert.strictEqual(hq.rows.length, 2); assert.strictEqual(hq.waiting, 2);
  assert.deepStrictEqual(hq.events.map(e => e.event).sort(), ['Debate', 'Dodgeball', 'Poster Lab'].filter(e => e !== 'Debate' || mid >= w.ymdShift_(today, -45)).sort());
  const row = n => hq.rows.find(r => r.name === n).row;
  const greyRow = J(w.hqCheckins_('GREY')).rows[0].row;
  assert.throws(() => w.clashGeneralsConfirmCheckin('g', greyRow, true), /isn't on your squad/);
  w.clashGeneralsConfirmCheckin('g', row('Ed P.'), false); // removed: row deleted, so look Ann up again
  w.clashGeneralsConfirmCheckin('g', J(w.hqCheckins_('GOLD')).rows.find(r => r.name === 'Ann L.').row, true);
  assert.strictEqual(J(w.hqCheckins_('GOLD')).rows.length, 1);
  assert.deepStrictEqual(J(w.eventParticipants_(today, today)), { BLACK: 0, GOLD: 1, GREY: 0, PURPLE: 0 });
  assert.strictEqual(JSON.parse(w.clashCheckins('8001111')).events[0].status, 'confirmed');
  // A General adds a member who forgot, confirmed straight away; not someone from another squad.
  assert.throws(() => w.clashGeneralsAddCheckin('g', 'Poster Lab', '8003333'), /isn't on your squad/);
  assert.throws(() => w.clashGeneralsAddCheckin('g', 'No kind', '8002222'), /Move, Make or Talk/);
  w.clashGeneralsAddCheckin('g', 'Poster Lab', '8002222');
  assert.strictEqual(J(w.hqCheckins_('GOLD')).rows.filter(r => r.confirmed).length, 2);
  // Gym 1 last month: GOLD 2 confirmed at Debate + 3 Talk points = 5; PURPLE 4 Move points; GREY 1 unconfirmed = 0.
  ci.rows.push(['Debate', mid, 'Talk', '8001111', 'Ann L.', 'GOLD', '', true, 'Ann L.'], ['Debate', mid, 'Talk', '8002222', 'Ed P.', 'GOLD', '', true, 'Ann L.'],
    ['Debate', mid, 'Talk', '8003333', 'Cy R.', 'GREY', '', false, '']);
  const ev = w.book.getSheetByName('events');
  ev.rows.push([801, 'Debate', 'squad_talk', mid, '', '', 0, 3, 0, 0], [802, 'Relay', 'squad_move', mid, '', '', 0, 0, 0, 4], [803, 'Kickball', 'event', mid, '', '', 0, 0, 50, 0]);
  const gym1 = J(w.mapZones_(null, false)).find(z => z.zone === 'Gym 1');
  assert.deepStrictEqual(gym1.score, { BLACK: 0, GOLD: 5, GREY: 0, PURPLE: 4 }, 'a plain "event" row is not a squad event');
  assert.strictEqual(gym1.holder, 'GOLD');
  // The HQ payload carries the check-ins for the Generals tab.
  assert.ok(/hqCheckins_/.test(fs.readFileSync(path.join(dir, '05_Generals.gs'), 'utf8')));
});

test('staff overrides: Lock holder keeps a zone; Zone Overrides replace a squad\'s number (newest wins, blank clears); Map editor round-trip', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_();
  const lm = w.monthBounds_(-1), ym = lm[0].slice(0, 7), mid = lm[0].slice(0, 8) + '15';
  const ev = w.book.getSheetByName('events');
  ev.rows.push([901, 'Big day', 'event', mid, '', '', 0, 50, 10, 0]); // Music Wing (Full Climb): GOLD leads
  let z = n => J(w.mapZones_(null, true)).find(x => x.zone === n);
  assert.strictEqual(z('Music Wing').holder, 'GOLD');
  // Override: GREY's number for last month becomes 80, so GREY takes it.
  const ov = w.book.getSheetByName('Zone Overrides');
  assert.deepStrictEqual(ov.rows[0], ['Month', 'Zone', 'Squad', 'Score', 'Note', 'Set By', 'Set At']);
  ov.rows.push([ym, 'Music Wing', 'GREY', 80, 'missed spirit points', 'Mr. S', '']);
  let mw = z('Music Wing');
  assert.strictEqual(mw.holder, 'GREY');
  assert.deepStrictEqual([mw.score.GREY, mw.computed.GREY, J(mw.overridden)], [80, 10, ['GREY']]);
  // A newer blank row clears it; an override for another month does nothing.
  ov.rows.push([ym, 'music wing', 'Grey', '', '', 'Mr. S', ''], ['2020-01', 'Music Wing', 'GOLD', 999, '', '', '']);
  mw = z('Music Wing');
  assert.strictEqual(mw.score.GREY, 10);
  assert.strictEqual(mw.holder, 'GOLD', 'override cleared: the data decides again (GOLD 55 beats GREY 10)');
  // Lock: staff hand Music Wing to PURPLE and lock it; the data can't move it.
  const mz = w.book.getSheetByName('Map Zones');
  w.writeRowsByHeader_(mz, J(w.sheetRows_('Map Zones')).map(r => Object.assign(r, r.Zone === 'Music Wing' ? { Holder: 'PURPLE', Locked: true } : {})));
  assert.strictEqual(z('Music Wing').holder, 'PURPLE', 'locked');
  // Map editor: shows each zone's numbers, saves Lock and overrides, re-judges right away.
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const loaded = JSON.parse(w.clashMapLoad('T'));
  const mwz = loaded.zones.find(x => x.zone === 'Music Wing');
  assert.strictEqual(mwz.locked, true);
  assert.deepStrictEqual([loaded.scores['Music Wing'].month, loaded.scores['Music Wing'].computed.GOLD], [ym, 55]);
  mwz.locked = false;
  loaded.overrides = [{ zone: 'Music Wing', month: ym, squad: 'BLACK', value: '200' }];
  const r = JSON.parse(w.clashMapSave('T', JSON.stringify(loaded)));
  assert.strictEqual(r.overrides, 1);
  assert.strictEqual(J(w.sheetRows_('Map Zones')).find(x => x.Zone === 'Music Wing').Holder, 'BLACK', 'unlocked + BLACK override 200: re-judged on save');
  assert.strictEqual(JSON.parse(w.clashMapLoad('T')).scores['Music Wing'].overrides.BLACK, 200);
  loaded.overrides = [{ zone: 'Music Wing', month: ym, squad: 'BLACK', value: 'lots' }];
  assert.throws(() => w.clashMapSave('T', JSON.stringify(loaded)), /must be a number/);
});

test('evolution: LRG point stages (4), three versions, a boost per evolution (different columns), weekly boost points, perks, gear overlays', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_();
  const tok = login(w, 'oldpw');
  // Made-up student. LRG points = bills 4 + summit 5 + STAR 2x1 + streak 2x2 = 15: stage 1.
  const board = w.book.insertSheet('Student Board');
  board.rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Bills This Week', 'Trait Dough Wins', 'Mindset Summits', 'Trail Journal Growth', 'STAR Growth Points', 'Shout-outs', 'Ambassador Buddies', 'Streak (weeks)', 'Badges', 'Last Contribution', 'Updated', 'Attendance %', 'Email'],
    ['8001111', 'Ann L.', 'Gold', '7', '4', '0', '0', '1', '', '2', '0', '0', '2', '', '', '', '96', 'ann.l@easdpa.org']];
  const set = (col, v) => { board.rows[1][board.rows[0].indexOf(col)] = v; };
  let c = JSON.parse(w.clashMe('8001111', tok)).creature;
  assert.strictEqual(c.xp, 15); assert.strictEqual(c.stage, 1);
  assert.deepStrictEqual(c.next, { stage: 2, name: 'Ridge', need: 15, at: 30 });
  assert.strictEqual(c.art.length, 4);
  assert.ok(/creatures\/gold-1\.jpg$/.test(c.art[0].v[1]) && /gold-1f\.jpg$/.test(c.art[0].v[2]) && /gold-1w\.jpg$/.test(c.art[0].v[3]));
  assert.deepStrictEqual(c.versions, { 1: 'Version 1', 2: 'Version 2', 3: 'Version 3' });
  assert.deepStrictEqual(c.choices, {}, 'no boosts before stage 2');
  assert.throws(() => w.clashMePickBoost(2, 'Trait Dough', '8001111', tok), /hasn't reached/);
  // Stage 2 at 30: a x1.25 boost. Columns not on the Student Board are not offered.
  set('Trait Dough Bills', '20');
  c = JSON.parse(w.clashMe('8001111', tok)).creature;
  assert.strictEqual(c.stage, 2);
  const offered = c.choices[2].map(b => b.boost);
  assert.ok(offered.includes('Trait Dough') && offered.includes('Poll Turnout') && offered.includes('Attendance'));
  assert.ok(!offered.includes('Behavior') && !offered.includes('Student of the Month'), 'no Student Board column yet = not offered');
  assert.strictEqual(c.choices[2].find(b => b.boost === 'Trait Dough').mult, 1.25);
  c = JSON.parse(w.clashMePickBoost(2, 'Trait Dough', '8001111', tok)).creature;
  assert.deepStrictEqual(c.boosts.map(b => [b.stage, b.boost, b.mult]), [[2, 'Trait Dough', 1.25]]);
  assert.throws(() => w.clashMePickBoost(2, 'Attendance', '8001111', tok), /already picked/);
  // Stage 3 (High Camp) at 60: a different boost at x1.5.
  set('Trait Dough Bills', '50');
  c = JSON.parse(w.clashMe('8001111', tok)).creature;
  assert.strictEqual(c.stage, 3); assert.strictEqual(c.next.name, 'Summit');
  assert.ok(!c.choices[3].some(b => b.boost === 'Trait Dough'));
  assert.strictEqual(c.choices[3].find(b => b.boost === 'Attendance').mult, 1.5);
  w.clashMePickBoost(3, 'Attendance', '8001111', tok);
  // Stage 4 (Summit) at 100: a third, x2.
  set('Trait Dough Bills', '90');
  c = JSON.parse(w.clashMe('8001111', tok)).creature;
  assert.strictEqual(c.stage, 4); assert.strictEqual(c.next, null);
  assert.ok(!c.choices[4].some(b => b.boost === 'Trait Dough' || b.boost === 'Attendance'));
  c = JSON.parse(w.clashMePickBoost(4, 'Mindset', '8001111', tok)).creature;
  assert.deepStrictEqual(c.boosts.map(b => b.mult), [1.25, 1.5, 2]);
  // Weekly payout: Trait Dough 70 new bills x 0.25 = 17.5, Attendance 96% pays 4 x 0.5 = 2, Mindset no new summits: 19.5 -> 20 for GOLD.
  const ev = w.book.getSheetByName('events');
  w.props['boost-paid-week'] = 'old';
  w.payBoosts_();
  const row = ev.rows.find(r => r[2] === 'evolution_boost');
  assert.ok(row, 'one Evolution boosts row');
  assert.strictEqual(row[7], 20); assert.ok(!/Ann/.test(row.join(' ')), 'no student names on the points row');
  w.payBoosts_();
  assert.strictEqual(ev.rows.filter(r => r[2] === 'evolution_boost').length, 1, 'once a week');
  w.props['boost-paid-week'] = 'old2';
  w.payBoosts_();
  assert.strictEqual(ev.rows.filter(r => r[2] === 'evolution_boost')[1][7], 2, 'next week: attendance pays again, Trait Dough only on new bills');
  assert.strictEqual(J(w.pointsBy_(w.readEventsTab_(), '2000-01-01', '2999-12-31', e => e.type === 'evolution_boost')).points.GOLD, 0, 'boost points never count toward map claims');
  // Version 2 or 3, and show an earlier stage.
  c = JSON.parse(w.clashMeSaveCreature({ version: 3, show: 1 }, '8001111', tok)).creature;
  assert.strictEqual(c.version, 3); assert.strictEqual(c.show, 1);
  // Gear overlays in the squad's color: wear up to 3 earned pieces.
  const g = n => c.gear.find(x => x.gear === n);
  assert.ok(/gear\/gold-boots\.jpg$/.test(g('boots').image));
  ['boots', 'pack', 'rope'].forEach(n => { c = JSON.parse(w.clashMeSaveCreature({ gear: n }, '8001111', tok)).creature; });
  assert.deepStrictEqual(c.gear.filter(x => x.worn).map(x => x.gear), ['boots', 'pack', 'rope']);
  assert.throws(() => w.clashMeSaveCreature({ gear: 'compass' }, '8001111', tok), /Take one off/);
  assert.throws(() => w.clashMeSaveCreature({ gear: 'lantern' }, '8001111', tok), /haven't earned/);
  c = JSON.parse(w.clashMeSaveCreature({ gear: 'pack' }, '8001111', tok)).creature;
  assert.deepStrictEqual(c.gear.filter(x => x.worn).map(x => x.gear), ['boots', 'rope'], 'tap again to take it off');
  // Perks: equip an unlocked one, tap again to take it off; locked ones refuse.
  c = JSON.parse(w.clashMeSaveCreature({ perk: 'Gold Rim' }, '8001111', tok)).creature;
  assert.strictEqual(c.perks.equipped.frame, 'Gold Rim');
  c = JSON.parse(w.clashMeSaveCreature({ perk: 'Gold Rim' }, '8001111', tok)).creature;
  assert.strictEqual(c.perks.equipped.frame, undefined);
  assert.throws(() => w.clashMeSaveCreature({ perk: 'Iron Streak' }, '8001111', tok), /haven't unlocked/);
  assert.ok(c.perks.list.find(p => p.perk === 'Peak Legend').open);
  // The old look saver keeps the creature's choices; an old 'f' look shows Version 2.
  w.clashMeSaveLook({ fur: 1 }, '8001111', tok);
  assert.strictEqual(JSON.parse(w.clashMe('8001111', tok)).creature.version, 3);
  assert.strictEqual(w.versionOf_({ form: 'f' }), 2);
  // Cliff is on every page.
  assert.ok(/cliff\.png$/.test(JSON.parse(w.clashMe('8001111', tok)).cliff.image));
});

test("Cliff's tour: steps per page in order from the Tutorial Steps tab; Opponent art and defeated art", () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureTourTab_();
  let t = JSON.parse(w.clashTour('site'));
  assert.ok(t.steps.length >= 5 && t.auto && t.version === '1' && /cliff\.png$/.test(t.cliff.image));
  assert.strictEqual(t.steps[0].title, "Hi, I'm Cliff!");
  assert.ok(t.steps.some(s => s.spot === 'map rules'));
  const me = J(w.tourFor_('me'));
  assert.ok(me.steps.some(s => s.go === 'tickets' && s.spot === 'tickets'));
  // Staff edit the tab: order, hide a step, turn auto off.
  const tab = w.book.getSheetByName('Tutorial Steps');
  tab.rows.find(r => r[1] === 'site' && r[2] === 2)[0] = false;
  tab.rows.push([true, 'site', 0, 'home', '', 'First!', 'Added by staff.']);
  w.setSettingValue_('TOUR_AUTO', 'OFF');
  t = JSON.parse(w.clashTour('site'));
  assert.strictEqual(t.steps[0].title, 'First!'); assert.ok(!t.steps.some(s => s.title === 'Every point counts')); assert.strictEqual(t.auto, false);
  assert.strictEqual(JSON.parse(w.clashTour('anything')).page, 'site');
  // Opponents: built-in art by name, a defeated version once beaten; a row's Defeated Image wins.
  assert.ok(/monster-tardy-troll\.jpg$/.test(w.opponentArt_('The Tardy Troll', false)));
  assert.ok(/monster-litter-beast-defeated\.jpg$/.test(w.opponentArt_('The Hallway Litter Beast', true)));
  assert.ok(/monster-shady-defeated\.jpg$/.test(w.opponentArt_('Shady', true)));
  assert.strictEqual(w.opponentArt_('Someone New', true), '');
  const opp = w.book.getSheetByName('Opponents');
  assert.ok(opp.rows[0].includes('Defeated Image'));
  const row = opp.rows.find(r => r[3] === 'The Tardy Troll');
  const col = h => opp.rows[0].indexOf(h);
  row[col('Show')] = true; row[col('Status')] = 'Defeated 2026-11-05';
  let m = J(w.monster_([]));
  assert.ok(m.defeated && /monster-tardy-troll-defeated\.jpg$/.test(m.image));
  row[col('Defeated Image')] = 'https://example.org/troll-beaten.png';
  m = J(w.monster_([]));
  assert.strictEqual(m.image, 'https://example.org/troll-beaten.png');
});

test('speed + leaderboards: one Settings read per request, cached public data, program apps, squad boards, Top Climbers only when on, Trail Journal LRG', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureMeTabs_();
  // Settings are read once, and a write clears the memo.
  const st = w.book.getSheetByName('Settings');
  let reads = 0; const orig = st.getDataRange.bind(st);
  st.getDataRange = () => { reads++; return orig(); };
  w.SETTINGS_MEMO_ = null;
  for (let i = 0; i < 50; i++) w.getSetting_('TV_SHOW_NAMES');
  assert.ok(reads <= 1, 'Settings tab read ' + reads + ' times for 50 lookups');
  w.setSettingValue_('POLL_SECONDS', '9');
  assert.strictEqual(w.getSetting_('POLL_SECONDS'), '9', 'a write is seen right away');
  // The cache splits big values and puts them back together.
  const store = {};
  const c = { put: (k, v) => { store[k] = v; }, remove: (k) => { delete store[k]; }, putAll: (o) => Object.assign(store, o),
    getAll: (ks) => { const o = {}; ks.forEach(k => { if (store[k] != null) o[k] = store[k]; }); return o; }, get: (k) => store[k] == null ? null : store[k] };
  w.CacheService.getScriptCache = () => c;
  const big = 'x'.repeat(250000) + 'end';
  w.cachePutBig_('t', big, 60);
  assert.strictEqual(store.t, '3'); assert.strictEqual(w.cacheGetBig_('t'), big);
  delete store['t:1']; assert.strictEqual(w.cacheGetBig_('t'), null, 'a missing piece = a miss, never half the data');
  // The public data: cached, and it carries the program apps.
  const first = JSON.parse(w.cachedPublicLoad_());
  assert.ok(/AKfycbz1P6NE/.test(first.value.apps.traitdough) && /AKfycbzt9HZ0/.test(first.value.apps.sotm) && /AKfycbwuQCz/.test(first.value.apps.mindset));
  assert.strictEqual(first.value.apps.embed, true);
  assert.ok(Object.keys(store).some(k => /^pub-load-/.test(k)), 'stored in the cache');
  assert.strictEqual(w.clashLoad(''), w.cachedPublicLoad_(), 'visitors get the cached copy');
  // Leaderboards: squads only until names are turned on.
  const board = w.book.insertSheet('Student Board');
  board.rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Mindset Summits', 'STAR Growth Points', 'Shout-outs', 'Ambassador Buddies', 'Streak (weeks)', 'Trail Journal Growth', 'Last Contribution'],
    ['8001111', 'Ann L.', 'Gold', '7', '40', '1', '2', '0', '0', '2', '3', w.todayYmd_()],
    ['8002222', 'Ed Parker', 'Grey', '7', '5', '0', '0', '1', '0', '0', '', ''],
    ['8003333', 'Cy R.', 'Gold', '8', '1', '0', '0', '0', '0', '0', '', '']];
  let d = J(w.leadersData_());
  const b = k => d.boards.find(x => x.key === k);
  assert.strictEqual(b('bills').scores.GOLD, 41); assert.strictEqual(b('bills').scores.GREY, 5);
  assert.strictEqual(b('journal').scores.GOLD, 3);
  assert.strictEqual(b('pitched').scores.GOLD, 50, '1 of 2 Gold students pitched in lately');
  assert.ok(!d.names && !d.top, 'no names unless LEADERBOARD_NAMES is ON');
  assert.ok(!JSON.stringify(d).includes('Ann'), 'squad boards carry no student names');
  w.setSettingValue_('LEADERBOARD_NAMES', 'ON');
  d = J(w.leadersData_());
  assert.deepStrictEqual(d.top['7'].map(p => p.name), ['Ann L.', 'Ed P.'], 'ranked by LRG points, First L. only');
  assert.ok(d.top['7'][0].lrg > d.top['7'][1].lrg);
  // Trail Journal growth counts toward LRG points (2 each).
  assert.strictEqual(w.climbXp_({ journal: 3 }), 6);
});

test('the week: marking periods + beat-our-own-MP bonus, This Week data + up next, the digest email (once a week, no names), announcement, usage counts, health panel, meeting slides', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_(); w.ensureWeekTabs_(); w.ensureGeneralsTabs_(); w.ensureFreezeTab_();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n), ahead = n => w.ymdShift_(today, n);
  const sent = [];
  w.MailApp = { sendEmail: o => sent.push(o), getRemainingDailyQuota: () => 90 };
  w.Session.getEffectiveUser = () => ({ getEmail: () => 'staff@easdpa.org' });
  w.ScriptApp = { getProjectTriggers: () => [{ getHandlerFunction: () => 'backgroundTick' }], deleteTrigger() {}, newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }), onWeekDay: () => ({ atHour: () => ({ create() {} }) }) }) }), WeekDay: { FRIDAY: 5 } };
  // The district's marking periods are in Settings.
  const mps = J(w.markingPeriods_());
  assert.deepStrictEqual(mps.map(p => p.name), ['MP1', 'MP2', 'MP3', 'MP4']);
  assert.deepStrictEqual([mps[0].start, mps[0].end, mps[3].end], ['2026-08-31', '2026-10-30', '2027-06-09']);
  // Beat our own MP: a squad that out-earns its last marking period gets the bonus, once.
  w.setSettingValue_('MARKING_PERIODS', 'A=' + ago(40) + '..' + ago(21) + '; B=' + ago(20) + '..' + ago(1) + '; C=' + today + '..' + ahead(30));
  const ev = w.book.getSheetByName('events');
  ev.rows.push([501, 'Spirit', 'event', ago(30), '', '', 10, 10, 10, 10], [502, 'Trivia', 'event', ago(10), '', '', 0, 25, 5, 0]);
  w.payBeatMp_(w.readEventsTab_());
  const bonus = ev.rows.filter(r => r[2] === 'mp_bonus');
  assert.strictEqual(bonus.length, 1); assert.strictEqual(bonus[0][7], 50, 'GOLD 25 > 10'); assert.strictEqual(bonus[0][6], '', 'BLACK 0 < 10');
  w.payBeatMp_(w.readEventsTab_());
  assert.strictEqual(ev.rows.filter(r => r[2] === 'mp_bonus').length, 1, 'once per marking period');
  const mt = J(w.meetingData_('GOLD'));
  assert.strictEqual(mt.mp.name, 'C'); assert.strictEqual(mt.mp.prevName, 'B'); assert.strictEqual(mt.mp.prevPoints, 25);
  // This Week: the week's points, highlights, and next week's dated items.
  ev.rows.push([503, 'Kickoff Assembly', 'event', today, '', '', 5, 0, 0, 40]);
  const nextMon = w.ymdShift_(w.weekStart_(today), 7);
  w.book.getSheetByName('Sign-up Events').rows.push(['Trivia Bowl', w.ymdShift_(nextMon, 1), 4, true]);
  w.book.getSheetByName('Round Goals').rows.push([true, ago(5), w.ymdShift_(nextMon, 3), 'Most poll voters', 'voters', 8, 5, 3, '', '']);
  const d = J(w.weekData_());
  assert.strictEqual(d.week.PURPLE, 40); assert.strictEqual(d.highlights[0].name, 'Kickoff Assembly');
  assert.ok(d.next.some(n => n.what === 'Trivia Bowl') && d.next.some(n => /Round goal ends/.test(n.what)), JSON.stringify(d.next));
  // The digest email: HTML, the sections, nobody's name, once a week.
  assert.strictEqual(w.weeklyDigest(false), 'No recipients: add emails to Settings › DIGEST_EMAILS.');
  w.setSettingValue_('DIGEST_EMAILS', 'a@easdpa.org, b@easdpa.org, nope');
  assert.strictEqual(w.weeklyDigest(false), 'Sent to 2.');
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].to, 'a@easdpa.org,b@easdpa.org');
  ['This Week in Clash', 'Standings', 'Highlights', 'Up next', 'Trivia Bowl', 'Open Clash of Classes'].forEach(t => assert.ok(sent[0].htmlBody.includes(t), t));
  assert.strictEqual(w.weeklyDigest(false), 'Already sent this week.');
  assert.strictEqual(sent.length, 1);
  assert.ok(w.book.getSheetByName('Weekly Digest Log').rows.length === 2, 'logged');
  // The morning announcement.
  const ann = w.announcementScript_();
  assert.ok(/^Good morning, Mountaineers!/.test(ann) && / leads Clash of Classes/.test(ann), ann);
  // Usage: anonymous counts per page, unknown pages ignored, written to the Usage tab.
  const store = {};
  const c = { get: k => store[k] == null ? null : store[k], put: (k, v) => { store[k] = v; }, remove: k => { delete store[k]; }, putAll: o => Object.assign(store, o),
    getAll: ks => { const o = {}; ks.forEach(k => { if (store[k] != null) o[k] = store[k]; }); return o; } };
  w.CacheService.getScriptCache = () => c;
  w.clashTrack('home'); w.clashTrack('home'); w.clashTrack('leaders'); w.clashTrack('<script>');
  w.flushUsage_();
  const usage = w.book.getSheetByName('Usage').rows.slice(1);
  assert.deepStrictEqual(usage.map(r => [r[1], r[2]]).sort(), [['home', 2], ['leaders', 1]]);
  w.clashTrack('home'); w.flushUsage_();
  assert.strictEqual(w.book.getSheetByName('Usage').rows.find(r => r[1] === 'home')[2], 3, 'today\'s row is updated, not duplicated');
  // Health: admins only; shows jobs, missing settings and usage.
  assert.throws(() => w.clashHealth('nope'));
  c.put('clash-admin-T', '1');
  w.noteRun_('backgroundTick');
  const h = JSON.parse(w.clashHealth('T'));
  assert.ok(h.jobs.find(j => j.job === 'backgroundTick').ok);
  assert.ok(h.missing.some(m => /STUDENT_LINK/.test(m)));
  assert.ok(h.usage.find(u => u.page === 'home').opens === 3);
});

test('roster: the Students tab copies the district roster, keeps squads, and lets students sign in by 800#@gomounts.org', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureMeTabs_();
  w.setSettingValue_('ROSTER_SHEET', 'https://docs.google.com/spreadsheets/d/ROSTER_SAMPLE_ID_0000000000/edit');
  // Made-up students in the district roster's layout.
  const roster = makeSheet('Roster', [['800 Number', 'Email Address', 'First Name', 'Last Name', 'Grade Level'],
    ['8090001', '8090001@gomounts.org', 'Ada', 'Lark', '7'], ['8090002', '', 'Ben', 'Moss', '8'], ['8090003', '8090003@gomounts.org', 'Cy', 'Pine', '8']]);
  w.SpreadsheetApp.openById = id => { assert.strictEqual(id, 'ROSTER_SAMPLE_ID_0000000000'); return { getSheets: () => [roster] }; };
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills'], ['8090003', 'Cy P.', 'Grey', '8', '4']];
  let r = J(w.importRoster_());
  assert.deepStrictEqual([r.students, r.squads, r.missingSquad], [3, 1, 2], 'Cy gets GREY from the Student Board');
  const tab = w.book.getSheetByName('Students');
  assert.strictEqual(tab.rows[2][4], '8090002@gomounts.org', 'a missing email is built from the 800#');
  tab.rows[1][5] = 'GOLD'; // staff type Ada's squad
  r = J(w.importRoster_());
  assert.strictEqual(tab.rows[1][5], 'GOLD', 'typed squads survive a re-import');
  // Ada isn't on the Student Board yet: My Squad still works from the Students tab.
  const page = JSON.parse(w.clashMyPage('8090001'));
  assert.deepStrictEqual([page.me.name, page.me.squad, page.me.bills], ['Ada L.', 'GOLD', 0]);
  assert.throws(() => w.clashMyPage('8090002'), /squad isn't set yet/);
  // My Climb sign-in: the school email is the 800#.
  w.setSettingValue_('MY_CLIMB_HOURS', '00:00-23:59'); w.setSettingValue_('MY_CLIMB_SCHOOL_DAYS', 'OFF');
  w.Session.getActiveUser = () => ({ getEmail: () => '8090001@gomounts.org' });
  assert.strictEqual(w.signedInId_(), '8090001');
  assert.strictEqual(JSON.parse(w.clashMe()).me.squad, 'GOLD');
});

test('page files: scripts parse, no old token or Supabase key left', () => {
  for (const f of ['App.html', 'Widgets.html', 'Index.html', 'Student.html', 'Generals.html', 'Pop.html']) {
    const h = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/togetherweclimb4444HOPE|supabase\.co|TJ_ANON|ephrata2026/.test(h), f + ' has no secrets');
    [...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].forEach(m => new vm.Script(m[1].replace(/<\?!=[\s\S]*?\?>/g, '{}')));
  }
});

test('from the drive: Mindset Links tab fills the Mindset page (site links win), Trait Dough leaderboard, Generals import onto MLC Roster', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGeneralsTabs_();
  // Mindset links: the seeded tab fills every month and grade.
  w.ensureMindsetLinksTab_();
  let v = { links: { mindset: [] } };
  w.mergeMindsetLinks_(v);
  assert.strictEqual(v.links.mindset.length, 27, '9 months x 7th, 8th, Extension');
  assert.ok(v.links.mindset.every(l => /^https:\/\//.test(l.url) && l.fromSheet));
  assert.ok(/AKfycbwuQCz/.test(v.links.mindset.find(l => l.key === '8th-January').url), '8th grade = the Mindset app');
  assert.ok(v.links.mindset.find(l => l.key === 'ext-February').url.includes('1yVoCQfyx4V4'));
  // A link saved on the site wins for that month; a stale copy of a tab link is replaced by the tab.
  const tab = w.book.getSheetByName('Mindset Links');
  tab.rows[1][2] = 'https://docs.google.com/document/d/NEW8THSEPT/edit';
  v = { links: { mindset: [{ key: '7th-September', url: 'https://example.org/mine', label: 'x' }, { key: '8th-September', url: 'https://old', fromSheet: true }] } };
  w.mergeMindsetLinks_(v);
  const k = key => v.links.mindset.filter(l => l.key === key);
  assert.deepStrictEqual(k('7th-September').map(l => l.url), ['https://example.org/mine']);
  assert.deepStrictEqual(k('8th-September').map(l => l.url), ['https://docs.google.com/document/d/NEW8THSEPT/edit']);
  // The public load carries them.
  assert.strictEqual(JSON.parse(JSON.stringify(w.publicLoad_())).value.links.mindset.length, 27);
  // Trait Dough leaderboard: squads only until names are on.
  const board = w.book.insertSheet('Student Board');
  board.rows = [['800#', 'Name', 'Squad', 'Grade', 'Trait Dough Bills', 'Bills This Week', 'Trait Dough Wins'],
    ['8001111', 'Ann L.', 'Gold', '7', '10', '2', '1'], ['8002222', 'Cy R.', 'Gold', '8', '0', '0', '0'], ['8003333', 'Ed Parker', 'Grey', '7', '4', '4', '0']];
  let d = J(w.traitDoughBoard_());
  const b = key => d.boards.find(x => x.key === key).scores;
  assert.strictEqual(b('year').GOLD, 10); assert.strictEqual(b('week').GREY, 4); assert.strictEqual(b('wins').GOLD, 1);
  assert.strictEqual(b('per').GOLD, 5); assert.strictEqual(b('share').GOLD, 50); assert.strictEqual(d.total, 14);
  assert.ok(!d.top && !JSON.stringify(d).includes('Ann'), 'no names unless LEADERBOARD_NAMES is ON');
  w.setSettingValue_('LEADERBOARD_NAMES', 'ON');
  d = J(w.traitDoughBoard_());
  assert.deepStrictEqual(d.top['7'].map(p => p.name + ' ' + p.bills), ['Ann L. 10', 'Ed P. 4']);
  assert.deepStrictEqual(d.top['8'], [], 'zero bills are left off');
  // Generals: names from the Squad Leadership doc, 800# from the Students tab.
  const para = t => ({ getType: () => 'PARAGRAPH', asText: () => ({ getText: () => t }) });
  const li = t => ({ getType: () => 'LIST_ITEM', asText: () => ({ getText: () => t }) });
  const cell = kids => ({ getText: () => kids.map(x => x.asText().getText()).join('\n'), getNumChildren: () => kids.length, getChild: i => kids[i] });
  const row = cells => ({ getNumCells: () => cells.length, getCell: i => cells[i] });
  const heads = ['Black Squad', 'Gold Squad', 'Grey Squad', 'Purple Squad'].map(h => cell([para(h)]));
  const table = { getNumRows: () => 2, getRow: i => i === 0 ? row(heads) : row([
    cell([para('Ann Lopez'), li('Thomas'), li('*Band*'), para('Bo Kim'), li('Trettin')]), cell([para('Cy Ross'), li('Martin')]), cell([]), cell([para('Dee Fox'), li('Segura')])]) };
  w.DocumentApp = { openById: () => ({ getBody: () => ({ getTables: () => [table] }) }), ElementType: { LIST_ITEM: 'LIST_ITEM' } };
  const found = J(w.generalsFromDoc_('DOC'));
  assert.deepStrictEqual(found.map(g => g.name + '/' + g.squad + '/' + g.homeroom), ['Ann Lopez/BLACK/Thomas', 'Bo Kim/BLACK/Trettin', 'Cy Ross/GOLD/Martin', 'Dee Fox/PURPLE/Segura']);
  assert.deepStrictEqual(found[0].notes, ['Band']);
  const st = w.book.insertSheet('Students');
  st.rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8009001', 'Ann', 'Lopez', '8', '', 'BLACK'], ['8009002', 'Cy', 'Ross', '8', '', 'GOLD']];
  const mlc = w.book.getSheetByName('MLC Roster');
  mlc.rows.push(['8009002', 'Cy Ross', 'GOLD', 'General', '']);
  const r = J(w.importGenerals_());
  assert.strictEqual(r.found, 4); assert.strictEqual(r.added, 3, 'Cy was already on MLC Roster');
  assert.deepStrictEqual(r.missing, ['Bo Kim (Black)', 'Dee Fox (Purple)']);
  assert.deepStrictEqual(mlc.rows.slice(1).map(x => x[0] + ' ' + x[1] + ' ' + x[3]), ['8009002 Cy Ross General', '8009001 Ann Lopez General', ' Bo Kim General', ' Dee Fox General']);
  assert.strictEqual(J(w.importGenerals_()).added, 0, 'running it again adds nobody twice');
});

test('Year Plan: seeded month by month from the Monthly Themes docs, hidden rows left off, links checked, next week\'s items in This Week', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGeneralsTabs_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_(); w.ensureWeekTabs_();
  w.ensureYearPlanTab_();
  const tab = w.book.getSheetByName('Year Plan');
  assert.ok(tab.rows.length > 60, 'the whole year is seeded');
  assert.ok(tab.rows.slice(1).every(r => r.length === 9), 'every seed row fills all 9 columns');
  const d = JSON.parse(w.clashYearPlan());
  assert.deepStrictEqual(d.months.map(m => m.month), ['September', 'October', 'November', 'December', 'January', 'February', 'March', 'April', 'May']);
  const sept = d.months[0].items;
  assert.ok(sept.some(i => i.kind === 'Mindset Lesson' && i.who === '8th' && i.links.length === 2));
  assert.ok(d.months.every(m => m.items.every(i => i.links.every(u => /^https?:\/\//.test(u)))));
  // Staff add a row as the year goes, hide another, and give one a bad link.
  const today = w.todayYmd_(), nextMon = w.ymdShift_(w.weekStart_(today), 7);
  tab.rows.push([true, '', w.ymdShift_(nextMon, 2), 'Color Squad Activity', 'Snowball Relay', 'All', 'javascript:alert(1)', '', '']);
  tab.rows[1][0] = false;
  w.CacheService.getScriptCache = () => ({ get: () => null, put() {}, remove() {}, putAll() {}, getAll: () => ({}) });
  const items = J(w.yearPlanItems_());
  const relay = items.find(i => i.title === 'Snowball Relay');
  assert.ok(relay && relay.month, 'month filled in from the date');
  assert.deepStrictEqual(relay.links, [], 'only http(s) links');
  assert.ok(!items.some(i => i.title === tab.rows[1][4]), 'unticked Show hides the row');
  w.book.getSheetByName('Sign-up Events') || w.ensureGeneralsTabs_();
  const week = J(w.weekData_());
  assert.ok(week.next.some(n => n.what === 'Snowball Relay' && n.kind === 'Color Squad Activity'), JSON.stringify(week.next));
});

test('Homerooms: form responses become homeroom points (10 x share), waiting for Approved, flagged oddities, once only, standings by room', () => {
  const w = world();
  w.ensureSettings_(); w.ensureHomeroomTabs_();
  const forms = w.book.getSheetByName('Homeroom Forms');
  assert.strictEqual(forms.rows.length, 4, 'three forms seeded');
  const head = ['Timestamp', 'What is your room number? (write the 2-digit number)', 'How many students are wearing a hat? Include yourself', 'How many total students are in your homeroom today? Include yourself in the total!'];
  const resp = [head, [new Date('2026-10-29T12:10:00Z'), '71', '8', '23'], [new Date('2026-10-29T12:11:00Z'), '84', '20', '22'],
    [new Date('2026-10-29T12:12:00Z'), '75', '22', '9'], [new Date('2026-10-29T12:30:00Z'), '71', '9', '23'], ['', '', '', '']];
  const read = () => resp;
  let r = w.importHomeroomResponses_(read);
  const pts = w.book.getSheetByName('Homeroom Points').rows;
  assert.strictEqual(r.added, 4 * 3, 'each seeded form reads the same fake sheet here');
  const first = pts.slice(1).filter(x => x[2] === 'Red Ribbon Week Hat Day');
  assert.deepStrictEqual(first.map(x => [x[3], x[6]]), [['71', 3], ['84', 9], ['75', 10], ['71', 4]]);
  assert.ok(first.every(x => x[0] === false), 'waits for Approved');
  assert.ok(/More took part/.test(first[2][7]) && /Second entry/.test(first[3][7]));
  assert.strictEqual(w.importHomeroomResponses_(read).added, 0, 'never imported twice');
  assert.strictEqual(J(w.homeroomBoard_()).rooms.length, 0, 'nothing counts until approved');
  pts.forEach((x, i) => { if (i && x[2] === 'Red Ribbon Week Hat Day' && !x[7]) x[0] = true; });
  const b = J(w.homeroomBoard_());
  assert.deepStrictEqual(b.rooms.map(x => x.room + ':' + x.total), ['84:9', '71:3']);
  assert.strictEqual(b.latest.event, 'Red Ribbon Week Hat Day');
  assert.strictEqual(w.hrPoints_(5, 0), 0);
});

test('every requireAdmin(…) button target is on the page script export list (Edit Generals was not)', () => {
  const app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  const markup = ['Index.html', 'App.html'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const start = app.indexOf('const _fns = {'), list = app.slice(start, app.indexOf('Object.entries(_fns)', start));
  const targets = [...new Set([...markup.matchAll(/requireAdmin\(([A-Za-z_]\w*)\)/g)].map(m => m[1]))].filter(n => n !== 'fn');
  const missing = targets.filter(n => !new RegExp('[{,\\s]' + n + '[,}\\s]').test(list));
  assert.deepStrictEqual(missing, []);
  assert.ok(/[{,\s]saveGenerals[,}\s]/.test(list));
});

test('My Climb sample student: admin sees a made-up student on any squad (no 800#), every tab has data, nothing is written, saving is refused', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGeneralsTabs_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_(); w.ensureWeekTabs_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  assert.throws(() => w.clashMe('sample-GOLD', 'nope'), /sign in as admin/i, 'admin only');
  const before = w.book.getSheetByName('Student Board').rows.length;
  ['BLACK', 'GOLD', 'GREY', 'PURPLE'].forEach(sq => {
    const d = JSON.parse(w.clashMe('sample-' + sq, 'T'));
    assert.strictEqual(d.sample, true);
    assert.strictEqual(d.me.squad, sq);
    assert.strictEqual(d.me.name, 'Sample S.');
    assert.strictEqual(d.metrics.find(m => m.key === 'bills').me, 14);
    assert.ok(d.creature && d.creature.xp > 0 && d.creature.stage === 2, 'creature with LRG points, partway up: ' + (d.creature && d.creature.xp));
    assert.ok(Array.isArray(d.tickets) && d.game, 'tickets and game tabs have data');
  });
  assert.strictEqual(w.book.getSheetByName('Student Board').rows.length, before, 'no sample row written');
  assert.ok(!w.book.getSheetByName('Student Board').rows.some(r => r[0] === '8000000'));
  assert.throws(() => w.clashMeSaveCreature({ version: 2 }, 'sample-GOLD', 'T'), /sample student/);
  assert.throws(() => w.clashMePickBoost(2, 'Trait Dough', 'sample-GOLD', 'T'), /sample student/);
  assert.throws(() => w.clashMeSaveLook({}, 'sample-GOLD', 'T'), /sample student/);
  const offer = JSON.parse(w.clashMeDrawTickets('sample-GOLD', 'T'));
  assert.ok(offer.offer.length >= 1, 'can see a ticket draw');
  assert.throws(() => w.clashMeKeepTickets([offer.offer[0].ticket], 'sample-GOLD', 'T'), /sample student/);
  // The real lookup still works afterwards (the Student Board read is back to normal).
  assert.strictEqual(w.boardRows_().length, before - 1);
});

test('location data: Pride Day check-ins (per 100) when Squad Monthly has no pride_day, poll kinds, ideas, insights, live board', () => {
  const w = world();
  const today = w.todayYmd_();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensurePollIdeaTabs_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'],
    ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Ed P.', 'Gold', '8'], ['8003333', 'Cy R.', 'Grey', '7'], ['8004444', 'Bo K.', 'Black', '8'], ['8005555', 'Di M.', 'Purple', '7']];
  assert.deepStrictEqual(J(w.lastMonthWindow_('2027-01-12')), { from: '2026-12-01', to: '2026-12-31', month: '2026-12' });
  assert.deepStrictEqual(J(w.lastMonthWindow_('2027-03-02')), { from: '2027-02-01', to: '2027-02-28', month: '2027-02' });
  assert.deepStrictEqual(J(w.monthBounds_(-1)), [w.lastMonthWindow_(today).from, w.lastMonthWindow_(today).to], 'the engine and Frost agree on last month');
  // Pride Day: a one-button check-in poll last month. GREY's 1 of 1 student beats GOLD's 1 of 2.
  const lm = w.lastMonthWindow_(today), d = w.ymdShift_(lm.from, 2);
  const polls = w.book.getSheetByName('Daily Polls'), votes = w.book.getSheetByName('Poll Votes');
  polls.rows.push([true, d, 'Pride Day Check-in', 'Wearing Mounts gear?', '', '', 1, 0, '', '']);
  const pid = polls.rows.length;
  votes.rows.push([pid, d, '8001111', 'GOLD', 'I\'m in! ✋', ''], [pid, d, '8003333', 'GREY', 'I\'m in! ✋', '']);
  // A School Pulse poll last month (counts for the Auditorium, not for Pride Day).
  polls.rows.push([true, d, 'School Pulse', 'How do you get to school?', 'Bus | Car', '', 1, 0, '', '']);
  const qid = polls.rows.length;
  votes.rows.push([qid, d, '8001111', 'GOLD', 'Bus', ''], [qid, d, '8002222', 'GOLD', 'Car', ''], [qid, d, '8004444', 'BLACK', 'Bus', '']);
  let zones = J(w.mapZones_(null, true));
  const z = n => zones.find(x => x.zone === n);
  assert.strictEqual(z('Gym 2').holder, 'GREY', 'Pride Day: 100 per 100 students beats 50');
  assert.deepStrictEqual([z('Gym 2').score.GOLD, z('Gym 2').score.GREY, z('Gym 2').score.PURPLE], [50, 100, 0]);
  assert.strictEqual(z('Auditorium').holder, 'GOLD', 'Wheel & Poll Turnout counts every vote and check-in: GOLD 3');
  // Once Climb-er (or staff) fills pride_day on Squad Monthly, that number decides instead.
  const sm = w.book.getSheetByName('Squad Monthly'), H = sm.rows[0];
  [['GOLD', 90], ['GREY', 40], ['BLACK', 30], ['PURPLE', 20]].forEach(([sq, v]) => sm.rows.push(H.map(h => h === 'Month' ? lm.month : h === 'Squad' ? sq : h === 'pride_day' ? v : '')));
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(z('Gym 2').holder, 'GOLD', 'Squad Monthly pride_day wins over the check-ins');
  // Poll kinds: a check-in shows with one choice; School Pulse has no winner, only participation.
  polls.rows.push([true, today, 'Wheel Check-in', 'Spin today!', '', '', 1, 0, '', ''], [true, today, 'School Pulse', 'Sleep?', 'A | B', '', 1, 1, '', ''],
    [true, today, 'Trivia', '2+2?', '3 | 4', '4', 1, 1, '', '']);
  const dp = JSON.parse(w.clashDailyPolls(''));
  assert.deepStrictEqual(dp.today.map(p => p.kind), ['Check-in', 'Pulse', 'Trivia'], 'a School Pulse Kind is a Pulse');
  assert.deepStrictEqual(J(dp.today[0].choices), ['I\'m in! ✋']);
  w.clashPollVote(String(polls.rows.length - 2), '8001111', 'I\'m in! ✋');
  w.clashPollVote(String(polls.rows.length - 1), '8001111', 'A');
  w.clashPollVote(String(polls.rows.length), '8001111', '4');
  const pulse = w.pollsWithVotes_().find(p => p.question === 'How do you get to school?');
  assert.strictEqual(w.pollWinners_(pulse).length, 0, 'Pulse: nobody wins');
  assert.ok(/Pulse question/.test(w.pollAnnouncement_()) && /Check in/.test(w.pollAnnouncement_()));
  // The live board: counts live, but Trivia stays hidden until tomorrow; turnout per 100 students.
  const board = JSON.parse(w.clashPollBoard());
  assert.ok(board.live && board.polls.length === 3);
  assert.strictEqual(board.polls[2].counts, null, 'Trivia counts hidden today');
  assert.strictEqual(board.polls[1].counts.A, 1);
  assert.strictEqual(board.polls[0].turnout.GOLD, 50);
  assert.ok(!JSON.stringify(board).includes('8001111'), 'no 800#s on the board');
  // Poll Insights: answers by squad and grade, counts only.
  w.writePollInsights_();
  const ins = w.book.getSheetByName('Poll Insights').rows;
  const h = ins[0], bus = ins.find(r => r[h.indexOf('Question')] === 'How do you get to school?' && r[h.indexOf('Answer')] === 'Bus');
  assert.strictEqual(bus[h.indexOf('Share %')], 67, 'Bus is 2 of 3 answers');
  assert.strictEqual(bus[h.indexOf('Total')], 2);
  assert.strictEqual(bus[h.indexOf('Grade 7')], 1);
  assert.strictEqual(bus[h.indexOf('Grade 8')], 1);
  assert.strictEqual(bus[h.indexOf('BLACK')], 1);
  assert.ok(!JSON.stringify(ins).includes('8001111'));
  // Poll Ideas: a bank of questions; scheduling fills open school days and marks them used.
  const ideas = w.book.getSheetByName('Poll Ideas').rows;
  const ih = ideas[0];
  assert.ok(ideas.length > 80 && ideas.some(r => /Pride Day/.test(r[ih.indexOf('Kind')])));
  assert.ok(new Set(ideas.slice(1).map(r => r[ih.indexOf('Theme')])).size >= 12, 'many themes');
  assert.ok(ideas.slice(1).every(r => r[ih.indexOf('How To Use It')]), 'every idea says how to use it');
  const before = polls.rows.length;
  const lines = w.schedulePollIdeas_(3);
  assert.strictEqual(lines.length, 3);
  assert.strictEqual(polls.rows.length, before + 3);
  const added = polls.rows.slice(before).map(r => new Date(r[1] + 'T12:00:00Z').getUTCDay());
  assert.ok(added.every(dow => dow > 0 && dow < 6), 'school days only');
  assert.strictEqual(ideas.slice(1).filter(r => r[ih.indexOf('Used On')]).length, 3, 'Used On filled in');
  const themes = polls.rows.slice(before).map(r => w.sheetRows_('Poll Ideas').find(x => x.Question === r[3]).Theme);
  assert.ok(themes[0] !== themes[1] && themes[1] !== themes[2], 'themes rotate day to day');
  assert.ok(!polls.rows.slice(before).some(r => /check-in/i.test(r[2])), 'check-ins are not auto-scheduled');
  assert.strictEqual(w.schedulePollIdeas_(3).length, 0, 'those days are taken now');
  // Monthly trend questions come back after 28 days; others never repeat.
  const trend = w.sheetRows_('Poll Ideas').find(r => /month/.test(r.Repeat)), once = w.sheetRows_('Poll Ideas').find(r => !r.Repeat && r.Kind === 'School Pulse');
  const uc = ih.indexOf('Used On');
  ideas[trend._row - 1][uc] = w.ymdShift_(today, -40); ideas[once._row - 1][uc] = w.ymdShift_(today, -40);
  const ready = w.readyIdeas_(today).map(r => r.Question);
  assert.ok(ready.includes(trend.Question) && !ready.includes(once.Question));
  // An older Poll Ideas tab gets the new columns and the new questions, and keeps staff edits.
  const w4 = world(); w4.ensureSettings_();
  const oldIdeas = w4.book.insertSheet('Poll Ideas');
  oldIdeas.rows = [['Use', 'Kind', 'Question', 'Choices', 'Why We Ask', 'Used On'], [false, 'School Pulse', 'Do you feel like you belong at Ephrata Middle School?', 'Yes | No', 'mine', '2026-11-01']];
  w4.ensurePollIdeaTabs_();
  assert.ok(['Theme', 'How To Use It', 'Repeat'].every(h => oldIdeas.rows[0].includes(h)));
  assert.strictEqual(oldIdeas.rows.filter(r => r[2] === 'Do you feel like you belong at Ephrata Middle School?').length, 1, 'no duplicate');
  assert.strictEqual(oldIdeas.rows[1][3], 'Yes | No', 'staff edits kept');
  assert.ok(oldIdeas.rows.length > 80);

});

test('Cafeteria counts LRRs + LDs from the Follow-Up sheets; every area\'s multiplier can be set any time', () => {
  const w = world();
  const today = w.todayYmd_(), lm = w.lastMonthWindow_(today), d = w.ymdShift_(lm.from, 3);
  const [y, m, dd] = d.split('-');
  const us = Number(m) + '/' + Number(dd) + '/' + y + ' 12:05:00';
  w.ensureSettings_(); w.ensureGameTabs_();
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'],
    ['8001111', 'Ann', 'Lee', '7', '', 'Gold'], ['8002222', 'Ed', 'Park', '8', '', 'Gold'], ['8003333', 'Cy', 'Ro', '7', '', 'Grey'], ['8004444', 'Bo', 'Kim', '8', '', 'Black'], ['8005555', 'Di', 'May', '7', '', 'Purple']];
  // The LRR responses (Form tab) and the Master Log, like EMS Follow-Up reads them.
  const sheet = (name, rows, form) => { const s = { getName: () => name, getFormUrl: () => form ? 'form' : '', getLastRow: () => rows.length,
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }) }; return s; };
  const lrr = sheet('Form Responses 1', [['Timestamp', 'Email Address', 'First Name', 'Last Name'],
    [us, '8001111@gomounts.org', 'Ann', 'Lee'], [us, '8001111@gomounts.org', 'Ann', 'Lee'], // the same student twice = 1
    [us, 'teacher@easdpa.org', 'Cy', 'Ro'],                                                 // matched by name
    ['1/2/2020 9:00:00', '8004444@gomounts.org', 'Bo', 'Kim'],                               // another month
    [us, 'x@easdpa.org', 'Nobody', 'Here']], true);
  const log = sheet('Master Log', [['Entry Date', 'Student Name', 'Student 800#', 'Consequence Type', 'Consequence Date', 'Status'],
    [d, 'Kim, Bo', '', 'Admin Lunch Detention', d, ''], [d, 'Ed Park', '8002222', 'Teacher Lunch Detention', d, 'Cancelled'],
    [d, 'Ed Park', '8002222', 'Time in Office', d, '']]);
  w.SpreadsheetApp.openById = id => {
    if (id === '1g8VpAeyE8md-1us58uHZxtRAKKFCTCKHhuwC8ZOpzyc') return { getSheets: () => [sheet('Notes', [['x']]), lrr], getSheetByName: () => null };
    if (id === '1IVFnkQQvSvNSY_OZPMutPzkTqmJ1j5XYRoT9YvNy-v4') return { getSheets: () => [log], getSheetByName: n => n === 'Master Log' ? log : null };
    throw new Error('no ' + id);
  };
  const c = J(w.followUpLrrCounts_());
  assert.deepStrictEqual(c.counts, { BLACK: 1, GOLD: 1, GREY: 1, PURPLE: 0 }, 'one per student; cancelled LDs and other consequences skipped');
  assert.strictEqual(c.lrr, 4); assert.strictEqual(c.ld, 1); assert.strictEqual(c.unmatched, 1);
  assert.ok(/lrr_ld: BLACK 1, GOLD 1, GREY 1, PURPLE 0/.test(w.sendFollowUpStats_()));
  const sm = w.book.getSheetByName('Squad Monthly').rows, H = sm[0], lc = H.indexOf('lrr_ld');
  const rowOf = sq => sm.find(r => w.ymOf_(r[0]) === lm.month && r[1] === sq);
  assert.ok(SQUADS.every(sq => rowOf(sq)), 'a Squad Monthly row per squad for last month');
  assert.deepStrictEqual(SQUADS.map(sq => rowOf(sq)[lc]), [1, 1, 1, 0]);
  w.sendFollowUpStats_();
  assert.strictEqual(sm.filter(r => w.ymOf_(r[0]) === lm.month).length, 4, 'updates its own cells, no duplicate rows');
  let zones = J(w.mapZones_(null, true));
  assert.strictEqual(zones.find(z => z.zone === 'Cafeteria').holder, 'PURPLE', 'fewest LRR + LD students per 100 (Students tab sizes)');
  rowOf('GOLD')[lc] = 0; // staff typed a correction
  assert.ok(/Kept the number staff typed for GOLD/.test(w.sendFollowUpStats_()));
  assert.strictEqual(rowOf('GOLD')[lc], 0);
  zones = J(w.mapZones_(null, true));
  assert.strictEqual(zones.find(z => z.zone === 'Cafeteria').holder, 'PURPLE', 'GOLD ties at 0: the holder keeps it');
  // Multipliers: an area's own Multiplier beats its rule's; blank goes back to the rule.
  const mz = w.book.getSheetByName('Map Zones'), h = mz.rows[0], mcol = h.indexOf('Multiplier');
  assert.ok(mcol > -1, 'Map Zones has a Multiplier column');
  assert.strictEqual(zones.find(z => z.zone === 'Cafeteria').mult, 1.5);
  mz.rows.forEach(r => { if (r[1] === 'Cafeteria') r[mcol] = 4; if (r[1] === 'Music Wing') r[mcol] = 0.5; });
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(zones.find(z => z.zone === 'Cafeteria').mult, 4);
  assert.strictEqual(zones.find(z => z.zone === 'Music Wing').mult, 0.5);
  assert.strictEqual(zones.find(z => z.zone === 'Auditorium').mult, 2, 'check-ins x2');
  // The weekly pay uses it: PURPLE holds the Cafeteria (Summit): 5 x 4 x 2 = 40.
  w.setSettingValue_('GAME_AWARDS', 'ON'); w.props['game-paid-week'] = 'old';
  w.ScriptApp = { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }) };
  w.gameTick();
  const ev = w.book.getSheetByName('events').rows, terr = ev.filter(r => r[2] === 'territory').find(r => r[9] > 0);
  assert.ok(terr && terr[9] >= 40, 'the Cafeteria pays 5 x 4 x 2');
  // The Map editor round-trips it; blank clears it.
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const loaded = JSON.parse(w.clashMapLoad('T'));
  assert.strictEqual(loaded.zones.find(z => z.zone === 'Cafeteria').mult, 4);
  loaded.zones.find(z => z.zone === 'Cafeteria').mult = '2.5';
  loaded.zones.find(z => z.zone === 'Music Wing').mult = '';
  w.clashMapSave('T', JSON.stringify(loaded));
  zones = J(w.mapZones_(null, false));
  assert.strictEqual(zones.find(z => z.zone === 'Cafeteria').mult, 2.5);
  assert.strictEqual(zones.find(z => z.zone === 'Music Wing').mult, 1, 'blank = 1');
});

test('frost check: same lines for every squad, a warning first, a repeat or two lines = freeze proposed, staff approve, thaw together, meter + explainer', () => {
  const w = world();
  const today = w.todayYmd_(), lm = w.lastMonthWindow_(today).month, prev = w.prevMonth_(lm), inLm = lm + '-05';
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureFrostTabs_();
  assert.strictEqual(w.book.getSheetByName('Freeze Lines').rows.length, 6, 'five starting lines');
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Last Contribution'],
    ['8001111', 'Ann L.', 'Gold', '7', today], ['8002222', 'Ed P.', 'Gold', '8', ''], ['8003333', 'Cy R.', 'Grey', '7', ''], ['8004444', 'Bo K.', 'Black', '8', '']];
  // Lines for the test (metrics tab: attendance BLACK 90, GOLD 91, GREY 92, PURPLE 93).
  w.writeRowsByHeader_(w.book.getSheetByName('Freeze Lines'), [
    { Show: true, Marker: 'LRR + LD students', Measures: 'stat: LRR + LD Students', 'Freezes If': 'Above', Line: 50, 'Per 100 Students': true, Kind: 'Peaks', 'What Students See': 'Students with an LRR or LD' },
    { Show: true, Marker: 'Attendance', Measures: 'attendance', 'Freezes If': 'Below', Line: 92, 'Per 100 Students': false, Kind: 'Peaks', 'What Students See': 'Attendance rate' },
    { Show: true, Marker: 'Points floor', Measures: 'points', 'Freezes If': 'Below', Line: 1, 'Per 100 Students': true, Kind: 'Fun', 'What Students See': 'Points earned' }]);
  // BLACK's LRR + LD number on Squad Monthly (the older 'stat: LRR + LD Students' name still reads lrr_ld).
  w.ensureConquestTabs_();
  const smH = w.book.getSheetByName('Squad Monthly').rows[0];
  w.book.getSheetByName('Squad Monthly').rows.push(smH.map(h => h === 'Month' ? lm : h === 'Squad' ? 'BLACK' : h === 'lrr_ld' ? 1 : ''));
  assert.deepStrictEqual(J(w.schoolStat_('lrr_ld', lm)), { BLACK: 1, GOLD: null, GREY: null, PURPLE: null });
  assert.deepStrictEqual(J(w.schoolStat_('LRR + LD Students', lm)), { BLACK: 1, GOLD: null, GREY: null, PURPLE: null }, 'old name, same column');
  w.book.getSheetByName('events').rows.splice(1); // only this test's points
  w.book.getSheetByName('events').rows.push([501, 'Spirit', 'event', inLm, '', '', 0, 10, 10, 0], [502, 'Spirit', 'event', prev + '-05', '', '', 0, 10, 10, 0]);
  // Before FROST_START nothing is checked.
  w.setSettingValue_('FROST_START', '2099-01');
  assert.ok(/before FROST_START/.test(w.runFrostCheck_(lm)[0]));
  w.setSettingValue_('FROST_START', prev);
  // Month 1: GOLD crosses attendance only = a frost warning. BLACK crosses attendance + points = freeze proposed.
  w.runFrostCheck_(prev);
  let log = w.sheetRows_('Frost Log');
  const st = (m, s) => (log.find(r => String(r.Month).slice(0, 7) === m && r.Squad === s) || {}).Status;
  assert.strictEqual(st(prev, 'GOLD'), 'Frost warning');
  assert.strictEqual(st(prev, 'GREY'), 'Safe');
  assert.strictEqual(st(prev, 'BLACK'), 'Freeze proposed');
  assert.strictEqual(st(prev, 'PURPLE'), 'Safe', 'no students on the roster: per-100 lines have nothing to measure');
  // Month 2: GOLD crosses attendance again = freeze proposed (the same line two months running).
  w.runFrostCheck_(lm);
  log = w.sheetRows_('Frost Log');
  assert.strictEqual(st(lm, 'GOLD'), 'Freeze proposed');
  assert.strictEqual(log.find(r => String(r.Month).slice(0, 7) === lm && r.Squad === 'GOLD').Kind, 'Peaks');
  assert.strictEqual(w.runFrostCheck_(lm).length, 0, 'each month is checked once');
  // Nothing freezes until staff approve.
  assert.strictEqual(w.freezeDetail_('GOLD'), null);
  assert.strictEqual(w.applyApprovedFrost_().length, 0);
  const fl = w.book.getSheetByName('Frost Log'), ap = fl.rows[0].indexOf('Approve');
  fl.rows.forEach(r => { if (String(r[0]).slice(0, 7) === lm && r[1] === 'GOLD') r[ap] = true; });
  assert.ok(/GOLD: Peaks Freeze started/.test(w.applyApprovedFrost_()[0]));
  assert.strictEqual(w.applyApprovedFrost_().length, 0, 'applied once');
  const fz = J(w.freezeDetail_('GOLD'));
  assert.strictEqual(fz.kind, 'Peaks');
  assert.deepStrictEqual(fz.goals.map(g => g.type), ['marker', 'everyone', 'points', 'staff'], 'fix the line, everyone pitches in, earn points, a reflection');
  assert.strictEqual(fz.goals[0].met, false, 'the line is checked on the 1st after a whole month');
  assert.strictEqual(fz.ready, false);
  assert.strictEqual(w.freezeDetail_('BLACK'), null, 'a proposal nobody approved never freezes');
  // Fix the line: a whole month on the safe side after the freeze began.
  assert.strictEqual(w.markerSafe_('GREY', 'Attendance', '2020-01-01'), 1);
  assert.strictEqual(w.markerSafe_('GOLD', 'Attendance', '2020-01-01'), 0);
  // A squad already frozen is logged Still frozen, not proposed again.
  const next = w.runFrostCheck_(lm, true).find(l => /^GOLD/.test(l));
  assert.ok(/Still frozen/.test(next));
  // What students see: squad totals vs each line, no names, no 800#s.
  const meter = J(w.frostMeter_());
  assert.strictEqual(meter.GOLD.markers.length, 3);
  assert.strictEqual(meter.GOLD.live, true);
  assert.ok(meter.GOLD.markers.find(m => m.label === 'Attendance rate').over);
  const feed = w.clashTvFeed();
  assert.ok(JSON.parse(feed).frost.BLACK, 'the TV gets the meter');
  const ex = JSON.parse(w.clashFrostExplainer());
  assert.strictEqual(ex.lines.length, 3);
  assert.ok(ex.lines.find(l => l.marker === 'Attendance').pct);
  assert.ok(/together/.test(ex.script) && /No one thaws alone/.test(ex.script));
  assert.ok(!/8001111|Ann L/.test(JSON.stringify(ex) + feed), 'no names or 800#s');
  assert.ok(w.thawGoals_('marker: Interventions')[0].type === 'marker');
});

test('insights: points balance flags, You said we did, State of the Squads email (once a month), privacy check of every public page, role guides from Settings', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureFrostTabs_(); w.ensureYouSaidTab_(); w.ensureWeekTabs_();
  const today = w.todayYmd_(), ago = n => w.ymdShift_(today, -n);
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'],
    ['8001111', 'Ann', 'Lee', '7', '', 'Gold'], ['8002222', 'Ed', 'Park', '8', '', 'Grey'], ['8003333', 'Cy', 'Ro', '7', '', 'Black'], ['8004444', 'Di', 'May', '8', '', 'Purple']];
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Ed P.', 'Grey', '8']];
  // ── (2) Points balance: Trait Dough is most of everything, GOLD's lead is all Trait Dough, only GREY did duels.
  const ev = w.book.getSheetByName('events');
  ev.rows.splice(1);
  ev.rows.push([1, 'Trait Dough', 'trait_dough', ago(3), '', '', 10, 400, 10, 10], [2, 'Duel', 'duel_bonus', ago(4), '', '', 0, 0, 60, 0],
    [3, 'Poll', 'daily_poll', ago(5), '', '', 20, 20, 20, 20], [4, 'Old', 'trait_dough', ago(90), '', '', 0, 999, 0, 0],
    [5, 'TJ', 'trail_journal', ago(2), '', '', 0, 0, 0, 900]);
  const b = J(w.pointsBalance_());
  assert.strictEqual(b.total, 570, 'last 30 days only; private behavior rows never count');
  assert.ok(b.flags.some(l => /Trait Dough is 75\.4% of every point/.test(l)), b.flags.join(' | '));
  assert.ok(b.flags.some(l => /Only Grey earned .*Squad Duel/.test(l)));
  assert.ok(b.flags.some(l => /Gold's lead over Grey .* is mostly .*Trait Dough/.test(l)));
  assert.ok(b.flags.some(l => /One row gave Gold 400 points/.test(l)));
  w.writePointsBalance_();
  assert.strictEqual(w.book.getSheetByName('Points Balance').rows[1][0], 'trait_dough');
  // ── (3) You said, we did: a closed Pulse with enough answers gets a row; students see it once staff answer and tick Show.
  const polls = w.book.getSheetByName('Daily Polls'), votes = w.book.getSheetByName('Poll Votes');
  polls.rows.splice(1);
  polls.rows.push([true, ago(6), 'Pulse', 'What would make lunch better?', 'More time | Quieter', '', 1, '', '', '', ago(4)]);
  for (let i = 0; i < 12; i++) votes.rows.push([2, ago(5), '80099' + String(i).padStart(2, '0'), 'GOLD', i < 9 ? 'More time' : 'Quieter', '', '7']);
  w.setSettingValue_('YOU_SAID_MIN', 10);
  assert.strictEqual(w.syncYouSaid_(), 1);
  assert.strictEqual(w.syncYouSaid_(), 0, 'once per poll');
  const ys = w.book.getSheetByName('You Said We Did'), H = ys.rows[0];
  const row = ys.rows[1];
  assert.strictEqual(row[H.indexOf('What You Said')], 'Most said "More time" (75%), then "Quieter" (25%) · 12 answers');
  assert.deepStrictEqual(J(w.youSaidPublic_()), [], 'nothing public until staff answer');
  row[H.indexOf('What We Did')] = 'Lunch bell moved 5 minutes later'; row[H.indexOf('Who')] = 'the office';
  assert.deepStrictEqual(J(w.youSaidPublic_()), [], 'and tick Show');
  row[H.indexOf('Show')] = true;
  assert.strictEqual(JSON.parse(w.clashYouSaid())[0].did, 'Lunch bell moved 5 minutes later');
  assert.strictEqual(JSON.parse(w.clashPulseLive()).youSaid.length, 1, 'on the Pulse page');
  assert.strictEqual(JSON.parse(w.clashTvFeed()).youSaid.length, 1, 'and the TV');
  // ── (6) Privacy: no public page shows an 800# or a full name; a planted one is found and masked.
  let scan = J(w.privacyScan_());
  assert.ok(scan.length >= 15);
  assert.deepStrictEqual(scan.filter(x => x.findings.length), [], JSON.stringify(scan.filter(x => x.findings.length)));
  ev.rows.push([6, 'Shout-out for Ann Lee 8001111', 'shout_out', w.mondayOf_(today), '', '', 0, 1, 0, 0]);
  scan = J(w.privacyScan_());
  const hit = scan.filter(x => x.findings.length);
  assert.deepStrictEqual(hit.map(x => x.surface), ['Site data', 'TV feed', 'This Week'], 'a full name typed into an event name is caught');
  assert.deepStrictEqual(hit[0].findings, ['800# …111', 'full name A. L.'], 'and masked in the report');
  assert.ok(!JSON.stringify(hit).includes('8001111') && !/ann lee/i.test(JSON.stringify(hit)));
  assert.ok(scan.every(x => !x.note), 'every public page ran');
  ev.rows.pop();
  // ── (5) State of the Squads: last month's email, once a month, to STATE_EMAILS (or DIGEST_EMAILS).
  const sent = [];
  w.MailApp = { sendEmail: o => sent.push(o) };
  assert.ok(/No recipients/.test(w.stateOfSquadsEmail(false)));
  w.setSettingValue_('DIGEST_EMAILS', 'office@easdpa.org');
  const d = J(w.stateOfSquadsData_());
  assert.strictEqual(d.month, w.lastMonthWindow_(today).month);
  assert.ok(d.zones.length === 12 && Array.isArray(d.flags));
  assert.strictEqual(w.stateOfSquadsEmail(false), 'Sent to 1.');
  assert.strictEqual(w.stateOfSquadsEmail(false), 'Already sent for ' + d.month + '.');
  assert.ok(/State of the Squads/.test(sent[0].subject) && /The map/.test(sent[0].htmlBody) && /Squad Monthly numbers/.test(sent[0].htmlBody));
  assert.ok(!/8001111|Ann Lee/.test(sent[0].htmlBody), 'counts only');
  // ── (7) Role guides: written from Settings, nothing secret.
  w.setSettingValue_('GENERALS_CODE', 'SECRET-CODE-42');
  w.setSettingValue_('PULSE_DAYS', '4');
  const g = JSON.parse(w.clashGuides());
  assert.deepStrictEqual(g.roles.map(r => r.id), ['students', 'generals', 'staff', 'admin']);
  const text = JSON.stringify(g);
  assert.ok(/open 4 school days/.test(text), 'a Setting changes the guide');
  assert.ok(/Gym 2: .*x2\./.test(text) && /Cafeteria \(Summit\)/.test(text), 'each area with its multiplier');
  assert.ok(!/SECRET-CODE-42/.test(text) && !/8001111/.test(text) && !/1g8VpAeyE8md/.test(text), 'no code, 800# or sheet ID');
});

test('Admin › Sheet: every tab (student data grouped as private, app_data never), load, edit / add / delete, a row changed in the Sheet meanwhile is kept, menu jobs', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureFrostTabs_(); w.ensureYouSaidTab_();
  assert.throws(() => w.clashSheetTabs('nope'), /sign in as admin/);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.ensureSiteContentTabs_();
  const list = JSON.parse(w.clashSheetTabs('T')), tabs = list.map(t => t.tab);
  assert.ok(['Daily Polls', 'Poll Ideas', 'Settings', 'Squad Monthly', 'Freeze Lines', 'events', 'LRG Traits', 'Wheel Slices', 'Poll Votes'].every(t => tabs.includes(t)), tabs.join(', '));
  const all = w.book.getSheets().map(x => x.getName());
  assert.deepStrictEqual(all.filter(n => !tabs.includes(n)).sort(), all.filter(n => /^(app_data|How To Use This Sheet|How The Map Works|How My Climb Works)$/.test(n)).sort(), 'every tab but app_data and the guide tabs');
  assert.strictEqual(list.find(t => t.tab === 'Poll Votes').group, 'Student data (private)');
  assert.ok(!tabs.includes('app_data'));
  assert.throws(() => w.clashSheetLoad('T', 'app_data'), /not editable/);
  assert.throws(() => w.clashSheetLoad('T', 'No Such Tab'), /not editable/);
  // Load Daily Polls.
  const polls = w.book.getSheetByName('Daily Polls');
  polls.rows.splice(1);
  polls.rows.push([true, '2026-11-20', 'Trivia', '2+2?', '3 | 4', '4', 1, 1, '', '', ''], [false, '2026-11-21', 'This or That', 'Cats or dogs?', 'Cats | Dogs', '', 1, 1, '', '', '']);
  let d = JSON.parse(w.clashSheetLoad('T', 'Daily Polls'));
  assert.deepStrictEqual(d.headers.slice(0, 4), ['Show', 'Date', 'Kind', 'Question']);
  assert.deepStrictEqual(d.rows.map(r => r.status.split(' ')[0]), [w.todayYmd_() < '2026-11-20' ? 'Opens' : w.todayYmd_() === '2026-11-20' ? 'LIVE' : 'Closed', 'Hidden'], 'each poll row says what it does on the site');
  assert.strictEqual(d.rows.length, 2);
  assert.strictEqual(d.bools[0], true, 'Show is a checkbox column');
  assert.ok(d.choices.Kind.includes('Pulse'));
  // Edit row 2, delete row 3, add a Pulse.
  const r2 = d.rows[0], r3 = d.rows[1];
  const v2 = r2.values.slice(); v2[3] = '3+3?'; v2[4] = '5 | 6'; v2[5] = '6';
  const add = d.headers.map(h => ({ Show: true, Date: '2026-11-24', Kind: 'Pulse', Question: 'Best time for help?', Choices: 'Lunch | After school', 'Participation Points': '1', Through: '2026-11-26' })[h] ?? '');
  let r = JSON.parse(w.clashSheetSave('T', 'Daily Polls', JSON.stringify({ headers: d.headers, edits: [{ row: r2.row, before: r2.values, values: v2 }], deletes: [{ row: r3.row, before: r3.values }], adds: [add] })));
  assert.deepStrictEqual([r.edited, r.added, r.deleted, r.conflicts.length], [1, 1, 1, 0]);
  assert.deepStrictEqual(polls.rows.slice(1).map(x => x[3]), ['3+3?', 'Best time for help?']);
  assert.strictEqual(polls.rows[2][6], 1, 'a typed number goes in as a number');
  assert.strictEqual(polls.rows[1][0], true, 'checkboxes stay true/false');
  // Someone edits the Sheet after the page loaded: that row is not overwritten.
  d = JSON.parse(w.clashSheetLoad('T', 'Daily Polls'));
  polls.rows[1][3] = 'Changed in the Sheet';
  const v = d.rows[0].values.slice(); v[3] = 'From the panel';
  r = JSON.parse(w.clashSheetSave('T', 'Daily Polls', JSON.stringify({ headers: d.headers, edits: [{ row: d.rows[0].row, before: d.rows[0].values, values: v }] })));
  assert.deepStrictEqual([r.edited, J(r.conflicts)], [0, [2]]);
  assert.strictEqual(polls.rows[1][3], 'Changed in the Sheet');
  assert.throws(() => w.clashSheetSave('T', 'Daily Polls', JSON.stringify({ headers: ['Different'], edits: [] })), /columns .* changed/);
  // Settings: change a value from the panel and it takes effect.
  d = JSON.parse(w.clashSheetLoad('T', 'Settings'));
  const ki = d.headers.indexOf('Key'), vi = d.headers.indexOf('Value');
  const row = d.rows.find(x => x.values[ki] === 'PULSE_DAYS');
  const nv = row.values.slice(); nv[vi] = '5';
  w.clashSheetSave('T', 'Settings', JSON.stringify({ headers: d.headers, edits: [{ row: row.row, before: row.values, values: nv }] }));
  assert.strictEqual(String(w.getSetting_('PULSE_DAYS')), '5');
  assert.ok(w.book.getSheetByName('Admin Edits').rows.length >= 3, 'each save is logged');
  // Menu jobs from the panel.
  const acts = JSON.parse(w.clashSheetActions('T')).map(a => a.id);
  assert.ok(['nextPulse', 'schedule', 'youSaid', 'balance', 'privacy'].every(a => acts.includes(a)));
  assert.ok(/Pulse/.test(JSON.parse(w.clashSheetAction('T', 'announce')).message) || JSON.parse(w.clashSheetAction('T', 'announce')).message.length > 0);
  assert.throws(() => w.clashSheetAction('T', 'deleteEverything'), /Unknown action/);
});

test('the site shows polls and the Pulse before they open; LRG traits and wheel slices come from their tabs', () => {
  const w = world();
  w.ensureSettings_(); w.ensurePollTabs_(); w.ensureSiteContentTabs_();
  const today = w.todayYmd_(), ahead = n => w.ymdShift_(today, n);
  const polls = w.book.getSheetByName('Daily Polls');
  polls.rows.splice(1);
  polls.rows.push([true, ahead(2), 'Pulse', 'Best time for help?', 'Lunch | After school', '', 1, '', '', '', ahead(4)], [true, ahead(3), 'Trivia', '2+2?', '3 | 4', '4', 1, 1, '', '', ''], [false, ahead(1), 'Trivia', 'Hidden?', 'A | B', '', 1, 1, '', '', '']);
  const dp = JSON.parse(w.clashDailyPolls(''));
  assert.deepStrictEqual([dp.today.length, dp.last], [0, null]);
  assert.deepStrictEqual(dp.next.map(p => p.question), ['Best time for help?', '2+2?'], 'coming up, in date order; hidden rows never');
  assert.ok(!('answer' in dp.next[1]), 'a trivia answer never goes out early');
  assert.strictEqual(JSON.parse(w.clashPulseLive()).next[0].question, 'Best time for help?');
  // Traits and wheel: seeded with what the page had, then edits show on the site.
  const tr = w.siteTraits_();
  assert.strictEqual(tr.length, 9);
  assert.strictEqual(tr[0].month, 'September');
  assert.ok(tr[0].skills.length >= 3 && tr[0].desc.length > 10);
  const ts = w.book.getSheetByName('LRG Traits'); ts.rows[1][2] = 'Growth Mindset (edited)';
  assert.strictEqual(w.siteTraits_()[0].trait, 'Growth Mindset (edited)');
  const wheel = w.siteWheel_();
  assert.strictEqual(wheel.length, 24);
  assert.ok(wheel.some(x => x.loyalty && x.name === 'LOYALTY'));
  const v = JSON.parse(JSON.stringify(w.publicLoad_(false))).value;
  assert.ok(v.siteTraits.length === 9 && v.siteWheel.length === 24, 'the page gets both');
  w.book.getSheetByName('Wheel Slices').rows.splice(1);
  assert.strictEqual(w.siteWheel_(), null, 'an empty tab = the built-in wheel');
});

test('TV: settings pick the slides and seconds, the Poll Board carries the standings, the next poll and the vote link, multi-day polls stay live', () => {
  const w = world();
  w.ensureSettings_(); w.ensurePollTabs_();
  const tv = J(w.tvSettings_());
  assert.strictEqual(tv.seconds, 9);
  assert.strictEqual(tv.slides.length, 11);
  assert.deepStrictEqual(tv.pollSlides, ['standings', 'pulse', 'polls']);
  assert.strictEqual(tv.voteUrl, "https://clashofclasses.org/vote"); assert.strictEqual(tv.voteText, "clashofclasses.org/vote");
  w.setSettingValue_('TV_SECONDS', '15'); w.setSettingValue_('TV_SLIDES', 'polls, standings, nonsense');
  assert.deepStrictEqual(J(w.tvSettings_()).slides, ['standings', 'polls']);
  assert.strictEqual(J(w.tvSettings_()).seconds, 15);
  assert.ok(JSON.parse(JSON.stringify(w.publicLoad_(false))).value.tv.seconds === 15, 'the page gets it');
  const today = w.todayYmd_(), ahead = n => w.ymdShift_(today, n);
  const polls = w.book.getSheetByName('Daily Polls');
  polls.rows.splice(1);
  polls.rows.push([true, w.ymdShift_(today, -1), 'Trivia', '2+2?', '3 | 4', '4', 1, 1, '', '', ahead(1)], [true, ahead(3), 'Pulse', 'Lunch?', 'A | B', '', 1, '', '', '', '']);
  w.book.getSheetByName('events').rows.push([901, 'Big day', 'event', today, '', '', 0, 30, 5, 0]);
  const b = JSON.parse(w.clashPollBoard());
  assert.strictEqual(b.live, true, 'a poll that opened yesterday and runs through tomorrow is live today');
  assert.strictEqual(b.polls[0].counts, null, 'trivia counts hidden while it is open');
  assert.strictEqual(b.polls[0].answer, '');
  assert.strictEqual(b.next[0].question, 'Lunch?');
  assert.strictEqual(b.voteText, "clashofclasses.org/vote");
  assert.strictEqual(b.standings.length, 4);
  assert.strictEqual(b.standings.find(x => x.squad === 'GOLD').today, 30, 'what each squad earned today');
  assert.ok(b.standings[0].total >= b.standings[3].total, 'ranked');
});

test('season end: points after SEASON_END do not count; the reveal names the winner; the page gets it', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_();
  const today = w.todayYmd_();
  const ev = w.book.getSheetByName('events'); ev.rows.splice(1);
  ev.rows.push([1, 'Before', 'event', w.ymdShift_(today, -5), '', '', 0, 10, 0, 0], [2, 'After', 'event', today, '', '', 50, 0, 0, 0]);
  w.setSettingValue_('SEASON_END', w.ymdShift_(today, -1));
  const tot = J(w.squadTotals_());
  assert.deepStrictEqual([tot.GOLD, tot.BLACK], [10, 0], 'the 50 after the season ends never counts');
  let si = J(w.seasonInfo_());
  assert.ok(si.over && si.revealed && si.winner === 'GOLD');
  w.setSettingValue_('BASH_REVEAL', w.ymdShift_(today, 3));
  si = J(w.seasonInfo_());
  assert.ok(si.over && !si.revealed && !si.winner, 'the winner waits for the reveal');
  w.setSettingValue_('SEASON_END', w.ymdShift_(today, 10));
  si = J(w.seasonInfo_());
  assert.deepStrictEqual([si.over, si.daysLeft], [false, 10]);
  assert.strictEqual(JSON.parse(JSON.stringify(w.publicLoad_(false))).value.season.end, w.ymdShift_(today, 10));
});

test('Avalanche: only last place, charged by votes + confirmed check-ins this marking period, once per marking period, double points paid as a bonus row', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureAvalancheTab_();
  const today = w.todayYmd_(), mp = J(w.mpFor_(today)).now;
  assert.ok(mp, 'today is in a marking period');
  const ev = w.book.getSheetByName('events'); ev.rows.splice(1);
  ev.rows.push([1, 'Big', 'event', w.ymdShift_(today, -3), '', '', 100, 90, 80, 10]); // PURPLE last
  w.setSettingValue_('AVALANCHE_CHARGE', 3);
  let st = J(w.avalancheStatus_('PURPLE'));
  assert.ok(st.last && !st.full && !st.ready);
  assert.strictEqual(J(w.avalancheStatus_('GOLD')).last, false);
  assert.throws(() => w.startAvalanche_('PURPLE', 'test'), /meter isn't full/);
  const votes = w.book.getSheetByName('Poll Votes');
  votes.rows.push([2, today, '8000001', 'PURPLE', 'A', '', '7'], [2, today, '8000002', 'PURPLE', 'B', '', '7'], [2, today, '8000003', 'GOLD', 'A', '', '7']);
  w.book.insertSheet('Event Check-ins').rows = [['Event', 'Date', 'Kind', '800#', 'Name', 'Squad', 'Checked In', 'Confirmed', 'Confirmed By'],
    ['Relay', today, 'Move', '8000004', 'X', 'PURPLE', today, true, 'G'], ['Relay', today, 'Move', '8000005', 'Y', 'PURPLE', today, false, '']];
  st = J(w.avalancheStatus_('PURPLE'));
  assert.deepStrictEqual([st.charge, st.full, st.ready], [3, true, true], '2 votes + 1 confirmed check-in (the unconfirmed one does not count)');
  assert.throws(() => w.startAvalanche_('GOLD', 'test'), /last place/);
  st = J(w.startAvalanche_('PURPLE', 'General: Test'));
  assert.ok(st.active && st.active.start === today);
  assert.throws(() => w.startAvalanche_('PURPLE', 'again'), /already rolling/);
  // Double points: matching points earned in the window are paid again, once.
  ev.rows.push([2, 'Daily Poll', 'daily_poll', today, '', '', 0, 0, 0, 6], [3, 'Spirit', 'event', today, '', '', 0, 0, 0, 40]);
  w.payAvalanches_();
  const bonus = ev.rows.filter(r => r[2] === 'avalanche');
  assert.strictEqual(bonus.length, 1);
  assert.strictEqual(bonus[0][9], 6, 'only the poll points double, not the plain event');
  w.payAvalanches_();
  assert.strictEqual(ev.rows.filter(r => r[2] === 'avalanche').length, 1, 'paid once');
  // Once per marking period, even after it ends.
  const av = w.book.getSheetByName('Avalanche'); av.rows[1][2] = w.ymdShift_(today, -20); av.rows[1][3] = w.ymdShift_(today, -14);
  assert.throws(() => w.startAvalanche_('PURPLE', 'x'), /already used/);
  assert.ok(J(w.standingFor_('PURPLE', J(w.squadTotals_()))).avalanche, 'My Squad and HQ get it with the standing');
});

test('Virtual Trait Dough: teacher password, never their own squad, 1/3/5 points, a trait and what they did, daily limit, lockout; counts as Trait Dough with only "Ann L." public', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureDoughTabs_(); w.ensureSiteContentTabs_();
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'],
    ['8001111', 'Ann', 'Lee', '7', '', 'Grey'], ['8002222', 'Ed', 'Park', '8', '', 'Gold'], ['8003333', 'Cy', 'Ro', '7', '', 'Purple']];
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Mrs. Example', 'GOLD', 74]);
  const start = JSON.parse(w.clashDoughStart());
  assert.ok(start.teachers.includes('Mrs. Example') && !JSON.stringify(start).includes('74'), 'names only: never a password or a squad');
  assert.deepStrictEqual(start.points, [1, 3, 5]);
  assert.strictEqual(start.traits.length, 9, 'the LRG traits');
  assert.throws(() => w.clashDoughSignIn('Mrs. Example', '75'), /doesn't match/);
  const me = JSON.parse(w.clashDoughSignIn('Mrs. Example', '74'));
  assert.deepStrictEqual([me.squad, me.left], ['GOLD', 10]);
  const found = JSON.parse(w.clashDoughFind(me.token, 'e'));
  assert.ok(found.every(x => x.squad !== 'GOLD'), 'her own squad never comes up');
  assert.throws(() => w.clashDoughGive(me.token, '8002222', start.traits[0], 'Helped clean up the room', 3), /other squads/);
  assert.throws(() => w.clashDoughGive(me.token, '8001111', start.traits[0], 'Helped', 3), /what they did/);
  assert.throws(() => w.clashDoughGive(me.token, '8001111', start.traits[0], 'Helped clean up the room', 4), /Pick 1, 3, 5/);
  const r = JSON.parse(w.clashDoughGive(me.token, '8001111', start.traits[0], 'Helped a classmate who was stuck', 5));
  assert.deepStrictEqual([r.student, r.squad, r.points, r.left], ['Ann L.', 'GREY', 5, 9]);
  const row = events(w).find(x => x[2] === 'trait_dough' && /^Virtual/.test(x[1]));
  assert.ok(row && row[1] === 'Virtual Trait Dough: Ann L.' && row[8] === 5, 'Trait Dough for Grey, first name + last initial');
  assert.ok(w.book.getSheetByName('Virtual Dough').rows[1].includes('Ann Lee'), 'the full name stays on the staff tab');
  w.setSettingValue_('VIRTUAL_DOUGH_DAILY', 1);
  assert.throws(() => w.clashDoughGive(me.token, '8003333', start.traits[1], 'Held the door for everyone', 1), /all 1 of today/);
  for (let i = 0; i < 5; i++) { try { w.clashDoughSignIn('Mrs. Example', 'nope'); } catch (e) {} }
  assert.throws(() => w.clashDoughSignIn('Mrs. Example', '74'), /15 minutes/);
});

test('Service: a student sends what they did + a reflection + a link; staff ask for more, the student answers, staff approve 5/10/20 (or deny); points go to the squad', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureServiceTab_();
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Grey']];
  assert.throws(() => w.clashServiceSubmit('8009999', '{}'), /800 number/);
  assert.throws(() => w.clashServiceSubmit('8001111', JSON.stringify({ what: 'Food drive', reflection: 'short' })), /reflection/);
  assert.throws(() => w.clashServiceSubmit('8001111', JSON.stringify({ what: 'Food drive at church', reflection: 'It mattered because families need food and I learned how much a small thing helps.', link: 'javascript:x' })), /https/);
  let mine = JSON.parse(w.clashServiceSubmit('8001111', JSON.stringify({ what: 'Food drive at church', when: 'Saturday', reflection: 'It mattered because families need food and I learned how much a small thing helps.', link: 'https://example.org/photo' })));
  assert.strictEqual(mine[0].status, 'Waiting');
  let list = JSON.parse(w.clashServiceList('T'));
  assert.strictEqual(list.open.length, 1);
  const id = list.open[0].id;
  assert.throws(() => w.clashServiceDecide('T', id, 'info', 0, ''), /question/);
  list = JSON.parse(w.clashServiceDecide('T', id, 'info', 0, 'Who ran the drive?'));
  mine = JSON.parse(w.clashServiceMine('8001111'));
  assert.deepStrictEqual([mine[0].status, mine[0].note], ['More info', 'Who ran the drive?']);
  mine = JSON.parse(w.clashServiceReply('8001111', id, JSON.stringify({ reply: 'Our youth group did' })));
  assert.strictEqual(mine[0].status, 'Waiting', 'back on the list');
  assert.throws(() => w.clashServiceDecide('T', id, 'approve', 7, ''), /Pick 5, 10, 20/);
  w.clashServiceDecide('T', id, 'approve', 10, '');
  const row = events(w).find(x => x[2] === 'service');
  assert.ok(row && row[1] === 'Service: Ann L.' && row[8] === 10);
  assert.throws(() => w.clashServiceDecide('T', id, 'deny', 0, 'nope nope'), /Already approved/);
  assert.strictEqual(JSON.parse(w.clashServiceMine('8001111'))[0].points, 10);
  assert.ok(!JSON.parse(w.clashServiceMine('8002222')).length, 'only your own');
});

test('Squad Spotlight suggests from Virtual Dough and service; Morning Clash and the family update carry counts, the vote link and first-name stories only; the version check names stale files', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureDoughTabs_(); w.ensureServiceTab_(); w.ensureSpotlightTab_(); w.ensureSiteContentTabs_(); w.ensureYouSaidTab_();
  const today = w.todayYmd_(), lastWeek = w.ymdShift_(w.mondayOf_(today), -3);
  w.book.getSheetByName('Virtual Dough').rows.push([lastWeek + ' 10:00', 'Mrs. Example', 'GOLD', '8001111', 'Ann Lee', 'GREY', 'Communication', 'Explained the lab to a new student', 3]);
  assert.strictEqual(w.suggestSpotlights_(), 1);
  assert.strictEqual(w.suggestSpotlights_(), 0, 'once a week');
  const sp = w.book.getSheetByName('Squad Spotlight');
  assert.deepStrictEqual(J(sp.rows[1].slice(2, 4)), ['GREY', 'Ann L.']);
  assert.deepStrictEqual(J(w.spotlightPublic_()), [], 'nothing shows until staff tick Show');
  sp.rows[1][0] = true;
  const m = JSON.parse(w.clashMorning());
  assert.ok(m.standings.length === 4 && m.voteText === 'clashofclasses.org/vote' && m.spotlight[0].who === 'Ann L.' && m.trait);
  const fam = JSON.parse(w.clashFamily('', 'gold'));
  assert.ok(fam.squads.length === 4 && fam.squad === 'GOLD' && /\d{4}/.test(fam.label));
  assert.ok(!/Ann Lee|8001111/.test(JSON.stringify(m) + JSON.stringify(fam)), 'no full names or 800#s');
  // What's live: a stamp that differs from the newest list = paste that file; no stamp = make it.
  const rep = J(w.versionReport_({ '29_Balance.gs': 'zzzz', '30_YouSaid.gs': w.FILE_STAMP_30_YouSaid, '99_New.gs': 'abc' }));
  assert.deepStrictEqual(rep.need.sort(), ['29_Balance.gs', '99_New.gs']);
  assert.strictEqual(rep.files.find(x => x.file === '99_New.gs').status, 'missing');
  assert.strictEqual(require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, '..', 'tools', 'stamp-files.js'), '--check']).status, 0, 'every file stamp is current (run node tools/stamp-files.js)');
});

test("Cliff's tour grows on a live tab: new steps added by title, untouched first wording refreshed, staff edits kept, TOUR_VERSION bumped once", () => {
  const w = world();
  w.ensureSettings_();
  const tab = w.book.insertSheet('Tutorial Steps');
  tab.rows = [['Show', 'Page', 'Order', 'Go To', 'Spotlight', 'Title', 'Text'],
    [true, 'site', 1, 'home', '', "Hi, I'm Cliff!", 'Our own hello'],
    [true, 'site', 5, 'home', 'map', 'Conquer the school', 'Every area of the building is a territory. Earn the right kind of points to take it, and hold it to earn bonus points every week.'],
    [true, 'site', 7, 'home', 'poll', 'The Daily Poll', 'Staff rewrote this one.'],
    [true, 'site', 20, 'home', '', 'Our own step', 'Made by staff.']];
  w.setSettingValue_('TOUR_VERSION', '3');
  const n = w.ensureTourTab_();
  assert.ok(n > 10, 'new steps added: ' + n);
  const rows = J(w.sheetRows_('Tutorial Steps'));
  const by = t => rows.find(r => r.Page === 'site' && r.Title === t);
  assert.strictEqual(by("Hi, I'm Cliff!").Text, 'Our own hello', 'staff edits kept');
  assert.strictEqual(by('The Daily Poll').Text, 'Staff rewrote this one.');
  assert.ok(/judged|won a different way/.test(by('Conquer the school').Text), 'the first wording is refreshed');
  assert.ok(by('Avalanche!') && by('Service and kindness') && by('The Pulse') && by('Our own step'));
  assert.strictEqual(String(w.getSetting_('TOUR_VERSION')), '4', 'everyone sees the new tour once');
  assert.strictEqual(w.ensureTourTab_(), 0, 'a second Run setup changes nothing');
  assert.strictEqual(String(w.getSetting_('TOUR_VERSION')), '4');
  const tour = JSON.parse(w.clashTour('site'));
  const order = tour.steps.map(x => x.title);
  assert.ok(order.indexOf('Avalanche!') > order.indexOf('Four squads') && order.indexOf('Avalanche!') < order.indexOf('Our own step'), 'decimal orders slot the new steps in');
});

test('end of year: awards from the season, the reveal is admin-only, new-year rollover archives first and keeps setup tabs', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureDoughTabs_(); w.ensureServiceTab_(); w.ensureSpotlightTab_(); w.ensureAvalancheTab_();
  const today = w.todayYmd_(), d = w.ymdShift_(today, -2);
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Grey'], ['8002222', 'Ed', 'Park', '8', '', 'Gold']];
  w.book.getSheetByName('Virtual Dough').rows.push([d + ' 10:00', 'Mrs. Example', 'GOLD', '8001111', 'Ann Lee', 'GREY', 'Grit', 'Kept going', 3]);
  w.book.getSheetByName('Service Submissions').rows.push(['S1', d, '8002222', 'Ed Park', 'GOLD', 'Food drive', '', 'Long enough reflection text here.', '', '', 'Approved', 10, '', '', 'Admin', d + ' 09:00']);
  w.book.getSheetByName('Poll Votes').rows.push([2, d, '8002222', 'GOLD', 'A', '', '8']);
  const aw = J(w.yearAwards_());
  const by = t => aw.find(a => a.title === t);
  assert.ok(by('Service Star').who === 'Ed P.' && by('Voice of the School').who === 'Ed P.', JSON.stringify(aw));
  assert.ok(aw.some(a => a.title === 'Never Froze'));
  assert.ok(!/Ann Lee|Ed Park|8001111/.test(JSON.stringify(aw)), 'first name + last initial only');
  assert.throws(() => w.clashReveal('nope'), /sign in as admin/);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const rv = JSON.parse(w.clashReveal('T'));
  assert.ok(rv.standings.length === 4 && rv.standings[3].place === 1 && rv.winner === rv.standings[3].squad, 'standings run 4th to 1st, winner last');
  // Rollover: preview changes nothing; the run needs NEW YEAR and an archive copy first.
  const before = w.book.getSheetByName('events').rows.length;
  const p = J(w.rolloverPreview_());
  assert.ok(p.tabs.some(t => t.tab === 'events') && /archive/.test(p.archive));
  assert.strictEqual(w.book.getSheetByName('events').rows.length, before, 'preview changes nothing');
  assert.throws(() => w.rolloverYear_('yes'), /NEW YEAR/);
  let copied = null;
  w.DriveApp = { getFileById: () => ({ getLastUpdated: () => new Date(), makeCopy: n => { copied = n; return { getId: () => 'copy1', getUrl: () => 'https://docs.google.com/x' }; } }) };
  w.setSettingValue_('SEASON_END', '2027-05-28');
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Mrs. Example', 'GOLD', 74, '']);
  const lines = J(w.rolloverYear_('new year'));
  assert.ok(copied && /archive/.test(copied), 'archived first');
  assert.strictEqual(w.book.getSheetByName('events').rows.length, 1, 'points cleared, header kept');
  assert.strictEqual(w.book.getSheetByName('Virtual Dough').rows.length, 1);
  assert.ok(w.book.getSheetByName('Dough Teachers').rows.length === 3 && w.book.getSheetByName('Conquest Rules').rows.length > 5, 'setup tabs kept');
  assert.strictEqual(String(w.getSetting_('SEASON_END')), '2028-05-26', 'a year on, same weekday');
  assert.ok(lines.some(l => /MARKING_PERIODS/.test(l)));
});

test('Virtual Dough guardrails: per-student daily cap, lopsided-giving flags in the balance check, the Friday nudge to teachers with an email; the setup check; Spanish family update falls back cleanly', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureDoughTabs_(); w.ensureSiteContentTabs_(); w.ensurePollTabs_();
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Grey']];
  const dt = w.book.getSheetByName('Dough Teachers');
  assert.ok(dt.rows[0].includes('Email'));
  dt.rows.push([true, 'Mrs. A', 'GOLD', 11, 'a@easdpa.org'], [true, 'Mr. B', 'BLACK', 22, '']);
  const a = JSON.parse(w.clashDoughSignIn('Mrs. A', '11')), b = JSON.parse(w.clashDoughSignIn('Mr. B', '22'));
  const trait = JSON.parse(w.clashDoughStart()).traits[0];
  w.clashDoughGive(a.token, '8001111', trait, 'Helped a classmate out', 1);
  w.clashDoughGive(b.token, '8001111', trait, 'Cleaned up the lab table', 1);
  assert.throws(() => w.clashDoughGive(a.token, '8001111', trait, 'Kind to a new student', 1), /already got 2 bills today/);
  // Flags: one teacher, one student, many bills.
  const today = w.todayYmd_(), vd = w.book.getSheetByName('Virtual Dough');
  for (let i = 0; i < 8; i++) vd.rows.push([w.ymdShift_(today, -i - 1) + ' 10:00', 'Mrs. A', 'GOLD', '8001111', 'Ann Lee', 'GREY', trait, 'x', 1]);
  const flags = J(w.pointsBalance_()).flags.join(' | ');
  assert.ok(/Mrs\. A gave \d+ of \d+ bills to one student \(Ann L\.\)/.test(flags), flags);
  assert.ok(!/Ann Lee/.test(flags));
  // The nudge: only teachers with an email.
  const sent = []; w.MailApp = { sendEmail: o => sent.push(o) };
  const lines = J(w.doughNudge_());
  assert.deepStrictEqual(lines, ['Mrs. A: sent']);
  assert.ok(/Black|Purple/.test(sent[0].htmlBody) && /\/dough/.test(sent[0].htmlBody));
  // The setup check names what to fix.
  const chk = J(w.selfCheck_());
  assert.ok(chk.length > 8 && chk.every(x => x.area && x.text));
  assert.ok(chk.filter(x => !x.ok).every(x => x.fix), 'every problem says how to fix it');
  assert.ok(chk.some(x => x.area === 'Background' && !x.ok), 'no timer in tests');
  // Spanish: the page asks for es; with no translator the Sheet text comes back in English, the label in Spanish.
  const fam = JSON.parse(w.clashFamily('', '', 'es'));
  assert.ok(fam.lang === 'es' && / de \d{4}$/.test(fam.label), fam.label);
});

test('Plinko: editable slots (rows + 1), staff give and drop squad drops, the server picks a fair path, prizes go on the events tab, practice saves nothing', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePlinkoTabs_();
  let b = JSON.parse(w.clashPlinkoBoard());
  assert.strictEqual(b.slots.length, 9);
  assert.strictEqual(b.slots[0].label, 'JACKPOT 100');
  assert.deepStrictEqual(J(b.waiting), { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 });
  assert.throws(() => w.clashPlinkoDrop('nope', 'GOLD'), /sign in as admin/);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  assert.throws(() => w.clashPlinkoDrop('T', 'GOLD'), /no drop waiting/);
  w.clashPlinkoGrant('T', 'gold', 'Won the Squad Duel', 2);
  assert.strictEqual(JSON.parse(w.clashPlinkoBoard()).waiting.GOLD, 2);
  // Every slot pays what the tab says: make them all 7 points so the test doesn't depend on luck.
  const st = w.book.getSheetByName('Plinko Slots'); st.rows.slice(1).forEach(r => { r[2] = 'points'; r[3] = 7; });
  const r = JSON.parse(w.clashPlinkoDrop('T', 'GOLD'));
  assert.strictEqual(r.path.length, 8);
  assert.strictEqual(r.slot, r.path.reduce((a, x) => a + x, 0), 'the slot is where the path ends');
  assert.strictEqual(r.points, 7);
  const ev = events(w).find(x => x[2] === 'plinko');
  assert.ok(ev && ev[7] === 7 && ev[4] === 'Won the Squad Duel');
  assert.strictEqual(JSON.parse(w.clashPlinkoBoard()).waiting.GOLD, 1, 'one drop used');
  const pr = JSON.parse(w.clashPlinkoDrop('T', 'GOLD', true));
  assert.ok(pr.practice && pr.points === 0);
  assert.strictEqual(JSON.parse(w.clashPlinkoBoard()).waiting.GOLD, 1, 'practice uses no drop');
  // Odds: a real board, the middle most often, the edges rare.
  const odds = J(w.plinkoOdds_());
  assert.ok(odds[4].percent > 27 && odds[0].percent < 0.5 && Math.abs(odds.reduce((a, o) => a + o.percent, 0) - 100) < 0.1);
  // Mystery and nothing.
  assert.strictEqual(J(w.plinkoPrize_({ kind: 'nothing', label: 'So close!' })).points, 0);
  assert.ok([5, 10].includes(J(w.plinkoPrize_({ kind: 'mystery', value: '5|10' })).points));
});

test('families: every piece is hidden until switched on; challenge via My Squad, shout-outs with Spotlight, Family Pulse once per family, Family Night check-in; points paid once a day', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureServiceTab_(); w.ensureSpotlightTab_(); w.ensureFamilyTabs_(); w.ensureSiteContentTabs_(); w.ensureDoughTabs_();
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Grey'], ['8002222', 'Ed', 'Park', '8', '', 'Gold']];
  // Off: nothing shows, nothing can be sent.
  let x = J(w.familyExtras_());
  assert.deepStrictEqual([x.challenge, x.shoutouts, x.pulse], [null, false, null]);
  assert.throws(() => w.clashFamilyShoutout('{}'), /not open/);
  assert.throws(() => w.clashFamilyDoorCheckIn('T', 'Squad Night', '8001111', 2), /FAMILY_CHECKIN/);
  ['FAMILY_CHALLENGE', 'FAMILY_SHOUTOUTS', 'FAMILY_PULSE', 'FAMILY_CHECKIN'].forEach(k => w.setSettingValue_(k, 'ON'));
  // 1. The challenge: the newest shown row; the student says they did it; staff approve as Family.
  const today = w.todayYmd_();
  w.book.getSheetByName('Family Challenges').rows.push([true, today, 'Cook dinner together']);
  assert.strictEqual(J(w.familyChallenge_()).text, 'Cook dinner together');
  w.clashServiceSubmit('8001111', JSON.stringify({ kind: 'family', reflection: 'We made tacos with my grandma.' }));
  assert.throws(() => w.clashServiceSubmit('8001111', JSON.stringify({ kind: 'family', reflection: 'We made tacos again.' })), /already told us/);
  const list = JSON.parse(w.clashServiceList('T'));
  assert.strictEqual(list.open[0].kind, 'Family');
  w.clashServiceDecide('T', list.open[0].id, 'approve', 5, '');
  assert.ok(events(w).some(r => r[2] === 'family' && r[1] === 'Family Challenge: Ann L.' && r[8] === 5));
  // 2. Shout-outs: matched by name + grade; approve with points and the Spotlight.
  assert.throws(() => w.clashFamilyShoutout(JSON.stringify({ first: 'Ann', last: 'Lee', what: 'short' })), /what they did/);
  w.clashFamilyShoutout(JSON.stringify({ first: 'ann', last: 'LEE', grade: '7', what: 'Helped her little brother with his reading every night.', from: 'Mom' }));
  const sh = JSON.parse(w.clashServiceList('T')).shouts;
  assert.ok(sh.length === 1 && sh[0].squad === 'GREY');
  w.clashFamilyShoutDecide('T', sh[0].id, 'approve', 3, true);
  assert.ok(events(w).some(r => r[1] === 'Family shout-out: Ann L.' && r[8] === 3));
  assert.strictEqual(J(w.sheetRows_('Squad Spotlight')).pop().Who, 'Ann L.');
  // 3. Family Pulse: once per family, counts back, paid once a day per squad.
  w.book.getSheetByName('Family Pulse').rows.push([true, 'How do you hear about school events?', 'Email | Text | Flyer', '', '']);
  assert.throws(() => w.clashFamilyPulseAnswer(JSON.stringify({ first: 'Zed', last: 'Q', choice: 'Email' })), /couldn't find/);
  const r1 = JSON.parse(w.clashFamilyPulseAnswer(JSON.stringify({ first: 'Ed', last: 'Park', grade: '8', choice: 'Text' })));
  assert.deepStrictEqual([r1.total, r1.counts.Text], [1, 1]);
  assert.throws(() => w.clashFamilyPulseAnswer(JSON.stringify({ first: 'Ed', last: 'Park', grade: '8', choice: 'Email' })), /already answered/);
  // 4. Family Night: one check-in per student per event.
  const door = JSON.parse(w.clashFamilyDoorCheckIn('T', 'Squad Night', '8001111', 2));
  assert.deepStrictEqual([door.total, door.bySquad.GREY], [1, 1]);
  assert.throws(() => w.clashFamilyDoorCheckIn('T', 'Squad Night', '8001111', 1), /already checked in/);
  // Paid once: Pulse 1 for Gold, check-in 2 for Grey.
  w.payFamilyPoints_();
  const fam = events(w).filter(r => r[2] === 'family' && /^Family (Pulse|Night)/.test(r[1]));
  assert.ok(fam.find(r => /Pulse/.test(r[1]))[7] === 1 && fam.find(r => /Night/.test(r[1]))[8] === 2);
  w.payFamilyPoints_();
  assert.strictEqual(events(w).filter(r => r[2] === 'family' && /^Family (Pulse|Night)/.test(r[1])).length, 2, 'paid once');
  // The family page gets the pieces, never another student's name.
  const page = JSON.parse(w.clashFamily('', ''));
  assert.ok(page.extras.challenge && page.extras.shoutouts && page.extras.pulse.total === 1);
  assert.ok(!/Ann Lee|Ed Park|8001111/.test(JSON.stringify(page)));
});

test('tabs grouped, colored and ordered (Start here first, system tabs last); family pieces switch on and off one at a time', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureFamilyTabs_(); w.ensurePlinkoTabs_();
  w.book.insertSheet('Something Custom'); if (!w.book.getSheetByName('app_data')) w.book.insertSheet('app_data');
  const sheets = w.book.getSheets(); let active = sheets[0];
  sheets.forEach(sh => { sh.setTabColor = c => { sh.color = c; }; });
  w.book.getActiveSheet = () => active; w.book.setActiveSheet = sh => { active = sh; return sh; };
  w.book.moveActiveSheet = pos => { const i = sheets.indexOf(active); sheets.splice(i, 1); sheets.splice(pos - 1, 0, active); };
  const n = w.organizeTabs_();
  const names = sheets.map(x => x.getName());
  assert.strictEqual(n, names.length);
  assert.strictEqual(names[0], 'Settings', 'Start here first');
  assert.ok(names.indexOf('Daily Polls') < names.indexOf('events') && names.indexOf('events') < names.indexOf('Plinko Slots'), 'every week, then points, then game');
  assert.ok(names.indexOf('Something Custom') < names.indexOf('Poll Votes') && names.indexOf('app_data') === names.length - 1, 'unlisted tabs before the system tabs; app_data last');
  assert.strictEqual(w.book.getSheetByName('Daily Polls').color, '#34a853');
  assert.strictEqual(w.book.getSheetByName('app_data').color, '#434343');
  // Family switches: one at a time.
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  let sw = JSON.parse(w.clashFamilySwitches('T'));
  assert.ok(sw.length === 6 && sw.every(x => !x.on), 'all off to start');
  sw = JSON.parse(w.clashFamilySwitch('T', 'FAMILY_PULSE', true));
  assert.deepStrictEqual(sw.filter(x => x.on).map(x => x.key), ['FAMILY_PULSE'], 'only the Pulse is on');
  sw = JSON.parse(w.clashFamilySwitch('T', 'FAMILY_CHECKIN', true));
  sw = JSON.parse(w.clashFamilySwitch('T', 'FAMILY_PULSE', false));
  assert.deepStrictEqual(sw.filter(x => x.on).map(x => x.key), ['FAMILY_CHECKIN']);
  assert.throws(() => w.clashFamilySwitch('T', 'SEASON_END', true), /Unknown switch/);
});

test('arcade: tokens from Trait Dough, one free play, daily limit, impossible scores count 0, points paid once a day per squad', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_();
  w.setSettingValue_('ARCADE_PEBBLES', 'OFF'); // the old way: games pay squad points (Pebbles have their own test)
  w.setSettingValue_('ARCADE_CLASS_TIMES', ''); // any time of day (class time has its own test)
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const cache = w.CacheService.getScriptCache();
  const age = (play, sec) => { const p = JSON.parse(cache.get('arc-' + play)); p.at -= sec * 1000; cache.put('arc-' + play, JSON.stringify(p)); };
  const start = (id, g) => JSON.parse(w.clashArcadeStart(g, id, 'T')).play;
  // Ann has 12 paper bills = 12 tokens; Bo has none, only the free play.
  let a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.deepStrictEqual([a.on, a.wallet.tokens, a.wallet.freeLeft, a.games.length], [true, 12, 1, 3]);
  // A real Summit Dash: 1300 in 30 seconds = 3 points (capped at ARCADE_MAX_POINTS 3).
  let p = start('8001234', 'dash'); age(p, 30);
  a = JSON.parse(w.clashArcadeFinish(p, 1300, '8001234', 'T'));
  assert.deepStrictEqual([a.result.kept, a.result.points, a.wallet.freeLeft, a.wallet.tokens], [true, 3, 0, 12], 'free play first');
  // Too fast to be real: kept as 0, still uses a token.
  p = start('8001234', 'catch'); age(p, 5);
  a = JSON.parse(w.clashArcadeFinish(p, 900, '8001234', 'T'));
  assert.deepStrictEqual([a.result.kept, a.result.points, a.wallet.tokens], [false, 0, 11]);
  p = start('8001234', 'stack'); age(p, 20);
  a = JSON.parse(w.clashArcadeFinish(p, 13, '8001234', 'T'));
  assert.strictEqual(a.result.points, 2);
  assert.throws(() => start('8001234', 'dash'), /3 plays for today/);
  assert.throws(() => w.clashArcadeFinish(p, 13, '8001234', 'T'), /timed out/, 'a play ends once');
  // Bo: free play, then no tokens.
  p = start('8005678', 'dash'); age(p, 10); w.clashArcadeFinish(p, 450, '8005678', 'T');
  assert.throws(() => start('8005678', 'dash'), /No tokens/);
  // Someone else can't finish your game.
  w.setSettingValue_('ARCADE_DAILY', '9');
  p = start('8001234', 'dash');
  assert.throws(() => w.clashArcadeFinish(p, 10, '8005678', 'T'), /someone else/);
  // Board this week, best first; names hidden unless LEADERBOARD_NAMES is ON.
  a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.deepStrictEqual(a.board.dash.map(x => [x.squad, x.score, x.who]), [['GOLD', 1300, ''], ['GREY', 450, '']]);
  // Paid once a day: Gold 3 + 2 = 5, Bo's 450 earns 1 for Grey.
  w.payArcade_(); w.payArcade_();
  const rows = events(w).filter(r => r[2] === 'arcade');
  assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual([rows[0][7], rows[0][8]], [5, 1]);
  // OFF hides it.
  w.setSettingValue_('ARCADE', 'OFF');
  assert.strictEqual(JSON.parse(w.clashArcade('8001234', 'T')).on, false);
  assert.throws(() => start('8001234', 'dash'), /closed/);
});

test('Arcade Pebbles: games fill a pouch (1 to 15 a game, by each game\'s rate), only whole points cash in (100 = 1), cash-ins are paid that night on their own tab, the sample student cannot cash in', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_();
  addStudentTabs(w); // Ann 8001234 Gold (12 bills = 12 tokens)
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.setSettingValue_('ARCADE_DAILY', '99'); w.setSettingValue_('ARCADE_TOKENS', 'dough=5'); w.setSettingValue_('ARCADE_CLASS_TIMES', '');
  const cache = w.CacheService.getScriptCache();
  const age = (play, sec) => { const p = JSON.parse(cache.get('arc-' + play)); p.at -= sec * 1000; cache.put('arc-' + play, JSON.stringify(p)); };
  const play = (g, score, sec) => { const p = JSON.parse(w.clashArcadeStart(g, '8001234', 'T')).play; age(p, sec); return JSON.parse(w.clashArcadeFinish(p, score, '8001234', 'T')); };
  let a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.deepStrictEqual([a.pebbles.on, a.pebbles.balance, a.pebbles.per, a.games.find(g => g.key === 'dash').pebble], [true, 0, 100, 120]);
  a = play('dash', 1500, 40);
  assert.deepStrictEqual([a.result.pebbles, a.result.points], [12, 0], '1500 / 120 = 12 Pebbles, no squad points');
  assert.strictEqual(play('catch', 300, 45).result.pebbles, 6, 'an average Dough Catch: 6');
  assert.strictEqual(play('stack', 2, 20).result.pebbles, 1, 'a counted game always earns at least 1');
  assert.strictEqual(play('dash', 7900, 110).result.pebbles, 15, 'at most 15');
  assert.strictEqual(play('catch', 900, 5).result.pebbles, 0, 'a score that cannot be real earns nothing');
  a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.strictEqual(a.pebbles.balance, 34);
  assert.throws(() => w.clashArcadeCashIn('8001234', 'T'), /need 100 Pebbles for 1 point\. You have 34/);
  for (let i = 0; i < 12; i++) play('stack', 30, 25); // 15 each
  a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.strictEqual(a.pebbles.balance, 214);
  a = JSON.parse(w.clashArcadeCashIn('8001234', 'T'));
  assert.deepStrictEqual([a.result.cashed, a.pebbles.balance], [2, 14], 'only whole points; 14 stay in the pouch');
  assert.strictEqual(a.wallet.playsToday, 17, 'a cash-in is not a play');
  w.payArcade_(); w.payArcade_();
  const rows = events(w).filter(r => r[2] === 'arcade');
  assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual([rows[0][1], rows[0][7]], ['Arcade: 1 Pebble cash-in', 2], 'Gold +2, once');
  assert.throws(() => w.clashArcadeCashIn('sample-GOLD', 'T'), /sample student/);
  w.setSettingValue_('ARCADE_PEBBLES', 'OFF');
  assert.throws(() => w.clashArcadeCashIn('8001234', 'T'), /closed/);
});

test('Arcade class time: no games during ARCADE_CLASS_TIMES (default 8:15-11:15 and 12:33-2:05), cash in still works, the sample student can still play; the Pebbles card explains why and how', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  assert.strictEqual(w.getSetting_('ARCADE_CLASS_TIMES'), '08:15-11:15, 12:33-14:05');
  const at = hm => { const d = new Date(); const [h, m] = hm.split(':'); d.setUTCHours(Number(h), Number(m), 0, 0); return d; }; // tests: UTC is the school's time zone
  const ct = hm => J(w.arcadeClassTime_(at(hm)));
  assert.deepStrictEqual(ct('08:14'), { closed: false, until: '', text: '8:15–11:15 and 12:33–2:05' });
  assert.deepStrictEqual([ct('08:15').closed, ct('11:14').closed, ct('11:15').closed, ct('12:40').until, ct('14:05').closed], [true, true, false, '2:05', false]);
  // Right now, during class:
  w.setSettingValue_('ARCADE_CLASS_TIMES', '00:00-23:59');
  assert.throws(() => w.clashArcadeStart('dash', '8001234', 'T'), /class time.*opens again at 11:59/);
  const a = JSON.parse(w.clashArcade('8001234', 'T'));
  assert.strictEqual(a.hours.closed, true);
  assert.ok(/cairns/.test(a.pebbles.why), 'the built-in why');
  assert.ok(JSON.parse(w.clashArcadeStart('dash', 'sample-GOLD', 'T')).play, 'staff previews can always play');
  assert.strictEqual(JSON.parse(w.clashArcade('sample-GOLD', 'T')).hours.closed, false);
  w.setSettingValue_('ARCADE_PEBBLE_WHY', 'Our own reason.');
  assert.strictEqual(JSON.parse(w.clashArcade('8001234', 'T')).pebbles.why, 'Our own reason.');
  w.setSettingValue_('ARCADE_CLASS_TIMES', '');
  assert.ok(JSON.parse(w.clashArcadeStart('dash', '8001234', 'T')).play, 'blank = no class-time lock');
});

test('weather days pay the extra once; expeditions go to the first squad there; announcement and home carry them', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureWeatherTabs_(); w.ensureSpotlightTab_();
  const today = w.todayYmd_(), y = w.ymdShift_(today, -1), y2 = w.ymdShift_(today, -2);
  const ev = w.book.getSheetByName('events');
  ev.rows.push(['', 'Dough A', 'trait_dough', y, '', '', 5, '', '', ''], ['', 'Dough B', 'trait_dough', y, '', '', '', 3, '', ''], ['', 'Assembly', 'event', y, '', '', 10, '', '', '']);
  const wd = w.book.getSheetByName('Weather Days');
  wd.rows.push([true, y, '', 'Blizzard Day', 'trait_dough', 2, 'Trait Dough counts double!', '']);
  w.payWeather_(); w.payWeather_();
  const wx = events(w).filter(r => r[2] === 'weather');
  assert.strictEqual(wx.length, 1, 'paid once');
  assert.deepStrictEqual([wx[0][6], wx[0][7]], [5, 3], 'only trait_dough doubled');
  wd.rows.push([true, today, '', 'Sunny Day', '', 3, '', '']);
  assert.strictEqual(J(w.weatherNow_()).now.name, 'Sunny Day');
  assert.ok(/Today is Sunny Day/.test(w.announcementScript_()));
  // Expedition: Black reaches 12 on y2 (with entries ignored), Gold on y.
  const ex = w.book.getSheetByName('Expeditions');
  ex.rows.push([true, 'Service Summit', 'Do service', 'service', 'Points', 12, y2, '', 30, '', '']);
  ev.rows.push(['', 'svc 1', 'service', y2, '', '', 12, '', '', ''], ['', 'svc 2', 'service', y, '', '', '', 20, '', '']);
  let pub = JSON.parse(w.clashExpeditions()).filter(x => x.title === 'Service Summit')[0];
  assert.deepStrictEqual([pub.winners, pub.open], [['BLACK'], false]);
  w.payExpeditions_(); w.payExpeditions_();
  const won = events(w).filter(r => r[2] === 'expedition');
  assert.ok(won.length === 1 && won[0][6] === 30 && won[0][7] === '');
  assert.strictEqual(J(w.sheetRows_('Expeditions')).filter(r => r.Expedition === 'Service Summit')[0].Winner, 'BLACK');
  // Bonus rows never count toward another weather day or expedition.
  assert.ok(!w.countsToward_({ type: 'weather' }, []) && w.countsToward_({ type: 'event' }, []));
  assert.ok(J(w.homeExtras_()).weather.now);
});

test('quiet climbers, captains to-do, Dough reach, the Friday wrap-up only sends when asked', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensureWeatherTabs_(); w.ensureSpotlightTab_();
  addStudentTabs(w);
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001234', 'Ann', 'Lee', '7', '', 'Gold'], ['8005678', 'Bo', 'Kim', '8', '', 'Grey'], ['8009999', 'Cy', 'Dee', '8', '', 'Grey']];
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  // Bo has nothing recent; Ann contributed on the board recently.
  w.book.getSheetByName('Student Board').rows[1][13] = w.todayYmd_();
  let q = J(w.quietClimbers_());
  assert.deepStrictEqual(q.GREY.map(x => x.name), ['Bo K.']);
  assert.strictEqual(q.GOLD.length, 0);
  // A Virtual Dough bill takes Bo off the list.
  w.book.getSheetByName('Virtual Dough').rows.push([w.todayYmd_() + ' 09:00', 'Ms. T', 'GOLD', '8005678', 'Bo Kim', 'GREY', 'Grit', 'Kept going', 3]);
  assert.strictEqual(J(w.quietClimbers_()).GREY.length, 0);
  // Captains: no service this month shows up.
  const todo = J(w.captainTodo_('GREY'));
  assert.ok(todo.length >= 1 && todo.length <= 3 && todo.some(t => /service/.test(t.text)));
  // Dough reach for Ms. T (Gold): Grey 1 this month; suggests Black or Purple students (none on the roster) so no suggestions.
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Ms. T', 'GOLD', '74', '']);
  const tok = JSON.parse(w.clashDoughSignIn('Ms. T', '74')).token;
  const reach = JSON.parse(w.clashDoughReach(tok));
  assert.deepStrictEqual([reach.bySquad.GREY, reach.students, reach.bySquad.GOLD], [1, 1, undefined]);
  // Wrap-up: built, not sent, until the button.
  const sent = []; w.MailApp = { sendEmail: m => sent.push(m) };
  w.setSettingValue_('WRAP_EMAILS', 'staff@example.org');
  const wk = JSON.parse(w.clashWeekly('T'));
  assert.ok(/Friday wrap-up/.test(wk.html) && wk.to[0] === 'staff@example.org' && !wk.sent);
  assert.strictEqual(sent.length, 0, 'nothing sends on its own');
  assert.ok(!/Ann Lee|Bo Kim|8005678/.test(wk.html), 'first name + last initial only');
  w.clashWrapSend('T');
  assert.strictEqual(sent.length, 1);
  assert.ok(JSON.parse(w.clashWeekly('T')).sent);
  assert.ok(JSON.parse(w.clashAnnouncePage()).text.length > 0);
});

test('hall of fame keeps each year once; send-off advice is 8th grade only, staff-ticked, nameless; season look', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureLegacyTabs_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.book.getSheetByName('events').rows.push(['', 'Big day', 'event', w.todayYmd_(), '', '', '', 50, '', '']);
  const n = w.hallCapture_();
  assert.ok(n >= 1);
  assert.strictEqual(w.hallCapture_(), 0, 'once per year');
  const hall = JSON.parse(w.clashHall());
  assert.strictEqual(hall[0].champion, 'GOLD');
  assert.ok(!/Ann Lee/.test(JSON.stringify(hall)));
  // Send-off: Bo (grade 8) can write when SENDOFF_WRITE is ON; Ann (7) can't.
  assert.throws(() => w.clashSendoffSave('Use your planner every day, it helps.', '8005678', 'T'), /closed/);
  w.setSettingValue_('SENDOFF_WRITE', 'ON');
  assert.throws(() => w.clashSendoffSave('Use your planner every day, it helps.', '8001234', 'T'), /8th graders/);
  let so = JSON.parse(w.clashSendoffSave('Use your planner every day, it helps.', '8005678', 'T'));
  assert.ok(so.write && /planner/.test(so.mine));
  w.clashSendoffSave('Use your planner and ask for help early.', '8005678', 'T');
  assert.strictEqual(w.book.getSheetByName('Send-off Advice').rows.length, 2, 'one row per student, edited in place');
  // Not shown until ticked and SENDOFF_SHOW is ON.
  w.setSettingValue_('SENDOFF_SHOW', 'ON');
  assert.strictEqual(JSON.parse(w.clashSendoff('8001234', 'T')).show.length, 0);
  w.book.getSheetByName('Send-off Advice').rows[1][5] = true;
  so = JSON.parse(w.clashSendoff('8001234', 'T'));
  assert.deepStrictEqual(so.show, [{ advice: 'Use your planner and ask for help early.', squad: 'GREY' }]);
  w.setSettingValue_('SEASON_LOOK', 'SPRING');
  assert.strictEqual(w.seasonLook_(), 'spring');
  w.setSettingValue_('SEASON_LOOK', 'OFF');
  assert.strictEqual(w.seasonLook_(), '');
});

test('Squad Colors Day and Family Pick: each hidden until switched on; colors pays the top squad once; one pick vote per family', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureFamilyTabs_(); w.ensureFamilyMoreTabs_(); w.ensureServiceTab_(); w.ensureSpotlightTab_(); w.ensureSiteContentTabs_(); w.ensureDoughTabs_();
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Grey'], ['8002222', 'Ed', 'Park', '8', '', 'Gold']];
  const today = w.todayYmd_();
  const cd = w.book.getSheetByName('Squad Colors Days');
  cd.rows.push([w.ymdShift_(today, 3), 'Squad Colors Day', '', '', '', '', '', '']);
  assert.strictEqual(w.colorsDayNext_(), null, 'off');
  assert.strictEqual(J(w.familyExtras_()).colors, null);
  w.setSettingValue_('FAMILY_COLORS', 'ON');
  assert.strictEqual(J(w.colorsDayNext_()).name, 'Squad Colors Day');
  cd.rows.push([w.ymdShift_(today, -1), 'Colors Monday', 40, 55, 55, 20, '', '']);
  w.payColorsDays_(); w.payColorsDays_();
  const c = events(w).filter(r => r[2] === 'colors_day');
  assert.ok(c.length === 1 && c[0][7] === 25 && c[0][8] === 25 && c[0][6] === '', 'tie shares, paid once');
  // Family Pick.
  const fp = w.book.getSheetByName('Family Pick');
  fp.rows[1][0] = true; fp.rows[1][1] = today.slice(0, 7);
  assert.strictEqual(w.familyPick_(), null, 'off');
  w.setSettingValue_('FAMILY_PICK', 'ON');
  const r1 = JSON.parse(w.clashFamilyPickVote(JSON.stringify({ first: 'Ann', last: 'Lee', grade: '7', choice: 'Hat day' })));
  assert.deepStrictEqual([r1.total, r1.counts['Hat day']], [1, 1]);
  assert.throws(() => w.clashFamilyPickVote(JSON.stringify({ first: 'Ann', last: 'Lee', grade: '7', choice: 'Extra recess' })), /already voted/);
  w.payFamilyPick_(); w.payFamilyPick_();
  assert.strictEqual(events(w).filter(r => /^Family Pick/.test(r[1])).length, 1);
  const page = JSON.parse(w.clashFamily('', ''));
  assert.ok(page.extras.colors && page.extras.pick.total === 1 && !/Ann Lee|8001111/.test(JSON.stringify(page)));
});

test('Helping Hands: last week\'s lowest squad gets 1.25x the next week, paid once', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureRallyTabs_();
  w.todayYmd_ = () => '2026-11-10'; // a Tuesday
  const ev = w.book.getSheetByName('events');
  // Last week (Nov 2-8): Gold lowest. A weather bonus never counts.
  ev.rows.push(['', 'a', 'event', '2026-11-04', '', '', 30, 10, 20, 40], ['', 'wx', 'weather', '2026-11-04', '', '', '', 99, '', '']);
  assert.deepStrictEqual(J(w.helpingHandsNow_()).squads, ['GOLD']);
  assert.strictEqual(w.book.getSheetByName('Helping Hands').rows.length, 1, 'only the daily job writes it');
  // The week before (Oct 26 - Nov 1) Gold had Helping Hands and earned 40.
  w.book.getSheetByName('Helping Hands').rows.push(['2026-10-26', 'GOLD', 5, '', '', '']);
  ev.rows.push(['', 'b', 'event', '2026-10-28', '', '', '', 40, '', '']);
  w.payHelpingHands_(); w.payHelpingHands_();
  const hh = events(w).filter(r => r[2] === 'helping_hands');
  assert.ok(hh.length === 1 && hh[0][7] === 10, 'a quarter extra, once');
  assert.ok(w.book.getSheetByName('Helping Hands').rows.some(r => r[0] === '2026-11-09' && r[1] === 'GOLD'), 'this week recorded');
  // A tie for last shares it; nobody scoring gives it to no one.
  w.todayYmd_ = () => '2026-12-08';
  assert.deepStrictEqual(J(w.helpingHandsNow_()).squads, []);
  w.setSettingValue_('HELPING_HANDS', 'OFF');
  assert.strictEqual(w.payHelpingHands_(), 0);
});

test('squad goals: Generals and captains set one a week that beats last week; the bonus comes the Monday after', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureGeneralsTabs_(); w.ensurePollTabs_(); w.ensureArcadeTab_(); w.ensureRallyTabs_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.book.getSheetByName('MLC Roster').rows.push(['8001234', 'Ann L.', 'Gold', 'Hype Captain', ''], ['8005678', 'Bo K.', 'Grey', '', '']);
  w.todayYmd_ = () => '2026-11-10';
  const ev = w.book.getSheetByName('events');
  ev.rows.push(['', 'svc', 'service', '2026-11-03', '', '', '', 6, '', '']);
  const g0 = J(w.squadGoalFor_('GOLD'));
  assert.strictEqual(g0.beat.service, 6);
  assert.throws(() => w.clashMeGoal('service', 6, '', '8001234', 'T'), /at least 7/);
  assert.throws(() => w.clashMeGoal('service', 9, '', '8005678', 'T'), /Only Generals and captains/);
  let me = JSON.parse(w.clashMeGoal('service', 10, 'Food drive', '8001234', 'T'));
  assert.deepStrictEqual([me.goal.goal.target, me.goal.goal.progress, me.leader.role], [10, 0, 'Hype Captain']);
  w.clashMeGoal('service', 12, 'Food drive', '8001234', 'T');
  assert.strictEqual(w.book.getSheetByName('Squad Goals').rows.length, 2, 'one goal a week, changed in place');
  w.todayYmd_ = () => '2026-11-12'; // Thursday: closed
  assert.throws(() => w.setSquadGoal_('GOLD', 'x', 'service', 20, ''), /Monday to Wednesday/);
  ev.rows.push(['', 'svc', 'service', '2026-11-12', '', '', '', 12, '', '']);
  w.todayYmd_ = () => '2026-11-16';
  w.paySquadGoals_(); w.paySquadGoals_();
  const sg = events(w).filter(r => r[2] === 'squad_goal');
  assert.ok(sg.length === 1 && sg[0][7] === 15);
  assert.ok(/hit/.test(w.book.getSheetByName('Squad Goals').rows[1][7]));
});

test('squad banners need a staff yes; shout-outs from the Dough page show first name + last initial once approved', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureGeneralsTabs_(); w.ensureDoughTabs_(); w.ensureRallyTabs_(); w.ensureShoutoutTabs_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001234', 'Ann', 'Lee', '7', '', 'Gold']];
  assert.throws(() => w.saveBanner_('GOLD', 'Gia', 'Hi', 'peaks', '🦅'), /3 to 60/);
  w.saveBanner_('GOLD', 'Gia', 'Climb as one', 'peaks', '🦅');
  assert.strictEqual(J(w.squadBanners_()).GOLD, null, 'not until approved');
  w.saveBanner_('GOLD', 'Gia', 'Climb together', 'waves', '🔥');
  let ap = JSON.parse(w.clashApprovals('T'));
  assert.deepStrictEqual([ap.banners.length, ap.banners[0].motto], [1, 'Climb together'], 'a new idea replaces the waiting one');
  w.clashApprove('T', 'banner', ap.banners[0].row, true);
  assert.deepStrictEqual(J(w.squadBanners_()).GOLD, { squad: 'GOLD', motto: 'Climb together', pattern: 'waves', icon: '🔥' });
  // Shout-out
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Ms. T', 'GREY', '74', '']);
  const tok = JSON.parse(w.clashDoughSignIn('Ms. T', '74')).token;
  assert.throws(() => w.clashShoutoutPost(tok, '8001234', 'Nice'), /sentence/);
  assert.ok(JSON.parse(w.clashShoutoutPost(tok, '8001234', 'Helped a new student find every class today.')).waiting);
  assert.strictEqual(J(w.shoutoutsPublic_()).length, 0);
  ap = JSON.parse(w.clashApprovals('T'));
  assert.strictEqual(ap.shoutouts[0].who, 'Ann L.');
  w.clashApprove('T', 'shoutout', ap.shoutouts[0].row, true);
  const pub = J(w.shoutoutsPublic_());
  assert.deepStrictEqual([pub[0].who, pub[0].from, pub[0].squad], ['Ann L.', 'Ms. T', 'GOLD']);
  assert.ok(!/Lee|8001234/.test(JSON.stringify(pub)));
  assert.strictEqual(J(w.myShoutouts_('8001234')).length, 1);
  assert.ok(J(w.homeExtras_()).shoutouts.length === 1);
});

test('planned events show the week before and post their points once after the day', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureShoutoutTabs_(); w.ensureWeatherTabs_(); w.ensureSpotlightTab_();
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const today = w.todayYmd_();
  const pe = w.book.getSheetByName('Planned Events');
  pe.rows.push([true, w.ymdShift_(today, 1), 'Tug of War', 'Gym, 7th period', 'event', '', '', '', '', ''],
    [true, w.ymdShift_(today, -1), 'Trivia', 'Auditorium', '', 20, 10, '', 5, ''],
    [true, w.ymdShift_(today, -2), 'Relay', '', '', '', '', '', '', '']);
  assert.deepStrictEqual(J(w.plannedSoon_()).map(p => p.name), ['Tug of War']);
  assert.ok(/Tomorrow: Tug of War/.test(w.announcementScript_()));
  w.postPlannedEvents_(); w.postPlannedEvents_();
  const tr = events(w).filter(r => r[1] === 'Trivia');
  assert.ok(tr.length === 1 && tr[0][2] === 'event' && tr[0][6] === 20 && tr[0][8] === '');
  const p = JSON.parse(w.clashPlanned('T'));
  assert.deepStrictEqual(p.toScore.map(x => x.name), ['Relay']);
  w.clashPlannedPost('T', p.toScore[0].row, JSON.stringify({ BLACK: 0, GOLD: 15, GREY: 5, PURPLE: 0 }));
  assert.strictEqual(events(w).filter(r => r[1] === 'Relay')[0][7], 15);
  assert.throws(() => w.clashPlannedPost('T', p.toScore[0].row, '{}'), /Already posted/);
});

test('Rivalry Week pairs squads by the standings and pays the winners even with duel bonuses off', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureDuelTab_(); w.ensureLegacyTabs_(); w.ensureWeatherTabs_(); w.ensureSpotlightTab_();
  w.todayYmd_ = () => '2026-11-10';
  const ev = w.book.getSheetByName('events');
  ev.rows.push(['', 'x', 'event', '2026-10-01', '', '', 100, 300, 200, 50]);
  assert.deepStrictEqual(J(w.startRivalryWeek_('close')), ['Gold vs Grey', 'Black vs Purple']);
  assert.throws(() => w.startRivalryWeek_('close'), /already set/);
  ev.rows.push(['', 'y', 'event', '2026-11-11', '', '', 5, 10, 30, 8]);
  let r = J(w.rivalryNow_());
  assert.deepStrictEqual([r.live.length, r.live[0].scores.GREY, r.live[0].scores.GOLD], [2, 30, 10]);
  assert.ok(/Rivalry Week: Gold vs Grey: Gold 10, Grey 30/.test(w.announcementScript_()));
  w.todayYmd_ = () => '2026-11-14';
  assert.strictEqual(String(w.getSetting_('DUEL_BONUSES') || 'OFF').toUpperCase() === 'ON', false);
  w.awardRivalries_(); w.awardRivalries_();
  const won = events(w).filter(r => r[2] === 'duel_bonus');
  assert.deepStrictEqual(won.map(r => r[1]), ['Squad Duel: Rivalry Week: Gold vs Grey', 'Squad Duel: Rivalry Week: Black vs Purple']);
  assert.deepStrictEqual([won[0][8], won[1][9]], [30, 30]);
  assert.deepStrictEqual(J(w.rivalryTrophies_()), { BLACK: 0, GOLD: 0, GREY: 1, PURPLE: 1 });
});

test('Team League: inside each squad the team groups race on how many students did something; winners recorded once', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureLeagueTabs_();
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const st = w.book.insertSheet('Students');
  st.rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad', 'Team']];
  ['1', '2', '3'].forEach(n => st.rows.push(['800100' + n, 'M' + n, 'X', '7', '', 'Gold', 'M']));
  ['4', '5', '6', '7'].forEach(n => st.rows.push(['800100' + n, 'O' + n, 'X', '7', '', 'Gold', 'Team O']));
  st.rows.push(['8001008', 'U', 'X', '7', '', 'Gold', 'U']);
  w.todayYmd_ = () => '2026-11-02';
  w.book.getSheetByName('Virtual Dough').rows.push(['2026-10-05 09:00', 'Ms. T', 'GREY', '8001001', 'M1 X', 'GOLD', 'Grit', '', 1],
    ['2026-10-06 09:00', 'Ms. T', 'GREY', '8001004', 'O4 X', 'GOLD', 'Grit', '', 1], ['2026-10-06 09:00', 'Ms. T', 'GREY', '8001008', 'U X', 'GOLD', 'Grit', '', 1]);
  w.book.getSheetByName('Arcade Plays').rows.push(['2026-10-07 10:00', '8001002', 'M2 X', 'GOLD', 'dash', 10, 1, false, '']);
  const L = J(w.teamLeague_('2026-10-01', '2026-10-31'));
  assert.deepStrictEqual(L.squads.GOLD.map(g => [g.team, g.pct, g.ranked]), [['M', 67, true], ['O', 25, true], ['U', 100, false]]);
  assert.deepStrictEqual(L.leaders.GOLD, ['M'], 'a group under TEAM_MIN is not ranked');
  w.book.getSheetByName('Team Teachers').rows[1][2] = 'Mr. Ray';
  assert.strictEqual(J(w.teamLeague_('2026-10-01', '2026-10-31')).squads.GOLD[0].teacher, 'Mr. Ray');
  assert.ok(w.recordTeamLeague_() >= 1);
  assert.strictEqual(w.recordTeamLeague_(), 0, 'once a month');
  assert.ok(w.book.getSheetByName('Team League').rows.some(r => r[0] === '2026-10' && r[1] === 'GOLD' && r[2] === 'M'));
  const grid = JSON.parse(w.clashTeamLeague('T'));
  assert.strictEqual(grid.month, '2026-11');
});

test('badges come from the tabs, cost nothing, and only the student sees them; the recap shows the quarter', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureGeneralsTabs_();
  w.ensureRallyTabs_(); w.ensureShoutoutTabs_(); w.ensureLeagueTabs_(); w.ensureWeatherTabs_(); w.ensureLegacyTabs_(); w.ensureSpotlightTab_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const today = w.todayYmd_();
  w.book.getSheetByName('Arcade Plays').rows.push([today + ' 10:00', '8005678', 'Bo K.', 'GREY', 'dash', 1200, 3, false, '']);
  w.book.getSheetByName('Weather Days').rows.push([true, today, '', 'Snow Day', '', 2, '', '']);
  const b = J(w.badgesFor_('8005678', 'GREY'));
  const got = b.filter(x => x.earned).map(x => x.id);
  assert.ok(got.indexOf('arcade1') > -1 && got.indexOf('arcadeTop') > -1 && got.indexOf('weather') > -1);
  assert.ok(got.indexOf('dough1') === -1 && got.indexOf('votes10') === -1);
  const me = JSON.parse(w.clashMeExtras('8005678', 'T'));
  assert.strictEqual(me.squad, 'GREY');
  assert.ok(me.badges.length >= 15 && me.leader === null);
  w.setSettingValue_('BADGES', 'OFF');
  assert.strictEqual(JSON.parse(w.clashMeExtras('8005678', 'T')).badges.length, 0);
  // Recap: blank QUARTER_STARTS = the last 9 weeks; set = quarter by number.
  let rc = JSON.parse(w.clashRecap());
  assert.strictEqual(rc.window.label, 'The last 9 weeks');
  w.setSettingValue_('QUARTER_STARTS', '2026-08-26, 2026-11-02, 2027-01-25');
  rc = JSON.parse(w.clashRecap(1));
  assert.deepStrictEqual([rc.window.from, rc.window.to, rc.order[0], rc.totals.GOLD], ['2026-08-26', '2026-11-01', 'BLACK', 5]);
  assert.ok(!/8005678|Bo K/.test(JSON.stringify(rc)));
});

test('the Students tab gains a Team column without losing anything', () => {
  const w = world();
  w.ensureSettings_();
  const st = w.book.insertSheet('Students');
  st.rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001234', 'Ann', 'Lee', '7', '', 'Gold']];
  w.ensureRosterTab_();
  assert.deepStrictEqual(st.rows[0].slice(5), ['Squad', 'Team']);
  assert.strictEqual(st.rows[1][5], 'Gold');
});

test('Redemption: a Trailback Summit on the private Redemptions tab gives the student a Summit Climber badge and 25 LRG points; the feed labels it', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Badges'], ['8001111', 'Ann L.', 'Gold', '7', '🍞 First Trait Dough']];
  let me = JSON.parse(w.clashMyPage('8001111')).me;
  assert.strictEqual(me.redemption, 0);
  assert.ok(!me.badges.includes('🏔️ Summit Climber'));
  w.book.insertSheet('Redemptions').rows = [['800#', 'Squad', 'Date', 'Points', 'Case'], ['8001111', 'GOLD', '2027-01-20', 75, 'TB-1']];
  me = JSON.parse(w.clashMyPage('8001111')).me;
  assert.strictEqual(me.redemption, 1);
  assert.deepStrictEqual(J(me.badges), ['🍞 First Trait Dough', '🏔️ Summit Climber']);
  assert.strictEqual(w.climbXp_({ redemption: 1 }), 25);
  w.setSettingValue_('REDEMPTION_LRG', '40');
  assert.strictEqual(w.climbXp_({ redemption: 1 }), 40);
  w.book.getSheetByName('events').rows.push([501, 'Redemption: a Gold climber reached the Summit', 'redemption', w.todayYmd_(), 'Trailback Summit', '', '', 75, '', '']);
  const feed = JSON.parse(w.clashTvFeed());
  assert.ok(feed.latest.some(e => e.label === '🏔️ Redemption' && /Gold climber/.test(e.name)));
});

test('Make it Right: a finished Logical Consequence (private Make It Right tab) gives a badge only the student sees; the feed labels the squad points; a shout-out can be tagged "made it right"', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Badges'], ['8001111', 'Ann L.', 'Gold', '7', '']];
  assert.ok(!JSON.parse(w.clashMyPage('8001111')).me.badges.includes('🤝 Made It Right'));
  w.book.insertSheet('Make It Right').rows = [['800#', 'Squad', 'Date', 'Points', 'Entry ID'], ['8001111', 'GOLD', '2027-01-20', 2, 'EMS-1']];
  const me = JSON.parse(w.clashMyPage('8001111')).me;
  assert.strictEqual(me.makeItRight, 1);
  assert.ok(me.badges.includes('🤝 Made It Right'));
  assert.ok(/SHEET_PRIVATE_ = \[[^\]]*'Make It Right'/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'apps-script', '34_SheetEditor.gs'), 'utf8')), 'a private tab');
  w.book.getSheetByName('events').rows.push([502, 'Make it Right: a Gold climber finished a restorative task', 'make_it_right', w.todayYmd_(), 'Logical Consequence', '', '', 2, '', '']);
  assert.ok(JSON.parse(w.clashTvFeed()).latest.some(e => e.label === '🤝 Make it Right'));
  // The shout-out tag (an older tab gets the new column on setup).
  w.ensureShoutoutTabs_();
  w.book.insertSheet('Students').rows = [['800#', 'First Name', 'Last Name', 'Grade', 'Email', 'Squad'], ['8001111', 'Ann', 'Lee', '7', '', 'Gold']];
  w.setSettingValue_('SHOUTOUT_AUTO_APPROVE', 'ON'); w.ensureDoughTabs_();
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Ms. T', 'GREY', '74', '']);
  const tok = JSON.parse(w.clashDoughSignIn('Ms. T', '74')).token;
  w.clashShoutoutPost(tok, '8001111', 'Apologized to the sub and helped her set up all week.', true);
  w.clashShoutoutPost(tok, '8001111', 'Helped a new student find every class today.', false);
  const pub = J(w.shoutoutsPublic_());
  assert.deepStrictEqual(pub.map(p => p.mir), [false, true]);
  assert.strictEqual(J(w.myShoutouts_('8001111')).filter(s => s.mir).length, 1);
});


test('Cairn shout-outs: approved ones pay the writer\'s squad once, one events row per squad per day, no names; waiting ones wait; OFF and CAIRN_FROM', () => {
  const w = world();
  w.ensureSettings_(); addStudentTabs(w); // Ann 8001234 Gold, Bo 8005678 Grey
  const H = ['Timestamp', 'Shoutout For', 'What They Did', 'Category', 'Trait', 'Nominator Grade', 'Nominator Squad', 'Nominator 800#', 'Submitted By', 'Status'];
  const cairn = { rows: [H,
    [new Date('2026-11-18T14:00:00Z'), 'Pat Q.', 'Helped me pick up my books', 'LRG Trait', 'Collaboration', '7', 'Gold', '8001234', '', 'Posted to Ticker'],
    [new Date('2026-11-18T15:00:00Z'), 'Mr. Dean', 'Stayed after to help', 'LRG Trait', 'Communication', '7', 'Gold', '8001234', '', 'Posted to Ticker'],
    [new Date('2026-11-19T15:00:00Z'), 'Cy R.', 'Included a new kid at lunch', 'Mountaineer Peaks', 'Be Personable', '8', '', '8005678', '', 'Posted to Ticker'],
    [new Date('2026-11-19T16:00:00Z'), 'Dee', 'Not reviewed yet', 'LRG Trait', 'Collaboration', '8', 'Grey', '8005678', '', 'New']] };
  const sheet = { getLastRow: () => cairn.rows.length, getDataRange: () => ({ getValues: () => cairn.rows.map(r => r.slice()) }) };
  w.SpreadsheetApp.openById = id => { assert.strictEqual(id, '1VUDvmkqG6F7-1PQWWc3_FWQxGz6bj_tBRdi4UuAWqP0'); return { getSheetByName: n => n === 'Cairn Shoutouts' ? sheet : null }; };
  const line = w.payCairns_();
  assert.ok(/Gold \+4 \(2026-11-18\)/.test(line) && /Grey \+2 \(2026-11-19\)/.test(line), line);
  const rows = events(w).filter(r => r[2] === 'cairn');
  assert.deepStrictEqual(rows.map(r => [r[1], r[3], r[7], r[8]]), [['Cairn shout-outs: Gold (2)', '2026-11-18', 4, ''], ['Cairn shout-outs: Grey (1)', '2026-11-19', '', 2]], 'squad from Nominator Squad, else the 800#');
  assert.ok(!JSON.stringify(rows).includes('Pat') && !JSON.stringify(rows).includes('books'), 'no names or text on the events tab');
  assert.ok(/No new approved Cairns\. 1 waiting/.test(w.payCairns_()), 'never twice; the unreviewed one waits');
  cairn.rows[4][9] = 'Posted to Ticker';
  w.payCairns_();
  assert.strictEqual(events(w).filter(r => r[2] === 'cairn').length, 3, 'paid once staff post it');
  assert.strictEqual(w.book.getSheetByName('Cairn Points').rows.length, 5, 'one ledger row per Cairn');
  w.setSettingValue_('CAIRN_EVENTS', 'OFF');
  assert.strictEqual(w.payCairns_(), 'CAIRN_EVENTS is OFF.');
});

test('weekly map: every area judged on last week; holders only move in the Monday 7:00 turn, once a week; monthly-only numbers use the newest month', () => {
  const w = world({ weeklyMap: true });
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_();
  assert.strictEqual(w.mapWeekly_(), true, 'weekly is the default');
  const lw = J(w.lastWeekBounds_(w.todayYmd_()));
  assert.strictEqual(new Date(lw[0] + 'T12:00:00Z').getUTCDay(), 1, 'starts on a Monday');
  assert.strictEqual(w.ymdShift_(lw[0], 6), lw[1]);
  const mz = w.book.getSheetByName('Map Zones'), H = mz.rows[0];
  const full = mz.rows.find(r => r[H.indexOf('Conquer By')] === 'Full Climb');
  assert.ok(full, 'a Full Climb area');
  const zoneName = full[H.indexOf('Zone')];
  full[H.indexOf('Holder')] = '';
  const ev = w.book.getSheetByName('events');
  ev.rows.push(['', 'Last week', 'event', w.ymdShift_(lw[0], 2), '', '', '', '', 50, '']); // GREY last week
  ev.rows.push(['', 'This week', 'event', w.todayYmd_(), '', '', '', 90, '', '']);           // GOLD this week: doesn't count yet
  let z = J(w.mapZones_(null, true)).find(x => x.zone === zoneName);
  assert.strictEqual(z.holder, '', 'between turns nothing moves');
  assert.strictEqual(z.window, 'week of ' + lw[0]);
  assert.strictEqual(z.score.GREY, 50); assert.strictEqual(z.score.GOLD, 0);
  const line = w.weeklyMapTurn_(false);
  assert.ok(new RegExp(zoneName + ' → Grey').test(line), line);
  z = J(w.mapZones_(null, false)).find(x => x.zone === zoneName);
  assert.strictEqual(z.holder, 'GREY');
  assert.ok(/already turned/.test(w.weeklyMapTurn_(false)), 'once a week');
  // A monthly-only number (attendance) uses the newest month on file.
  const sm = w.book.getSheetByName('Squad Monthly'), SH = sm.rows[0];
  ['BLACK', 'GOLD', 'GREY', 'PURPLE'].forEach((s, i) => { const r = SH.map(() => ''); r[0] = '2026-09'; r[1] = s; r[SH.indexOf('attendance')] = 90 + i; sm.rows.push(r); });
  const sc = J(w.measureScores_('attendance', lw[0], lw[1], [], false, false, true));
  assert.deepStrictEqual(sc, { BLACK: 90, GOLD: 91, GREY: 92, PURPLE: 93 });
  w.setSettingValue_('MAP_CYCLE', 'monthly');
  assert.ok(/monthly/.test(w.weeklyMapTurn_(true)));
});

test('weekly map: attendance, grades and behavior come from the metrics tab when Squad Monthly is blank; a staff-locked holder stands until the next Monday turn', () => {
  const w = world({ weeklyMap: true });
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_();
  w.applyMonthlyRules_(true);
  const lw = J(w.lastWeekBounds_(w.todayYmd_()));
  // metrics (world): attendance 90..93, referral 80..83, grades 70..73 for BLACK, GOLD, GREY, PURPLE.
  assert.deepStrictEqual(J(w.measureScores_('attendance', lw[0], lw[1], [], false, false, true)), { BLACK: 90, GOLD: 91, GREY: 92, PURPLE: 93 });
  assert.deepStrictEqual(J(w.measureScores_('failing', lw[0], lw[1], [], true, true, true)), { BLACK: 30, GOLD: 29, GREY: 28, PURPLE: 27 }, 'failing = 100 - passing %, not divided by squad size');
  assert.deepStrictEqual(J(w.measureScores_('interventions_teacher, interventions_admin', lw[0], lw[1], [], true, true, true)), { BLACK: 20, GOLD: 19, GREY: 18, PURPLE: 17 }, 'teacher + admin count once');
  const mz = w.book.getSheetByName('Map Zones'), H = mz.rows[0];
  const row = by => mz.rows.find(r => r[H.indexOf('Conquer By')] === by);
  ['Attendance', 'Passing Grades', 'Fewest Interventions'].forEach(by => { const r = row(by); assert.ok(r, by); r[H.indexOf('Holder')] = ''; });
  // Staff set Attendance to Black and lock it: it stands between turns...
  row('Attendance')[H.indexOf('Holder')] = 'BLACK'; row('Attendance')[H.indexOf('Locked')] = true;
  let zs = J(w.mapZones_(null, true));
  assert.strictEqual(zs.find(z => z.rule === 'Attendance').holder, 'BLACK', 'the staff holder stands for the week');
  // ...and the Monday turn judges it again and unlocks it.
  w.weeklyMapTurn_(true);
  zs = J(w.mapZones_(null, false));
  assert.deepStrictEqual(['Attendance', 'Passing Grades', 'Fewest Interventions'].map(r => zs.find(z => z.rule === r).holder), ['PURPLE', 'PURPLE', 'PURPLE']);
  assert.strictEqual(row('Attendance')[H.indexOf('Locked')], false, 'unlocked by the turn');
  // A metrics change shows up at the next turn.
  w.book.getSheetByName('metrics').rows[1][1] = 99; // BLACK attendance
  w.weeklyMapTurn_(true);
  assert.strictEqual(J(w.mapZones_(null, false)).find(z => z.rule === 'Attendance').holder, 'BLACK');
});

test('weekly map: the Staff Challenge (Front Office) is read from the events tab, judged on the month so far and moves as soon as a winner is in; the 60s Hall counts Cairns + staff shout-outs each week', () => {
  const w = world({ weeklyMap: true });
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureShoutoutTabs_(); w.ensureCairnTab_ && w.ensureCairnTab_();
  w.applyMonthlyRules_(true);
  const today = w.todayYmd_(), lw = J(w.lastWeekBounds_(today));
  const mz = w.book.getSheetByName('Map Zones'), H = mz.rows[0];
  const row = by => mz.rows.find(r => r[H.indexOf('Conquer By')] === by);
  row('Staff Challenge')[H.indexOf('Holder')] = ''; row('Shout-out Storm')[H.indexOf('Holder')] = '';
  // A staff challenge winner typed as a plain event named "First Friday Coffee Staff Challenge" (any type), 1 point to Grey.
  w.book.getSheetByName('events').rows.push(['', 'First Friday Coffee Staff Challenge', 'event', today, '', '', '', '', 1, '']);
  let zs = J(w.mapZones_(null, true));
  const fo = zs.find(z => z.rule === 'Staff Challenge');
  assert.strictEqual(fo.holder, 'GREY', 'no Monday wait: it changes hands as soon as the winner is in');
  assert.strictEqual(fo.window, today.slice(0, 7) + ' so far');
  // Shout-outs: Cairns on the ledger + approved staff shout-outs, last week.
  const led = w.book.getSheetByName('Cairn Points') || w.book.insertSheet('Cairn Points');
  if (!led.rows.length) led.rows.push(['Key', 'Cairn Date', 'Squad', 'Points', 'Sent']);
  led.rows.push(['k1', w.ymdShift_(lw[0], 1), 'PURPLE', 2, today], ['k2', w.ymdShift_(lw[0], 2), 'PURPLE', 2, today], ['k3', w.ymdShift_(lw[0], 2), 'GOLD', 2, today]);
  const so = w.book.getSheetByName('Staff Shout-outs'), SH = so.rows[0];
  const shout = (sq, ok) => { const r = SH.map(() => ''); r[SH.indexOf('When')] = w.ymdShift_(lw[0], 3); r[SH.indexOf('Squad')] = sq; r[SH.indexOf('Approved')] = ok; so.rows.push(r); };
  shout('GOLD', true); shout('GOLD', true); shout('GOLD', false);
  assert.deepStrictEqual(J(w.shoutoutCounts_(lw[0], lw[1])), { BLACK: 0, GOLD: 3, GREY: 0, PURPLE: 2 }, 'unapproved staff shout-outs do not count');
  assert.strictEqual(J(w.mapZones_(null, true)).find(z => z.rule === 'Shout-out Storm').holder, '', 'waits for the Monday turn');
  w.weeklyMapTurn_(true);
  zs = J(w.mapZones_(null, false));
  assert.strictEqual(zs.find(z => z.rule === 'Shout-out Storm').holder, 'GOLD');
  assert.strictEqual(zs.find(z => z.rule === 'Staff Challenge').holder, 'GREY', 'the Staff Challenge holds for the month');
});

test('Arcade on the main site: by 800# on the Student Board, the same wallet and plays as My Climb, ARCADE_ON_SITE OFF', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_();
  w.setSettingValue_('ARCADE_PEBBLES', 'OFF'); w.setSettingValue_('ARCADE_CLASS_TIMES', '');
  addStudentTabs(w);
  w.climbOpen_ = () => true;
  assert.throws(() => w.clashSiteArcade('12'), /800 number/);
  assert.throws(() => w.clashSiteArcade('8009999'), /isn't on the list/);
  let a = JSON.parse(w.clashSiteArcade('800-1234'));
  assert.deepStrictEqual([a.on, a.squad, a.wallet.tokens, a.wallet.freeLeft], [true, 'GOLD', 12, 1]);
  const play = JSON.parse(w.clashSiteArcadeStart('dash', '8001234')).play;
  const cache = w.CacheService.getScriptCache(), p = JSON.parse(cache.get('arc-' + play)); p.at -= 30000; cache.put('arc-' + play, JSON.stringify(p));
  assert.throws(() => w.clashSiteArcadeFinish(play, 1300, '8005678'), /someone else/);
  const p2 = JSON.parse(w.clashSiteArcadeStart('dash', '8001234')).play; const q = JSON.parse(cache.get('arc-' + p2)); q.at -= 30000; cache.put('arc-' + p2, JSON.stringify(q));
  a = JSON.parse(w.clashSiteArcadeFinish(p2, 1300, '8001234'));
  assert.deepStrictEqual([a.result.kept, a.result.points, a.squad], [true, 3, 'GOLD']);
  assert.strictEqual(w.book.getSheetByName('Arcade Plays').rows.length, 2, 'one play on the same tab My Climb uses');
  w.climbOpen_ = () => false;
  assert.throws(() => w.clashSiteArcade('8001234'), /school days/);
  w.climbOpen_ = () => true;
  w.setSettingValue_('ARCADE_ON_SITE', 'OFF');
  assert.throws(() => w.clashSiteArcade('8001234'), /My Climb/);
});


// ── Staff sign-in, roles and the admin action log (60_StaffAccess.gs) ──
function staffWorld(rows, me) {
  const w = world();
  w.Session.getEffectiveUser = () => ({ getEmail: () => 'owner@easdpa.org' });
  w.Session.getActiveUser = () => ({ getEmail: () => me || '' });
  w.book.insertSheet('Staff Access').rows = [['Email', 'Name', 'Role', 'Active', 'Added', 'Last Sign-in']].concat(rows || []);
  w.book.insertSheet('Admin Actions').rows = [['Time', 'Who', 'Email', 'Role', 'Signed in with', 'Action', 'Detail']];
  return w;
}
const actions = w => { w.flushAdminActions_(); return w.book.getSheetByName('Admin Actions').rows.slice(1); };

test('staff sign-in: Google account on the Staff Access list, with roles and the staff domain', () => {
  const rows = [['Kelly@easdpa.org', 'Kelly R.', 'Admin', true], ['teach@easdpa.org', 'T. Teacher', 'Teacher', true], ['off@easdpa.org', 'Off', 'Admin', false], ['kid@gomounts.org', 'Kid', 'Admin', true]];
  let w = staffWorld(rows, 'kelly@easdpa.org');
  const r = JSON.parse(w.clashStaffSignIn());
  assert.strictEqual(r.role, 'Admin'); assert.strictEqual(r.name, 'Kelly R.');
  assert.ok(r.token, 'a session');
  assert.ok(JSON.parse(w.clashLoad(r.token)).value, 'the session works');
  assert.throws(() => staffWorld(rows, 'teach@easdpa.org').clashStaffSignIn(), /NOT_ON_LIST/, 'Teacher is not in EDIT_ROLES by default');
  assert.throws(() => staffWorld(rows, 'off@easdpa.org').clashStaffSignIn(), /NOT_ON_LIST/, 'unticked Active');
  assert.throws(() => staffWorld(rows, 'kid@gomounts.org').clashStaffSignIn(), /NOT_ON_LIST/, 'student domain never gets in');
  assert.throws(() => staffWorld(rows, '').clashStaffSignIn(), /NO_GOOGLE/, 'the public link cannot see who you are');
  assert.strictEqual(JSON.parse(staffWorld([], 'owner@easdpa.org').clashStaffSignIn()).role, 'Admin', 'the owner is never locked out');
  w = staffWorld(rows, 'teach@easdpa.org');
  w.setSettingValue_('EDIT_ROLES', 'Admin, Teacher');
  assert.strictEqual(JSON.parse(w.clashStaffSignIn()).role, 'Teacher', 'EDIT_ROLES widens it');
  assert.strictEqual(JSON.parse(w.clashLogin('')).role, 'Teacher', 'the button sends no password');
});

test('staff sign-in: taking someone off the list ends their session', () => {
  const w = staffWorld([['kelly@easdpa.org', 'Kelly R.', 'Admin', true]], 'kelly@easdpa.org');
  const tok = JSON.parse(w.clashStaffSignIn()).token;
  w.book.getSheetByName('Staff Access').rows[1][3] = false;
  w.CacheService.getScriptCache().remove('clash-staff-access'); // the 5-minute list cache runs out
  assert.throws(() => w.clashSave(tok, JSON.stringify({ events: [] }), ''), /sign in as admin again/);
});

test('shared password: OFF switch, no built-in password, logged as the shared password', () => {
  const w = staffWorld([], '');
  assert.throws(() => w.clashLogin('ephrata2026'), /Incorrect/, 'the old built-in password is gone');
  const tok = login(w, 'oldpw');
  w.setSettingValue_('PASSWORD_SIGN_IN', 'OFF');
  assert.throws(() => w.clashLogin('oldpw'), /turned off/);
  assert.throws(() => w.clashSave(tok, JSON.stringify({ events: [] }), ''), /sign in as admin again/, 'open password sessions stop too');
  const log = actions(w);
  assert.ok(log.some(r => r[5] === 'Signed in' && r[4] === 'Shared password'));
  assert.ok(log.some(r => r[5] === 'Refused sign-in' && /Wrong/.test(r[6])));
});

test('admin actions log: who changed which points; read-only calls are not logged', () => {
  const w = staffWorld([['kelly@easdpa.org', 'Kelly R.', 'Admin', true]], 'kelly@easdpa.org');
  const tok = JSON.parse(w.clashStaffSignIn()).token;
  const v = JSON.parse(w.clashLoad(tok)).value;
  w.clashHealth(tok);
  v.events = v.events.filter(e => e.id !== 102);
  v.events[0].pts = { BLACK: 25, GOLD: 0, GREY: 0, PURPLE: 0 };
  v.events.push({ id: 200, name: 'Spirit Day', type: 'event', date: '2026-11-20', pts: { BLACK: 0, GOLD: 0, GREY: 5, PURPLE: 0 } });
  w.clashSave(tok, JSON.stringify(v), JSON.stringify({ seen: ['101|Kickoff', '102|Bill'] }));
  const log = actions(w);
  const save = log.find(r => /Saved site data/.test(r[5]));
  assert.ok(save, 'the save is logged');
  assert.strictEqual(save[1], 'Kelly R.'); assert.strictEqual(save[2], 'kelly@easdpa.org'); assert.strictEqual(save[4], 'Google account');
  assert.ok(/Added: Spirit Day \(0\/0\/5\/0\)/.test(save[6]), save[6]);
  assert.ok(/Changed: Kickoff 10\/0\/0\/0 → 25\/0\/0\/0/.test(save[6]), save[6]);
  assert.ok(/Removed: Bill/.test(save[6]), save[6]);
  assert.ok(!log.some(r => /clashLoad|clashHealth/.test(r[5])), 'loading panels is not an action');
  assert.strictEqual(JSON.parse(w.clashActionLog(tok)).rows[0].who, 'Kelly R.');
});

test('usage: opens and unique visitors per page and for the whole site', () => {
  const w = world();
  w.ensureWeekTabs_();
  w.clashTrack('home', { p: 1, s: 1 });
  w.clashTrack('home', { p: 0, s: 0 });
  w.clashTrack('growth', { p: 1, s: 0 });
  w.clashTrack('nope', { p: 1, s: 1 });
  w.trackServedPage_('recap');
  w.flushUsage_();
  const rows = w.book.getSheetByName('Usage').rows;
  assert.deepStrictEqual(rows[0], ['Date', 'Page', 'Opens', 'Unique Visitors']);
  const byPage = {}; rows.slice(1).forEach(r => { byPage[r[1]] = [r[2], r[3]]; });
  assert.deepStrictEqual(byPage.home, [2, 1]);
  assert.deepStrictEqual(byPage.growth, [1, 1]);
  assert.deepStrictEqual(byPage['(site)'], [0, 1]);
  assert.deepStrictEqual(byPage.recap, [1, 0]);
  assert.ok(!byPage.nope, 'only known pages');
  w.flushUsage_();
  assert.strictEqual(w.book.getSheetByName('Usage').rows.length, rows.length, 'flushing twice adds no rows');
  const u = J(w.usageSince_('2000-01-01'));
  assert.strictEqual(u[0].page, '(site)'); assert.strictEqual(u.find(x => x.page === 'home').unique, 1);
});


test('hardening: save limits on the server, big-change alert, sign-out, tracking limit', () => {
  const w = staffWorld([['kelly@easdpa.org', 'Kelly R.', 'Admin', true]], 'kelly@easdpa.org');
  const sent = []; w.MailApp = { sendEmail: m => sent.push(m) };
  const tok = JSON.parse(w.clashStaffSignIn()).token;
  const v = JSON.parse(w.clashLoad(tok)).value;
  const seen = JSON.stringify({ seen: ['101|Kickoff', '102|Bill'] });
  const withEvent = pts => JSON.stringify(Object.assign({}, v, { events: v.events.concat([{ id: 300, name: 'Huge', type: 'event', date: '2026-11-20', pts: pts }]) }));
  assert.throws(() => w.clashSave(tok, withEvent({ BLACK: 5000, GOLD: 0, GREY: 0, PURPLE: 0 }), seen), /more than 1000/);
  assert.throws(() => w.clashSave(tok, withEvent({ BLACK: 'x', GOLD: 0, GREY: 0, PURPLE: 0 }), seen), /whole number/);
  assert.throws(() => w.clashSave(tok, 'x'.repeat(9000 * 1024), seen), /too big/);
  assert.ok(!w.book.getSheetByName('events').rows.some(r => r[1] === 'Huge'), 'nothing refused was saved');
  sent.length = 0;
  w.clashSave(tok, withEvent({ BLACK: 300, GOLD: 0, GREY: 0, PURPLE: 0 }), seen);
  assert.ok(sent.some(m => /moved 300 points/.test(m.subject)), 'big save alert');
  assert.ok(sent.every(m => m.to === 'owner@easdpa.org'), 'alerts go to the owner by default');
  w.clashSignOut(tok);
  assert.throws(() => w.clashSave(tok, JSON.stringify(v), seen), /sign in as admin again/, 'signed out on the server');
  assert.ok(actions(w).some(r => r[5] === 'Signed out'));
  const r = staffWorld([], 'stranger@easdpa.org'); const s2 = []; r.MailApp = { sendEmail: m => s2.push(m) };
  assert.throws(() => r.clashStaffSignIn(), /NOT_ON_LIST/);
  assert.throws(() => r.clashStaffSignIn(), /NOT_ON_LIST/);
  assert.strictEqual(s2.filter(m => /Refused sign-in/.test(m.subject)).length, 1, 'one alert an hour, not one per try');
  const t = world(); t.ensureWeekTabs_(); t.setSettingValue_('TRACK_PER_MINUTE', '10');
  for (let i = 0; i < 25; i++) t.clashTrack('home', { p: 0, s: 0 });
  t.flushUsage_();
  assert.strictEqual(t.book.getSheetByName('Usage').rows.find(x => x[1] === 'home')[2], 10, 'the per-minute cap holds');
});

test('My Hope (62_Hope.gs): one goal with two different pathways, a weekly 1-5 check, the six-question Hope Scale once per marking period; only your own rows; formulas stored as text', () => {
  const w = world();
  w.ensureSettings_(); w.ensureMeTabs_(); w.ensureHopeTabs_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade', 'Email'], ['8001111', 'Ann L.', 'Gold', '7', 'ann.l@easdpa.org'], ['8090001', 'Bo K.', 'Grey', '8', '8090001@gomounts.org']];
  w.setSettingValue_('MY_CLIMB_HOURS', '00:00-23:59'); w.setSettingValue_('MY_CLIMB_SCHOOL_DAYS', 'OFF');
  w.Session.getActiveUser = () => ({ getEmail: () => 'Ann.L@easdpa.org' });
  let me = JSON.parse(w.clashMe());
  assert.ok(me.hope, 'Hope tab data');
  assert.strictEqual(me.hope.items.length, 6);
  assert.strictEqual(me.hope.scaleDone, false);
  assert.throws(() => w.clashMeHopeGoal('Make honor roll', 'Study', 'study'), /different/);
  assert.throws(() => w.clashMeHopeGoal('Make honor roll', 'Study 20 minutes', ''), /two different ways/);
  let h = JSON.parse(w.clashMeHopeGoal('=Make honor roll', 'Study 20 minutes a night', 'Go to Mountaineer Time for help'));
  assert.deepStrictEqual([h.goal.goal, h.goal.p2], ['\'=Make honor roll', 'Go to Mountaineer Time for help']);
  h = JSON.parse(w.clashMeHopeGoal('Make honor roll', 'Study 20 minutes a night', 'Ask Ms. Ridge'));
  assert.strictEqual(w.book.getSheetByName('Hope Goals').rows.length, 2, 'changing the goal keeps one row');
  assert.throws(() => w.clashMeHopeCheck(9), /1 to 5/);
  w.clashMeHopeCheck(3);
  h = JSON.parse(w.clashMeHopeCheck(4));
  assert.strictEqual(h.thisWeek, 4);
  assert.strictEqual(w.book.getSheetByName('Hope Checks').rows.length, 2, 'one check a week; answering again changes it');
  assert.throws(() => w.clashMeHopeScale([1, 2, 3]), /all six/);
  h = JSON.parse(w.clashMeHopeScale([4, 5, 3, 6, 4, 5]));
  assert.strictEqual(h.scaleDone, true);
  assert.deepStrictEqual([h.scales[0].agency, h.scales[0].pathways, h.scales[0].total], [11, 16, 27], 'agency = 1,3,5; pathways = 2,4,6');
  w.clashMeHopeScale([6, 6, 6, 6, 6, 6]);
  assert.strictEqual(w.book.getSheetByName('Hope Scale').rows.length, 2, 'once per marking period (a redo replaces it)');
  // Marking periods from QUARTER_STARTS.
  w.setSettingValue_('QUARTER_STARTS', '2026-08-26, 2026-11-02, 2027-01-25, 2027-04-05');
  assert.strictEqual(w.hopePeriod_('2026-11-20').name, 'MP2');
  assert.strictEqual(w.hopePeriod_('2027-05-01').name, 'MP4');
  assert.strictEqual(w.hopePeriod_('2026-09-01').name, 'MP1');
  // Another student sees none of Ann's.
  w.Session.getActiveUser = () => ({ getEmail: () => '8090001@gomounts.org' });
  try { me = JSON.parse(w.clashMe()); assert.strictEqual(me.hope.goal.goal, '', 'nothing of Ann\'s'); } catch (e) { assert.ok(/NOT_FOUND/.test(e.message)); }
  // Off switch.
  w.setSettingValue_('HOPE', 'OFF');
  w.Session.getActiveUser = () => ({ getEmail: () => 'Ann.L@easdpa.org' });
  assert.strictEqual(JSON.parse(w.clashMe()).hope, null);
  assert.throws(() => w.clashMeHopeCheck(3), /turned off/);
});

test('every new feature has an OFF switch: quarter recap, usage counts, security alerts, nightly backup (plus CAIRN_EVENTS, POLL_APPROVAL, ARCADE_ON_SITE, HELPING_HANDS, HOPE, PASSWORD_SIGN_IN)', () => {
  const w = world();
  w.ensureSettings_();
  const keys = w.book.getSheetByName('Settings').rows.map(r => r[0]);
  ['QUARTER_RECAP', 'USAGE_TRACKING', 'CAIRN_EVENTS', 'POLL_APPROVAL', 'ARCADE_ON_SITE', 'HELPING_HANDS', 'HOPE', 'PASSWORD_SIGN_IN', 'MAP_CYCLE'].forEach(k => assert.ok(keys.indexOf(k) > -1, k + ' is on the Settings tab'));
  w.setSettingValue_('QUARTER_RECAP', 'OFF');
  assert.deepStrictEqual(JSON.parse(w.clashRecap('')), { off: true });
  w.setSettingValue_('USAGE_TRACKING', 'OFF');
  assert.strictEqual(w.clashTrack('home', { p: 1, s: 1 }), '');
  w.setSettingValue_('SECURITY_ALERTS', 'OFF');
  assert.strictEqual(w.securityAlert_('x', 'Test', ['a']), false);
});

test('Summit Party (63_SummitParty.gs): OFF until switched on; staff start a coded game; turns, forks, the Camp Store, items, minigames every round (live every third), the Final Climb, bonus flags; points wait for a yes; a roll never writes to the Sheet', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'],
    ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7'], ['8004444', 'Di E.', 'Black', '8']];
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8004444' };
  const props = () => w.PropertiesService.getScriptProperties();
  const peek = c => JSON.parse(props().getProperty('sp-game-' + c));
  const poke = (c, fn) => { const g = peek(c); fn(g); props().setProperty('sp-game-' + c, JSON.stringify(g)); w.CacheService.getScriptCache().remove('sp-game-' + c); };
  assert.deepStrictEqual(JSON.parse(w.clashSummitState('', 0)), { on: false });
  assert.throws(() => w.clashSummitJoin('8001111', ''), /closed/);
  const tok = login(w, 'oldpw');
  assert.throws(() => w.clashSummitStart(tok, 3), /closed/);
  w.setSettingValue_('SUMMIT_PARTY', 'ON');
  w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_PRACTICE', 'OFF');
  assert.throws(() => w.clashSummitStart('nope', 3), /sign in/);
  const v0 = JSON.parse(w.clashSummitStart(tok, 6, 'trail'));
  let s = v0.game; const code = s.code;
  assert.ok(/^[A-Z]{4}$/.test(code));
  assert.strictEqual(v0.board.length, 32 + 5, '32 spaces plus two shortcuts');
  assert.ok(['villain', 'event', 'shop', 'avalanche', 'item'].every(t => v0.board.some(n => n.type === t)), 'every party space type is on the board');
  assert.ok(v0.art.villains.troll && v0.art.cliff && v0.art.pieces.GOLD, 'Opponent, Cliff and creature art');
  assert.ok(Object.keys(s.squads).every(k => s.squads[k].coins === 10), 'everyone starts with 10 coins');
  assert.strictEqual(w.book.getSheetByName('Summit Live Challenges').rows.length > 3, true, 'the live challenges tab is seeded');
  assert.strictEqual(JSON.parse(w.clashSummitJoin('8001111', code.toLowerCase())).squad, 'GOLD');
  const first = s.order[0], other = s.order[1];
  assert.throws(() => w.clashSummitRoll(ids[other], code), /turn/);
  const eventsBefore = w.book.getSheetByName('events').rows.length;
  // Items: Double Dice rolls two dice; one item per turn.
  poke(code, g => { g.squads[first].items = ['double', 'compass']; g.squads[first].pos = 1; });
  s = JSON.parse(w.clashSummitItem(ids[first], code, 'double')).game;
  assert.deepStrictEqual(s.squads[first].items, ['compass']);
  assert.throws(() => w.clashSummitItem(ids[first], code, 'compass', 3), /One item per turn/);
  s = JSON.parse(w.clashSummitRoll(ids[first], code)).game;
  assert.strictEqual(s.last.dice.length, 2, 'two dice');
  while (s.pending) s = JSON.parse(w.clashSummitChoose(ids[s.pending.squad], code, s.pending.kind === 'shop' ? 'skip' : s.pending.options[0].id)).game;
  assert.strictEqual(s.order[s.turn], other);
  // The fork at space 8: Main Trail or the Ridge Shortcut. The compass moves exactly 1.
  poke(code, g => { g.squads[other].pos = 7; g.squads[other].items = ['compass']; g.flagAt = 2; });
  w.clashSummitItem(ids[other], code, 'compass', 1);
  s = JSON.parse(w.clashSummitRoll(ids[other], code)).game;
  assert.strictEqual(s.last.roll, 1);
  assert.strictEqual(s.squads[other].pos, 8, 'landed on the fork space');
  // The Camp Store at space 13: walking past it asks to shop.
  const third = s.order[s.turn];
  poke(code, g => { g.squads[third].pos = 12; g.squads[third].coins = 20; g.squads[third].items = ['compass']; g.squads[third].usedOn = 0; g.flagAt = 2; });
  w.clashSummitItem(ids[third], code, 'compass', 2);
  s = JSON.parse(w.clashSummitRoll(ids[third], code)).game;
  assert.ok(s.pending && s.pending.kind === 'shop' && s.pending.squad === third, 'the Camp Store asks');
  assert.throws(() => w.clashSummitRoll(ids[third], code), /shopping/);
  s = JSON.parse(w.clashSummitChoose(ids[third], code, 'double')).game;
  assert.deepStrictEqual([s.squads[third].items, s.squads[third].pos], [['double'], 14], 'bought, then walked the last step');
  assert.strictEqual(w.book.getSheetByName('events').rows.length, eventsBefore, 'a roll never writes to the Clash Sheet');
  // The last squad of round 1 moves: minigame time for everyone.
  const fourth = s.order[s.turn];
  poke(code, g => { g.squads[fourth].pos = 1; g.flagAt = 2; });
  s = JSON.parse(w.clashSummitRoll(ids[fourth], code)).game;
  while (s.pending) s = JSON.parse(w.clashSummitChoose(ids[fourth], code, s.pending.kind === 'shop' ? 'skip' : s.pending.options[0].id)).game;
  assert.strictEqual(s.phase, 'minigame');
  assert.strictEqual(s.mg.live, false, 'round 1: a Chromebook minigame');
  assert.throws(() => w.clashSummitRoll(ids[first], code), /minigame/);
  poke(code, g => { g.mg.startAt = Date.now() - 1000; g.mg.endAt = Date.now() + 20000; }); // past the countdown
  const coinsBefore = JSON.parse(JSON.stringify(s.squads));
  const better = s.mg.game === 'react' ? [400, 600, 900, 1200] : [9, 7, 5, 3];
  ['GOLD', 'GREY', 'PURPLE', 'BLACK'].forEach((q, i) => w.clashSummitScore(ids[q], code, better[i]));
  s = JSON.parse(w.clashSummitSkip(tok, code)).game; // staff: time's up
  assert.strictEqual(s.phase, 'turn');
  assert.strictEqual(s.round, 2);
  assert.strictEqual(s.squads.GOLD.coins - coinsBefore.GOLD.coins, 10, '1st place +10');
  assert.strictEqual(s.squads.GREY.coins - coinsBefore.GREY.coins, 5, '2nd place +5');
  assert.strictEqual(s.squads.GOLD.mgWins, 1);
  // Play on: round 3 brings a live challenge (staff tap the winner); the Final Climb starts in round 4 of 6.
  let guard = 0, sawLive = false, sawFinal = false;
  while (s.status === 'playing' && guard++ < 400) {
    if (s.phase === 'minigame') {
      if (s.mg.live) { sawLive = true; assert.strictEqual(s.mg.round % 3, 0); s = JSON.parse(w.clashSummitLiveWin(tok, code, 'PURPLE')).game; }
      else s = JSON.parse(w.clashSummitSkip(tok, code)).game;
      if (s.final) sawFinal = true;
      continue;
    }
    const who = s.pending ? s.pending.squad : s.order[s.turn];
    s = JSON.parse(s.pending ? w.clashSummitChoose(ids[who], code, s.pending.kind === 'shop' ? 'skip' : s.pending.options[0].id) : w.clashSummitRoll(ids[who], code)).game;
  }
  assert.ok(sawLive, 'a live Move, Make or Talk challenge');
  assert.ok(sawFinal, 'the Final Climb');
  assert.strictEqual(s.status, 'ended');
  assert.ok(Array.isArray(s.bonus) && s.bonus.some(b => b.name === 'Minigame Champ'), 'bonus flags');
  assert.strictEqual(w.book.getSheetByName('Summit Games').rows[1][1], 'Finished');
  const ap = JSON.parse(w.clashApprovals(tok));
  assert.strictEqual(ap.summit.length, 1);
  assert.strictEqual(ap.summit[0].pts[s.places[0]], 30, 'first place: 30 (was 25 before 11/22)');
  assert.strictEqual(w.book.getSheetByName('events').rows.length, eventsBefore, 'nothing on Clash before the yes');
  w.clashApprove(tok, 'summit', ap.summit[0].row, true);
  assert.strictEqual(w.book.getSheetByName('events').rows.filter(r => r[2] === 'summit_party').length, 1);
  // Switches: no points, no items, closed.
  w.setSettingValue_('SUMMIT_PARTY_POINTS', '0');
  const c2 = JSON.parse(w.clashSummitStart(tok, 1)).game.code;
  w.clashSummitEnd(tok, c2, true);
  assert.strictEqual(JSON.parse(w.clashApprovals(tok)).summit.length, 0, 'SUMMIT_PARTY_POINTS = 0: nothing queued');
  w.setSettingValue_('SUMMIT_PARTY_ITEMS', 'OFF');
  const c3 = JSON.parse(w.clashSummitStart(tok, 2)).game.code;
  assert.throws(() => w.clashSummitItem('8001111', c3, 'double'), /turned off/);
  assert.strictEqual(JSON.parse(w.clashSummitEnd(tok, c3, false)).game.status, 'stopped');
  // Two boards: Mountain Island (trail) and Frostpeak at Night (frost); anything else is the island.
  const fr = JSON.parse(w.clashSummitStart(tok, 2, 'frost'));
  assert.deepStrictEqual([fr.layout, fr.board.length], ['frost', 37]);
  assert.notDeepStrictEqual(fr.board[5], v0.board[5], 'a different trail shape');
  assert.strictEqual(JSON.parse(w.clashSummitStart(tok, 2, 'square')).layout, 'trail');
  w.setSettingValue_('SUMMIT_PARTY', 'OFF');
  assert.deepStrictEqual(JSON.parse(w.clashSummitState(c3, 0)), { on: false });
});

test('Summit Party minigames: ten in the rotation (five from Ridgeline); SUMMIT_PARTY_MINIGAMES picks them; every Chromebook game runs on the same seeded course and scores inside its cap', () => {
  const w = world();
  w.ensureSettings_();
  const defs = w.SP_MINIGAMES_ || vm.runInContext('SP_MINIGAMES_', w);
  const keys = Object.keys(defs);
  assert.deepStrictEqual(keys, ['tap', 'react', 'memory', 'updraft', 'bounce', 'runner', 'slalom', 'stack', 'catch', 'sketch', 'escape', 'rockslide', 'chase', 'dodge']);
  const noKey = keys.filter(k => k !== 'sketch');
  keys.forEach(k => { const d = defs[k]; assert.ok(d.name && d.how && /^(high|low)$/.test(d.better) && d.max > 0 && d.unit && /^ph-/.test(d.icon), k + ' is complete'); });
  assert.deepStrictEqual(keys.filter(k => defs[k].from === 'Ridgeline'), ['updraft', 'bounce', 'runner', 'slalom', 'stack']);
  assert.deepStrictEqual(w.spMinigameKeys_(), noKey, 'ALL by default (Trail Sketch only with a Claude key)');
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'updraft, Stack  dodge, nope');
  assert.deepStrictEqual(w.spMinigameKeys_(), ['updraft', 'stack', 'dodge'], 'a list keeps only those (any case, commas or spaces)');
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'nope');
  assert.deepStrictEqual(w.spMinigameKeys_(), noKey, 'nothing valid = all of them');
  // A game with only Updraft switched on plays Updraft; scores are capped server-side.
  w.setSettingValue_('SUMMIT_PARTY', 'ON');
  w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_PRACTICE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'updraft');
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7'], ['8004444', 'Di E.', 'Black', '8']];
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8004444' };
  const tok = login(w, 'oldpw');
  let s = JSON.parse(w.clashSummitStart(tok, 4, 'trail')).game; const code = s.code;
  let guard = 0;
  while (s.phase !== 'minigame' && guard++ < 50) { const who = s.pending ? s.pending.squad : s.order[s.turn]; s = JSON.parse(s.pending ? w.clashSummitChoose(ids[who], code, s.pending.kind === 'shop' ? 'skip' : s.pending.options[0].id) : w.clashSummitRoll(ids[who], code)).game; }
  assert.strictEqual(s.mg.game, 'updraft');
  const props = w.PropertiesService.getScriptProperties(), g = JSON.parse(props.getProperty('sp-game-' + code));
  g.mg.startAt = Date.now() - 1000; props.setProperty('sp-game-' + code, JSON.stringify(g)); w.CacheService.getScriptCache().remove('sp-game-' + code);
  s = JSON.parse(w.clashSummitScore(ids.GOLD, code, 999)).game;
  assert.strictEqual(s.mg.scores.GOLD, 60, 'capped at max');
  // The page: run every canvas game for 20 seconds of frames with presses and steering, twice on one seed.
  const html = fs.readFileSync(path.join(dir, 'SummitPlay.html'), 'utf8');
  const a = html.indexOf('  // ── Canvas minigames'), b = html.indexOf('  // ?pv=TICKET&mode=tryout');
  assert.ok(a > 0 && b > a, 'the canvas minigame block');
  const noop = () => {};
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop: noop }) : k === 'measureText' ? () => ({ width: 10 }) : (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
  const box = { window: { matchMedia: () => ({ matches: false }), devicePixelRatio: 1 }, matchMedia: () => ({ matches: false }), Image: function () {}, S: { art: {} }, squad: 'GOLD', COLORS: { GOLD: '#ffd23f' }, FOCUS: {}, Math, String, parseFloat, Object };
  vm.createContext(box);
  vm.runInContext(html.slice(a, b) + '\nthis.GAMES = GAMES; this.rng = rng;', box);
  const page = ['tap', 'react', 'memory', 'sketch', 'chase'].concat(Object.keys(box.GAMES));
  assert.deepStrictEqual(page.slice().sort(), keys.slice().sort(), 'the page has every minigame');
  function run(k, seed, presses) {
    const keysDown = {};
    const E = { W: 360, H: 440, t: 0, R: box.rng(seed), keys: keysDown, pad: 0, touch: 0, fx: [], float: noop, burst: noop, shake: noop, flash: noop };
    E.steer = () => E.pad;
    const G = box.GAMES[k].make(E);
    for (let f = 0; f < 1250; f++) { // 20 s at 16 ms
      E.t += 16;
      if (presses && f % 9 === 0 && G.press) G.press(f % 18 ? 'go' : 'up', 180);
      E.pad = presses ? (Math.floor(f / 40) % 3) - 1 : 0;
      G.update(16); G.draw(ctx, 16);
    }
    return G.score();
  }
  Object.keys(box.GAMES).forEach(k => {
    const v = run(k, 1234, true);
    assert.ok(Number.isFinite(v) && v >= 0 && v <= defs[k].max, k + ' scores inside 0..' + defs[k].max + ' (got ' + v + ')');
    assert.strictEqual(run(k, 1234, true), v, k + ': the same seed and the same play give the same score');
  });
  assert.ok(run('bounce', 9, true) > 0 && run('catch', 9, true) > 0, 'playing scores');
});

test('Summit Party extras: 2 vs 2, 1 vs 3 and Everyone vs Shady; duel spaces with bets; Ready starts early; a Showdown breaks a tie for first; Trail Sketch asks Claude with only the drawing and the word list; each one has a switch', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7'], ['8004444', 'Di E.', 'Black', '8']];
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8004444' };
  const props = () => w.PropertiesService.getScriptProperties();
  const peek = c => JSON.parse(props().getProperty('sp-game-' + c));
  const poke = (c, fn) => { const g = peek(c); fn(g); props().setProperty('sp-game-' + c, JSON.stringify(g)); w.CacheService.getScriptCache().remove('sp-game-' + c); };
  const go = (c, done) => poke(c, g => { if (g.mg) { g.mg.startAt = Date.now() - 1000; g.mg.endAt = done ? Date.now() - 600 : Date.now() + 60000; } });
  ['SUMMIT_PARTY', 'ON'], w.setSettingValue_('SUMMIT_PARTY', 'ON');
  w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0'); w.setSettingValue_('SUMMIT_PARTY_LIVE', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'tap');
  const tok = login(w, 'oldpw');
  const skipTo = (c) => { let s; for (let i = 0; i < 4; i++) s = JSON.parse(w.clashSummitSkip(tok, c)).game; return s; };
  // Matchups: the mode comes from the round and the game's seed.
  let code = JSON.parse(w.clashSummitStart(tok, 6, 'trail')).game.code;
  poke(code, g => { g.seed = 1; g.squads.GOLD.flags = 3; g.squads.GREY.flags = 2; g.squads.PURPLE.flags = 1; });
  let s = skipTo(code);
  assert.strictEqual(s.mg.mode, '2v2');
  assert.deepStrictEqual(s.mg.teams, [['GOLD', 'BLACK'], ['GREY', 'PURPLE']], 'the leader teams up with last place');
  assert.ok(/2 vs 2/.test(s.host.text));
  go(code);
  [['GOLD', 50], ['BLACK', 50], ['GREY', 60], ['PURPLE', 30]].forEach(([q, v]) => w.clashSummitScore(ids[q], code, v));
  let before = peek(code).squads;
  s = JSON.parse(w.clashSummitSkip(tok, code)).game;
  assert.deepStrictEqual(['GOLD', 'BLACK', 'GREY', 'PURPLE'].map(q => s.squads[q].coins - before[q].coins), [10, 10, 0, 0], 'team average 50 beats 45');
  // Round 2 with seed 4: Everyone vs Shady (tap target 90).
  poke(code, g => { g.seed = 4; });
  s = skipTo(code);
  assert.strictEqual(s.mg.mode, 'coop');
  go(code);
  ['GOLD', 'GREY', 'PURPLE', 'BLACK'].forEach(q => w.clashSummitScore(ids[q], code, 95));
  before = peek(code).squads;
  s = JSON.parse(w.clashSummitSkip(tok, code)).game;
  assert.ok(s.mg.made && ['GOLD', 'GREY'].every(q => s.squads[q].coins - before[q].coins === 6), 'beat Shady together: +6 each');
  // Round 3 with seed 1: 1 vs 3 against the leader.
  poke(code, g => { g.seed = 1; });
  s = skipTo(code);
  assert.strictEqual(s.mg.mode, '1v3');
  assert.deepStrictEqual(s.mg.teams[0], ['GOLD']);
  go(code);
  [['GOLD', 40], ['GREY', 60], ['PURPLE', 60], ['BLACK', 60]].forEach(([q, v]) => w.clashSummitScore(ids[q], code, v));
  before = peek(code).squads;
  s = JSON.parse(w.clashSummitSkip(tok, code)).game;
  assert.deepStrictEqual(['GOLD', 'GREY'].map(q => s.squads[q].coins - before[q].coins), [0, 5], 'the three win: +5 each');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF');
  poke(code, g => { g.seed = 1; });
  s = skipTo(code);
  assert.strictEqual(s.mg.mode, 'ffa', 'SUMMIT_PARTY_TEAMS = OFF: every squad for itself');
  w.clashSummitEnd(tok, code, false);
  // Ready: practice time until every squad taps Ready, then 3.5 seconds.
  code = JSON.parse(w.clashSummitStart(tok, 4, 'trail')).game.code;
  s = skipTo(code);
  assert.ok(s.mg.startAt - Date.now() > 20000, 'up to 25 seconds to practice');
  ['GOLD', 'GREY', 'PURPLE'].forEach(q => w.clashSummitReady(ids[q], code));
  assert.ok(peek(code).mg.startAt - Date.now() > 20000, 'still waiting for one squad');
  s = JSON.parse(w.clashSummitReady(ids.BLACK, code)).game;
  assert.ok(s.mg.startAt - Date.now() <= 3600 && s.mg.endAt - s.mg.startAt === 20000, 'everyone ready: starts in 3.5 s');
  w.clashSummitEnd(tok, code, false);
  // Duels: land on a duel space, pick a squad and a bet; only those two play; the winner takes the bet.
  code = JSON.parse(w.clashSummitStart(tok, 4, 'trail')).game.code;
  const first = peek(code).order[0], opp = peek(code).order[1], third = peek(code).order[2];
  poke(code, g => { g.squads[first].pos = 5; g.squads[first].items = ['compass']; g.squads[first].coins = 30; g.squads[opp].coins = 30; g.flagAt = 2; });
  w.clashSummitItem(ids[first], code, 'compass', 1);
  s = JSON.parse(w.clashSummitRoll(ids[first], code)).game;
  assert.strictEqual(s.pending.kind, 'duel');
  assert.deepStrictEqual(s.pending.bets, [5, 10, 20]);
  assert.throws(() => w.clashSummitChoose(ids[first], code, first + ':10'), /challenge/);
  assert.throws(() => w.clashSummitChoose(ids[first], code, opp + ':50'), /bet/);
  s = JSON.parse(w.clashSummitChoose(ids[first], code, opp + ':10')).game;
  assert.deepStrictEqual([s.phase, s.mg.mode, s.mg.squads, s.mg.bet], ['minigame', 'duel', [first, opp], 10]);
  go(code, true);
  assert.throws(() => w.clashSummitScore(ids[third], code, 99), /sits this one out/);
  w.clashSummitScore(ids[first], code, 80); w.clashSummitScore(ids[opp], code, 20);
  s = JSON.parse(w.clashSummitState(code, 0)).game;
  assert.deepStrictEqual([s.phase, s.duelDone.winner, s.squads[first].coins, s.squads[opp].coins], ['turn', first, 40, 20], 'the winner takes 10 coins');
  assert.strictEqual(s.order[s.turn], opp, 'then the next squad rolls');
  w.clashSummitEnd(tok, code, false);
  // Showdown: an exact tie for first at the end.
  w.setSettingValue_('SUMMIT_PARTY_BONUS', 'OFF');
  code = JSON.parse(w.clashSummitStart(tok, 1, 'trail')).game.code;
  poke(code, g => { g.squads.GOLD.flags = 2; g.squads.GOLD.coins = 15; g.squads.GREY.flags = 2; g.squads.GREY.coins = 15; });
  skipTo(code);
  s = JSON.parse(w.clashSummitSkip(tok, code)).game;
  assert.deepStrictEqual([s.status, s.mg.mode, s.mg.squads.slice().sort()], ['playing', 'showdown', ['GOLD', 'GREY']]);
  go(code);
  w.clashSummitScore(ids.GREY, code, 70);
  s = JSON.parse(w.clashSummitSkip(tok, code)).game;
  assert.deepStrictEqual([s.status, s.places[0]], ['ended', 'GREY'], 'the Showdown winner takes first');
  // Duels OFF: a duel space is a blue space and there is no Showdown.
  w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF');
  code = JSON.parse(w.clashSummitStart(tok, 1, 'trail')).game.code;
  poke(code, g => { g.squads.GOLD.flags = 2; g.squads.GREY.flags = 2; g.squads.GOLD.coins = g.squads.GREY.coins = 15; g.squads.PURPLE.coins = g.squads.BLACK.coins = 0; });
  skipTo(code);
  assert.strictEqual(JSON.parse(w.clashSummitSkip(tok, code)).game.status, 'ended');
  // Trail Sketch: off without a Claude key; with one, Claude sees only the drawing and the choices.
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'sketch');
  assert.ok(w.spMinigameKeys_().indexOf('sketch') < 0, 'no key: skipped');
  props().setProperty('CLAUDE_API_KEY', 'test-key');
  assert.deepStrictEqual(w.spMinigameKeys_(), ['sketch']);
  let answer = 'unsure', sent = null;
  w.UrlFetchApp = { fetch: (url, o) => { sent = { url, body: JSON.parse(o.payload), key: o.headers['x-api-key'] }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ content: [{ type: 'text', text: answer }] }) }; } };
  code = JSON.parse(w.clashSummitStart(tok, 4, 'trail')).game.code;
  s = skipTo(code);
  assert.strictEqual(s.mg.game, 'sketch');
  assert.ok(s.mg.choices.length === 10 && s.mg.choices.indexOf(s.mg.word) >= 0 && s.mg.secs === 45);
  assert.ok(w.book.getSheetByName('Summit Sketch Words').rows.length > 20, 'the word list tab');
  poke(code, g => { g.mg.startAt = Date.now() - 1000; g.mg.endAt = Date.now() + 30000; });
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  assert.throws(() => w.clashSummitScore(ids.GOLD, code, 200), /scores itself/);
  assert.throws(() => w.clashSummitGuess(ids.GOLD, code, 'javascript:alert(1)'), /could not be read/);
  let r = JSON.parse(w.clashSummitGuess(ids.GOLD, code, img));
  assert.deepStrictEqual([r.guess, r.right], ['unsure', false]);
  assert.strictEqual(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.strictEqual(sent.key, 'test-key');
  const content = sent.body.messages[0].content;
  assert.deepStrictEqual([content[0].type, content[0].source.media_type], ['image', 'image/jpeg']);
  assert.ok(!/800\d{4}|Ann L|GOLD|GREY|PURPLE|BLACK/.test(JSON.stringify(sent.body)), 'no names, 800#s or squads go to Claude');
  assert.strictEqual(JSON.parse(w.clashSummitGuess(ids.GOLD, code, img)).wait, true, 'one guess every 3 seconds');
  w.CacheService.getScriptCache().remove('sp-guess-' + code + '-GOLD');
  answer = 'I think it is a ' + peek(code).mg.word + '.';
  r = JSON.parse(w.clashSummitGuess(ids.GOLD, code, img));
  assert.ok(r.right && r.score > 100 && r.score <= 200, 'a quick right guess scores high');
  answer = 'a dragon';
  assert.strictEqual(w.spAskClaude_('png', 'AAAA', ['tent', 'moon']), 'unsure', 'anything off the list counts as unsure');
  // AI switch: with Gemini on, the same guess goes to Gemini (drawing as inlineData) and nothing to Claude.
  props().setProperty('AI_PROVIDER_HERE', 'GEMINI');
  assert.ok(w.spMinigameKeys_().indexOf('sketch') < 0, 'Gemini on but no Gemini key: skipped');
  props().setProperty('GEMINI_API_KEY', 'g-test');
  w.UrlFetchApp = { fetch: (url, o) => { sent = { url, body: JSON.parse(o.payload) }; return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'moon' }] }, finishReason: 'STOP' }] }) }; } };
  assert.strictEqual(w.spAskClaude_('png', 'AAAA', ['tent', 'moon']), 'moon');
  assert.ok(/generativelanguage/.test(sent.url) && sent.body.contents[0].parts[0].inlineData.mimeType === 'image/png');
  props().deleteProperty('AI_PROVIDER_HERE');
  w.setSettingValue_('SUMMIT_PARTY_DRAW', 'OFF');
  assert.ok(w.spMinigameKeys_().indexOf('sketch') < 0, 'SUMMIT_PARTY_DRAW = OFF');
});

test('Summit Party: Trail Chase (a live big-screen maze: steering through the cache, scored by staff on the big screen), Rockslide junk rows, Avalanche Escape; the maze has every marker reachable', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7'], ['8004444', 'Di E.', 'Black', '8']];
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8004444' };
  w.setSettingValue_('SUMMIT_PARTY', 'ON'); w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0'); w.setSettingValue_('SUMMIT_PARTY_LIVE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'chase');
  const tok = login(w, 'oldpw');
  const skipTo = c => { let s; for (let i = 0; i < 4; i++) s = JSON.parse(w.clashSummitSkip(tok, c)).game; return s; };
  let code = JSON.parse(w.clashSummitStart(tok, 6, 'trail')).game.code;
  let s = skipTo(code);
  assert.deepStrictEqual([s.mg.game, s.mg.mode, s.mg.secs], ['chase', 'chase', 60]);
  const hiker = s.mg.hiker, ghosts = Object.keys(s.mg.ghosts);
  assert.strictEqual(hiker, s.order[0], 'the first squad is the first hiker');
  assert.deepStrictEqual(ghosts.map(q => s.mg.ghosts[q]).sort(), ['litter', 'shady', 'troll']);
  assert.ok(s.mg.startAt - Date.now() > 10000, 'time to read the roles');
  w.clashSummitSteer(ids[ghosts[0]], code, 'l');
  w.clashSummitSteer(ids[hiker], code, 'U');
  const st = JSON.parse(w.clashSummitSteers(code));
  assert.deepStrictEqual([st[ghosts[0]].dir, st[hiker].dir], ['L', 'U']);
  assert.throws(() => w.clashSummitSteer(ids[hiker], code, 'up-left'), /direction/);
  assert.throws(() => w.clashSummitScore(ids[hiker], code, 99), /big screen/);
  assert.throws(() => w.clashSummitChaseEnd('nope', code, { caught: true, by: ghosts[0] }), /sign in/);
  const before = JSON.parse(w.clashSummitState(code, 0)).game.squads;
  s = JSON.parse(w.clashSummitChaseEnd(tok, code, { caught: true, by: ghosts[1], markers: 23 })).game;
  assert.strictEqual(s.squads[ghosts[1]].coins - before[ghosts[1]].coins, 10, 'the catching ghost +10');
  assert.strictEqual(s.squads[ghosts[0]].coins - before[ghosts[0]].coins, 5, 'the other ghosts +5');
  assert.strictEqual(s.squads[hiker].coins - before[hiker].coins, 2, 'the hiker keeps a marker bonus');
  s = skipTo(code);
  assert.strictEqual(s.mg.hiker, s.order[1], 'the next chase has the next hiker');
  const b2 = s.squads;
  s = JSON.parse(w.clashSummitChaseEnd(tok, code, { caught: false, markers: 999, cleared: true })).game;
  assert.strictEqual(s.squads[s.order[1]].coins - b2[s.order[1]].coins, 15 + 40, 'cleared the maze: +15 and the bonus (markers capped at 400)');
  w.setSettingValue_('SUMMIT_PARTY_CHASE', 'OFF');
  assert.ok(w.spMinigameKeys_().indexOf('chase') < 0, 'SUMMIT_PARTY_CHASE = OFF');
  assert.ok(w.spSoloKeys_().indexOf('chase') < 0 && w.spSoloKeys_().indexOf('sketch') < 0, 'never a duel or Showdown game');
  w.clashSummitEnd(tok, code, false);
  // Rockslide: each squad's running total of junk rows.
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'rockslide'); w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF');
  code = JSON.parse(w.clashSummitStart(tok, 4, 'trail')).game.code;
  s = skipTo(code);
  assert.deepStrictEqual([s.mg.game, s.mg.secs], ['rockslide', 90]);
  w.clashSummitJunk(ids.GOLD, code, 3);
  w.clashSummitJunk(ids.GOLD, code, 1);
  assert.deepStrictEqual(JSON.parse(w.clashSummitJunk(ids.GREY, code, 9999)).junk, { GOLD: 3, GREY: 500 }, 'totals only go up, capped');
  w.clashSummitEnd(tok, code, false);
  // The maze: 17 wide, walls all around, every marker reachable from the hiker's start, three ghost starts.
  const html = fs.readFileSync(path.join(dir, 'SummitParty.html'), 'utf8');
  const maze = eval(html.match(/var MAZE = (\[[\s\S]*?\]);/)[1]);
  assert.ok(maze.every(r => r.length === 17) && /^#+$/.test(maze[0]) && /^#+$/.test(maze[maze.length - 1]) && maze.every(r => r[0] === '#' && r[16] === '#'));
  assert.strictEqual(maze.join('').split('G').length - 1, 3);
  let start; maze.forEach((r, y) => { const x = r.indexOf('H'); if (x >= 0) start = [x, y]; });
  const seen = new Set([start.join()]), q = [start];
  while (q.length) { const [x, y] = q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (maze[ny][nx] !== '#' && !seen.has(nx + ',' + ny)) { seen.add(nx + ',' + ny); q.push([nx, ny]); } }); }
  maze.forEach((r, y) => r.split('').forEach((ch, x) => { if (ch !== '#') assert.ok(seen.has(x + ',' + y), 'cell ' + x + ',' + y + ' is reachable'); }));
});

test('Preview as a student: tickets, read-only real students, the minigame tryout list, and a demo game where the computer plays (no points, works with Summit Party OFF)', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8']];
  const tok = login(w, 'oldpw');
  assert.throws(() => w.clashPreviewTicket('nope', 'sample-GOLD'), /sign in/i);
  assert.throws(() => w.clashPreviewTicket(tok, '8009999'), /not on the Student Board/);
  const smp = JSON.parse(w.clashPreviewTicket(tok, 'sample-PURPLE'));
  assert.deepStrictEqual([smp.squad, smp.real], ['PURPLE', false]);
  assert.ok(smp.ticket && smp.ticket !== tok && smp.ticket.indexOf('8001') < 0, 'a random ticket, not the session or an 800#');
  assert.strictEqual(JSON.parse(w.clashPreviewOpen(smp.ticket)).id.split('~')[0], 'sample-PURPLE');
  // Switches: this preview only. The Sheet says SUMMIT_PARTY OFF; the preview turns it ON.
  w.setSettingValue_('SUMMIT_PARTY', 'OFF');
  const sw = JSON.parse(w.clashPreviewSwitches(smp.ticket));
  assert.ok(sw.list.some(x => x.key === 'SUMMIT_PARTY' && x.sheet === 'OFF') && !sw.list.some(x => x.key === 'PASSWORD_SIGN_IN'), 'every ON/OFF row but sign-in and alerts');
  assert.strictEqual(JSON.parse(w.clashPreviewSetSwitches(smp.ticket, { SUMMIT_PARTY: 'ON', HOPE: 'ON', NOT_A_ROW: 'ON' })).changed, 1, 'only rows that differ from the Sheet are kept');
  const pid = JSON.parse(w.clashPreviewOpen(smp.ticket));
  w.PV_OVERRIDES_ = null;
  const seen = (function clashMe() { w.meId_(pid.id, pid.token); return w.getSetting_('SUMMIT_PARTY'); })();
  assert.strictEqual(seen, 'ON', 'the preview sees its own switch');
  w.PV_OVERRIDES_ = null;
  assert.strictEqual(w.getSetting_('SUMMIT_PARTY'), 'OFF', 'everyone else sees the Sheet');
  w.clashPreviewSetSwitches(smp.ticket, {});
  assert.throws(() => w.clashPreviewOpen('deadbeef'), /run out/);
  // A real student: read-only. Their page opens; anything that saves is refused.
  const real = JSON.parse(w.clashPreviewTicket(tok, '8001111'));
  const o = JSON.parse(w.clashPreviewOpen(real.ticket));
  assert.deepStrictEqual([o.id.split('~')[0], o.squad, o.real], ['view-8001111', 'GOLD', true]);
  assert.strictEqual(w.meId_.length, 2);
  const readCall = function clashMe() { return w.meId_(o.id, o.token); };
  assert.strictEqual(readCall(), '8001111', 'clashMe can read');
  const saveCall = function clashMeSaveLook() { return w.meId_(o.id, o.token); };
  assert.throws(saveCall, /Read-only preview/, 'a save is refused');
  // HQ preview for the squad
  const hq = JSON.parse(w.clashPreviewHq(real.ticket));
  assert.strictEqual(JSON.parse(w.CacheService.getScriptCache().get('hq-' + hq.token)).squad, 'GOLD');
  // Tryout list: every minigame but the big-screen and AI ones
  const tv = JSON.parse(w.clashPreviewSummit(smp.ticket));
  assert.ok(tv.tryout.indexOf('chase') < 0 && tv.tryout.indexOf('sketch') < 0 && tv.tryout.indexOf('rockslide') >= 0 && tv.squad === 'PURPLE');
  // Demo game, with SUMMIT_PARTY OFF
  w.setSettingValue_('SUMMIT_PARTY', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'tap'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF');
  const props = w.PropertiesService.getScriptProperties(), cache = w.CacheService.getScriptCache();
  let s = JSON.parse(w.clashSummitDemo(smp.ticket, 2, 'trail')).game;
  const code = s.code;
  assert.deepStrictEqual([s.demo.mine, s.rounds, s.id.slice(0, 5)], ['PURPLE', 2, 'DEMO-']);
  assert.ok(!w.book.getSheetByName('Summit Games') || w.book.getSheetByName('Summit Games').rows.length <= 1, 'not on the Summit Games tab');
  assert.ok(!JSON.parse(w.clashSummitState('', 0)).game, 'a demo game is never "the one game being played"');
  assert.throws(() => w.clashSummitJoin('8001111', code), /closed/, 'real students cannot join while Summit Party is OFF');
  assert.throws(() => w.clashSummitJoin('sample-GOLD', code), /preview demo/, 'only the previewed squad');
  assert.strictEqual(JSON.parse(w.clashSummitJoin('sample-PURPLE', code)).squad, 'PURPLE');
  const age = (f) => { const g = JSON.parse(props.getProperty('sp-game-' + code)); f(g); props.setProperty('sp-game-' + code, JSON.stringify(g)); cache.remove('sp-game-' + code); };
  // Play until the minigame: the computer rolls its own turns after 2.5 s; PURPLE rolls for itself.
  for (let i = 0; i < 12 && s.phase === 'turn'; i++) {
    const up = s.pending ? s.pending.squad : s.order[s.turn];
    if (up === 'PURPLE' && !s.pending) s = JSON.parse(w.clashSummitRoll('sample-PURPLE', code)).game;
    else { age(g => { g.turnAt = Date.now() - 3000; }); s = JSON.parse(w.clashSummitState(code, 0)).game; }
  }
  assert.strictEqual(s.phase, 'minigame', 'a full round went by');
  assert.ok(['GOLD', 'GREY', 'BLACK'].every(q => s.mg.ready[q]), 'the computer squads are ready');
  age(g => { g.mg.startAt = Date.now() - 20000; g.mg.endAt = Date.now() - 100; });
  s = JSON.parse(w.clashSummitState(code, 0)).game;
  assert.ok(['GOLD', 'GREY', 'BLACK'].every(q => s.mg.scores[q] > 0) || s.phase === 'turn', 'computer scores came in');
  w.clashSummitEnd(tok, code, true);
  s = JSON.parse(w.clashSummitState(code, 0)).game;
  assert.strictEqual(s.status, 'ended');
  assert.ok(!w.book.getSheetByName('Summit Party Points') || w.book.getSheetByName('Summit Party Points').rows.length <= 1, 'a demo game never earns points');
  w.setSettingValue_('STUDENT_PREVIEW', 'OFF');
  assert.throws(() => w.clashPreviewTicket(tok, 'sample-GOLD'), /STUDENT_PREVIEW/);
});

test('Summit Party on one screen: the board\'s play panel rolls and plays for each squad in turn; no Chromebooks, no Trail Sketch, the minigame ends when every squad has played', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7']];
  w.setSettingValue_('SUMMIT_PARTY', 'ON'); w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0'); w.setSettingValue_('SUMMIT_PARTY_LIVE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'sketch, tap');
  const tok = login(w, 'oldpw');
  let s = JSON.parse(w.clashSummitStart(tok, 3, 'trail', true)).game;
  const code = s.code;
  assert.strictEqual(s.screen, true);
  assert.throws(() => w.clashSummitHostTicket('nope', code), /sign in/i);
  const t = JSON.parse(w.clashSummitHostTicket(tok, code)).ticket;
  assert.strictEqual(JSON.parse(w.clashSummitHostOpen(t)).code, code);
  assert.throws(() => w.clashSummitRoll('host~bad~GOLD', code), /ran out/);
  const as = q => 'host~' + t + '~' + q;
  for (let i = 0; i < 12 && s.phase === 'turn'; i++) {
    const up = s.pending ? s.pending.squad : s.order[s.turn];
    if (s.pending && s.pending.kind === 'shop') s = JSON.parse(w.clashSummitChoose(as(up), code, 'skip')).game;
    else if (s.pending) s = JSON.parse(w.clashSummitChoose(as(up), code, s.pending.options[0].id)).game;
    else s = JSON.parse(w.clashSummitRoll(as(up), code)).game;
  }
  assert.strictEqual(s.phase, 'minigame');
  assert.strictEqual(s.mg.game, 'tap', 'no Trail Sketch on one screen');
  assert.ok(s.mg.endAt - s.mg.startAt > 4 * 20000, 'time for every squad to take a turn');
  s.order.forEach((q, i) => { s = JSON.parse(w.clashSummitScore(as(q), code, 10 + i)).game; });
  assert.strictEqual(s.phase, 'turn', 'resolved as soon as the last squad played');
  // A Chromebook game refuses a host ticket.
  const cb = JSON.parse(w.clashSummitStart(tok, 3, 'trail', false)).game.code;
  assert.throws(() => w.clashSummitHostTicket(tok, cb), /Chromebooks/);
  assert.throws(() => w.clashSummitRoll(as('GOLD'), cb), /another game/);
});

test('Summit Party one screen: the play panel opens on the site address (not getUrl), Reset on the big screen stops a game with no points, and the menu Reset clears every stuck game', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7']];
  w.setSettingValue_('SUMMIT_PARTY', 'ON');
  const tok = login(w, 'oldpw');
  const a = JSON.parse(w.clashSummitStart(tok, 3, 'trail', true)).game.code;
  assert.strictEqual(JSON.parse(w.clashSummitHostTicket(tok, a)).url, 'https://clashofclasses.org/', 'the panel uses SITE_URL');
  w.setSettingValue_('SITE_URL', 'https://example.org/');
  assert.strictEqual(JSON.parse(w.clashSummitHostTicket(tok, a)).url, 'https://example.org/');
  assert.throws(() => w.clashSummitReset('nope', a), /sign in/i);
  assert.strictEqual(JSON.parse(w.clashSummitReset(tok, a)).stopped, true);
  assert.strictEqual(JSON.parse(w.clashSummitState(a, 0)).game.status, 'stopped');
  assert.ok(!w.book.getSheetByName('Summit Party Points') || w.book.getSheetByName('Summit Party Points').rows.length <= 1, 'a reset game earns no points');
  assert.strictEqual(JSON.parse(w.clashSummitReset(tok, a)).ok, true, 'reset twice is fine');
  // Two stuck games: the menu Reset stops both; the board then has no game and can start fresh.
  const b = JSON.parse(w.clashSummitStart(tok, 3, 'trail', true)).game.code, c = JSON.parse(w.clashSummitStart(tok, 3, 'trail', false)).game.code;
  assert.strictEqual(w.spResetAll_(), 2);
  [b, c].forEach(k => assert.strictEqual(JSON.parse(w.clashSummitState(k, 0)).game.status, 'stopped'));
  assert.strictEqual(JSON.parse(w.clashSummitState('', 0)).game, null);
  w.resetSummitParty();
  assert.ok(JSON.parse(w.clashSummitStart(tok, 3, 'trail', true)).game.code);
});

test('Summit Party big screen rolls, Chromebooks play: turns only from the board panel, minigames only on the Chromebooks; live race scores through the cache; the minigame scoreboard; season stats from the Summit Minigames tab; each has a switch', () => {
  const w = world();
  w.ensureSettings_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'],
    ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7'], ['8004444', 'Di E.', 'Black', '8']];
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8004444' };
  const props = () => w.PropertiesService.getScriptProperties();
  const poke = (c, fn) => { const g = JSON.parse(props().getProperty('sp-game-' + c)); fn(g); props().setProperty('sp-game-' + c, JSON.stringify(g)); w.CacheService.getScriptCache().remove('sp-game-' + c); };
  w.setSettingValue_('SUMMIT_PARTY', 'ON'); w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0'); w.setSettingValue_('SUMMIT_PARTY_LIVE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_PRACTICE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'tap'); w.setSettingValue_('SUMMIT_PARTY_ITEMS', 'OFF');
  const tok = login(w, 'oldpw');
  const v0 = JSON.parse(w.clashSummitStart(tok, 2, 'trail', 'hybrid'));
  assert.ok(v0.opts.hybrid && v0.opts.liveScores && v0.opts.mgBoard && v0.opts.season, 'all four switches ON by default');
  let s = v0.game; const code = s.code;
  assert.strictEqual(s.hybrid, true); assert.ok(!s.screen, 'not one screen');
  Object.keys(ids).forEach(q => w.clashSummitJoin(ids[q], code));
  assert.throws(() => w.clashSummitRoll(ids[s.order[0]], code), /big screen/, 'a Chromebook cannot roll');
  const t = JSON.parse(w.clashSummitHostTicket(tok, code)).ticket, as = q => 'host~' + t + '~' + q;
  for (let i = 0; i < 12 && s.phase === 'turn'; i++) {
    const up = s.pending ? s.pending.squad : s.order[s.turn];
    if (s.pending) assert.throws(() => w.clashSummitChoose(ids[up], code, s.pending.options[0].id), /big screen/);
    s = JSON.parse(s.pending ? w.clashSummitChoose(as(up), code, s.pending.kind === 'shop' ? 'skip' : s.pending.options[0].id) : w.clashSummitRoll(as(up), code)).game;
  }
  assert.strictEqual(s.phase, 'minigame');
  assert.ok(!s.mg.screen && s.mg.endAt - s.mg.startAt <= 30000, 'a timed Chromebook minigame, not the one-screen one');
  assert.throws(() => w.clashSummitScore(as('GOLD'), code, 5), /Chromebooks/, 'the board panel cannot play the minigame');
  assert.throws(() => w.clashSummitReady(as('GOLD'), code), /Chromebooks/);
  // Live race: before the start nothing counts; during it the cache holds each squad's running score (capped).
  assert.strictEqual(JSON.parse(w.clashSummitLive(ids.GOLD, code, 3)).ok, false, 'not started yet');
  poke(code, g => { g.mg.startAt = Date.now() - 21000; g.mg.endAt = Date.now() - 100; });
  assert.strictEqual(JSON.parse(w.clashSummitLive(ids.GOLD, code, 7)).ok, true);
  w.clashSummitLive(ids.GREY, code, 99999);
  assert.strictEqual(JSON.parse(w.clashSummitLive(as('GOLD'), code, 50)).ok, false, 'the board panel sends no race scores');
  let race = JSON.parse(w.clashSummitLiveScores(code));
  assert.strictEqual(race.scores.GOLD, 7);
  assert.strictEqual(race.scores.GREY, w.SP_MINIGAMES_ ? w.SP_MINIGAMES_.tap.max : vm.runInContext('SP_MINIGAMES_', w).tap.max, 'capped at the game max');
  assert.ok(!('PURPLE' in race.scores));
  // Real scores in: the sent score wins over the race score; the minigame resolves.
  const sc = { GOLD: 40, GREY: 30, PURPLE: 20, BLACK: 10 };
  Object.keys(sc).forEach(q => { s = JSON.parse(w.clashSummitScore(ids[q], code, sc[q])).game; });
  assert.strictEqual(s.phase, 'turn');
  assert.ok(!JSON.stringify(s).includes('sp-mg'), 'the log is not in the game');
  // The minigame scoreboard.
  let mb = JSON.parse(w.clashSummitMinigames(code));
  assert.strictEqual(mb.list.length, 1);
  assert.deepStrictEqual(J(mb.list[0].w), ['GOLD']);
  assert.strictEqual(mb.list[0].sc.BLACK, 10); assert.strictEqual(mb.list[0].pl.GOLD, 1); assert.strictEqual(mb.list[0].pl.BLACK, 4);
  assert.strictEqual(mb.totals.GOLD.wins, 1); assert.strictEqual(mb.totals.GOLD.coins, 10); assert.strictEqual(mb.totals.BLACK.avgPlace, 4);
  // End and score: the Summit Minigames tab gets one row per squad; season stats read it.
  w.clashSummitEnd(tok, code, true);
  const tab = w.book.getSheetByName('Summit Minigames');
  assert.ok(tab, 'tab made');
  assert.strictEqual(tab.rows.length, 1 + 4);
  assert.deepStrictEqual(tab.rows[0], ['Game', 'Date', 'Round', 'Minigame', 'Mode', 'Squad', 'Score', 'Place', 'Coins', 'Won', 'Key']);
  let season = JSON.parse(w.clashSummitSeason());
  assert.strictEqual(season.games, 1);
  assert.strictEqual(season.squads[0].squad, 'GOLD'); assert.strictEqual(season.squads[0].wins, 1);
  assert.strictEqual(season.minigames[0].plays, 1); assert.strictEqual(season.minigames[0].best.GOLD, 40);
  // Switches, checked on the server.
  w.setSettingValue_('SUMMIT_PARTY_MG_BOARD', 'OFF'); assert.strictEqual(JSON.parse(w.clashSummitMinigames(code)).on, false);
  w.setSettingValue_('SUMMIT_PARTY_SEASON', 'OFF'); assert.strictEqual(JSON.parse(w.clashSummitSeason()).on, false);
  w.setSettingValue_('SUMMIT_PARTY_LIVE_SCORES', 'OFF'); assert.strictEqual(JSON.parse(w.clashSummitLiveScores(code)).on, false); assert.strictEqual(JSON.parse(w.clashSummitLive(ids.GOLD, code, 1)).off, true);
  w.setSettingValue_('SUMMIT_PARTY_HYBRID', 'OFF');
  const plain = JSON.parse(w.clashSummitStart(tok, 2, 'trail', 'hybrid')).game;
  assert.ok(!plain.hybrid && !plain.screen, 'HYBRID OFF: a plain Chromebook game');
  assert.throws(() => w.clashSummitHostTicket(tok, plain.code), /Chromebooks/);
  // Season OFF: a finished game writes nothing new.
  const before = tab.rows.length;
  w.clashSummitEnd(tok, plain.code, true);
  assert.strictEqual(tab.rows.length, before);
});

test('Summit Party Pebbles: each minigame pays by coins won (20/15/10/6, ties share), the end adds 40/30/20/15, paid to every player of the squad when the game is scored; added teammates and one-screen players count; 800#s never reach the page; a stopped game pays none', () => {
  const w = world();
  w.ensureSettings_(); w.ensureArcadeTab_();
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8001112', 'Al M.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8'], ['8003333', 'Cy D.', 'Purple', '7']];
  w.setSettingValue_('SUMMIT_PARTY', 'ON'); w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0'); w.setSettingValue_('SUMMIT_PARTY_LIVE', 'OFF');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_MINIGAMES', 'tap'); w.setSettingValue_('SUMMIT_PARTY_PRACTICE', 'OFF');
  assert.strictEqual(w.getSetting_('SUMMIT_PARTY_POINTS'), '30,20,15,10');
  w.setSettingValue_('SUMMIT_PARTY_POINTS', '25,15,10,5'); w.ensureSummitPartyTabs_();
  assert.strictEqual(w.getSetting_('SUMMIT_PARTY_POINTS'), '30,20,15,10', 'a Sheet on the old default moves up');
  const tok = login(w, 'oldpw');
  let s = JSON.parse(w.clashSummitStart(tok, 1, 'trail')).game;
  const code = s.code;
  w.clashSummitJoin('8001111', code);
  assert.throws(() => w.clashSummitAddPlayer('8001111', code, '8002222'), /not on the Gold Squad/);
  assert.strictEqual(JSON.parse(w.clashSummitAddPlayer('8001111', code, '8001112')).players, 2, 'a teammate added on the Chromebook');
  w.clashSummitJoin('8002222', code);
  s = JSON.parse(w.clashSummitState(code, 0)).game;
  assert.deepStrictEqual([s.playerCount.GOLD, s.playerCount.GREY, s.players], [2, 1, undefined], 'counts only, no 800#s on the page');
  const ids = { GOLD: '8001111', GREY: '8002222', PURPLE: '8003333', BLACK: '8001111' };
  for (let i = 0; i < 12 && s.phase === 'turn'; i++) { const up = s.pending ? s.pending.squad : s.order[s.turn]; w.clashSummitSkip(tok, code); s = JSON.parse(w.clashSummitState(code, 0)).game; }
  assert.strictEqual(s.phase, 'minigame');
  const props = w.PropertiesService.getScriptProperties(), cache = w.CacheService.getScriptCache();
  const g = JSON.parse(props.getProperty('sp-game-' + code)); g.mg.startAt = Date.now() - 1000; props.setProperty('sp-game-' + code, JSON.stringify(g)); cache.remove('sp-game-' + code);
  w.clashSummitScore('8001111', code, 50); w.clashSummitScore('8002222', code, 30); w.clashSummitScore('8003333', code, 30);
  const g2 = JSON.parse(props.getProperty('sp-game-' + code)); g2.mg.endAt = Date.now() - 9000; props.setProperty('sp-game-' + code, JSON.stringify(g2)); cache.remove('sp-game-' + code);
  s = JSON.parse(w.clashSummitState(code, 0)).game;
  assert.deepStrictEqual([s.pebbles.GOLD, s.pebbles.GREY, s.pebbles.PURPLE, s.pebbles.BLACK], [20, 15, 15, 6], 'Gold won; Grey and Purple tied for 2nd; Black played nothing');
  if (s.status === 'playing') s = JSON.parse(w.clashSummitEnd(tok, code, true)).game; // a 1-round game ends by itself
  const rows = J(w.sheetRows_('Pebble Bonuses')).map(r => [r['800#'], r['Squad'], r['Pebbles']]);
  const gold = 20 + [40, 30, 20, 15][s.places.indexOf('GOLD')];
  assert.deepStrictEqual(rows.filter(r => r[1] === 'GOLD'), [['8001111', 'GOLD', gold], ['8001112', 'GOLD', gold]], 'each Gold player gets the squad\'s Pebbles');
  assert.strictEqual(rows.length, 3, 'Purple and Black had no players: nobody to pay');
  assert.strictEqual(J(w.pebblePouch_('8001112')).balance, gold, 'they land in the Arcade pouch');
  // One screen: players typed at the start; a wrong squad is skipped. A stopped game pays nothing.
  const one = JSON.parse(w.clashSummitStart(tok, 1, 'trail', true, { PURPLE: '8003333, 8001111' })).game;
  assert.strictEqual(one.playerCount.PURPLE, 1);
  assert.ok(one.log.some(l => /1 800 number was skipped/.test(l)));
  w.clashSummitEnd(tok, one.code, false);
  assert.strictEqual(J(w.sheetRows_('Pebble Bonuses')).length, 3, 'stopped: no Pebbles');
});

test('Pebble Shop, teacher Pebbles, weekly cash-in limit, Pebble watch: buy a shop perk with Pebbles (only once, only with enough), a teacher gives 5 to another squad (once a day per student), the cap holds extra Pebbles in the pouch', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensureEvolveTabs_(); w.ensureMeTabs_();
  addStudentTabs(w); // Ann 8001234 Gold, Bo 8005678 Grey
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.ensureShopPerks_();
  const perks = J(w.sheetRows_('Perks'));
  assert.ok(perks.some(p => p.Perk === 'Cairn Builder' && p['Unlock When'] === 'shop: 250'), 'shop items on the Perks tab');
  assert.ok(perks.filter(p => /^shop:/.test(p['Unlock When'])).every(p => Number(p['Unlock When'].slice(5)) > 100), 'every shop item costs more than a squad point (100)');
  assert.ok(perks.some(p => p.Perk === 'Squad First' && p['Unlock When'] === 'cashed: 1'), 'free Squad perks');
  const n = perks.length; w.ensureShopPerks_(); assert.strictEqual(J(w.sheetRows_('Perks')).length, n, 'added once');
  const give = (id, sq, k) => w.appendByHeader_('Pebble Bonuses', { 'When': w.todayYmd_() + ' 09:00', '800#': id, 'Squad': sq, 'Pebbles': k, 'From': 'Summit Party TEST' });
  give('8001234', 'GOLD', 210);
  assert.throws(() => w.clashMeBuyPerk('Cairn Builder', '8001234', 'T'), /costs 250 Pebbles\. You have 210/);
  assert.throws(() => w.clashMeBuyPerk('Trailhead Rookie', '8001234', 'T'), /not in the Pebble Shop/);
  assert.strictEqual(JSON.parse(w.clashMeBuyPerk('Gold Glow', '8001234', 'T')).balance, 10);
  assert.throws(() => w.clashMeBuyPerk('Gold Glow', '8001234', 'T'), /already have/);
  assert.strictEqual(J(w.pebblePouch_('8001234')).balance, 10, 'spent Pebbles leave the pouch');
  const pk = J(w.perksFor_({ owned: w.pebbleOwned_('8001234') }, {})).list;
  assert.deepStrictEqual([pk.find(p => p.perk === 'Gold Glow').open, pk.find(p => p.perk === 'Aurora Sky').open, pk.find(p => p.perk === 'Aurora Sky').shop], [true, false, 450]);
  assert.strictEqual(pk.find(p => p.perk === 'Squad First').open, false, 'Squad perks need a cash-in');
  assert.throws(() => w.clashMeBuyPerk('Aurora Sky', 'sample-GOLD', 'T'), /sample student/);
  w.setSettingValue_('PEBBLE_SHOP', 'OFF');
  assert.ok(!J(w.perksFor_({}, {})).list.some(p => p.shop), 'PEBBLE_SHOP OFF hides the shop');
  w.setSettingValue_('PEBBLE_SHOP', 'ON');
  // Teacher Pebbles: Ms. Preview teaches Grey (password preview).
  w.book.getSheetByName('Dough Teachers').rows.push([true, 'Ms. Grey', 'GREY', 'room9', '']);
  w.ensureRosterTab_(); w.book.getSheetByName('Students').rows.push(['8001234', 'Ann', 'Lee', '7', '', 'GOLD', 'M'], ['8005678', 'Bo', 'Kim', '8', '', 'GREY', 'O']);
  const tok = JSON.parse(w.clashDoughSignIn('Ms. Grey', 'room9')).token;
  assert.strictEqual(JSON.parse(w.clashDoughStart()).pebbles.amount, 5);
  assert.throws(() => w.clashDoughPebbles(tok, '8005678', ''), /other squads/);
  const r = JSON.parse(w.clashDoughPebbles(tok, '8001234', 'Great question'));
  assert.deepStrictEqual([r.pebbles, r.left], [5, 9]);
  assert.throws(() => w.clashDoughPebbles(tok, '8001234', ''), /already gave/);
  assert.strictEqual(J(w.pebblePouch_('8001234')).balance, 15);
  // Weekly cash-in limit: 1 point a week.
  give('8001234', 'GOLD', 300);
  w.setSettingValue_('ARCADE_CASHIN_WEEKLY_MAX', '1');
  let a = JSON.parse(w.clashArcadeCashIn('8001234', 'T'));
  assert.deepStrictEqual([a.result.cashed, a.pebbles.balance], [1, 215], 'only 1 this week; the rest waits');
  assert.throws(() => w.clashArcadeCashIn('8001234', 'T'), /most you can cash in this week \(1 point\)/);
  const pw = JSON.parse(w.clashPebbleWatch('T'));
  assert.strictEqual(pw.cash.GOLD, 1);
  assert.ok(pw.top[0].pebbles >= 515 && pw.gifts[0].teacher.indexOf('Ms. Grey') === 0 && pw.cap === '1');
  // Squad or self: 100 cashed in for Gold, 200 spent on Gold Glow.
  assert.deepStrictEqual([pw.choice.toSquad.GOLD, pw.choice.toSelf.GOLD, pw.choice.students[0].toSquad, pw.choice.students[0].toSelf], [100, 200, 100, 200]);
  assert.strictEqual(J(w.perksFor_({ owned: [], cashed: w.pebbleCashed_('8001234') }, {})).list.find(p => p.perk === 'Squad First').open, true, 'cashing in unlocked Squad First');
});

test('Camp tie-ins: a comeback goal shows only on that student\'s My Climb and a met one unlocks Comeback Climber; Student Creatures for the kiosk; Camp Pebbles on their own Pebble watch line', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensureEvolveTabs_(); w.ensureMeTabs_();
  addStudentTabs(w); // Ann 8001234 Gold, Bo 8005678 Grey
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  w.ensureShopPerks_();
  assert.ok(J(w.sheetRows_('Perks')).some(p => p.Perk === 'Comeback Climber' && p['Unlock When'] === 'comeback: 1'));
  assert.strictEqual(w.comebackFor_('8001234'), null, 'no tab yet');
  const cg = w.book.insertSheet('Comeback Goals');
  cg.rows.push(['800#', 'Goal', 'Set', 'Check By', 'Status', 'Done', 'Key'], ['8001234', 'Ask for a break card first', '2026-11-20', '2026-11-27', 'Open', '', 'DOC1']);
  let me = JSON.parse(w.clashMe('8001234', 'T'));
  assert.strictEqual(me.comeback.open[0].goal, 'Ask for a break card first');
  assert.strictEqual(JSON.parse(w.clashMe('8005678', 'T')).comeback, null, 'nobody else sees it');
  assert.strictEqual(me.creature.perks.list.find(p => p.perk === 'Comeback Climber').open, false);
  cg.rows[1][4] = 'Done';
  me = JSON.parse(w.clashMe('8001234', 'T'));
  assert.deepStrictEqual([me.comeback.open.length, me.comeback.done], [0, 1]);
  assert.strictEqual(me.creature.perks.list.find(p => p.perk === 'Comeback Climber').open, true);
  w.setSettingValue_('COMEBACK_GOALS', 'OFF');
  assert.strictEqual(JSON.parse(w.clashMe('8001234', 'T')).comeback, null);
  // Camp milestone Pebbles: in the pouch, on the Camp line of Pebble watch (not Summit Party)
  w.appendByHeader_('Pebble Bonuses', { 'When': w.todayYmd_() + ' 09:00', '800#': '8001234', 'Squad': 'GOLD', 'Pebbles': 25, 'From': 'Camp milestone' });
  w.appendByHeader_('Pebble Bonuses', { 'When': w.todayYmd_() + ' 09:00', '800#': '8001234', 'Squad': 'GOLD', 'Pebbles': 10, 'From': 'Summit Party ABC' });
  const pw = JSON.parse(w.clashPebbleWatch('T'));
  assert.deepStrictEqual([pw.camp.GOLD, pw.summit.GOLD], [25, 10]);
  // Student Creatures: once a day, one row per student, with their Pebbles
  assert.ok(w.maybeStudentCreatures_() >= 2);
  const sc = w.book.getSheetByName('Student Creatures').rows;
  const ann = sc.find(r => String(r[0]) === '8001234');
  assert.ok(ann && ann[1] === 'GOLD' && /creatures\/gold-\d/.test(ann[3]) && ann[4] === 35);
  assert.strictEqual(w.maybeStudentCreatures_(), 0, 'once a day');
  w.setSettingValue_('STUDENT_CREATURES', 'OFF');
  assert.strictEqual(w.maybeStudentCreatures_(true), 0);
});

test('Map data check, Monday map news, Summit Cup (and its Hall of Fame row), the game limit', () => {
  const w = world({ weeklyMap: true });
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureShoutoutTabs_();
  w.applyMonthlyRules_(true);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const dc = JSON.parse(w.clashMapDataCheck('T'));
  const att = dc.zones.find(z => z.rule === 'Attendance');
  assert.ok(att.ok && /metrics tab/.test(att.reads), 'attendance reads the metrics tab: ' + att.reads);
  assert.ok(/Cairns/.test(dc.zones.find(z => z.rule === 'Shout-out Storm').reads));
  assert.ok(/Events tab/.test(dc.zones.find(z => z.rule === 'Staff Challenge').reads));
  // Map news: the morning of the Monday turn.
  const mon = w.mondayOf_(w.todayYmd_());
  w.todayYmd_ = () => mon;
  w.weeklyMapTurn_(true);
  const line = w.mapNewsLine_();
  assert.ok(/^The map turned this morning: /.test(line), line);
  assert.ok(w.announcementScript_().indexOf('The map turned this morning') > -1);
  w.setSettingValue_('MAP_NEWS', 'OFF');
  assert.strictEqual(w.mapNewsLine_(), '');
  // Summit Cup from finished games this month: 4/3/2/1 by place.
  w.ensureSummitPartyTabs_();
  const ym = mon.slice(0, 7), sg = w.book.getSheetByName('Summit Games');
  sg.rows.push(['SP-1', 'Finished', mon, mon, 3, 'x', '1. Gold (2 flags) · 2. Grey · 3. Black · 4. Purple'], ['SP-2', 'Finished', mon, mon, 3, 'x', '1. Grey · 2. Gold · 3. Purple · 4. Black'], ['SP-3', 'Stopped', mon, mon, 3, 'x', '1. Black · 2. Gold']);
  const cup = J(w.summitCup_(ym));
  assert.deepStrictEqual([cup.games, cup.standings.map(s => s.squad + s.cup).join(' ')], [2, 'GOLD7 GREY7 BLACK3 PURPLE3'], 'Gold ahead of Grey on the tie (same cup, same wins: order kept)');
  // Last month's winner goes on the Hall of Fame once, and it doesn't block the year-end Hall.
  const last = w.monthBounds_(-1)[0];
  sg.rows.push(['SP-4', 'Finished', last, last, 3, 'x', '1. Purple · 2. Gold · 3. Grey · 4. Black']);
  w.ensureLegacyTabs_();
  w.maybeSummitCupHall_(); w.maybeSummitCupHall_();
  const hall = J(w.sheetRows_('Hall of Fame'));
  assert.strictEqual(hall.filter(h => /^Summit Cup/.test(h.Award)).length, 1);
  assert.strictEqual(hall[0].Squad, 'PURPLE');
  assert.ok(JSON.parse(w.clashSummitCup()).last.squad === 'PURPLE');
  // The game limit.
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade']];
  w.setSettingValue_('SUMMIT_PARTY', 'ON'); w.setSettingValue_('SUMMIT_PARTY_MAX_GAMES', '2');
  const tok = login(w, 'oldpw');
  w.clashSummitStart(tok, 3, 'trail'); w.clashSummitStart(tok, 3, 'trail');
  assert.throws(() => w.clashSummitStart(tok, 3, 'trail'), /already 2 games going/);
  assert.strictEqual(JSON.parse(w.clashSummitAdmin('T')).max, 2);
});

test('Summit Party: several games at once by code; any Staff Access role can run one; a squad that does not roll gets an auto-roll after SUMMIT_PARTY_AUTO_ROLL seconds', () => {
  const w = world();
  w.ensureSettings_();
  w.setSettingValue_('SUMMIT_PARTY', 'ON');
  w.book.insertSheet('Student Board').rows = [['800#', 'Name', 'Squad', 'Grade'], ['8001111', 'Ann L.', 'Gold', '7'], ['8002222', 'Bo K.', 'Grey', '8']];
  // A Teacher (not in EDIT_ROLES, so no Clash Admin) can still run Summit Party.
  w.book.insertSheet('Staff Access').rows = [['Email', 'Name', 'Role', 'Active', 'Added', 'Last Sign-in'], ['teach@easdpa.org', 'Ms. Ridge', 'Teacher', true, '2026-11-01', '']];
  w.Session.getActiveUser = () => ({ getEmail: () => 'teach@easdpa.org' });
  const t = JSON.parse(w.clashSummitSignIn()).token;
  const a = JSON.parse(w.clashSummitStart(t, 4)).game, b = JSON.parse(w.clashSummitStart(t, 4)).game;
  assert.notStrictEqual(a.code, b.code, 'two classrooms, two codes');
  assert.throws(() => w.clashSummitJoin('8001111', ''), /game code/, 'two games going: the code is needed');
  assert.strictEqual(JSON.parse(w.clashSummitJoin('8001111', b.code)).code, b.code);
  w.Session.getActiveUser = () => ({ getEmail: () => 'kid@gomounts.org' });
  assert.throws(() => w.clashSummitSignIn(), /not on the Clash Staff Access list/);
  // Auto-roll: nobody rolled for 31 seconds.
  const props = w.PropertiesService.getScriptProperties();
  const g = JSON.parse(props.getProperty('sp-game-' + a.code));
  const waiting = g.order[g.turn];
  g.turnAt = Date.now() - 31000;
  props.setProperty('sp-game-' + a.code, JSON.stringify(g));
  w.CacheService.getScriptCache().remove('sp-game-' + a.code);
  const after = JSON.parse(w.clashSummitState(a.code, 0)).game;
  assert.ok(after.last.squad === waiting && after.last.auto, 'the board rolled for ' + waiting);
  assert.ok(/auto-roll|\(auto\)/.test(after.log.join(' ')));
  w.setSettingValue_('SUMMIT_PARTY_AUTO_ROLL', '0');
  w.setSettingValue_('SUMMIT_PARTY_TEAMS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_DUELS', 'OFF'); w.setSettingValue_('SUMMIT_PARTY_PRACTICE', 'OFF');
  const g2 = JSON.parse(props.getProperty('sp-game-' + b.code)); g2.turnAt = Date.now() - 999000;
  props.setProperty('sp-game-' + b.code, JSON.stringify(g2)); w.CacheService.getScriptCache().remove('sp-game-' + b.code);
  assert.strictEqual(JSON.parse(w.clashSummitState(b.code, 0)).game.seq, g2.seq, '0 = never auto-roll');
});

test('School-account sign-in on clashofclasses.org: the page learns it cannot see you and opens the staff link (+ ?admin=true) in a new tab', () => {
  const w = world();
  w.ensureSettings_();
  w.setSettingValue_('STAFF_LINK', '');
  w.setSettingValue_('STUDENT_LINK', 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?page=me');
  w.Session.getActiveUser = () => ({ getEmail: () => '' });
  let c = w.indexConfig_();
  assert.strictEqual(c.seesYou, false);
  assert.strictEqual(c.staffAdminLink, 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?admin=true');
  w.setSettingValue_('STAFF_LINK', 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec');
  w.Session.getActiveUser = () => ({ getEmail: () => 'Ann.L@easdpa.org' });
  c = w.indexConfig_();
  assert.strictEqual(c.seesYou, true);
  assert.strictEqual(c.openAdmin, false);
  assert.strictEqual(w.indexConfig_({ parameter: { admin: 'true' } }).openAdmin, true, 'the new tab opens straight to the sign-in');
  assert.strictEqual(c.staffAdminLink, 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?admin=true');
  const idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8');
  assert.strictEqual((idx.match(/clashSchoolSignIn_\(function/g) || []).length, 2, 'both school-account buttons go through the helper');
});

test('My Climb on clashofclasses.org/?page=me: the page learns it cannot see the student and offers Open My Climb (the student link)', () => {
  const w = world();
  w.ensureSettings_();
  w.setSettingValue_('STUDENT_LINK', 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec');
  w.Session.getActiveUser = () => ({ getEmail: () => '' });
  let c = w.meConfig_();
  assert.deepStrictEqual([c.seesYou, c.meLink], [false, 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?page=me']);
  w.setSettingValue_('STUDENT_LINK', 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?page=me');
  w.Session.getActiveUser = () => ({ getEmail: () => '8090001@gomounts.org' });
  c = w.meConfig_();
  assert.deepStrictEqual([c.seesYou, c.meLink], [true, 'https:' + '//script.google.com/a/macros/easdpa.org/s/XYZ/exec?page=me'], 'no doubled ?page=me');
  const me = fs.readFileSync(path.join(dir, 'Me.html'), 'utf8');
  assert.ok(me.includes("var MC = <?!= typeof meConfig !== 'undefined' ? meConfig : '{}' ?>;"), 'a half-finished paste (new Me, old 16_Me) must not crash My Climb');
  assert.ok(/target="_top"[^>]*MC\.meLink/.test(me));
});

test('Safety Summit: My Climb reads the student\'s badges from the Safety Summit sheet; "safety: 6" unlocks SRP Elite Five; OFF and blank ID hide it', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.safetyFor_('8001234'), null, 'blank SAFETY_SUMMIT_SHEET_ID = off');
  w.setSettingValue_('SAFETY_SUMMIT_SHEET_ID', 'SAFETY_SHEET_ID_00000000000');
  const badges = { getLastRow: () => 8, getDataRange: () => ({ getValues: () => [['800#', 'Name', 'Squad', 'Gym', 'Badge', 'Earned At'],
    ['8001234', 'Ann', 'Gold', 'hold', 'Basecamp Badge', 'x'], ['8001234', 'Ann', 'Gold', 'secure', 'Ridge Gate Badge', 'x'],
    ['8001234', 'Ann', 'Gold', 'lockdown', 'Night Cave Badge', 'x'], ['8001234', 'Ann', 'Gold', 'evacuate', 'Trail Junction Badge', 'x'],
    ['8001234', 'Ann', 'Gold', 'shelter', 'Storm Peak Badge', 'x'], ['8001234', 'Ann', 'Gold', 'elite', 'SRP Elite Five', 'x'],
    ['8005678', 'Bo', 'Grey', 'hold', 'Basecamp Badge', 'x']] }) };
  let opened = 0;
  w.SpreadsheetApp.openById = id => { assert.strictEqual(id, 'SAFETY_SHEET_ID_00000000000'); opened++; return { getSheetByName: n => n === 'Badges' ? badges : null }; };
  assert.deepStrictEqual(J(w.safetyFor_('8001234')), { badges: ['hold', 'secure', 'lockdown', 'evacuate', 'shelter', 'elite'], count: 6 });
  assert.deepStrictEqual(J(w.safetyFor_('8005678')), { badges: ['hold'], count: 1 });
  assert.strictEqual(w.safetyFor_('8009999'), null, 'no badges yet = no card');
  w.safetyFor_('8001234'); assert.strictEqual(opened, 3, 'cached: the second read of a student does not reopen the sheet');
  assert.ok(w.perkUnlocked_('safety: 6', { safety: w.safetyCount_('8001234') }), 'all six unlocks SRP Elite Five');
  assert.ok(!w.perkUnlocked_('safety: 6', { safety: w.safetyCount_('8005678') }));
  assert.ok(/'SRP Elite Five', 'title',[^\n]*'safety: 6'\]/.test(fs.readFileSync(path.join(dir, '19_Evolve.gs'), 'utf8')), 'perk is seeded');
  w.setSettingValue_('SAFETY_BADGES', 'OFF');
  assert.strictEqual(w.safetyOn_(), false);
  const me = fs.readFileSync(path.join(dir, 'Me.html'), 'utf8');
  assert.ok(me.includes("include('SafetyArt')") && me.includes('function safetyCard()'), 'My Climb shows the card');
});

test('ARCADE_FX: extras switch (stars, bests, how-to, juice) rides on the Arcade view and Plinko board; rules and anti-cheat unchanged', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGameTabs_(); w.ensurePollTabs_(); w.ensureServiceTab_(); w.ensureDoughTabs_(); w.ensureArcadeTab_(); w.ensurePlinkoTabs_();
  addStudentTabs(w);
  w.setSettingValue_('ARCADE_CLASS_TIMES', ''); // any time of day (class time has its own test)
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const cache = w.CacheService.getScriptCache();
  let a = J(JSON.parse(w.clashArcade('8001234', 'T')));
  assert.strictEqual(a.fx.on, true, 'ON by default');
  assert.deepStrictEqual(a.fx.stars, { dash: [1000, 2500, 4500], catch: [200, 400, 650], stack: [10, 20, 35] });
  assert.deepStrictEqual(a.fx.best, {}, 'no plays yet');
  const play = JSON.parse(w.clashArcadeStart('dash', '8001234', 'T')).play;
  const p = JSON.parse(cache.get('arc-' + play)); p.at -= 30000; cache.put('arc-' + play, JSON.stringify(p));
  a = J(JSON.parse(w.clashArcadeFinish(play, 1300, '8001234', 'T')));
  assert.strictEqual(a.result.kept, true, 'the same score check as before');
  assert.strictEqual(a.fx.best.dash, 1300, 'New best! uses the server best');
  assert.strictEqual(J(JSON.parse(w.clashPlinkoBoard())).fx, true);
  w.setSettingValue_('ARCADE_FX', 'OFF');
  assert.deepStrictEqual(J(JSON.parse(w.clashArcade('8001234', 'T'))).fx, { on: false, look: true });
  assert.strictEqual(J(JSON.parse(w.clashPlinkoBoard())).fx, false);
  const html = fs.readFileSync(path.join(dir, 'Arcade.html'), 'utf8');
  ['vy = -600', 'vy += 1700 * dt', 'speed += 9 * dt', 'var T = 45', "kind = roll < 0.08 ? 'gold'", "var add = it.kind === 'gold' ? 25 : it.kind === 'snow' ? -15 : 10", 'sp: 150 + n * 9', 'Math.abs(cur.x - top.x) < 4']
    .forEach(s => assert.ok(html.includes(s), 'game rule kept: ' + s));
  for (const pg of ['Me.html', 'SiteArcade.html']) assert.ok(/Arcade\.fx\(A{1,2}R?\.fx\)/.test(fs.readFileSync(path.join(dir, pg), 'utf8')), pg + ' passes fx');
});

test('SITE_REFRESH: the new look rides on the page config (server decides); OFF = the old look', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.indexConfig_().refresh, true, 'ON by default');
  w.setSettingValue_('SITE_REFRESH', 'OFF');
  assert.strictEqual(w.indexConfig_().refresh, false, 'OFF turns it off');
  const idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8'), ref = fs.readFileSync(path.join(dir, 'Refresh.html'), 'utf8'), app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  assert.ok(idx.includes("if (window.CLASH_CONFIG && CLASH_CONFIG.refresh) document.body.classList.add('ui-r');"), 'the page only adds ui-r when the server says so');
  assert.ok(idx.includes("include('Refresh')"), 'Refresh.html is included');
  /* every rule in Refresh.html is scoped to body.ui-r, except the gallery chip fix */
  const css = ref.replace(/<\/?style>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '').replace(/@media[^{]*\{/g, '');
  css.split('}').map(r => r.split('{')[0].trim()).filter(Boolean).forEach(sel => {
    if (/^(body\.light-mode )?\.gf-btn|^\.gallery-filter/.test(sel)) return;
    sel.split(',').forEach(one => assert.ok(/^body(\.light-mode)?\.ui-[ri]\b/.test(one.trim()), 'scoped to body.ui-r or body.ui-i (NAV_ICONS): ' + one.trim()));
  });
  assert.ok(app.includes("if(document.body.classList.contains('ui-r')) buildPhoneMenu_(orderedPages);"), 'the phone menu only builds while ON');
  assert.strictEqual((idx.match(/admin-edit/g) || []).length, 8, 'Edit Page / Edit Generals / + Manage are marked');
});

test('NAV_ICONS: line icons for every page when ON (server decides), an admin-typed icon still wins; OFF = the emoji', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.indexConfig_().navIcons, true, 'ON by default');
  w.setSettingValue_('NAV_ICONS', 'OFF');
  assert.strictEqual(w.indexConfig_().navIcons, false, 'OFF turns it off');
  const idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8'), app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  assert.ok(idx.includes("if (window.CLASH_CONFIG && CLASH_CONFIG.navIcons) document.body.classList.add('ui-i');"), 'the page only adds ui-i when the server says so');
  /* run the page's own icon code against a fake body */
  const code = app.slice(app.indexOf('const PAGES_DEF'), app.indexOf('const TRAITS'));
  const cls = new Set();
  const sb = { D: null, document: { body: { classList: { contains: c => cls.has(c) } } } };
  const run = new Function('sb', 'with (sb) { ' + code + '; return { PAGES_DEF, NAV_SVG_, navIcon_ }; }')(sb);
  run.PAGES_DEF.forEach(p => assert.ok(run.NAV_SVG_[p.id], 'a line icon for ' + p.id));
  const home = run.PAGES_DEF.find(p => p.id === 'home');
  assert.strictEqual(run.navIcon_(home), home.icon, 'OFF (no ui-i) = the emoji');
  cls.add('ui-i');
  assert.ok(/^<svg class="nav-svg"/.test(run.navIcon_(home)), 'ON = the line icon');
  sb.D = { navIcons: { home: 'X' } };
  assert.strictEqual(run.navIcon_(home), 'X', 'an icon the admin typed still wins');
  Object.values(run.NAV_SVG_).forEach(d => assert.ok(!/\/\/|\/\*|<script|http/.test(d), 'plain inline paths only'));
  /* home page buttons: every marked icon has a line icon, keeps its emoji in the HTML (OFF), and only swaps while ui-i */
  const marked = [...idx.matchAll(/<span class="hb-ico" data-ico="(\w+)">([^<]+)<\/span>/g)];
  assert.ok(marked.length >= 4, 'the home page buttons are marked');
  marked.forEach(m => { assert.ok(run.NAV_SVG_[m[1]], 'a line icon for home button ' + m[1]); assert.ok(m[2].trim(), 'the emoji stays for OFF'); });
  assert.ok(/function homeIcons_\(\)\{\s*if\(!document\.body\.classList\.contains\('ui-i'\)\) return;/.test(app), 'home icons only swap while NAV_ICONS is ON');
});

test('FLIP_BOARD: the airport flip board rides on the page config (server decides); OFF = the old strip and ticker', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.indexConfig_().flipBoard, true, 'ON by default');
  w.setSettingValue_('FLIP_BOARD', 'OFF');
  assert.strictEqual(w.indexConfig_().flipBoard, false, 'OFF turns it off');
  const idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8'), app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8'), fb = fs.readFileSync(path.join(dir, 'FlipBoard.html'), 'utf8');
  assert.ok(idx.includes("if (window.CLASH_CONFIG && CLASH_CONFIG.flipBoard) document.body.classList.add('ui-f');"), 'the page only adds ui-f when the server says so');
  assert.ok(idx.includes("include('FlipBoard')"), 'FlipBoard.html is included');
  /* every style rule is scoped to body.ui-f, so OFF looks exactly like before */
  const css = fb.slice(fb.indexOf('<style>'), fb.indexOf('</style>')).replace(/<\/?style>/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '').replace(/@media[^{]*\{/g, '');
  css.split('}').map(r => r.split('{')[0].trim()).filter(Boolean).forEach(sel => sel.split(',').forEach(one => assert.ok(/^body\.ui-f\b/.test(one.trim()), 'scoped to body.ui-f: ' + one.trim())));
  /* the board does nothing unless ui-f is on, and App.html only calls it through guarded hooks */
  assert.ok(/function on\(\) \{ return document\.body\.classList\.contains\('ui-f'\); \}/.test(fb), 'the board checks ui-f');
  assert.ok(/window\.clashFlipHome = function \(\) \{\s*if \(!on\(\)\) return;/.test(fb), 'Home board stays off while OFF');
  assert.ok(/if \(!open \|\| !on\(\)\) \{ view\.classList\.remove\('fb-on'\); return; \}/.test(fb), 'TV board stays off while OFF');
  assert.ok(app.includes('if(window.clashFlipHome) clashFlipHome();') && app.includes('if(window.clashFlipTV) clashFlipTV(true);') && app.includes('if(window.clashFlipTV) clashFlipTV(false);'), 'App.html hooks are guarded');
  /* App.html is a module: the board gets its data through window.clashFlipData, with no student names */
  const dataFn = app.slice(app.indexOf('window.clashFlipData = function'), app.indexOf('// ══ HERO SCORE STRIP ══'));
  assert.ok(/rows: ranked\(\)\.map/.test(dataFn) && !/\bme\b|800|email/i.test(dataFn), 'standings, trait, announcement and events only');
});

test('NAV_CLIMB_MAP: My Climb and Map tabs ride on the page config (server decides); they sit with Pulse after My Squad until the admin orders them; OFF = no tabs', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.indexConfig_().climbMap, true, 'ON by default');
  w.setSettingValue_('NAV_CLIMB_MAP', 'OFF');
  assert.strictEqual(w.indexConfig_().climbMap, false, 'OFF turns it off');
  const app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8'), idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8'), gu = fs.readFileSync(path.join(dir, 'GameUi.html'), 'utf8');
  ['climb', 'map'].forEach(id => assert.ok(idx.includes('id="page-' + id + '"'), 'page-' + id));
  assert.ok(/climbPage: climbPage, mapPage: mapPage/.test(gu), 'GameUi draws both tabs');
  /* run the page's own ordering code */
  const code = app.slice(app.indexOf('function climbMapNav_'), app.indexOf('// ── Phone menu'));
  const ids = ['home', 'mysquad', 'climb', 'map', 'trait', 'pulse', 'year'].map(id => ({ id }));
  const run = (cfg, D) => new Function('window', 'CLASH_CONFIG', 'D', code + '; return climbMapNav_;')({ CLASH_CONFIG: cfg }, cfg, D)(ids.slice()).map(p => p.id).join(',');
  assert.strictEqual(run({ climbMap: false }, null), 'home,mysquad,trait,pulse,year', 'OFF = no My Climb or Map tab');
  assert.strictEqual(run({ climbMap: true }, { navOrder: ['home', 'mysquad', 'trait', 'pulse', 'year'] }), 'home,mysquad,climb,map,pulse,trait,year', 'ON = together after My Squad');
  assert.strictEqual(run({ climbMap: true }, { navOrder: ['home', 'trait', 'climb', 'mysquad', 'map', 'pulse', 'year'] }), 'home,mysquad,climb,map,trait,pulse,year', 'once ordered, the given order is kept');
});

test('Mindset Links › More Links: "Label | link" lines become extra links for the month (a line with no link is a note); blank = nothing extra', () => {
  const w = world();
  assert.deepStrictEqual(J(w.mindsetMoreLinks_('')), [], 'blank = nothing extra');
  assert.deepStrictEqual(J(w.mindsetMoreLinks_('Worksheet | https:' + '//docs.google.com/document/d/x/edit\nBring scissors\n | https:' + '//e.org\nBad | javascript:alert(1)')),
    [{ label: 'Worksheet', url: 'https:' + '//docs.google.com/document/d/x/edit' }, { label: 'Bring scissors', url: '' }, { label: 'Bad', url: '' }], 'labels kept, only http(s) links');
  const app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8');
  assert.ok(app.includes("mindsetMore_(links,month)") && app.includes("mindsetMore_(D.links.mindset||[],'All year')"), 'each month and All year show their extras');
});

test('Event tools: Countdown tab + Event Pages dates, event day (by date or EVENT_DAY_PAGE), flip board lines; each piece OFF works', () => {
  const w = world();
  w.ensureSettings_(); w.ensureEventPageTabs_(); w.ensureEventToolTabs_(); w.ensureYouSaidTab_(); w.ensureConquestTabs_();
  const today = w.todayYmd_(), soon = w.ymdShift_(today, 12);
  assert.strictEqual(w.eventYmd_('Friday, September 25, 2026'), '2026-09-25');
  assert.strictEqual(w.eventYmd_('Sept 3rd 2027'), '2027-09-03');
  assert.strictEqual(w.eventYmd_('2027-03-19'), '2027-03-19');
  assert.strictEqual(w.eventYmd_('sometime in spring'), '');
  const flags = J(w.extrasFlags_());
  assert.ok(Object.keys(flags).length === 10 && Object.values(flags).every(v => v === true), 'every piece is ON by default');
  w.book.getSheetByName('Countdown').rows.push([true, soon, 'Closing Assembly', 'champs', ''], [false, soon, 'Hidden', '', ''], [true, w.ymdShift_(today, -3), 'Past', '', '']);
  w.book.getSheetByName('Event Pages').rows.push(['kickoff', 'Date', today, '']);
  let x = JSON.parse(w.clashExtras());
  assert.deepStrictEqual(x.countdown.map(c => c.label).filter(l => l !== 'Mountaineer Mayhem'), ['Kick-Off', 'Closing Assembly'], 'today and later, soonest first; unticked and past rows skipped');
  assert.deepStrictEqual(J(x.eventDay), { page: 'kickoff', label: 'Kick-Off' }, 'today is the Kick-Off');
  w.setSettingValue_('EVENT_DAY_PAGE', 'champs');
  assert.strictEqual(JSON.parse(w.clashExtras()).eventDay.page, 'champs', 'EVENT_DAY_PAGE forces a page');
  w.setSettingValue_('EVENT_DAY_MODE', 'OFF');
  assert.strictEqual(JSON.parse(w.clashExtras()).eventDay, null, 'OFF = no event day');
  w.book.getSheetByName('Flip Board Lines').rows.push([true, 'Wear your squad colors Friday', '', ''], [true, 'Not yet', soon, ''], [false, 'Hidden', '', '']);
  w.book.getSheetByName('Map Battles').rows.push([today, 'Library', 'GOLD', 'GREY', 'most points'], [w.ymdShift_(today, -30), 'Gym', 'BLACK', '', 'most points']);
  w.book.getSheetByName('You Said We Did').rows.push([true, 'p1', today, 'Q?', 'More music at lunch', 'Music on Fridays', 'Staff']);
  x = JSON.parse(w.clashExtras());
  assert.deepStrictEqual(x.feed, ['Wear your squad colors Friday', 'GOLD squad took Library', 'Pulse: More music at lunch', 'We did: Music on Fridays']);
  w.setSettingValue_('FLIP_FEED', 'OFF'); w.setSettingValue_('HOME_COUNTDOWN', 'OFF'); w.setSettingValue_('CLIMB_SQUAD_STATS', 'OFF');
  x = JSON.parse(w.clashExtras());
  assert.deepStrictEqual([x.feed, x.countdown], [[], []], 'OFF = no lines and no countdown');
  assert.deepStrictEqual(J(JSON.parse(w.clashZoneHistory('library')).list), [{ date: today, to: 'GOLD', from: 'GREY', rule: 'most points' }]);
  w.setSettingValue_('ZONE_HISTORY', 'OFF');
  assert.strictEqual(JSON.parse(w.clashZoneHistory('Library')).off, true, 'OFF = no history');
  assert.strictEqual(w.indexConfig_().extras.zoneHistory, false, 'the page is told too');
});

test('Event Scores: results by page, Post adds to the events tab once; the Admin editor keeps other pages and needs a sign-in; OFF works', () => {
  const w = world();
  w.ensureSettings_(); w.ensureEventPageTabs_(); w.ensureEventToolTabs_();
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const sc = w.book.getSheetByName('Event Scores');
  sc.rows.push([true, 'kickoff', 'Puzzle Challenge', 4, 3, 2, 1, true, '', ''], [true, 'kickoff', 'Cup Hold', 1, 2, 3, 4, false, '', ''], [false, 'champs', 'Hidden', 9, 9, 9, 9, false, '', '']);
  assert.deepStrictEqual(J(JSON.parse(w.clashExtras()).scores.kickoff.map(r => r.event)), ['Puzzle Challenge', 'Cup Hold']);
  w.postEventScores_(); w.postEventScores_();
  const ev = w.book.getSheetByName('events').rows.filter(r => /Kick-Off: /.test(r[1]));
  assert.deepStrictEqual(ev.map(r => [r[1], r[6], r[9]]), [['Kick-Off: Puzzle Challenge', 4, 1]], 'only Post rows, once');
  assert.ok(sc.rows[1][8], 'Posted fills in');
  assert.throws(() => w.clashEventEdit('nope', 'kickoff'), /sign in/i);
  const champsBefore = w.book.getSheetByName('Event Rows').rows.filter(r => r[1] === 'champs').length;
  let d = JSON.parse(w.clashEventEdit('T', 'kickoff'));
  assert.strictEqual(d.scores.length, 2);
  d.fields = [{ field: 'Date', value: 'Friday, September 24, 2027', note: '' }];
  d.rows = [{ show: true, section: 'events', order: 1, heading: 'Relay', details: 'Run', points: '10', link: 'javascript:alert(1)' }];
  d.scores.push({ show: true, event: 'Relay', pts: { BLACK: 0, GOLD: 10, GREY: 0, PURPLE: 0 }, post: true, posted: '', notes: '' });
  d = JSON.parse(w.clashEventSave('T', 'kickoff', JSON.stringify(d)));
  assert.deepStrictEqual(J(d.rows.map(r => [r.section, r.heading, r.link])), [['Events', 'Relay', '']], 'section matched, unsafe link dropped');
  assert.strictEqual(w.book.getSheetByName('Event Rows').rows.filter(r => r[1] === 'champs').length, champsBefore, 'other pages untouched');
  assert.strictEqual(JSON.parse(w.clashEventPages()).kickoff.fields['Date'], 'Friday, September 24, 2027');
  assert.ok(d.scores.find(s => s.event === 'Puzzle Challenge').posted, 'a posted row stays posted');
  assert.strictEqual(w.book.getSheetByName('events').rows.filter(r => /Kick-Off: /.test(r[1])).length, 2, 'the new Post row posts once');
  assert.throws(() => w.clashEventSave('T', 'kickoff', JSON.stringify({ scores: [{ event: 'X', pts: { GOLD: 5000 } }] })), /0 to 1000/);
  w.setSettingValue_('ADMIN_EVENT_EDITOR', 'OFF');
  assert.throws(() => w.clashEventEdit('T', 'kickoff'), /OFF/);
  w.setSettingValue_('EVENT_SCORES', 'OFF');
  sc.rows.push([true, 'champs', 'Late', 1, 1, 1, 1, true, '', '']);
  w.postEventScores_();
  assert.ok(!w.book.getSheetByName('events').rows.some(r => r[1] === 'Championships: Late'), 'OFF = nothing posts');
  assert.deepStrictEqual(J(JSON.parse(w.clashExtras()).scores), {}, 'OFF = no results');
  const app = fs.readFileSync(path.join(dir, 'App.html'), 'utf8'), idx = fs.readFileSync(path.join(dir, 'Index.html'), 'utf8'), fb = fs.readFileSync(path.join(dir, 'FlipBoard.html'), 'utf8'), gu = fs.readFileSync(path.join(dir, 'GameUi.html'), 'utf8');
  assert.ok(idx.includes("include('Extras')") && idx.includes("classList.add('ui-fs')"), 'Extras on the page; FLIP_SHOW_STRIP class');
  assert.ok(app.includes('clashEventExtras_(p)') && app.includes('clashMindsetNow_()') && app.includes("card('evEdCard'"), 'App hooks');
  assert.ok(fb.includes('body.ui-f:not(.ui-fs) #heroScoreStrip') && fb.includes('fb-stack'), 'the strip stays under the board');
  assert.ok(gu.includes('data-zone=') && gu.includes('clashZoneWire_') && gu.includes('clashClimbStats_'), 'GameUi hooks');
});

test('ARCADE_LOOK: the new Arcade look rides on fx from the server; rules and scoring unchanged; OFF = the old look', () => {
  const w = world();
  w.ensureSettings_();
  assert.strictEqual(w.arcadeFx_({}).look, true, 'ON by default');
  w.setSettingValue_('ARCADE_FX', 'OFF');
  assert.deepStrictEqual(J(w.arcadeFx_({})), { on: false, look: true }, 'the look is its own switch, apart from ARCADE_FX');
  w.setSettingValue_('ARCADE_LOOK', 'OFF');
  assert.strictEqual(w.arcadeFx_({}).look, false, 'OFF turns it off');
  const arc = fs.readFileSync(path.join(dir, 'Arcade.html'), 'utf8');
  assert.ok(arc.includes('FX.look = o.look === true;'), 'only an explicit look from the server turns it on');
  assert.ok(arc.includes("document.documentElement.classList.toggle('arc-x', FX.look);"), 'the hub look follows the switch');
  ['startCard', 'countCard', 'overCard'].forEach(f => assert.ok(arc.includes('(FX.look ? ' + f + 'X : ' + f + ')'), f + ' only swaps while ON'));
  const css = arc.slice(arc.indexOf('/* ── Arcade look'), arc.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*\s*\}/g, '').replace(/@media[^{]*\{/g, '');
  css.split('}').map(r => r.split('{')[0].trim()).filter(Boolean).forEach(sel => sel.split(/,(?![^(]*\))/).forEach(one => assert.ok(/^html\.arc-x\b/.test(one.trim()), 'scoped to html.arc-x: ' + one.trim())));
});

test('FAST_LOAD: My Climb reads each tab once, gives the same answer, caches last 15 minutes, badge pictures come later; OFF = the old way', () => {
  const w = world();
  w.ensureSettings_(); w.ensureGeneralsTabs_(); w.ensureGameTabs_(); w.ensureMeTabs_(); w.ensurePollTabs_(); w.ensureWeekTabs_();
  addStudentTabs(w);
  w.CacheService.getScriptCache().put('clash-admin-T', '1');
  const reads = {};
  w.book.getSheets().forEach(sh => { const real = sh.getDataRange.bind(sh); sh.getDataRange = () => { reads[sh.getName()] = (reads[sh.getName()] || 0) + 1; return real(); }; });
  const load = () => { Object.keys(reads).forEach(k => delete reads[k]); vm.runInContext('SETTINGS_MEMO_ = null', w); const d = JSON.parse(w.clashMe('sample-GOLD', 'T')); return { d, n: Object.values(reads).reduce((a, b) => a + b, 0), board: reads['Student Board'] || 0 }; };
  const on = load();
  assert.strictEqual(w.cacheSeconds_(), 900, 'cached pages last 15 minutes (the 5-minute tick re-warms them first)');
  assert.strictEqual(vm.runInContext('ROWS_MEMO_', w), null, 'the saved reads end with the page load');
  w.setSettingValue_('FAST_LOAD', 'OFF');
  const off = load();
  assert.ok(on.n < off.n && on.board < off.board, 'fewer Sheet reads with FAST_LOAD ON (' + on.n + ' vs ' + off.n + ')');
  assert.deepStrictEqual(on.d, off.d, 'the same My Climb either way');
  assert.strictEqual(w.cacheSeconds_(), 300, 'OFF: 5 minutes, as before');
  let ran = 0; assert.strictEqual(w.readsOnce_(() => { ran++; return vm.runInContext('ROWS_MEMO_', w); }), null, 'OFF: nothing is saved between reads');
  assert.strictEqual(w.meConfig_().artV, '', 'OFF: no badge-picture fetch');
  w.setSettingValue_('FAST_LOAD', 'ON');
  // A write inside the window: that tab is read fresh.
  w.readsOnce_(() => {
    const t = w.book.getSheetByName('Student Board'), first = w.sheetRows_('Student Board').length;
    t.rows.push(t.rows[1].slice());
    assert.strictEqual(w.sheetRows_('Student Board').length, first, 'saved copy inside one load');
    w.rowsMemoClear_('Student Board');
    assert.strictEqual(w.sheetRows_('Student Board').length, first + 1, 'after rowsMemoClear_ the tab is read fresh');
    t.rows.pop();
  });
  // Badge pictures: not in the page; fetched by clashSafetyArt (pictures only).
  const artHtml = fs.readFileSync(path.join(dir, 'SafetyArt.html'), 'utf8');
  w.HtmlService.createHtmlOutputFromFile = f => ({ getContent: () => f === 'SafetyArt' ? artHtml : '' });
  const art = JSON.parse(w.clashSafetyArt());
  assert.deepStrictEqual(Object.keys(art).sort(), ['elite', 'evacuate', 'hold', 'lockdown', 'secure', 'shelter']);
  assert.ok(/^data:image\/webp;base64,/.test(art.hold));
  assert.ok(w.meConfig_().artV, 'ON: the page knows which picture set to keep');
  const me = fs.readFileSync(path.join(dir, 'Me.html'), 'utf8');
  assert.ok(me.includes("<?!= typeof safetyArt !== 'undefined' ? safetyArt : include('SafetyArt') ?>"), 'Me.html leaves the pictures out when the server says so');
  assert.ok(/t\.safetyArt = fastLoadOn_\(\) \? '' : include\('SafetyArt'\)/.test(fs.readFileSync(path.join(dir, '16_Me.gs'), 'utf8')), 'OFF puts them back in the page');
});

console.log('\n' + passed + ' tests passed');
