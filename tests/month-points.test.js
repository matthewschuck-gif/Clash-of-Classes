// Offline checks for 68_MonthPoints.gs (Month Points tab): node tests/month-points.test.js
// Reuses the fake Google services from clash.test.js (everything above its first test).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const harness = fs.readFileSync(path.join(__dirname, 'clash.test.js'), 'utf8').split('\nconst events = w =>')[0];
const { world } = new Function('require', '__dirname', harness + '\nreturn { world };')(require, __dirname);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }
const J = x => JSON.parse(JSON.stringify(x));
const SQUADS = ['BLACK', 'GOLD', 'GREY', 'PURPLE'];
const login = (w, pw) => JSON.parse(w.clashLogin(pw)).token;

// Squad Monthly the way Define a Climb-er fills it.
const MONTHLY_HEAD = ['Month', 'Squad', 'Students', 'attendance', 'pride_day', 'lrr_ld', 'failing', 'interventions_teacher', 'interventions_admin', 'shout_outs', 'pct_no_office', 'pct_no_core_f', 'month_final', 'Updated'];
function monthly(w, ym, nums, final) {
  let sh = w.book.getSheetByName('Squad Monthly');
  if (!sh) { sh = w.book.insertSheet('Squad Monthly'); sh.appendRow(MONTHLY_HEAD); }
  const head = sh.rows[0]; // Climb-er adds any header the tab is missing
  MONTHLY_HEAD.forEach(h => { if (head.indexOf(h) === -1) head.push(h); });
  const c = h => head.indexOf(h);
  SQUADS.forEach((s, i) => {
    const row = head.map(h => '');
    row[c('Month')] = ym; row[c('Squad')] = s; row[c('attendance')] = nums.att[i]; row[c('pct_no_office')] = nums.off[i]; row[c('pct_no_core_f')] = nums.f[i]; row[c('month_final')] = final === false ? '' : 1;
    const at = sh.rows.findIndex(r => r[0] === ym && r[1] === s);
    if (at > -1) sh.rows[at] = row; else sh.appendRow(row);
  });
}
function setup(opts) {
  const w = world();
  const sent = [];
  w.MailApp = { sendEmail: m => sent.push(m) };
  w.ownerEmail_ = () => 'owner@example.org';
  const book = w.book;
  book.getUrl = () => 'https://docs.google.com/spreadsheets/d/CLASH/edit';
  const ins = book.insertSheet.bind(book);
  book.insertSheet = n => { const s = ins(n); s.getSheetId = () => 42; s.setColumnWidths = () => {}; return s; };
  w.SpreadsheetApp.getActiveSpreadsheet = () => book;
  if (!book.getSheetByName('Settings')) book.insertSheet('Settings').appendRow(['Key', 'Value', 'Notes']);
  (opts && opts.settings || []).forEach(kv => book.getSheetByName('Settings').appendRow([kv[0], kv[1], '']));
  w.SETTINGS_MEMO_ = null;
  return { w, sent, tab: () => book.getSheetByName('Month Points'), blob: () => w.storedBlob_() };
}
const NOV = { att: [95.7, 92.8, 93.8, 95.7], off: [90, 95, 92, 91], f: [80, 85, 85, 70] };

test('a finished month waits on the Month Points tab with the Finalize button\'s points, and emails', () => {
  const { w, sent, tab, blob } = setup();
  monthly(w, '2026-11', NOV);
  w.runMonthPoints_();
  const rows = tab().rows;
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[1][0], '2026-11');
  assert.strictEqual(rows[1][1], 'November 2026');
  // attendance: BLACK & PURPLE tie 95.7 → 250 each, GREY 50, GOLD 0. referral: GOLD 250, GREY 125, PURPLE 50, BLACK 0.
  // grades: GOLD & GREY tie 85 → 250 each, BLACK 50, PURPLE 0.
  assert.deepStrictEqual(J(rows[1].slice(2, 6)), [300, 500, 425, 300]);
  assert.strictEqual(rows[1][9], false, 'not approved yet');
  assert.strictEqual(rows[1][10], '');
  assert.strictEqual((blob().monthlyMetrics || []).length, 0, 'nothing counts before the OK');
  assert.strictEqual(sent.length, 1);
  assert.ok(/ready for your OK: November 2026/.test(sent[0].subject));
  assert.strictEqual(sent[0].to, 'owner@example.org');
  w.runMonthPoints_();
  assert.strictEqual(tab().rows.length, 2, 'listed once');
  assert.strictEqual(sent.length, 1, 'emailed once');
});

test('ticking Approved awards the month once, like the Finalize button', () => {
  const { w, sent, tab, blob } = setup();
  monthly(w, '2026-11', NOV);
  w.runMonthPoints_();
  tab().rows[1][9] = true;
  w.runMonthPoints_();
  const months = J(blob().monthlyMetrics);
  assert.strictEqual(months.length, 1);
  assert.strictEqual(months[0].month, 'November 2026');
  assert.deepStrictEqual(months[0].pts, { BLACK: 300, GOLD: 500, GREY: 425, PURPLE: 300 });
  assert.deepStrictEqual(months[0].attendance, { BLACK: 95.7, GOLD: 92.8, GREY: 93.8, PURPLE: 95.7 });
  assert.deepStrictEqual(months[0].metricPts.referral, { BLACK: 0, GOLD: 250, GREY: 125, PURPLE: 50 });
  assert.strictEqual(J(blob().history)[0].type, 'metrics-finalized');
  assert.ok(tab().rows[1][10], 'Awarded date');
  assert.ok(/awarded: November 2026/.test(sent[1].subject));
  // squadTotals_ (the server's standings) counts it.
  const t = J(w.squadTotals_());
  assert.strictEqual(t.GREY, 425);
  w.runMonthPoints_();
  assert.strictEqual(blob().monthlyMetrics.length, 1, 'never twice');
  assert.strictEqual(blob().password, 'oldpw', 'the rest of the saved data is kept');
});

test('waits for month_final and all four squads, skips this month and months before MONTH_POINTS_FROM', () => {
  const { w, tab } = setup();
  monthly(w, '2026-11', NOV, false);
  monthly(w, '2026-10', NOV);
  const now = new Date();
  const thisYm = now.toISOString().slice(0, 7);
  monthly(w, thisYm, NOV);
  w.runMonthPoints_();
  assert.strictEqual(tab().rows.length, 1, 'nothing listed');
  monthly(w, '2026-11', NOV);
  w.book.getSheetByName('Squad Monthly').rows = w.book.getSheetByName('Squad Monthly').rows.filter(r => !(r[0] === '2026-11' && r[1] === 'PURPLE'));
  w.runMonthPoints_();
  assert.strictEqual(tab().rows.length, 1, 'a missing squad waits');
});

test('AUTO awards straight away; OFF does nothing', () => {
  let s = setup({ settings: [['MONTH_POINTS', 'AUTO']] });
  monthly(s.w, '2026-11', NOV);
  s.w.runMonthPoints_();
  assert.strictEqual(s.blob().monthlyMetrics.length, 1);
  assert.strictEqual(s.tab().rows[1][9], true);
  assert.strictEqual(s.sent.length, 1, 'one email: awarded');
  assert.ok(/awarded/.test(s.sent[0].subject));
  s = setup({ settings: [['MONTH_POINTS', 'OFF']] });
  monthly(s.w, '2026-11', NOV);
  s.w.runMonthPoints_();
  assert.strictEqual(s.tab(), null);
});

test('new numbers while a row waits update it and clear the tick', () => {
  const { w, tab, blob } = setup();
  monthly(w, '2026-11', NOV);
  w.runMonthPoints_();
  tab().rows[1][9] = true;
  monthly(w, '2026-11', { att: [91, 92.8, 93.8, 95.7], off: NOV.off, f: NOV.f });
  w.runMonthPoints_();
  assert.strictEqual(tab().rows[1][9], false, 'the new numbers need their own OK');
  assert.ok(/new upload/.test(tab().rows[1][11]));
  assert.ok(/BLACK 91 \(0\)/.test(tab().rows[1][6]));
  assert.strictEqual((blob().monthlyMetrics || []).length, 0);
});

test('a month already finalized on the site is not listed or awarded again', () => {
  const { w, tab, blob } = setup();
  const b = w.storedBlob_(); b.monthlyMetrics = [{ id: 1, month: 'Nov 2026', pts: { BLACK: 1, GOLD: 1, GREY: 1, PURPLE: 1 } }];
  w.saveAppData_('coc', b, { skipEventsTab: true, skipMetricsTab: true });
  monthly(w, '2026-11', NOV);
  w.runMonthPoints_();
  assert.strictEqual(tab().rows.length, 1);
  assert.strictEqual(blob().monthlyMetrics.length, 1);
});

test('an admin page saving old data keeps an awarded month, refuses finalizing it twice, and a reset clears it', () => {
  const { w, tab, blob } = setup();
  const t = login(w, 'oldpw');
  const D = JSON.parse(w.clashLoad(t)).value; // loaded before the month was awarded
  const sync = { seen: D.events.map(e => e.id + '|' + e.name), metrics: { attendance: D.metrics.attendance, referral: D.metrics.referral, grades: D.metrics.grades } };
  monthly(w, '2026-11', NOV);
  w.runMonthPoints_();
  tab().rows[1][9] = true;
  w.runMonthPoints_();
  D.theme = 'changed';
  w.clashSave(t, JSON.stringify(D), JSON.stringify(sync));
  assert.strictEqual(blob().monthlyMetrics.length, 1, 'the stale page did not wipe it');
  assert.strictEqual(blob().theme, 'changed');
  const D2 = JSON.parse(JSON.stringify(D));
  D2.monthlyMetrics = [{ id: 999, month: 'November 2026', pts: { BLACK: 250, GOLD: 0, GREY: 0, PURPLE: 0 } }];
  assert.throws(() => w.clashSave(t, JSON.stringify(D2), JSON.stringify(sync)), /already finalized/);
  const D3 = JSON.parse(JSON.stringify(D));
  D3.monthlyMetrics = [{ id: 998, month: 'October 2026', pts: { BLACK: 250, GOLD: 0, GREY: 0, PURPLE: 0 } }];
  w.clashSave(t, JSON.stringify(D3), JSON.stringify(sync));
  assert.deepStrictEqual(J(blob().monthlyMetrics).map(m => m.month).sort(), ['November 2026', 'October 2026'], 'another month by hand still works');
  const D4 = JSON.parse(JSON.stringify(D));
  D4.monthlyMetrics = []; D4.history = [{ type: 'reset', time: new Date(Date.now() + 1000).toISOString() }];
  w.clashSave(t, JSON.stringify(D4), JSON.stringify(sync));
  assert.strictEqual(blob().monthlyMetrics.length, 0, 'Reset All still clears every month');
});

console.log(passed + ' month points tests passed');
