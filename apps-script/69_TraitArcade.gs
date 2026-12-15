/**
 * Clash of Classes -- Apps Script backend
 * File 69: the TRAIT ARCADE. Ten competitive games, one per Mountaineer Mindset trait, inside the
 * Arcade (main site by 800#, and My Climb). Each game is a gym with three levels on the EMS
 * proficiency scale, built from that trait's look-fors (cards: 71_TraitCards.gs):
 *   R Recognize → U Understand → A Apply → CUP (a mixed run for the monthly Trait Cup)
 * Pass a level with TRAIT_PASS_PERCENT (80%) of its cards right to open the next one.
 *
 * FAIR PLAY: the server picks the cards (a seeded shuffle) and keeps the answers. The page sends
 * back only the moves (which card, which choice, how many ms), and the server scores them itself.
 * Answers faster than TRAIT_MIN_MS, or more time used than the clock allows, are flagged and score 0
 * (Admin › Pebble watch lists flagged runs). Pebbles have a daily cap (TRAIT_PEBBLE_DAILY).
 *
 * SCORE per right answer: (level base + speed bonus) × combo. Base R 100, U 150, A 200; speed bonus
 * up to half the base for answering fast; combo ×1 → ×4, up one step every 3 right in a row, back to
 * ×1 on a miss. A miss or a timeout scores 0. The page shows the same math the server uses.
 *
 * PEBBLES (same pouch as the rest of the Arcade): score / TRAIT_PEBBLE_RATE, at least 1, at most
 * ARCADE_PEBBLE_MAX, ×TRAIT_CUP_MULT for the Trait of the Month, plus TRAIT_PASS_PEBBLES the first
 * time a level is passed. Written to Pebble Bonuses (From "Trait Arcade: <game>"), so cash-ins and
 * the Pebble Shop just work. Trait games are free: no tokens. They stay open in class time when
 * TRAIT_CLASS_OPEN is ON (they are part of the Mindset lesson and Core Extension).
 *
 * COMPETITION
 *   Squad vs squad weekly: each student's best score per game this week, added up per squad
 *     (evened out for squad size when TRAIT_SQUAD_PER100 is ON: each total × average squad size ÷ that squad's size).
 *   Monthly Trait Cup: the Trait of the Month (TRAIT_OF_MONTH, or the Mindset calendar) pays ×2 and
 *     has its own squad cup, top runs and badge counts. Boards reset each month; the Hall of Fame keeps
 *     every game's all-time best.
 *   Look-for of the week (TRAIT_WEEK_FOCUS): each week of the month spotlights the next look-for of
 *     the Trait of the Month, in order. That game's runs deal mostly its cards (TRAIT_WEEK_CARDS of 8),
 *     each right answer on it pays TRAIT_WEEK_BONUS extra Pebbles, and squads race on those right
 *     answers all week (board resets Monday). The hub, the run briefing and the Vivi board show it.
 *   Ghost races: every run races the month's top run on that game and level, and your own best.
 *   Class vs class: a teacher makes a class code (menu, or the Trait Classes tab); students who type
 *     it count toward that class (the average of its players' best Cup-game scores this month).
 * TABS: Trait Plays, Trait Levels, Trait Classes, Trait Cards (optional edits). Vivi board: 72_TraitBoard.gs.
 */

const TRAIT_GAMES_ = {
  notyet:     { name: 'Not Yet',        month: 'SEP', trait: 'Continual Learning & Growth Mindset', short: 'Growth Mindset',      accent: '#39FF88', style: 'climb',  blurb: 'Walk under the right hold, charge your jump, and land it. Too weak or too strong just means "not yet." Try again.', lookFors: ['Awareness', 'Mindset', 'Feedback', 'Persistence'] },
  switchback: { name: 'Switchback',     month: 'OCT', trait: 'Critical Thinking & Problem-Solving', short: 'Critical Thinking',   accent: '#2DE2E6', style: 'trail',  blurb: 'Run the trail and steer into the right branch before it splits, through gather, analyze, solve, act, reflect.', lookFors: ['Gathering Information', 'Analyzing Information', 'Identifying Solutions', 'Taking Action', 'Reflecting'] },
  remix:      { name: 'Remix Rush',     month: 'NOV', trait: 'Creativity & Innovation',             short: 'Creativity',          accent: '#FF3DF2', style: 'remix',  blurb: 'Sling yourself into the idea that best fits the brief. Every hit adds a part to your creation.', lookFors: ['Original Ideas', 'Techniques', 'Iteration', 'Implementation'] },
  ownit:      { name: 'Own It',         month: 'DEC', trait: 'Honesty, Integrity & Responsibility', short: 'Integrity',           accent: '#39FF88', style: 'sort',   blurb: 'Ride the crane and drop each case in the right bin: own it, excuse, or blame. Shady is rooting for blame.', lookFors: ['Consistency', 'Responsibility', 'Principles'], bins: ['Own It', 'Excuse', 'Blame'], keys: ['←', '↓', '→'] },
  ropeteam:   { name: 'Rope Team',      month: 'JAN', trait: 'Collaboration & Teamwork',            short: 'Teamwork',            accent: '#FFB02E', style: 'rope',   blurb: 'Your team holds the rope. Swing, let go at the right moment, and land on the ledge with the best team call.', lookFors: ['Collaboration', 'Dynamics', 'Compromise', 'Accountability'] },
  signal:     { name: 'Signal Fire',    month: 'FEB', trait: 'Communication & Empathy',             short: 'Communication',       accent: '#FF8A3D', style: 'chat',   blurb: 'The beam sweeps the peaks. Fire the signal when it is on the reply that really listens.', lookFors: ['Active Listening', 'Meaningful Inquiry', 'Audience', 'Clear Purpose'] },
  fuel:       { name: 'Fuel the Trek',  month: 'MAR', trait: 'Healthy Living, Wellness & Self-Awareness', short: 'Healthy Living', accent: '#39FF88', style: 'meters', blurb: 'Catch the capsule that fuels the trek, dodge the pinecones, and fill your four trek meters.', lookFors: ['Self-Awareness', 'Emotional Regulation', 'Physical Health & Safety', 'Goal Setting & Management'] },
  storm:      { name: 'Storm Runner',   month: 'APR', trait: 'Resilience & Grit',                   short: 'Resilience',          accent: '#BB8EF5', style: 'runner', blurb: 'Run the ridge through the storm, jump the debris, and be in the right lane when you hit the gate.', lookFors: ['Dedication', 'Perseverance', 'Reflection'] },
  shifting:   { name: 'Shifting Trail', month: 'MAY', trait: 'Adaptability & Flexibility',          short: 'Adaptability',        accent: '#2DE2E6', style: 'catch',  blurb: 'The portals keep moving. Read the change and step into the right one anyway.', lookFors: ['Perspectives', 'Adjustments', 'Frame of Mind'] },
  firewall:   { name: 'Firewall',       month: 'JUN', trait: 'Digital Literacy & Tech Proficiency', short: 'Digital Citizen',     accent: '#4DA3FF', style: 'sort',   blurb: 'Packets fly at your firewall. Aim, fire, and tag the right one before it hits. Shady is hacking in.', lookFors: ['Respectful Language', 'Safe Practices', 'Reviews Content'], bins: ['Block', 'Flag', 'Check', 'Allow'], keys: ['1', '2', '3', '4'] },
};
const TRAIT_ORDER_ = ['notyet', 'switchback', 'remix', 'ownit', 'ropeteam', 'signal', 'fuel', 'storm', 'shifting', 'firewall'];
const TRAIT_LEVELS_ = ['R', 'U', 'A'];
const TRAIT_LEVEL_NAMES_ = { R: 'Recognize', U: 'Understand', A: 'Apply', CUP: 'Cup Run' };
const TRAIT_BASE_ = { R: 100, U: 150, A: 200 };
const TRAIT_PLAY_HEADERS_ = ['When', '800#', 'Name', 'Squad', 'Class', 'Game', 'Mode', 'Score', 'Right', 'Cards', 'Passed', 'Pebbles', 'Flag', 'Seconds', 'Curve', 'Focus', 'Focus Look-For'];
const TRAIT_LEVEL_HEADERS_ = ['800#', 'Game', 'Level', 'When'];
const TRAIT_CLASS_HEADERS_ = ['Code', 'Teacher', 'Class', 'Show', 'Made'];
const TRAIT_CARD_HEADERS_ = ['Id', 'Game', 'Level', 'Look-For', 'Prompt', 'Answer', 'Why', 'Show', 'Reviewed'];

function traitOn_() { return String(getSetting_('TRAIT_ARCADE') || 'ON').toUpperCase() !== 'OFF'; }

// Game art: each squad creature cut off its backdrop (assets/trait/hero/<squad>-<stage>[f].png) plus Cliff.
const TRAIT_ART_ = ART_BASE_.replace('/ready-to-go-live/', '/main/') + 'trait/'; // ART_BASE_: 16_Me.gs
// The creature this student plays as: their squad's animal at the stage they've reached (and show), in their
// version. The winter version stands on a rock, so the game uses the plain one for it.
function traitHero_(id, sample) {
  let squad = sample ? 'GOLD' : '', stage = sample ? 2 : 1, version = 1;
  try {
    const r = sample ? null : boardRows_().filter(function (x) { return id800_(x['800#']) === id; })[0];
    if (r) {
      squad = squadOf_(r['Squad']);
      stage = stageFor_(climbXp_({ bills: boardNumber_(r['Trait Dough Bills']), mindset: boardNumber_(r['Mindset Summits']), star: boardNumber_(r['STAR Growth Points']),
        shoutouts: boardNumber_(r['Shout-outs']), buddy: boardNumber_(r['Ambassador Buddies']), streak: boardNumber_(r['Streak (weeks)']), journal: boardNumber_(r['Trail Journal Growth']) }));
    }
    if (!sample && SQUAD_KEYS_.indexOf(squad) === -1) {
      const st = sheetRows_('Students').filter(function (x) { return id800_(x['800#']) === id; })[0];
      if (st) squad = squadOf_(st['Squad']);
    }
    if (!sample) sheetRows_('Avatars').forEach(function (a) {
      if (id800_(a['800#']) !== id) return;
      let l = {}; try { l = JSON.parse(String(a['Look'] || '{}')); } catch (e) { l = {}; }
      version = versionOf_(l);
      stage = Math.min(stage, Math.max(1, Number(l.show) || stage));
    });
  } catch (e) { /* no board yet: the default creature */ }
  if (SQUAD_KEYS_.indexOf(squad) === -1) squad = 'GOLD';
  const s = squad.toLowerCase(), suf = version === 2 ? 'f' : '';
  return { squad: squad, stage: stage, art: TRAIT_ART_ + 'hero/' + s + '-' + stage + suf + '.png',
    team: [1, 2].map(function (n) { return TRAIT_ART_ + 'hero/' + s + '-' + n + (n === 1 ? 'f' : '') + '.png'; }) };
}
function traitFlag_(k, def) { return String(getSetting_(k) || def).toUpperCase() !== 'OFF'; }

// ── Cards ──────────────────────────────────────────────────────────────
// { id, game, lv, lf, prompt, kind: 'bin'|'pick'|'lookfor', ans (bin #), choices (right first), why, tricky }
function parseTraitLine_(game, line, n) {
  const p = String(line).split('|');
  if (p.length < 4) return null;
  const lv = p[0].trim().toUpperCase(), ans = String(p[3] || '').trim(), whyRaw = String(p[4] || '').trim();
  const c = { id: game + '-' + lv + '-' + n, game: game, lv: lv, lf: p[1].trim(), prompt: p[2].trim(), why: whyRaw.replace(/^!/, ''), tricky: /^!/.test(whyRaw) };
  if (TRAIT_LEVELS_.indexOf(lv) === -1) return null;
  if (/^\d+$/.test(ans)) { c.kind = 'bin'; c.ans = Number(ans); }
  else if (ans.indexOf('~') > -1) { c.kind = 'pick'; c.choices = ans.split('~').map(function (s) { return s.trim(); }).filter(String); }
  else c.kind = 'lookfor';
  return c;
}
function traitCardsFromCode_(game) {
  // the original 30, then the look-for-of-the-week scenarios (numbered after them, so old Ids never move)
  const raw = (TRAIT_CARDS_RAW_[game] || '') + '\n' + ((typeof TRAIT_CARDS_WEEK_ !== 'undefined' && TRAIT_CARDS_WEEK_[game]) || ''), count = { R: 0, U: 0, A: 0 }, out = [];
  raw.split('\n').forEach(function (line) {
    if (!line.trim()) return;
    const lv = line.trim().charAt(0).toUpperCase();
    if (count[lv] === undefined) return;
    count[lv]++;
    const c = parseTraitLine_(game, line.trim(), count[lv]);
    if (c) out.push(c);
  });
  return out;
}
// The code's cards with the Trait Cards tab on top (same Id = edited; new Id = added; Show unticked = hidden).
function traitCards_(game) {
  const base = traitCardsFromCode_(game), byId = {};
  base.forEach(function (c) { byId[c.id] = c; });
  const needReview = String(getSetting_('TRAIT_REQUIRE_REVIEW') || 'OFF').toUpperCase() === 'ON';
  const reviewed = {};
  sheetRows_('Trait Cards').forEach(function (r) {
    if (String(r['Game'] || '').trim() !== game) return;
    const id = String(r['Id'] || '').trim();
    if (!id) return;
    const line = [r['Level'], r['Look-For'], r['Prompt'], r['Answer'], r['Why']].map(function (x) { return String(x == null ? '' : x).replace(/\|/g, '/'); }).join('|');
    const c = parseTraitLine_(game, line, 0);
    if (!c) return;
    c.id = id;
    c.hidden = r['Show'] !== '' && !ticked_(r['Show']);
    byId[id] = c;
    reviewed[id] = ticked_(r['Reviewed']);
  });
  return Object.keys(byId).map(function (k) { return byId[k]; }).filter(function (c) { return !c.hidden && (!needReview || reviewed[c.id]); });
}

// ── Seeded shuffles (the server and the ghost agree on a course) ───────
function traitRng_(seed) {
  let a = seed >>> 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function traitShuffle_(list, rnd) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

// One card as the page sees it: { choices, ans } where ans is the right choice's place (kept on the server).
function traitServe_(g, c, rnd, level) {
  const G = TRAIT_GAMES_[g];
  if (c.kind === 'bin') return { choices: G.bins.slice(), ans: c.ans, binned: true };
  let list;
  if (c.kind === 'pick') list = c.choices.slice(0, 4);
  else list = [c.lf].concat(traitShuffle_(G.lookFors.filter(function (x) { return x !== c.lf; }), rnd).slice(0, G.bins ? G.lookFors.length - 1 : 2));
  const right = list[0], mixed = traitShuffle_(list, rnd);
  return { choices: mixed, ans: mixed.indexOf(right), binned: false };
}
function traitLimit_(lv) { return Math.max(4, settingNum_('TRAIT_SECONDS_' + lv, { R: 9, U: 12, A: 15 }[lv] || 12)); }

// Score one move list against the cards. Both the server and the page use this math.
function traitScore_(cards, moves) {
  let score = 0, right = 0, streak = 0, t = 0;
  const curve = [];
  cards.forEach(function (c, i) {
    const m = moves[i];
    if (!m) return;
    const ms = Math.max(0, Number(m[2]) || 0), lim = c.limit * 1000;
    t += Math.min(ms, lim);
    if (Number(m[1]) === c.ans && ms <= lim) {
      const mult = Math.min(4, 1 + Math.floor(streak / 3)), base = TRAIT_BASE_[c.lv] || 100;
      score += Math.round((base + Math.round((base / 2) * Math.max(0, 1 - ms / lim))) * mult);
      right++; streak++;
    } else streak = 0;
    curve.push(Math.round(t / 100) + ':' + score);
  });
  return { score: score, right: right, curve: curve.join(','), ms: t };
}

// ── The student ───────────────────────────────────────────────────────
function traitOfMonth_() {
  const pick = String(getSetting_('TRAIT_OF_MONTH') || '').trim().toLowerCase();
  if (TRAIT_GAMES_[pick]) return pick;
  const mon = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][Number(todayYmd_().slice(5, 7)) - 1];
  const hit = TRAIT_ORDER_.filter(function (k) { return TRAIT_GAMES_[k].month === mon; })[0];
  return hit || 'firewall'; // summer: the bonus trait
}

// ── Look-for of the week (TRAIT_WEEK_FOCUS) ──────────────────────────
// The Trait of the Month's look-fors, one per week, in order: the week of the month's first Monday
// (and any days before it) is week 1, the next Monday starts week 2, and so on. A month with more
// weeks than look-fors ends with a review week (all of them, no single focus). TRAIT_WEEK_LOOKFOR
// pins one by name for the whole week instead. Meaning = that skill's line on the LRG Traits tab.
function traitWeekFocus_() {
  if (!traitFlag_('TRAIT_WEEK_FOCUS', 'ON')) return null;
  const game = traitOfMonth_(), G = TRAIT_GAMES_[game], today = todayYmd_(), first = today.slice(0, 8) + '01';
  let monday = mondayOf_(first);
  if (monday < first) monday = ymdShift_(monday, 7);
  let n = 0;
  for (let d = monday; d <= today && n < 6; d = ymdShift_(d, 7)) n++;
  const idx = Math.max(0, n - 1);
  const pin = String(getSetting_('TRAIT_WEEK_LOOKFOR') || '').trim().toLowerCase();
  const pinned = G.lookFors.filter(function (l) { return l.toLowerCase() === pin; })[0];
  const lf = pinned || G.lookFors[idx] || '';
  let meaning = '';
  if (lf) try {
    (siteTraits_() || []).forEach(function (t) { t.skills.forEach(function (s) { if (!meaning && s.label.toLowerCase() === lf.toLowerCase()) meaning = s.desc; }); });
  } catch (e) { /* no LRG Traits tab: no meaning line */ }
  const thisMon = mondayOf_(today), last = today.slice(0, 8) + ('0' + new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate()).slice(-2);
  let weeks = 0;
  for (let d = monday; d <= last && weeks < 6; d = ymdShift_(d, 7)) weeks++;
  return { game: game, name: G.name, trait: G.trait, lf: lf, meaning: meaning, week: idx + 1, of: Math.max(weeks, idx + 1), review: !lf,
    from: thisMon < first ? first : thisMon, cards: Math.max(0, settingNum_('TRAIT_WEEK_CARDS', 5)), bonus: Math.max(0, settingNum_('TRAIT_WEEK_BONUS', 1)) };
}
// Put `want` cards of look-for lf into the first `n` of a shuffled list (the rest stay mixed), then reshuffle.
function traitFocusDeck_(shuffled, n, lf, want, rnd) {
  // scenario cards first: a "which look-for is this?" card's answer is always the week's look-for
  const on = shuffled.filter(function (c) { return c.lf === lf && c.kind !== 'lookfor'; }).concat(shuffled.filter(function (c) { return c.lf === lf && c.kind === 'lookfor'; })), off = shuffled.filter(function (c) { return c.lf !== lf; });
  const take = on.slice(0, Math.min(want, n));
  return traitShuffle_(take.concat(off.slice(0, n - take.length)).concat(on.slice(take.length)).slice(0, n), rnd);
}
function traitLevelsOf_(id) {
  const out = {};
  sheetRows_('Trait Levels').forEach(function (r) { if (id800_(r['800#']) !== id) return; const g = String(r['Game']); (out[g] = out[g] || {})[String(r['Level'])] = String(r['When'] || '').slice(0, 10); });
  return out;
}
function traitModesOpen_(lv, sample) {
  if (sample || String(getSetting_('TRAIT_UNLOCK_ALL') || 'OFF').toUpperCase() === 'ON') return ['R', 'U', 'A', 'CUP'];
  lv = lv || {};
  const open = ['R'];
  if (lv.R) open.push('U');
  if (lv.U) open.push('A');
  if (lv.A) open.push('CUP');
  return open;
}
function traitPebblesToday_(id) {
  const today = todayYmd_();
  return sheetRows_('Trait Plays').filter(function (p) { return id800_(p['800#']) === id && String(p['When']).slice(0, 10) === today; })
    .reduce(function (n, p) { return n + (Number(p['Pebbles']) || 0); }, 0);
}
function traitClassName_(code) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return null;
  const r = sheetRows_('Trait Classes').filter(function (x) { return String(x['Code']).trim().toUpperCase() === code && (x['Show'] === '' || ticked_(x['Show'])); })[0];
  return r ? { code: code, teacher: String(r['Teacher'] || ''), name: String(r['Class'] || '') } : null;
}

function ensureTraitTabs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [['Trait Plays', TRAIT_PLAY_HEADERS_], ['Trait Levels', TRAIT_LEVEL_HEADERS_], ['Trait Classes', TRAIT_CLASS_HEADERS_]].forEach(function (t) {
    const have = ss.getSheetByName(t[0]);
    if (have) { // add any newer columns (Focus, Focus Look-For) to a tab made before them
      const last = Math.max(1, have.getLastColumn()), h = have.getRange(1, 1, 1, last).getValues()[0].map(function (x) { return String(x).trim(); });
      const missing = t[1].filter(function (k) { return h.indexOf(k) === -1; });
      if (missing.length) have.getRange(1, last + 1, 1, missing.length).setValues([missing]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
      return;
    }
    const sh = ss.insertSheet(t[0]);
    sh.getRange(1, 1, 1, t[1].length).setValues([t[1]]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
}

/** The Trait Arcade for one student: games, levels, bests, Pebbles today, and the boards. */
function traitHub_(id, cls) {
  const sample = id === SAMPLE_ID_, lv = sample ? {} : traitLevelsOf_(id), tom = traitOfMonth_(), month = todayYmd_().slice(0, 7);
  const best = {}, bestMonth = {};
  if (!sample) sheetRows_('Trait Plays').forEach(function (p) {
    if (id800_(p['800#']) !== id || ticked_(p['Flag'])) return;
    const g = String(p['Game']), s = Number(p['Score']) || 0;
    best[g] = Math.max(best[g] || 0, s);
    if (String(p['When']).slice(0, 7) === month) bestMonth[g] = Math.max(bestMonth[g] || 0, s);
  });
  const ct = arcadeClassTime_(), classOpen = traitFlag_('TRAIT_CLASS_OPEN', 'ON');
  const c = traitClassName_(cls);
  return {
    on: true, cliff: traitFlag_('TRAIT_CLIFF', 'ON') ? cliffInfo_() : null, tom: tom, focus: traitWeekFocus_(), art: TRAIT_ART_, hero: traitHero_(id, sample),
    villains: { shady: ART_BASE_ + 'monster-shady.jpg', troll: ART_BASE_ + 'monster-tardy-troll.jpg', litter: ART_BASE_ + 'monster-litter-beast.jpg' }, mult: settingNum_('TRAIT_CUP_MULT', 2), pass: settingNum_('TRAIT_PASS_PERCENT', 80), sample: sample,
    closed: !sample && ct.closed && !classOpen ? ct.until : '',
    pebbles: { today: sample ? 0 : traitPebblesToday_(id), cap: settingNum_('TRAIT_PEBBLE_DAILY', 40) },
    cls: c ? { code: c.code, name: c.name, teacher: c.teacher } : null,
    games: TRAIT_ORDER_.map(function (k) {
      const G = TRAIT_GAMES_[k];
      return { key: k, name: G.name, month: G.month, trait: G.trait, short: G.short, accent: G.accent, style: G.style, blurb: G.blurb, lookFors: G.lookFors, bins: G.bins || null, keys: G.keys || null,
        levels: lv[k] || {}, open: traitModesOpen_(lv[k], sample), best: best[k] || 0, bestMonth: bestMonth[k] || 0, tom: k === tom };
    }),
    boards: traitBoards_(),
  };
}

// ── Start / finish ───────────────────────────────────────────────────
function traitStart_(id, game, mode, cls) {
  if (!traitOn_()) throw new Error('The Trait Arcade is closed right now.');
  const G = TRAIT_GAMES_[game];
  if (!G) throw new Error('Pick a game.');
  mode = String(mode || 'R').toUpperCase();
  if (['R', 'U', 'A', 'CUP'].indexOf(mode) === -1) throw new Error('Pick a level.');
  const sample = id === SAMPLE_ID_;
  const ct = arcadeClassTime_();
  if (!sample && ct.closed && !traitFlag_('TRAIT_CLASS_OPEN', 'ON')) throw new Error('It\'s class time, so the Arcade is resting. It opens again at ' + ct.until + '.');
  if (traitModesOpen_(sample ? null : traitLevelsOf_(id)[game], sample).indexOf(mode) === -1)
    throw new Error(mode === 'CUP' ? 'Pass Apply to open the Cup Run.' : 'Pass ' + TRAIT_LEVEL_NAMES_[TRAIT_LEVELS_[TRAIT_LEVELS_.indexOf(mode) - 1]] + ' first to open ' + TRAIT_LEVEL_NAMES_[mode] + '.');
  const all = traitCards_(game);
  const seed = Math.floor(Math.random() * 2147483647), rnd = traitRng_(seed);
  // This week's look-for: most cards in a Trait-of-the-Month run come from it (TRAIT_WEEK_CARDS of every 8).
  const wf = traitWeekFocus_(), focusLf = wf && wf.lf && wf.game === game ? wf.lf : '';
  let deck;
  if (mode === 'CUP') {
    const n = Math.max(6, settingNum_('TRAIT_CUP_CARDS', 12));
    deck = focusLf ? traitFocusDeck_(traitShuffle_(all, rnd), n, focusLf, Math.round(wf.cards * n / 8), rnd) : traitShuffle_(all, rnd).slice(0, n);
  } else {
    const pool = all.filter(function (c) { return c.lv === mode; });
    const n = Math.max(4, settingNum_('TRAIT_RUN_CARDS', 8));
    // Apply always includes tricky cards: at least TRAIT_TRICKY_MIN when the bank has them.
    let pick = focusLf ? traitFocusDeck_(traitShuffle_(pool, rnd), n, focusLf, Math.round(wf.cards * n / 8), rnd) : traitShuffle_(pool, rnd).slice(0, n);
    if (mode === 'A') {
      const want = settingNum_('TRAIT_TRICKY_MIN', 2), have = pick.filter(function (c) { return c.tricky; }).length;
      // swap in tricky cards of the week's look-for first, and swap out other look-fors first
      const spare = pool.filter(function (c) { return c.tricky && pick.indexOf(c) === -1; }).sort(function (a, b) { return (b.lf === focusLf ? 1 : 0) - (a.lf === focusLf ? 1 : 0); });
      for (let i = 0; i < want - have && spare[i]; i++) {
        const plain = pick.filter(function (c) { return !c.tricky && c.lf !== focusLf; }).pop() || pick.filter(function (c) { return !c.tricky; }).pop();
        if (!plain) break; pick[pick.indexOf(plain)] = spare[i];
      }
    }
    deck = pick;
  }
  if (deck.length < 4) throw new Error('This level needs more cards. Ask an adult to check the Trait Cards tab.');
  const served = deck.map(function (c) { const s = traitServe_(game, c, rnd, c.lv); return { id: c.id, lv: c.lv, lf: c.lf, prompt: c.prompt, why: c.why, tricky: c.tricky, kind: c.kind, choices: s.choices, ans: s.ans, binned: s.binned, limit: traitLimit_(c.lv) }; });
  const play = Utilities.getUuid().replace(/-/g, '');
  const kept = { id: id, game: game, mode: mode, cls: (traitClassName_(cls) || {}).code || '', at: Date.now(), focus: focusLf, cards: served.map(function (c) { return { lv: c.lv, ans: c.ans, limit: c.limit, id: c.id, lf: c.lf }; }) };
  CacheService.getScriptCache().put('trait-' + play, JSON.stringify(kept), 1800);
  // The page gets each card's answer folded with a per-play key, so it can light the right bin at once.
  const key = (seed % 7) + 3;
  return { play: play, game: game, mode: mode, key: key, cards: served.map(function (c, i) { const o = Object.assign({}, c); o.ans = (c.ans + key + i) % 97; delete o.id; return o; }), ghost: traitGhost_(game, mode, id), pass: settingNum_('TRAIT_PASS_PERCENT', 80),
    focus: focusLf ? { lf: focusLf, meaning: wf.meaning, week: wf.week, bonus: wf.bonus } : null };
}

// The month's top run on this game + mode (anyone), and your own best: [{ who, curve }].
function traitGhost_(game, mode, id) {
  const month = todayYmd_().slice(0, 7);
  let top = null, mine = null;
  sheetRows_('Trait Plays').forEach(function (p) {
    if (String(p['Game']) !== game || String(p['Mode']) !== mode || ticked_(p['Flag']) || !String(p['Curve'] || '')) return;
    const s = Number(p['Score']) || 0;
    if (String(p['When']).slice(0, 7) === month && (!top || s > top.score)) top = { score: s, curve: String(p['Curve']), squad: squadOf_(p['Squad']) };
    if (id800_(p['800#']) === id && (!mine || s > mine.score)) mine = { score: s, curve: String(p['Curve']) };
  });
  const out = [];
  if (top) out.push({ who: 'Top run · ' + top.squad.charAt(0) + top.squad.slice(1).toLowerCase(), score: top.score, curve: top.curve });
  if (mine && (!top || mine.curve !== top.curve)) out.push({ who: 'Your best', score: mine.score, curve: mine.curve });
  return out;
}

function traitFinish_(id, play, movesJson) {
  const cache = CacheService.getScriptCache(), raw = cache.get('trait-' + play);
  if (!raw) throw new Error('That run timed out. Start a new one.');
  const p = JSON.parse(raw);
  cache.remove('trait-' + play);
  if (p.id !== id) throw new Error('That run belongs to someone else.');
  let moves = [];
  try { moves = JSON.parse(String(movesJson || '[]')); } catch (e) { moves = []; }
  if (!Array.isArray(moves)) moves = [];
  moves = moves.slice(0, p.cards.length).map(function (m, i) { return Array.isArray(m) ? [i, Number(m[1]), Math.max(0, Math.floor(Number(m[2]) || 0))] : [i, -1, 0]; });
  // Fair play: no superhuman answers, and no more thinking time than really passed.
  const minMs = settingNum_('TRAIT_MIN_MS', 300), wall = Date.now() - p.at;
  let flag = '';
  if (moves.some(function (m) { return m[1] >= 0 && m[2] < minMs; })) flag = 'too fast';
  const r = traitScore_(p.cards, moves);
  if (!flag && r.ms > wall + 3000) flag = 'clock';
  const score = flag ? 0 : r.score, right = flag ? 0 : r.right, total = p.cards.length;
  const done = moves.length === total;
  const passed = !flag && p.mode !== 'CUP' && done && right / total * 100 >= settingNum_('TRAIT_PASS_PERCENT', 80);
  const sample = id === SAMPLE_ID_, G = TRAIT_GAMES_[p.game], tom = traitOfMonth_() === p.game;
  // Right answers on this week's look-for (fixed when the run started), in time: the weekly squad race and bonus Pebbles.
  const focusLf = String(p.focus || '');
  const focusRight = flag || !focusLf ? 0 : p.cards.filter(function (c, i) { const m = moves[i]; return c.lf === focusLf && m && m[1] === c.ans && m[2] <= c.limit * 1000; }).length;
  const focusBonus = focusRight * Math.max(0, settingNum_('TRAIT_WEEK_BONUS', 1));
  let pebbles = 0, capped = false, newLevel = '', passBonus = 0;
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    if (!sample) {
      ensureTraitTabs_(); ensureArcadeTab_();
      const lv = traitLevelsOf_(id)[p.game] || {};
      if (passed && !lv[p.mode]) {
        newLevel = p.mode; passBonus = Math.max(0, settingNum_('TRAIT_PASS_PEBBLES', 10));
        appendByHeader_('Trait Levels', { '800#': id, 'Game': p.game, 'Level': p.mode, 'When': todayYmd_() });
      }
      if (score > 0 && pebblesOn_()) {
        pebbles = Math.max(1, Math.min(Math.max(1, settingNum_('ARCADE_PEBBLE_MAX', 15)), Math.floor(score / Math.max(1, settingNum_('TRAIT_PEBBLE_RATE', 150)))));
        if (tom) pebbles = Math.round(pebbles * Math.max(1, settingNum_('TRAIT_CUP_MULT', 2)));
        pebbles += focusBonus;
      }
      pebbles += passBonus;
      const room = Math.max(0, settingNum_('TRAIT_PEBBLE_DAILY', 40) - traitPebblesToday_(id));
      if (pebbles > room) { pebbles = room; capped = true; }
      const b = boardRows_().filter(function (x) { return id800_(x['800#']) === id; })[0] || {};
      const when = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
      appendByHeader_('Trait Plays', { 'When': when, '800#': id, 'Name': String(b['Name'] || ''), 'Squad': squadOf_(b['Squad']), 'Class': p.cls, 'Game': p.game, 'Mode': p.mode,
        'Score': score, 'Right': right, 'Cards': total, 'Passed': passed, 'Pebbles': pebbles, 'Flag': flag, 'Seconds': Math.round(wall / 1000), 'Curve': flag ? '' : r.curve,
        'Focus': focusLf ? focusRight : '', 'Focus Look-For': focusLf });
      if (pebbles > 0) appendByHeader_('Pebble Bonuses', { 'When': when, '800#': id, 'Squad': squadOf_(b['Squad']), 'Pebbles': pebbles, 'From': 'Trait Arcade: ' + G.name });
      CacheService.getScriptCache().remove('trait-boards');
    }
  } finally { lock.releaseLock(); }
  return { game: p.game, mode: p.mode, score: score, right: right, total: total, passed: passed, newLevel: newLevel, pebbles: pebbles, passBonus: passBonus, capped: capped, flag: flag, tom: tom,
    focus: focusLf ? { lf: focusLf, right: focusRight, bonus: pebblesOn_() && !sample && score > 0 ? focusBonus : 0 } : null,
    answers: p.cards.map(function (c) { return c.ans; }) };
}

// ── Boards (cached a minute; the Vivi board and every hub share them) ──
function traitBoards_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('trait-boards');
  if (hit) return JSON.parse(hit);
  const names = String(getSetting_('LEADERBOARD_NAMES') || 'OFF').toUpperCase() === 'ON';
  const today = todayYmd_(), mon = mondayOf_(today), lastMon = ymdShift_(mon, -7), month = today.slice(0, 7), tom = traitOfMonth_();
  const plays = sheetRows_('Trait Plays').filter(function (p) { return !ticked_(p['Flag']) && (Number(p['Score']) || 0) > 0; });
  const sizes = { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 }, nameOf = {};
  boardRows_().forEach(function (b) { const s = squadOf_(b['Squad']); if (sizes[s] !== undefined) sizes[s]++; nameOf[id800_(b['800#'])] = shortName_(String(b['Name'] || '')); });
  const per100 = traitFlag_('TRAIT_SQUAD_PER100', 'ON'); // ON = evened out for squad size (scaled to the average squad)
  const filled = Object.keys(sizes).filter(function (s) { return sizes[s] > 0; }), avgSize = filled.length ? filled.reduce(function (n, s) { return n + sizes[s]; }, 0) / filled.length : 0;
  // best per student per game in a window → squad sums
  function squadSums(from, to, onlyGame) {
    const best = {};
    plays.forEach(function (p) {
      const d = String(p['When']).slice(0, 10);
      if (d < from || d >= to || (onlyGame && String(p['Game']) !== onlyGame)) return;
      const k = id800_(p['800#']) + '|' + p['Game'] + '|' + squadOf_(p['Squad']);
      best[k] = Math.max(best[k] || 0, Number(p['Score']) || 0);
    });
    const sum = { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 }, players = { BLACK: {}, GOLD: {}, GREY: {}, PURPLE: {} };
    Object.keys(best).forEach(function (k) { const parts = k.split('|'), s = parts[2]; if (sum[s] === undefined) return; sum[s] += best[k]; players[s][parts[0]] = 1; });
    return Object.keys(sum).map(function (s) {
      const raw = sum[s], n = sizes[s] || 0;
      return { squad: s, raw: raw, score: per100 && n ? Math.round(raw * avgSize / n) : raw, players: Object.keys(players[s]).length };
    }).sort(function (a, b) { return b.score - a.score; });
  }
  const week = squadSums(mon, '9999'), last = squadSums(lastMon, mon);
  const lastRank = {}; last.forEach(function (x, i) { if (x.raw) lastRank[x.squad] = i; });
  week.forEach(function (x, i) { x.move = lastRank[x.squad] === undefined ? 0 : lastRank[x.squad] - i; });
  const monthStart = month + '-01', cup = squadSums(monthStart, '9999', tom);
  // top runs this month on the Trait of the Month (best per student)
  const bestTom = {};
  plays.forEach(function (p) {
    if (String(p['Game']) !== tom || String(p['When']).slice(0, 7) !== month) return;
    const id = id800_(p['800#']), s = Number(p['Score']) || 0;
    if (!bestTom[id] || s > bestTom[id].score) bestTom[id] = { score: s, squad: squadOf_(p['Squad']), cls: String(p['Class'] || '') };
  });
  const top = Object.keys(bestTom).sort(function (a, b) { return bestTom[b].score - bestTom[a].score; }).slice(0, 5)
    .map(function (id) { return { who: names ? (nameOf[id] || '') : '', squad: bestTom[id].squad, score: bestTom[id].score }; });
  // badges: share of students with each level of the Trait of the Month
  const lv = { R: {}, U: {}, A: {} };
  sheetRows_('Trait Levels').forEach(function (r) { if (String(r['Game']) === tom && lv[String(r['Level'])]) lv[String(r['Level'])][id800_(r['800#'])] = 1; });
  const total = Math.max(1, Object.keys(nameOf).length);
  const badges = TRAIT_LEVELS_.map(function (k) { const n = Object.keys(lv[k]).length; return { level: k, name: TRAIT_LEVEL_NAMES_[k], count: n, pct: Math.min(100, Math.round(n * 100 / total)) }; });
  // class vs class: average of each player's best Trait-of-the-Month score this month
  const classes = {}, minPlayers = Math.max(1, settingNum_('TRAIT_CLASS_MIN', 3));
  Object.keys(bestTom).forEach(function (id) { const c = bestTom[id].cls; if (!c) return; (classes[c] = classes[c] || []).push(bestTom[id].score); });
  const classInfo = {};
  sheetRows_('Trait Classes').forEach(function (r) { classInfo[String(r['Code']).trim().toUpperCase()] = { teacher: String(r['Teacher'] || ''), name: String(r['Class'] || '') }; });
  const classBoard = Object.keys(classes).filter(function (c) { return classes[c].length >= minPlayers && classInfo[c]; })
    .map(function (c) { const a = classes[c]; return { code: c, teacher: classInfo[c].teacher, name: classInfo[c].name, players: a.length, avg: Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length) }; })
    .sort(function (a, b) { return b.avg - a.avg; }).slice(0, 6);
  // Look-for of the week: squad race on right answers to it (Trait of the Month runs since Monday, or the 1st).
  // Each student's best run counts; review week counts every right answer. Evened out for squad size like the others.
  const wf = traitWeekFocus_();
  let focus = null;
  if (wf && wf.game === tom) {
    const bestF = {};
    plays.forEach(function (p) {
      const d = String(p['When']).slice(0, 10);
      if (d < wf.from || String(p['Game']) !== tom) return;
      const n = wf.lf ? (String(p['Focus Look-For']) === wf.lf ? Number(p['Focus']) || 0 : 0) : Number(p['Right']) || 0;
      if (!n) return;
      const k = id800_(p['800#']) + '|' + squadOf_(p['Squad']);
      bestF[k] = Math.max(bestF[k] || 0, n);
    });
    const fs = { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 }, fp = { BLACK: 0, GOLD: 0, GREY: 0, PURPLE: 0 };
    Object.keys(bestF).forEach(function (k) { const s = k.split('|')[1]; if (fs[s] === undefined) return; fs[s] += bestF[k]; fp[s]++; });
    const race = Object.keys(fs).map(function (s) { const n = sizes[s] || 0; return { squad: s, raw: fs[s], score: per100 && n ? Math.round(fs[s] * avgSize / n) : fs[s], players: fp[s] }; })
      .sort(function (a, b) { return b.score - a.score; });
    focus = { lf: wf.lf, meaning: wf.meaning, week: wf.week, of: wf.of, review: wf.review, from: wf.from, bonus: wf.bonus, race: race };
  }
  // Hall of Fame: each game's best ever
  const hall = {};
  plays.forEach(function (p) { const g = String(p['Game']), s = Number(p['Score']) || 0; if (!hall[g] || s > hall[g].score) hall[g] = { score: s, squad: squadOf_(p['Squad']), who: names ? (nameOf[id800_(p['800#'])] || '') : '', when: String(p['When']).slice(0, 10) }; });
  const out = { week: week, weekOf: mon, cup: cup, tom: tom, tomName: TRAIT_GAMES_[tom].name, tomTrait: TRAIT_GAMES_[tom].trait, lookFors: TRAIT_GAMES_[tom].lookFors,
    top: top, badges: badges, classes: classBoard, hall: hall, focus: focus, per100: per100, mult: settingNum_('TRAIT_CUP_MULT', 2), at: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'h:mm a') };
  try { cache.put('trait-boards', JSON.stringify(out), 60); } catch (e) { /* too big to cache: fine */ }
  return out;
}

// ── Callable from the pages ──────────────────────────────────────────
// My Climb (school Google sign-in; asId/adminToken = Admin › Preview as a student)
function clashTraitHub(cls, asId, adminToken) { return withSample_(asId, function () { if (!traitOn_()) return JSON.stringify({ on: false }); return JSON.stringify(traitHub_(meId_(asId, adminToken), cls)); }); }
function clashTraitStart(game, mode, cls, asId, adminToken) { return withSample_(asId, function () { return JSON.stringify(traitStart_(meId_(asId, adminToken), game, mode, cls)); }); }
function clashTraitFinish(play, moves, cls, asId, adminToken) {
  return withSample_(asId, function () { const id = meId_(asId, adminToken), res = traitFinish_(id, play, moves), hub = traitHub_(id, cls); hub.result = res; return JSON.stringify(hub); });
}
// The main site (800#, like the rest of the site Arcade)
function clashSiteTraitHub(id, cls) { if (!traitOn_()) return JSON.stringify({ on: false }); const me = siteArcadeId_(id); return JSON.stringify(traitHub_(me.id, cls)); }
function clashSiteTraitStart(game, mode, id, cls) { return JSON.stringify(traitStart_(siteArcadeId_(id).id, game, mode, cls)); }
function clashSiteTraitFinish(play, moves, id, cls) { const me = siteArcadeId_(id), res = traitFinish_(me.id, play, moves), hub = traitHub_(me.id, cls); hub.result = res; return JSON.stringify(hub); }
// Checks a class code a student typed (no sign-in needed: it only says whether the code is real).
function clashTraitClass(code) { const c = traitClassName_(code); return JSON.stringify(c ? { ok: true, code: c.code, name: c.name, teacher: c.teacher } : { ok: false }); }

// ── Class codes (teachers) ───────────────────────────────────────────
function traitMakeClass_(teacher, name) {
  ensureTraitTabs_();
  const have = {}; sheetRows_('Trait Classes').forEach(function (r) { have[String(r['Code']).trim().toUpperCase()] = 1; });
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let tries = 0; tries < 50 && (!code || have[code]); tries++) { code = ''; for (let i = 0; i < 4; i++) code += ABC.charAt(Math.floor(Math.random() * ABC.length)); }
  appendByHeader_('Trait Classes', { 'Code': code, 'Teacher': String(teacher || '').trim(), 'Class': String(name || '').trim(), 'Show': true, 'Made': todayYmd_() });
  CacheService.getScriptCache().remove('trait-boards');
  return code;
}
/** Admin › a teacher's class code for class vs class. */
function clashTraitMakeClass(token, teacher, name) {
  requireAdmin_(token);
  if (!String(teacher || '').trim()) throw new Error('Type the teacher\'s name.');
  return JSON.stringify({ code: traitMakeClass_(teacher, name) });
}
function menuTraitMakeClass_() {
  const ui = SpreadsheetApp.getUi();
  const t = ui.prompt('Trait Arcade class code', 'Teacher name as students know it (e.g. Mr. B):', ui.ButtonSet.OK_CANCEL);
  if (t.getSelectedButton() !== ui.Button.OK || !t.getResponseText().trim()) return;
  const c = ui.prompt('Trait Arcade class code', 'Class name (e.g. Core Extension 3), or leave blank:', ui.ButtonSet.OK_CANCEL);
  if (c.getSelectedButton() !== ui.Button.OK) return;
  const code = traitMakeClass_(t.getResponseText(), c.getResponseText());
  ui.alert('Class code: ' + code, 'Students type ' + code + ' under "Playing in class?" on the Trait Arcade. Their runs count for ' + t.getResponseText().trim() + ' in class vs class. Untick Show on the Trait Classes tab to retire it.', ui.ButtonSet.OK);
}
/** Menu: write every card to the Trait Cards tab so staff can edit wording or hide cards. */
function menuTraitCardsToSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Trait Cards');
  const have = {};
  if (sh) sheetRows_('Trait Cards').forEach(function (r) { have[String(r['Id'])] = 1; });
  else { sh = ss.insertSheet('Trait Cards'); sh.getRange(1, 1, 1, TRAIT_CARD_HEADERS_.length).setValues([TRAIT_CARD_HEADERS_]).setFontWeight('bold').setBackground('#490e6f').setFontColor('#ffffff'); sh.setFrozenRows(1); }
  const rows = [];
  TRAIT_ORDER_.forEach(function (g) {
    traitCardsFromCode_(g).forEach(function (c) {
      if (have[c.id]) return;
      rows.push([c.id, g, c.lv, c.lf, c.prompt, c.kind === 'bin' ? c.ans : c.kind === 'pick' ? c.choices.join(' ~ ') : '', (c.tricky ? '!' : '') + c.why, true, false]);
    });
  });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  SpreadsheetApp.getUi().alert(rows.length ? 'Added ' + rows.length + ' cards to the Trait Cards tab. Edit any wording there; untick Show to hide a card; tick Reviewed (needed only when TRAIT_REQUIRE_REVIEW is ON).' : 'Every card is already on the Trait Cards tab.');
}

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_69_TraitArcade = '';

// file-stamp (tools/stamp-files.js): lets Admin › System tell whether this file is the newest one
var FILE_STAMP_69_TraitArcade = 'd2808ec117';
