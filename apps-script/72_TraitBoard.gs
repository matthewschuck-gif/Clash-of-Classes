/**
 * Clash of Classes -- Apps Script backend
 * File 72: the Trait Arcade on the big screens (Vivi / Vimi), two ways:
 *   1. LIVE PAGE  clashofclasses.org/traitboard  (= /exec?page=traitboard, TraitBoard.html)
 *      Full-screen 16:9. Rotates: Squad Trait Cup (this week) → Trait of the Month → Class vs class
 *      (when there are classes). Fetches new numbers every TRAIT_TV_REFRESH seconds. Use it anywhere
 *      that shows a web page: a Vivi web/URL source, a browser on the TV, or Insert › Web page.
 *      &slide=cup | tom | classes pins one slide; &seconds=N sets the rotation.
 *   2. GOOGLE SLIDES  menu › Trait Arcade › Make the Vivi slides: makes a deck "Trait Arcade · Vivi"
 *      (its ID goes in TRAIT_SLIDES_ID) and rewrites its slides every TRAIT_SLIDES_MINUTES (10) from the
 *      background timer. For screens that only play a Slides deck: share the deck, and loop it.
 * Both show squads, classes and (only when LEADERBOARD_NAMES is ON) first name + last initial.
 */

function serveTraitBoard_() {
  return HtmlService.createHtmlOutputFromFile('TraitBoard').setTitle('Trait Arcade · Clash of Classes')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** The board's numbers (public: squads, classes, and names only when LEADERBOARD_NAMES is ON). */
function clashTraitBoard() {
  if (!traitOn_()) return JSON.stringify({ on: false });
  const b = traitBoards_();
  b.on = true;
  b.cliff = traitFlag_('TRAIT_CLIFF', 'ON') ? cliffInfo_().image : '';
  b.refresh = Math.max(20, settingNum_('TRAIT_TV_REFRESH', 60));
  b.seconds = Math.max(5, settingNum_('TRAIT_TV_SECONDS', 14));
  b.link = siteUrl_().replace(/^https?:\/\//i, '') + '/arcade';
  return JSON.stringify(b);
}

// ── Google Slides version ─────────────────────────────────────────────
const TS_COLORS_ = { bg: '#0B0520', panel: '#1A0F3A', panel2: '#251552', grid: '#3B2A78', cyan: '#2DE2E6', magenta: '#FF3DF2', gold: '#FFE100', green: '#39FF88', red: '#FF4D6D', mid: '#C9BEF0', white: '#FFFFFF', ink: '#140A2E' };
const TS_SQUAD_ = { GOLD: '#FFD23F', PURPLE: '#B77CFF', GREY: '#C5C9D1', BLACK: '#9AA0AA' };

function menuTraitSlides_() {
  const ui = SpreadsheetApp.getUi();
  let id = String(getSetting_('TRAIT_SLIDES_ID') || '').trim();
  if (!id) {
    const deck = SlidesApp.create('Trait Arcade · Vivi');
    id = deck.getId();
    setSettingValue_('TRAIT_SLIDES_ID', id);
  }
  updateTraitSlides_(true);
  ui.alert('Vivi slides are ready', 'Deck: https://docs.google.com/presentation/d/' + id + '/edit\n\nIt updates itself every ' + settingNum_('TRAIT_SLIDES_MINUTES', 10) + ' minutes. Share it with whoever runs the screens (view only is enough), then add it to Vivi and set it to loop. Put the bit.ly link in TRAIT_SLIDES_LINK so the menu can show it.', ui.ButtonSet.OK);
}

function maybeTraitSlides_() {
  const id = String(getSetting_('TRAIT_SLIDES_ID') || '').trim();
  if (!id || !traitOn_()) return;
  const props = PropertiesService.getScriptProperties(), last = Number(props.getProperty('trait-slides-at')) || 0;
  if (Date.now() - last < Math.max(5, settingNum_('TRAIT_SLIDES_MINUTES', 10)) * 60000) return;
  props.setProperty('trait-slides-at', String(Date.now()));
  updateTraitSlides_(false);
}

// Rewrites the deck: slide 1 Squad Trait Cup, slide 2 Trait of the Month, then Class vs class (if any),
// then Look-for of the week (when TRAIT_WEEK_FOCUS is ON).
function updateTraitSlides_(force) {
  const id = String(getSetting_('TRAIT_SLIDES_ID') || '').trim();
  if (!id) return;
  const deck = SlidesApp.openById(id), b = traitBoards_();
  const W = deck.getPageWidth(), H = deck.getPageHeight(), k = W / 960; // design grid: 960 × 540
  const want = 2 + (b.classes.length ? 1 : 0) + (b.focus ? 1 : 0);
  let slides = deck.getSlides();
  while (slides.length < want) { deck.appendSlide(SlidesApp.PredefinedLayout.BLANK); slides = deck.getSlides(); }
  while (slides.length > want) { slides[slides.length - 1].remove(); slides = deck.getSlides(); }
  slides.forEach(function (s) { s.getPageElements().forEach(function (e) { e.remove(); }); s.getBackground().setSolidFill(TS_COLORS_.bg); });
  const box = function (s, x, y, w, h, fill, line) { const r = s.insertShape(SlidesApp.ShapeType.ROUND_RECTANGLE, x * k, y * k, Math.max(1, w) * k, h * k); if (fill) r.getFill().setSolidFill(fill); else r.getFill().setTransparent(); if (line) { r.getBorder().getLineFill().setSolidFill(line); r.getBorder().setWeight(2); } else r.getBorder().setTransparent(); return r; };
  const text = function (s, str, x, y, w, h, size, color, opts) {
    opts = opts || {};
    const t = s.insertTextBox(String(str), x * k, y * k, w * k, h * k), st = t.getText().getTextStyle();
    st.setFontFamily(opts.px ? 'Press Start 2P' : 'Chakra Petch').setFontSize(size * k).setForegroundColor(color).setBold(!opts.px);
    if (opts.right) t.getText().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.END);
    if (opts.center) t.getText().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
    t.setContentAlignment(SlidesApp.ContentAlignment.MIDDLE);
    return t;
  };
  const header = function (s, title, color, sub) { box(s, 0, 0, 960, 60, TS_COLORS_.panel); box(s, 0, 58, 960, 2, TS_COLORS_.magenta); text(s, title, 24, 10, 560, 40, 18, color, { px: true }); text(s, sub, 560, 10, 380, 40, 12, TS_COLORS_.mid, { right: true }); };
  const nice = function (n) { return Number(n || 0).toLocaleString('en-US'); };
  const cap = function (s) { return s.charAt(0) + s.slice(1).toLowerCase(); };
  // 1 · Squad Trait Cup (this week)
  let s = slides[0];
  header(s, 'TRAIT ARCADE · SQUAD CUP', TS_COLORS_.gold, 'Week of ' + b.weekOf + ' · ' + b.tomName + ' pays ×' + b.mult);
  const max = Math.max(1, b.week[0] ? b.week[0].score : 1);
  b.week.forEach(function (q, i) {
    const y = 90 + i * 95, c = TS_SQUAD_[q.squad] || TS_COLORS_.white;
    text(s, String(i + 1), 24, y + 18, 50, 50, 30, i === 0 ? TS_COLORS_.gold : TS_COLORS_.mid, { px: true });
    text(s, q.squad, 90, y, 300, 30, 14, c, { px: true });
    box(s, 90, y + 36, 640, 30, TS_COLORS_.panel);
    box(s, 90, y + 36, Math.round(640 * (q.score / max)) || 4, 30, c);
    text(s, nice(q.score), 745, y + 30, 150, 40, 18, TS_COLORS_.white, { px: true });
    text(s, q.move > 0 ? '▲' + q.move : q.move < 0 ? '▼' + (-q.move) : '–', 890, y + 30, 60, 40, 12, q.move > 0 ? TS_COLORS_.green : q.move < 0 ? TS_COLORS_.red : TS_COLORS_.mid, { px: true });
  });
  text(s, (b.per100 ? 'Evened out for squad size · ' : '') + 'Best score per student per game this week', 24, 470, 600, 24, 11, TS_COLORS_.mid);
  text(s, 'PLAY: ' + siteUrl_().replace(/^https?:\/\//i, '') + '/arcade', 24, 496, 600, 30, 12, TS_COLORS_.cyan, { px: true });
  text(s, 'Updated ' + b.at, 760, 496, 180, 30, 10, TS_COLORS_.mid, { right: true });
  // 2 · Trait of the Month
  s = slides[1];
  header(s, 'TRAIT OF THE MONTH', TS_COLORS_.green, b.tomName + ' · ' + b.tomTrait);
  b.lookFors.slice(0, 5).forEach(function (lf, i) { box(s, 24, 80 + i * 58, 400, 48, TS_COLORS_.panel2, TS_COLORS_.cyan); text(s, lf.toUpperCase(), 40, 84 + i * 58, 380, 40, 11, TS_COLORS_.cyan, { px: true }); });
  text(s, 'SQUAD CUP · THIS MONTH', 460, 72, 480, 30, 11, TS_COLORS_.gold, { px: true });
  const cmax = Math.max(1, b.cup[0] ? b.cup[0].score : 1);
  b.cup.forEach(function (q, i) { const y = 108 + i * 44, c = TS_SQUAD_[q.squad] || TS_COLORS_.white; text(s, cap(q.squad), 460, y, 110, 30, 14, c); box(s, 570, y + 6, 260, 20, TS_COLORS_.panel); box(s, 570, y + 6, Math.round(260 * q.score / cmax) || 4, 20, c); text(s, nice(q.score), 836, y, 110, 30, 12, TS_COLORS_.white, { px: true }); });
  text(s, 'BADGES EARNED', 460, 290, 480, 30, 11, TS_COLORS_.gold, { px: true });
  b.badges.forEach(function (x, i) { const y = 326 + i * 40, c = [TS_COLORS_.cyan, TS_COLORS_.magenta, TS_COLORS_.green][i]; text(s, x.level + ' · ' + x.name, 460, y, 160, 30, 13, c); box(s, 620, y + 6, 240, 20, TS_COLORS_.panel); box(s, 620, y + 6, Math.round(240 * x.pct / 100) || 4, 20, c); text(s, x.pct + '%', 866, y, 80, 30, 12, TS_COLORS_.white, { px: true }); });
  if (b.top.length) text(s, 'TOP RUN: ' + nice(b.top[0].score) + ' · ' + (b.top[0].who ? b.top[0].who + ' · ' : '') + cap(b.top[0].squad), 24, 470, 920, 30, 12, TS_COLORS_.gold, { px: true });
  text(s, 'Updated ' + b.at, 760, 496, 180, 30, 10, TS_COLORS_.mid, { right: true });
  // 3 · Class vs class
  if (b.classes.length) {
    s = slides[2];
    header(s, 'CLASS VS CLASS', TS_COLORS_.cyan, b.tomName + ' · average of each player\'s best');
    const amax = Math.max(1, b.classes[0].avg);
    b.classes.forEach(function (c, i) { const y = 84 + i * 66; text(s, String(i + 1), 24, y + 8, 50, 40, 22, i === 0 ? TS_COLORS_.gold : TS_COLORS_.mid, { px: true }); text(s, c.teacher + (c.name ? ' · ' + c.name : ''), 80, y, 520, 30, 16, TS_COLORS_.white); box(s, 80, y + 34, 640, 18, TS_COLORS_.panel); box(s, 80, y + 34, Math.round(640 * c.avg / amax) || 4, 18, TS_COLORS_.cyan); text(s, nice(c.avg), 730, y + 20, 140, 36, 14, TS_COLORS_.gold, { px: true }); text(s, c.players + ' players', 860, y + 20, 90, 36, 10, TS_COLORS_.mid); });
  }
  // Look-for of the week
  if (b.focus) {
    const f = b.focus;
    s = slides[want - 1];
    header(s, 'LOOK-FOR OF THE WEEK', TS_COLORS_.gold, b.tomName + ' · week ' + f.week + ' of ' + f.of);
    box(s, 24, 80, 440, 360, TS_COLORS_.panel2, TS_COLORS_.gold);
    text(s, 'THIS WEEK WE\'RE LOOKING FOR', 44, 92, 400, 30, 12, TS_COLORS_.cyan);
    text(s, (f.lf || 'Every look-for').toUpperCase(), 44, 130, 400, 90, 20, TS_COLORS_.gold, { px: true });
    text(s, f.lf ? f.meaning || '' : 'Review week: show all of ' + b.tomTrait + '.', 44, 226, 400, 130, 15, TS_COLORS_.white);
    if (f.lf && f.bonus) text(s, 'Each right answer on it pays +' + f.bonus + ' bonus Pebble' + (f.bonus === 1 ? '' : 's') + '.', 44, 370, 400, 50, 12, TS_COLORS_.mid);
    text(s, 'SQUAD RACE · RIGHT ANSWERS', 490, 80, 450, 30, 11, TS_COLORS_.gold, { px: true });
    const fmax = Math.max(1, f.race[0] ? f.race[0].score : 1);
    f.race.forEach(function (q, i) { const y = 120 + i * 80, c = TS_SQUAD_[q.squad] || TS_COLORS_.white; text(s, q.squad, 490, y, 300, 30, 13, c, { px: true }); box(s, 490, y + 36, 330, 24, TS_COLORS_.panel); box(s, 490, y + 36, Math.round(330 * q.score / fmax) || 4, 24, c); text(s, nice(q.score), 830, y + 30, 120, 36, 16, TS_COLORS_.white, { px: true }); });
    text(s, 'Updated ' + b.at, 760, 496, 180, 30, 10, TS_COLORS_.mid, { right: true });
  }
  deck.saveAndClose();
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_72_TraitBoard = '';

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_72_TraitBoard = '3bbc5a3416';
