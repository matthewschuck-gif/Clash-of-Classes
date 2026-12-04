/**
 * Clash of Classes -- Apps Script backend
 * File 68: MONTH POINTS. Attendance, no office referral and no failing grade points for each
 * finished calendar month, without anyone typing percentages or clicking Finalize on the site.
 *
 * Where the numbers come from: Define a Climb-er (the PowerSchool uploads) fills the Squad Monthly
 * tab. For a finished month each squad's row has
 *   attendance       % of school days attended that month
 *   pct_no_office    % of students with no new office intervention that month   → "No Referral"
 *   pct_no_core_f    % of students with no core F at the month's end            → "No Fail Grade"
 *   month_final      1 once an upload covers the month's last school day
 * Same ranking as the site's Finalize button: highest % 250, 2nd 125, 3rd 50, last 0 (ties share).
 *
 * What happens (checked every 10 minutes by backgroundTick):
 *   1. A finished month with all four squads' numbers goes on the Month Points tab with each squad's
 *      points, and an email goes to MONTH_POINTS_EMAILS (blank = the Sheet owner).
 *   2. MONTH_POINTS = APPROVE (the default): nothing counts until someone ticks Approved on that row.
 *      AUTO: it is awarded straight away. OFF: nothing happens (the site's Finalize button still works).
 *   3. Awarded = the month is added to the site's finalized months exactly as the Finalize button does
 *      (it shows in the score, the history list and the Squad Board), and the Awarded column gets the
 *      date. A month is never awarded twice: a month already finalized on the site is marked so here.
 * While a row waits, a new upload that changes the numbers updates the row (and clears a tick, so the
 * new numbers get their own OK). Months before MONTH_POINTS_FROM are never scored.
 */

const MONTH_POINTS_TAB_ = 'Month Points';
const MONTH_POINTS_HEADERS_ = ['Month', 'Label', 'BLACK', 'GOLD', 'GREY', 'PURPLE', 'Attendance %', 'No office referral %', 'No core F %', 'Approved', 'Awarded', 'Updated'];
const MONTH_POINTS_SETTINGS_ = [
  ['MONTH_POINTS', 'APPROVE', 'Monthly attendance / no referral / no F points from Define a Climb-er\'s Squad Monthly numbers. APPROVE = each finished month waits on the Month Points tab until someone ticks Approved. AUTO = awarded as soon as the month\'s numbers are complete. OFF = only the Finalize button on the site.'],
  ['MONTH_POINTS_FROM', '2026-11', 'First month (yyyy-mm) the Month Points tab scores. Earlier months are left to the Finalize button.'],
  ['MONTH_POINTS_EMAILS', '', 'Who gets the Month Points emails (comma separated). Blank = the Sheet owner.'],
];
const MONTH_RANK_POINTS_ = [250, 125, 50, 0]; // same as METRIC_RANK_POINTS on the site
const MONTH_METRICS_ = [['attendance', 'attendance', 'Attendance %'], ['referral', 'pct_no_office', 'No office referral %'], ['grades', 'pct_no_core_f', 'No core F %']];

function monthPointsMode_() {
  const m = String(getSetting_('MONTH_POINTS') || 'APPROVE').trim().toUpperCase();
  return m === 'AUTO' || m === 'OFF' ? m : 'APPROVE';
}

function ensureMonthPointsSetup_() {
  const settings = getSheetSafe_(SETTINGS_TAB);
  if (settings) {
    const have = {};
    settings.getDataRange().getValues().forEach(function (r) { have[String(r[0]).trim()] = true; });
    const missing = MONTH_POINTS_SETTINGS_.filter(function (d) { return !have[d[0]]; });
    if (missing.length) { settings.getRange(settings.getLastRow() + 1, 1, missing.length, 3).setValues(missing); SETTINGS_MEMO_ = null; }
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(MONTH_POINTS_TAB_);
  if (!sh) {
    sh = ss.insertSheet(MONTH_POINTS_TAB_);
    sh.getRange(1, 1, 1, MONTH_POINTS_HEADERS_.length).setValues([MONTH_POINTS_HEADERS_]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setColumnWidths(7, 3, 260);
  }
  return sh;
}

// Every 10 minutes from backgroundTick.
function maybeMonthPoints_() {
  if (monthPointsMode_() === 'OFF') return;
  const props = PropertiesService.getScriptProperties(), slot = String(Math.floor(Date.now() / 600000));
  if (props.getProperty('month-points-run') === slot) return;
  props.setProperty('month-points-run', slot);
  const lines = runMonthPoints_();
  if (lines.length) console.log('Month Points: ' + lines.join(' | '));
  noteRun_('monthPoints');
}

// ── THE NUMBERS ─────────────────────────────────────────────────────
// { 'yyyy-mm': { attendance: {BLACK…}, referral: {…}, grades: {…} } } for months whose four squads all
// have the three numbers and month_final.
function monthPointsReady_() {
  const byYm = {};
  sheetRows_('Squad Monthly').forEach(function (r) {
    const ym = ymOf_(r['Month']), s = squadOf_(r['Squad']);
    if (!ym || SQUAD_KEYS_.indexOf(s) === -1) return;
    const row = {};
    let ok = ticked_(r['month_final']) || Number(r['month_final']) === 1;
    MONTH_METRICS_.forEach(function (m) {
      const v = r[m[1]];
      if (v === '' || v == null || isNaN(Number(v))) ok = false; else row[m[0]] = Number(v);
    });
    if (!ok) return;
    byYm[ym] = byYm[ym] || {};
    byYm[ym][s] = row;
  });
  const out = {};
  Object.keys(byYm).forEach(function (ym) {
    if (!SQUAD_KEYS_.every(function (s) { return byYm[ym][s]; })) return;
    out[ym] = {};
    MONTH_METRICS_.forEach(function (m) {
      out[ym][m[0]] = {};
      SQUAD_KEYS_.forEach(function (s) { out[ym][m[0]][s] = byYm[ym][s][m[0]]; });
    });
  });
  return out;
}

// Highest % 250, 2nd 125, 3rd 50, last 0; ties share the higher place's points (rankPoints_ on the site).
function monthRankPoints_(vals) {
  const sorted = SQUAD_KEYS_.slice().sort(function (a, b) { return (vals[b] || 0) - (vals[a] || 0); });
  const pts = {};
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && (vals[sorted[j + 1]] || 0) === (vals[sorted[i]] || 0)) j++;
    for (let k = i; k <= j; k++) pts[sorted[k]] = MONTH_RANK_POINTS_[i];
    i = j + 1;
  }
  return pts;
}

function scoreMonth_(nums) {
  const metricPts = {}, pts = { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 };
  MONTH_METRICS_.forEach(function (m) {
    metricPts[m[0]] = monthRankPoints_(nums[m[0]]);
    SQUAD_KEYS_.forEach(function (s) { pts[s] += metricPts[m[0]][s]; });
  });
  return { metricPts: metricPts, pts: pts };
}

function monthLabel_(ym) {
  const p = ym.split('-');
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(p[1]) - 1] + ' ' + p[0];
}

// "BLACK 95.7 (250) · GOLD 92.8 (0) · …" for one metric.
function metricCell_(nums, pts) {
  return SQUAD_KEYS_.map(function (s) { return s + ' ' + nums[s] + ' (' + pts[s] + ')'; }).join(' · ');
}

// The site's saved data (app_data, key coc) without the events / metrics tabs: just the blob.
function storedBlob_() {
  const sheet = getSheetSafe_(TABS.APP_DATA);
  if (!sheet || sheet.getLastRow() < 2) return {};
  const chunks = sheet.getDataRange().getValues().slice(1).filter(function (r) { return String(r[0]) === 'coc'; })
    .sort(function (a, b) { return Number(a[1]) - Number(b[1]); }).map(function (r) { return String(r[2]); });
  try { return JSON.parse(chunks.join('')) || {}; } catch (e) { return {}; }
}

function finalizedYms_(months) {
  const done = {};
  (months || []).forEach(function (m) { const ym = m.ym || ymOf_(m.month); if (ym) done[ym] = true; });
  return done;
}

// ── THE RUN ─────────────────────────────────────────────────────────
/** Lists finished months on the Month Points tab and awards the approved ones. Returns lines. */
function runMonthPoints_() {
  const mode = monthPointsMode_();
  if (mode === 'OFF') return [];
  const sh = ensureMonthPointsSetup_();
  const col = function (h) { return MONTH_POINTS_HEADERS_.indexOf(h) + 1; };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  const lines = [], waiting = [], awarded = [];
  try {
    const tz = Session.getScriptTimeZone(), stamp = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const thisYm = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd').slice(0, 7);
    const from = ymOf_(getSetting_('MONTH_POINTS_FROM')) || '0000-00';
    const done = finalizedYms_(storedBlob_().monthlyMetrics);
    const ready = monthPointsReady_();
    const rows = {};
    sheetRows_(MONTH_POINTS_TAB_).forEach(function (r) { const ym = ymOf_(r['Month']); if (ym) rows[ym] = r; });

    Object.keys(ready).sort().forEach(function (ym) {
      if (ym < from || ym >= thisYm) return;
      const nums = ready[ym], sc = scoreMonth_(nums);
      const cells = MONTH_METRICS_.map(function (m) { return metricCell_(nums[m[0]], sc.metricPts[m[0]]); });
      const r = rows[ym];
      if (!r) {
        if (done[ym]) return; // finalized on the site before this tab existed
        sh.appendRow([ym, monthLabel_(ym), sc.pts.BLACK, sc.pts.GOLD, sc.pts.GREY, sc.pts.PURPLE].concat(cells, [mode === 'AUTO', '', stamp]));
        const at = sh.getLastRow();
        sh.getRange(at, 1).setNumberFormat('@').setValue(ym);
        sh.getRange(at, col('Approved')).insertCheckboxes();
        if (mode === 'AUTO') sh.getRange(at, col('Approved')).setValue(true);
        rows[ym] = { _row: at, Month: ym, Approved: mode === 'AUTO', Awarded: '' };
        waiting.push({ ym: ym, nums: nums, sc: sc });
        lines.push('Listed ' + ym);
        return;
      }
      if (String(r['Awarded'] || '').trim()) return;
      const was = [r['Attendance %'], r['No office referral %'], r['No core F %']].map(String);
      if (was.join('|') !== cells.join('|')) {
        sh.getRange(r._row, col('BLACK'), 1, 7).setValues([[sc.pts.BLACK, sc.pts.GOLD, sc.pts.GREY, sc.pts.PURPLE].concat(cells)]);
        sh.getRange(r._row, col('Updated')).setValue(stamp + ' (new upload)');
        if (mode !== 'AUTO' && ticked_(r['Approved'])) sh.getRange(r._row, col('Approved')).setValue(false); // new numbers need their own OK
        if (mode !== 'AUTO') r['Approved'] = false;
        lines.push('Updated ' + ym);
      }
    });

    // Award the ticked rows (every row in AUTO).
    Object.keys(rows).sort().forEach(function (ym) {
      const r = rows[ym];
      if (String(r['Awarded'] || '').trim()) return;
      if (done[ym]) { sh.getRange(r._row, col('Awarded')).setValue('Already finalized on the site'); return; }
      if (!(mode === 'AUTO' || ticked_(r['Approved'])) || !ready[ym]) return;
      const sc = scoreMonth_(ready[ym]);
      awardMonth_(ym, ready[ym], sc);
      done[ym] = true;
      sh.getRange(r._row, col('Awarded')).setValue(Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a'));
      awarded.push({ ym: ym, nums: ready[ym], sc: sc });
      lines.push('Awarded ' + ym + ': ' + SQUAD_KEYS_.map(function (s) { return s + ' +' + sc.pts[s]; }).join(', '));
    });
  } finally {
    lock.releaseLock();
  }
  awarded.forEach(function (a) {
    try { logAdminAction_({ name: 'Month Points', email: '', role: 'Automatic', via: '' }, 'Monthly points awarded', monthLabel_(a.ym) + ': ' + SQUAD_KEYS_.map(function (s) { return s + ' +' + a.sc.pts[s]; }).join(', ')); } catch (e) { /* the log never blocks points */ }
  });
  const newWaiting = waiting.filter(function (w) { return !awarded.some(function (a) { return a.ym === w.ym; }); });
  if (newWaiting.length) monthPointsEmail_(newWaiting, false, sh);
  if (awarded.length) monthPointsEmail_(awarded, true, sh);
  return lines;
}

// Adds one month to the site's finalized months, the same record the Finalize button saves.
// Called inside the script lock (clashSave takes the same lock, so a save can't land in between).
function awardMonth_(ym, nums, sc) {
  const res = loadAppData_('coc');
  const v = res.value || {};
  if (!Array.isArray(v.monthlyMetrics)) v.monthlyMetrics = [];
  if (finalizedYms_(v.monthlyMetrics)[ym]) return false;
  const label = monthLabel_(ym), now = new Date().toISOString();
  v.monthlyMetrics.push({
    id: Date.now(), month: label, ym: ym,
    attendance: nums.attendance, referral: nums.referral, grades: nums.grades,
    metricPts: sc.metricPts, pts: sc.pts, finalizedAt: now, by: 'Month Points',
  });
  if (!Array.isArray(v.history)) v.history = [];
  v.history.unshift({ type: 'metrics-finalized', label: label, pts: sc.pts, time: now });
  saveAppData_('coc', v, { skipEventsTab: true, skipMetricsTab: true });
  return true;
}

/**
 * clashSave (03_Web.gs) calls this before it stores a page's save:
 *   - a month Month Points awarded after that page loaded is put back (the page never had it), unless
 *     the page reset the season after it was awarded;
 *   - a month the page finalizes that is already finalized is refused, so no month counts twice.
 */
function keepAwardedMonths_(value) {
  const stored = storedBlob_().monthlyMetrics || [];
  if (!Array.isArray(value.monthlyMetrics)) value.monthlyMetrics = [];
  const mine = {}, storedIds = {};
  value.monthlyMetrics.forEach(function (m) { mine[m.id] = true; });
  stored.forEach(function (m) { storedIds[m.id] = true; });
  const storedYms = finalizedYms_(stored);
  value.monthlyMetrics.forEach(function (m) {
    const ym = m.ym || ymOf_(m.month);
    if (!storedIds[m.id] && ym && storedYms[ym]) throw new Error('"' + m.month + '" is already finalized (see the Month Points tab), so it was not added again. Reload the page.');
  });
  let resetAt = '';
  (value.history || []).forEach(function (h) { if (h && h.type === 'reset' && String(h.time || '') > resetAt) resetAt = String(h.time); });
  stored.forEach(function (m) {
    if (m.by !== 'Month Points' || mine[m.id]) return;
    if (resetAt && resetAt > String(m.finalizedAt || '')) return;
    value.monthlyMetrics.push(m);
  });
}

// ── EMAIL ───────────────────────────────────────────────────────────
function monthPointsEmail_(items, isAwarded, sh) {
  try {
    const to = String(getSetting_('MONTH_POINTS_EMAILS') || '').split(',').map(function (s) { return s.trim(); }).filter(String);
    if (!to.length) { const o = ownerEmail_(); if (o) to.push(o); }
    if (!to.length) return;
    const esc = function (t) { return String(t == null ? '' : t).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); };
    const link = SpreadsheetApp.getActiveSpreadsheet().getUrl() + '#gid=' + sh.getSheetId();
    const td = 'padding:4px 12px 4px 0;border-bottom:1px solid #eee';
    const blocks = items.map(function (it) {
      const head = '<tr style="color:#666"><td style="' + td + '"></td>' + SQUAD_KEYS_.map(function (s) { return '<td style="' + td + '">' + s + '</td>'; }).join('') + '</tr>';
      const body = MONTH_METRICS_.map(function (m) {
        return '<tr><td style="' + td + '">' + esc(m[2]) + '</td>' + SQUAD_KEYS_.map(function (s) {
          return '<td style="' + td + '">' + esc(it.nums[m[0]][s]) + '% <span style="color:#490e6f">(' + it.sc.metricPts[m[0]][s] + ')</span></td>';
        }).join('') + '</tr>';
      }).join('');
      const total = '<tr style="font-weight:bold"><td style="' + td + '">Points</td>' + SQUAD_KEYS_.map(function (s) { return '<td style="' + td + '">+' + it.sc.pts[s] + '</td>'; }).join('') + '</tr>';
      return '<h3 style="margin:16px 0 6px;color:#222">' + esc(monthLabel_(it.ym)) + '</h3><table style="border-collapse:collapse;font:14px Arial,sans-serif">' + head + body + total + '</table>';
    }).join('');
    const intro = isAwarded
      ? 'These monthly points are now on the scoreboard:'
      : 'A month\'s PowerSchool numbers are complete. Nothing counts until you tick <b>Approved</b> on its row of the <a href="' + link + '">Month Points tab</a> (awarded within 10 minutes).';
    const html = '<div style="font-family:Arial,sans-serif;max-width:620px;border-top:6px solid #490e6f;padding:16px">' +
      '<div style="font-size:12px;color:#490e6f;font-weight:bold;letter-spacing:1px">CLASH OF CLASSES · MONTH POINTS</div>' +
      '<p style="color:#333">' + intro + '</p>' + blocks +
      '<p style="color:#777;font-size:12px;margin-top:14px">Attendance = % of school days attended; No office referral = % of students with no new office intervention that month; No core F = % with no core F at the month\'s end. ' +
      'Highest 250, 2nd 125, 3rd 50, last 0. From Define a Climb-er\'s PowerSchool uploads (Squad Monthly tab). <a href="' + link + '">Month Points tab</a>.</p></div>';
    const names = items.map(function (it) { return monthLabel_(it.ym); }).join(', ');
    MailApp.sendEmail({ to: to.join(','), subject: (isAwarded ? 'Clash month points awarded: ' : 'Clash month points ready for your OK: ') + names, htmlBody: html, name: 'Clash of Classes' });
  } catch (e) { console.warn('Month Points email: ' + e.message); }
}

/** Sheet menu: run the Month Points check now and show what happened. */
function menuMonthPointsNow_() {
  const lines = runMonthPoints_();
  const text = lines.length ? lines.join('\n') : 'Nothing new: no finished month is waiting, or Squad Monthly does not have all four squads\' numbers yet.';
  try { SpreadsheetApp.getUi().alert('Month Points', text, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { console.log(text); }
  return text;
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_68_MonthPoints = 'f124af5aa7';
