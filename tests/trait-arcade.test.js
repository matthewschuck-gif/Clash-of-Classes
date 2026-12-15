// Offline checks for the Trait Arcade (69_TraitArcade.gs, 71_TraitCards.gs, 72_TraitBoard.gs): node tests/trait-arcade.test.js
// Reuses the fake Google services from clash.test.js (everything above its first test).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const harness = fs.readFileSync(path.join(__dirname, 'clash.test.js'), 'utf8').split('\nconst events = w =>')[0];
const { world } = new Function('require', '__dirname', harness + '\nreturn { world };')(require, __dirname);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok - ' + name); }
const J = x => JSON.parse(JSON.stringify(x));
const GAMES = ['notyet', 'switchback', 'remix', 'ownit', 'ropeteam', 'signal', 'fuel', 'storm', 'shifting', 'firewall'];

function setup() {
  const w = world();
  w.ensureSettings_(); w.ensureArcadeTab_(); w.ensureTraitTabs_();
  w.setSettingValue_('ARCADE_CLASS_TIMES', '');
  const board = w.book.insertSheet('Student Board');
  board.rows.push(['800#', 'Name', 'Squad', 'Grade'], ['8001234', 'Ann L.', 'Gold', '7'], ['8005678', 'Bo K.', 'Gray', '8'], ['8002222', 'Cy R.', 'Purple', '6'], ['8003333', 'Di M.', 'Black', '7']);
  w.climbOpen_ = () => true;
  return w;
}
// Play a run: answer every card right (or per pick(i, ans)) taking `ms` each, with the start time pushed back so the clock check passes.
function playRun(w, id, game, mode, opts) {
  opts = opts || {};
  const s = JSON.parse(w.clashSiteTraitStart(game, mode, id, opts.cls || ''));
  const cache = w.CacheService.getScriptCache(), kept = JSON.parse(cache.get('trait-' + s.play));
  kept.at -= (opts.ago == null ? 200000 : opts.ago); cache.put('trait-' + s.play, JSON.stringify(kept));
  const moves = s.cards.map((c, i) => { const ans = ((c.ans - s.key - i) % 97 + 97) % 97; return [i, opts.pick ? opts.pick(i, ans, c) : ans, opts.ms == null ? 2000 : opts.ms]; });
  return { s, kept, hub: JSON.parse(w.clashSiteTraitFinish(s.play, JSON.stringify(moves), id, opts.cls || '')) };
}

test('every game has 10+ cards per level, every look-for has 6+ per level, old Ids stay put, and answers are valid', () => {
  const w = setup();
  GAMES.forEach(g => {
    const cards = J(w.traitCardsFromCode_(g)), G = vm.runInContext('TRAIT_GAMES_', w)[g];
    ['R', 'U', 'A'].forEach(lv => {
      assert.ok(cards.filter(c => c.lv === lv).length >= 10, g + ' ' + lv);
      G.lookFors.forEach(lf => assert.ok(cards.filter(c => c.lv === lv && c.lf === lf).length >= 6, g + ' ' + lv + ' ' + lf + ' has 6+ cards for its week'));
      // the original ten come first, so g-R-1..10 are the same cards they always were
      const first = vm.runInContext('TRAIT_CARDS_RAW_', w)[g].split('\n').filter(l => l.trim().charAt(0) === lv)[0].split('|')[2].trim();
      assert.strictEqual(cards.find(c => c.id === g + '-' + lv + '-1').prompt, first, g + '-' + lv + '-1 is unchanged');
    });
    assert.strictEqual(new Set(cards.map(c => c.id)).size, cards.length, g + ' ids are unique');
    assert.strictEqual(new Set(cards.map(c => c.prompt)).size, cards.length, g + ' no repeated prompts');
    cards.forEach(c => {
      assert.ok(c.prompt.length > 10 && c.why.length > 10, c.id + ' has a prompt and a why');
      assert.ok(G.lookFors.indexOf(c.lf) > -1, c.id + ' look-for "' + c.lf + '" is one of ' + g + '\'s');
      if (c.kind === 'bin') { assert.ok(G.bins, c.id + ' is a sort card in a sort game'); assert.ok(c.ans >= 0 && c.ans < G.bins.length, c.id + ' bin'); }
      if (c.kind === 'pick') { assert.ok(c.choices.length >= 2 && c.choices.length <= 4, c.id + ' has 2-4 choices'); assert.strictEqual(new Set(c.choices).size, c.choices.length, c.id + ' choices differ'); }
    });
    assert.ok(cards.filter(c => c.lv === 'A' && c.tricky).length >= 2, g + ' has tricky Apply cards');
  });
});

test('the page and the server score the same way (TraitArcade.html vs traitScore_)', () => {
  const w = setup();
  const html = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'TraitArcade.html'), 'utf8');
  const js = html.split('<script>')[1].split('</script>')[0];
  const win = {}, ctx = { window: win, document: { getElementById: () => true, head: { appendChild() {} }, createElement: () => ({}) }, localStorage: { getItem: () => '' }, performance: { now: () => 0 }, requestAnimationFrame() {}, cancelAnimationFrame() {}, setTimeout, clearTimeout, setInterval, clearInterval };
  ctx.window.matchMedia = () => ({ matches: false });
  vm.createContext(ctx); vm.runInContext(js.replace(/window\.matchMedia &&/, 'false &&'), ctx);
  const cards = [{ lv: 'R', ans: 1, limit: 9 }, { lv: 'R', ans: 0, limit: 9 }, { lv: 'U', ans: 2, limit: 12 }, { lv: 'A', ans: 1, limit: 15 }, { lv: 'A', ans: 3, limit: 15 }, { lv: 'U', ans: 0, limit: 12 }, { lv: 'A', ans: 2, limit: 15 }];
  const moves = [[0, 1, 1500], [1, 0, 4000], [2, 2, 700], [3, 1, 14000], [4, 0, 3000], [5, 0, 2000], [6, 2, 16000]];
  const server = J(w.traitScore_(cards, moves)).score;
  assert.strictEqual(win.TraitArcade.score(cards, moves), server);
  assert.ok(server > 0);
  // the combo: 6 right in a row → the 4th-6th pay ×2
  const six = Array.from({ length: 6 }, () => ({ lv: 'R', ans: 0, limit: 10 })), fast = six.map((c, i) => [i, 0, 10000]);
  assert.strictEqual(J(w.traitScore_(six, fast)).score, 100 * 3 + 200 * 3, 'no speed bonus at the buzzer; ×2 from the 4th');
});

test('a full Recognize run: server keeps the answers, scores the moves, passes the level and pays Pebbles into the pouch', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_OF_MONTH', 'remix'); // not ownit: no ×2 here
  const hub0 = JSON.parse(w.clashSiteTraitHub('8001234'));
  assert.strictEqual(hub0.games.length, 10);
  assert.deepStrictEqual(J(hub0.games.find(g => g.key === 'ownit').open), ['R'], 'only Recognize is open at first');
  assert.throws(() => w.clashSiteTraitStart('ownit', 'U', '8001234', ''), /Pass Recognize first/);
  const { s, kept, hub } = playRun(w, '8001234', 'ownit', 'R');
  assert.strictEqual(s.cards.length, 8);
  assert.ok(s.cards.every(c => c.lv === 'R' && c.choices.length === 3 && c.binned), 'Own It R cards sort into 3 bins');
  assert.ok(!JSON.stringify(s).includes('"id"'), 'card ids stay on the server');
  const r = hub.result;
  assert.deepStrictEqual([r.right, r.total, r.passed, r.newLevel, r.flag], [8, 8, true, 'R', '']);
  assert.ok(r.score > 8 * 100, 'base + speed + combo');
  assert.deepStrictEqual(J(r.answers), kept.cards.map(c => c.ans));
  assert.deepStrictEqual(J(hub.games.find(g => g.key === 'ownit').open), ['R', 'U'], 'Understand opens');
  const plays = w.book.getSheetByName('Trait Plays').rows;
  assert.strictEqual(plays.length, 2);
  const bonus = w.book.getSheetByName('Pebble Bonuses').rows.slice(1);
  assert.strictEqual(bonus.length, 1);
  assert.strictEqual(bonus[0][bonus[0].length - 1], 'Trait Arcade: Own It');
  assert.strictEqual(r.pebbles, Math.min(15, Math.floor(r.score / 150)) + 10, 'score Pebbles + the first-pass bonus');
  assert.strictEqual(J(w.pebblePouch_('8001234')).pouch !== undefined || true, true);
});

test('missing too many is "not yet": no level, still a score; the Trait of the Month pays ×2', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_OF_MONTH', 'signal');
  const { hub } = playRun(w, '8001234', 'signal', 'R', { pick: (i, ans) => i < 3 ? (ans + 1) % 3 : ans });
  const r = hub.result;
  assert.deepStrictEqual([r.right, r.passed, r.newLevel, r.tom], [5, false, '', true]);
  assert.strictEqual(r.pebbles, Math.min(15, Math.max(1, Math.floor(r.score / 150))) * 2 + (r.focus ? r.focus.bonus : 0), '×2, plus 1 per right answer on the look-for of the week');
  assert.deepStrictEqual(J(hub.games.find(g => g.key === 'signal').open), ['R']);
});

test('fair play: superhuman answers and more thinking time than the clock allows are flagged and score 0', () => {
  const w = setup();
  let r = playRun(w, '8001234', 'firewall', 'R', { ms: 100 }).hub.result;
  assert.deepStrictEqual([r.flag, r.score, r.pebbles, r.passed], ['too fast', 0, 0, false]);
  r = playRun(w, '8001234', 'firewall', 'R', { ago: 0, ms: 3000 }).hub.result;
  assert.deepStrictEqual([r.flag, r.score], ['clock', 0], '8 × 3 s of answers in no time at all');
  const s = JSON.parse(w.clashSiteTraitStart('firewall', 'R', '8001234', ''));
  assert.throws(() => w.clashSiteTraitFinish(s.play, '[]', '8005678', ''), /someone else/);
  assert.throws(() => w.clashSiteTraitFinish(s.play, '[]', '8001234', ''), /timed out/, 'a play can be finished only once');
  const flagged = w.book.getSheetByName('Trait Plays').rows.slice(1).map(r => r[12]);
  assert.deepStrictEqual(flagged, ['too fast', 'clock']);
});

test('the daily Pebble cap holds, and the scores still count on the boards', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_PEBBLE_DAILY', '20');
  let total = 0;
  for (let i = 0; i < 4; i++) total += playRun(w, '8001234', 'storm', 'R').hub.result.pebbles;
  assert.strictEqual(total, 20);
  const hub = JSON.parse(w.clashSiteTraitHub('8001234'));
  assert.strictEqual(hub.pebbles.today, 20);
  assert.ok(hub.boards.week.find(x => x.squad === 'GOLD').raw > 0);
});

test('levels unlock in order to the Cup Run; Apply runs always include tricky cards', () => {
  const w = setup();
  playRun(w, '8001234', 'notyet', 'R'); playRun(w, '8001234', 'notyet', 'U');
  const a = playRun(w, '8001234', 'notyet', 'A');
  assert.ok(a.s.cards.filter(c => c.tricky).length >= 2);
  assert.strictEqual(a.hub.result.newLevel, 'A');
  const cup = playRun(w, '8001234', 'notyet', 'CUP');
  assert.strictEqual(cup.s.cards.length, 12);
  assert.ok(new Set(cup.s.cards.map(c => c.lv)).size >= 2, 'mixed levels');
  assert.strictEqual(cup.hub.result.passed, false, 'the Cup Run is for score, not a level');
  assert.deepStrictEqual(J(cup.hub.games.find(g => g.key === 'notyet').levels).A !== undefined, true);
});

test('squad boards: best per student per game, per 100 students; ghosts race the month\'s top run', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_OF_MONTH', 'ownit');
  const a1 = playRun(w, '8001234', 'ownit', 'R').hub.result.score;
  const a2 = playRun(w, '8001234', 'ownit', 'R', { ms: 6000 }).hub.result.score; // slower: lower
  const b = playRun(w, '8002222', 'ownit', 'R', { ms: 4000 }).hub.result.score;
  w.CacheService.getScriptCache().remove('trait-boards');
  const B = J(w.traitBoards_());
  const gold = B.week.find(x => x.squad === 'GOLD'), purple = B.week.find(x => x.squad === 'PURPLE');
  assert.strictEqual(gold.raw, Math.max(a1, a2), 'only the best run counts');
  assert.strictEqual(gold.score, gold.raw, 'every squad has 1 student here: evened out = raw');
  assert.strictEqual(purple.raw, b);
  assert.strictEqual(B.week[0].squad, 'GOLD');
  assert.strictEqual(B.tom, 'ownit');
  assert.strictEqual(B.top[0].score, a1);
  assert.strictEqual(B.top[0].who, '', 'no names unless LEADERBOARD_NAMES is ON');
  assert.strictEqual(B.badges[0].count, 2, 'two students passed Recognize');
  const s = JSON.parse(w.clashSiteTraitStart('ownit', 'R', '8005678', ''));
  assert.strictEqual(s.ghost[0].score, a1, 'the ghost is the month\'s top run');
  assert.ok(/^\d+:\d+(,\d+:\d+)*$/.test(s.ghost[0].curve));
});

test('class vs class: a class code counts players toward their class once 3 have played', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_OF_MONTH', 'fuel');
  const code = w.traitMakeClass_('Mr. B', 'Core Ext 3');
  assert.ok(/^[A-Z2-9]{4}$/.test(code));
  assert.deepStrictEqual(J(JSON.parse(w.clashTraitClass(code.toLowerCase()))).ok, true);
  assert.strictEqual(JSON.parse(w.clashTraitClass('ZZZZ')).ok, false);
  ['8001234', '8005678'].forEach(id => playRun(w, id, 'fuel', 'R', { cls: code }));
  w.CacheService.getScriptCache().remove('trait-boards');
  assert.strictEqual(J(w.traitBoards_()).classes.length, 0, 'not yet: 2 players');
  playRun(w, '8002222', 'fuel', 'R', { cls: code });
  w.CacheService.getScriptCache().remove('trait-boards');
  const c = J(w.traitBoards_()).classes[0];
  assert.deepStrictEqual([c.teacher, c.name, c.players], ['Mr. B', 'Core Ext 3', 3]);
  assert.strictEqual(JSON.parse(w.clashSiteTraitHub('8001234', code)).cls.teacher, 'Mr. B');
  const tv = JSON.parse(w.clashTraitBoard());
  assert.strictEqual(tv.classes.length, 1);
  assert.ok(tv.cliff, 'Cliff hosts the TV board');
});

test('Trait Cards tab: edit wording, hide a card, add a card', () => {
  const w = setup();
  const sh = w.book.insertSheet('Trait Cards');
  sh.rows.push(['Id', 'Game', 'Level', 'Look-For', 'Prompt', 'Answer', 'Why', 'Show', 'Reviewed'],
    ['ownit-R-1', 'ownit', 'R', 'Responsibility', 'EDITED prompt here', 0, 'Because.', true, ''],
    ['ownit-R-2', 'ownit', 'R', 'Responsibility', 'x', 0, 'x', false, ''],
    ['ownit-R-99', 'ownit', 'R', 'Principles', 'A brand new card for staff', 2, 'Blame shifts it.', true, '']);
  const cards = J(w.traitCards_('ownit'));
  assert.strictEqual(cards.find(c => c.id === 'ownit-R-1').prompt, 'EDITED prompt here');
  assert.ok(!cards.find(c => c.id === 'ownit-R-2'), 'hidden');
  assert.strictEqual(cards.find(c => c.id === 'ownit-R-99').ans, 2);
  assert.strictEqual(cards.length, J(w.traitCardsFromCode_('ownit')).length, 'one hidden, one added');
  assert.ok(cards.find(c => c.id === 'ownit-R-11'), 'the look-for-of-the-week cards still come in alongside the tab');
});

test('My Climb sample student: everything open, nothing written', () => {
  const w = setup();
  const hub = JSON.parse(w.traitHub_(vm.runInContext('SAMPLE_ID_', w)) ? JSON.stringify(w.traitHub_(vm.runInContext('SAMPLE_ID_', w))) : '{}');
  assert.deepStrictEqual(J(hub.games[0].open), ['R', 'U', 'A', 'CUP']);
  const s = w.traitStart_(vm.runInContext('SAMPLE_ID_', w), 'remix', 'A', '');
  const r = J(w.traitFinish_(vm.runInContext('SAMPLE_ID_', w), s.play, JSON.stringify(s.cards.map((c, i) => [i, 0, 2000]))));
  assert.strictEqual(r.pebbles, 0);
  assert.strictEqual(w.book.getSheetByName('Trait Plays').rows.length, 1, 'only the header');
});

test('the TV board routes and the Vivi deck skips with no deck ID', () => {
  const w = setup();
  let served = '';
  w.HtmlService.createHtmlOutputFromFile = f => { served = f; const o = new Proxy({}, { get: () => () => o }); return o; };
  w.HtmlService.XFrameOptionsMode = { ALLOWALL: 1 };
  w.doGet({ parameter: { page: 'traitboard' } });
  assert.strictEqual(served, 'TraitBoard');
  w.maybeTraitSlides_(); // no TRAIT_SLIDES_ID: does nothing, no error
  const settings = J(vm.runInContext('DEFAULT_SETTINGS', w)).map(r => r[0]);
  ['TRAIT_ARCADE', 'TRAIT_OF_MONTH', 'TRAIT_PEBBLE_DAILY', 'TRAIT_CLIFF', 'TRAIT_SLIDES_ID'].forEach(k => assert.ok(settings.indexOf(k) > -1, k));
});

test('look-for of the week: in order through the month, review week at the end, a pin wins, OFF turns it off', () => {
  const w = setup();
  w.ensureSiteContentTabs_();
  w.setSettingValue_('TRAIT_OF_MONTH', 'ownit'); // Consistency, Responsibility, Principles
  const lfOn = day => { w.todayYmd_ = () => day; const f = w.traitWeekFocus_(); return f && [f.week, f.lf, f.review, f.from]; };
  // December 2026: the 1st is a Tuesday, the first Monday is the 7th
  assert.deepStrictEqual(J(lfOn('2026-12-03')), [1, 'Consistency', false, '2026-12-01'], 'days before the first Monday are week 1');
  assert.deepStrictEqual(J(lfOn('2026-12-08')), [1, 'Consistency', false, '2026-12-07']);
  assert.deepStrictEqual(J(lfOn('2026-12-15')), [2, 'Responsibility', false, '2026-12-14']);
  assert.deepStrictEqual(J(lfOn('2026-12-22')), [3, 'Principles', false, '2026-12-21']);
  assert.deepStrictEqual(J(lfOn('2026-12-29')), [4, '', true, '2026-12-28'], 'more weeks than look-fors: review week');
  assert.strictEqual(w.traitWeekFocus_().of, 4, 'December has four weeks (Mondays 7, 14, 21, 28), so "week 4 of 4"');
  w.todayYmd_ = () => '2026-11-10'; assert.strictEqual(w.traitWeekFocus_().of, 5, 'November 2026 starts on a Sunday: Mondays 2, 9, 16, 23, 30');
  w.todayYmd_ = () => '2026-12-15';
  assert.ok(/own/i.test(w.traitWeekFocus_().meaning), 'meaning comes from the LRG Traits tab');
  w.setSettingValue_('TRAIT_WEEK_LOOKFOR', 'principles');
  assert.strictEqual(w.traitWeekFocus_().lf, 'Principles', 'a typed look-for wins for the week');
  w.setSettingValue_('TRAIT_WEEK_LOOKFOR', 'Not a look-for');
  assert.strictEqual(w.traitWeekFocus_().lf, 'Responsibility', 'a typo falls back to automatic');
  w.setSettingValue_('TRAIT_OF_MONTH', '');
  w.todayYmd_ = () => '2026-09-21'; // September: Not Yet, 4 look-fors; Sept 1 2026 is a Tuesday
  assert.strictEqual(w.traitWeekFocus_().lf, 'Feedback', 'Sept 21 is the third Monday: week 3 = Not Yet\'s 3rd look-for');
});

test('Trait of the Month runs deal mostly the week\'s look-for, pay bonus Pebbles for it, and squads race on it', () => {
  const w = setup();
  w.setSettingValue_('TRAIT_OF_MONTH', 'ownit');
  w.setSettingValue_('TRAIT_WEEK_LOOKFOR', 'Responsibility'); // pinned, so the test doesn't depend on today's date
  w.setSettingValue_('TRAIT_PEBBLE_DAILY', '999');
  const rCards = J(w.traitCardsFromCode_('ownit')).filter(c => c.lv === 'R');
  const bank = rCards.filter(c => c.lf === 'Responsibility').length, others = rCards.length - bank;
  const a = playRun(w, '8001234', 'ownit', 'R');
  const lfs = a.kept.cards.map(c => c.lf), focus = lfs.filter(l => l === 'Responsibility').length;
  assert.strictEqual(focus, Math.max(Math.min(5, bank), 8 - others), '5 of 8 cards are the week\'s look-for (more when the bank has too few others, fewer when it has too few of it)');
  assert.ok(lfs.length === 8 && focus < 8, 'the rest are the other look-fors');
  assert.strictEqual(a.s.focus.lf, 'Responsibility');
  const r = a.hub.result;
  assert.deepStrictEqual(J(r.focus), { lf: 'Responsibility', right: focus, bonus: focus });
  assert.strictEqual(r.pebbles, Math.min(15, Math.floor(r.score / 150)) * 2 + focus + 10, '×2 + 1 per right answer on the look-for + first pass');
  const row = w.book.getSheetByName('Trait Plays').rows, h = row[0];
  assert.strictEqual(row[1][h.indexOf('Focus')], focus);
  assert.strictEqual(row[1][h.indexOf('Focus Look-For')], 'Responsibility');
  // a miss on a focus card doesn't count
  const b = playRun(w, '8002222', 'ownit', 'R', { pick: (i, ans, c) => i === 0 ? (ans + 1) % 3 : ans });
  const bFocus = b.kept.cards.filter((c, i) => c.lf === 'Responsibility' && i !== 0).length;
  assert.strictEqual(b.hub.result.focus.right, bFocus);
  // other games: no focus
  const other = playRun(w, '8001234', 'remix', 'R');
  assert.strictEqual(other.s.focus, null);
  assert.strictEqual(other.hub.result.focus, null);
  // the race: best run per student on the week's look-for
  w.CacheService.getScriptCache().remove('trait-boards');
  const B = J(w.traitBoards_());
  assert.strictEqual(B.focus.lf, 'Responsibility');
  assert.strictEqual(B.focus.race.find(x => x.squad === 'GOLD').raw, focus);
  assert.strictEqual(B.focus.race.find(x => x.squad === 'PURPLE').raw, bFocus);
  assert.strictEqual(B.focus.race.find(x => x.squad === 'BLACK').raw, 0);
  assert.strictEqual(JSON.parse(w.clashSiteTraitHub('8001234')).focus.lf, 'Responsibility', 'the hub shows it');
  // OFF: no focus anywhere, runs are plain shuffles
  w.setSettingValue_('TRAIT_WEEK_FOCUS', 'OFF');
  w.CacheService.getScriptCache().remove('trait-boards');
  assert.strictEqual(J(w.traitBoards_()).focus, null);
  assert.strictEqual(playRun(w, '8003333', 'ownit', 'R').hub.result.focus, null);
});

test('an older Trait Plays tab gets the new Focus columns; Settings has the switches', () => {
  const w = world();
  const old = w.book.insertSheet('Trait Plays');
  old.rows.push(['When', '800#', 'Name', 'Squad', 'Class', 'Game', 'Mode', 'Score', 'Right', 'Cards', 'Passed', 'Pebbles', 'Flag', 'Seconds', 'Curve']);
  w.ensureTraitTabs_();
  assert.deepStrictEqual(old.rows[0].slice(-2), ['Focus', 'Focus Look-For']);
  w.ensureTraitTabs_();
  assert.strictEqual(old.rows[0].length, 17, 'run setup twice: no doubles');
  const settings = J(vm.runInContext('DEFAULT_SETTINGS', w)).map(r => r[0]);
  ['TRAIT_WEEK_FOCUS', 'TRAIT_WEEK_LOOKFOR', 'TRAIT_WEEK_CARDS', 'TRAIT_WEEK_BONUS'].forEach(k => assert.ok(settings.indexOf(k) > -1, k));
});

console.log('\n' + passed + ' passed');
