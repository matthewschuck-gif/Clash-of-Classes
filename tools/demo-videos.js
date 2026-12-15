// The four student "how to" videos, step by step. Used by tools/record-demos.js.
// Each caption is one short step kids can read with the sound off; Matt voices over the top.
const NAV = 'nav a, nav button, header button, header a';
module.exports = {
  async tour(d) {
    await d.go('/', 3000);
    await d.card({ mark: '⛰️', title: 'Find your way around', sub: 'clashofclasses.org' });
    await d.start();
    await d.sleep(2600);
    await d.uncard();
    await d.cap('Go to <b>clashofclasses.org</b>', 2800);
    await d.snap('home');
    await d.point(d.$('.flip, .standings, [aria-label*=tandings]'), 400).catch(() => {});
    await d.cap('The board shows which squad is in the lead. It updates live.', 3600);
    await d.point(d.text('Mountaineer Mayhem', 'h1,h2,h3,div,b,strong'), 300).catch(() => {});
    await d.cap("<b>Next up:</b> how long until the next big event", 3000);
    await d.uncap();
    await d.tap(d.text('My Squad', NAV), 2200);
    await d.cap('<b>My Squad:</b> type your 800# to see what you added to your squad', 2600);
    await d.type(d.$('input[placeholder*="800"]'), '8001234', 600);
    await d.tap(d.text('Show my page'), 3000);
    await d.snap('mysquad');
    await d.cap('Your squad, your place in the race, and your badges', 3000);
    await d.scrollBy(520, 2600);
    await d.uncap();
    await d.scrollTo(0, 900);
    await d.tap(d.text('Pulse', NAV), 2600);
    await d.cap('<b>Pulse:</b> quick polls. No right answers!', 2600);
    await d.tap(d.text('Pepsi', 'button'), 2600);
    await d.snap('pulse');
    await d.cap('Tap your answer. Every answer counts for your squad.', 3200);
    await d.uncap();
    await d.tap(d.text('Map', NAV), 2400);
    await d.cap('<b>Map:</b> squads take over parts of the school by earning points there', 3600);
    await d.snap('map');
    await d.scrollBy(380, 2200);
    await d.uncap();
    await d.scrollTo(0, 900);
    await d.tap(d.text('Trait', NAV), 2400);
    await d.cap("<b>Trait:</b> this month's Life Ready Graduate trait", 3400);
    await d.snap('trait');
    await d.uncap();
    await d.card({ mark: '🏔️', title: 'Together we climb', sub: 'Every point you earn helps your squad.' }, 3800);
  },

  async climb(d) {
    const TAB = t => d.text(t, '.me-tabs button, button');
    await d.go('/?page=me', 4500);
    await d.card({ mark: '🐾', title: 'My Climb', sub: 'Your own climber, your gear and your goals' });
    await d.start();
    await d.sleep(2600);
    await d.uncard();
    await d.cap('Open <b>My Climb</b> and sign in with your school account', 3000);
    await d.snap('evolved');
    await d.cap('Earn points and your creature <b>evolves</b>!', 3000);
    await d.tap(d.text('Pick my boost', 'button'), 2200);
    await d.cap('Pick a <b>boost</b>. It makes one thing you do count extra for your squad.', 3200);
    await d.tap(d.text('Mindset', 'button, [role=button], .me-boost, div'), 2200).catch(() => {});
    await d.snap('boost');
    await d.uncap();
    await d.scrollTo(0, 1500);
    await d.cap('Your creature, your squad, and your place in the race', 3200);
    await d.snap('top');
    await d.uncap();
    await d.tap(TAB('Tickets'), 1800);
    await d.cap('<b>Tickets</b> are personal goals. Finish one and your squad earns points.', 2800);
    await d.tap(d.text('Draw tickets', 'button'), 1600);
    await d.uncap(200);
    await d.scrollBy(300, 1200);
    await d.cap('Draw three, keep at least one', 2600);
    await d.snap('tickets');
    await d.uncap();
    await d.tap(TAB('Game'), 2000);
    await d.cap("<b>Game:</b> this month's opponent. Every squad works together to beat it.", 3600);
    await d.snap('game');
    await d.uncap();
    await d.tap(TAB('Me'), 1600);
    await d.scrollToEl(d.$('.me-gear-grid'), 200, 1800);
    await d.cap('Earn <b>gear</b> for your creature, then tap it to wear it', 2600);
    await d.tap(d.text('Boots', '.me-gear-grid *'), 2400).catch(() => {});
    await d.snap('gear');
    await d.uncap();
    await d.scrollToEl(d.text('Perks', 'h2,h3'), 100, 1800).catch(() => {});
    await d.cap('Unlock <b>titles, frames and scenes</b> as you climb', 3400);
    await d.snap('perks');
    await d.uncap();
    await d.card({ mark: '🏔️', title: 'Keep climbing', sub: 'Every point you earn helps your squad.' }, 3800);
  },

  async arcade(d) {
    await d.go('/?page=me', 4500);
    await d.card({ mark: '🕹️', title: 'Trait Arcade', sub: 'Games that show off the trait of the month' });
    // set up under the title card: close the "you evolved" box and open the Arcade tab
    await d.page.locator('button').filter({ hasText: 'Pick my boost' }).first().click().catch(() => {});
    await d.sleep(800);
    await d.page.locator('.me-tabs button, button').filter({ hasText: /^Arcade$/ }).first().click();
    await d.sleep(2500);
    await d.page.evaluate(() => { const e = document.getElementById('meTrait'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70); });
    await d.start();
    await d.sleep(2400);
    await d.uncard();
    await d.cap('On <b>My Climb</b>, open the <b>Arcade</b> tab', 3000);
    await d.snap('hub');
    await d.point(d.$('#meTrait .ta-chip.hot, #meTrait [class*=week]'), 300).catch(() => {});
    await d.cap("The ⭐ look-for is this week's focus. Right answers on it earn a bonus.", 3600);
    await d.uncap();
    await d.tap(d.$('#meTrait [data-ta-go].solid, #meTrait [data-ta-go]:not([disabled])'), 2600);
    await d.cap('Read how to play, then press <b>Start</b>', 3000);
    await d.snap('brief');
    await d.tap(d.$('#taGo'), 3400); // 3, 2, 1, GO!
    for (let i = 0; i < 4; i++) {
      if (i === 0) { await d.cap('Read the card. Your move is your answer.', 2400); await d.snap('card'); }
      if (i === 1) await d.cap('Tap the right bin, or steer with the arrow keys', 900);
      if (i === 2) await d.cap('Right answers in a row build a combo, up to ×4!', 900);
      const a = await d.page.evaluate(i => { const s = window.__deck, c = s && s.cards[i]; return c ? { ans: ((c.ans - s.key - i) % 97 + 97) % 97, n: c.choices.length } : null; }, i);
      const box = await d.$('#taCv').boundingBox().catch(() => null);
      if (a && box) { // tap the bin in the game world
        const x = box.x + box.width * (a.ans + 0.5) / a.n, y = box.y + box.height * 0.84;
        await d.moveTo(x, y, 22); await d.page.mouse.click(x, y); await d.sleep(3000);
      } else await d.page.keyboard.press(String(((a && a.ans) || 0) + 1)).then(() => d.sleep(3000));
    }
    await d.snap('combo');
    await d.uncap();
    await d.tap(d.$('#taQuit'), 2200).catch(() => {});
    await d.scrollToEl(d.page.locator('section.me-card h2').filter({ hasText: 'Arcade' }).first(), 80, 2000).catch(() => {});
    await d.cap('More games below. Every game earns <b>Pebbles</b> for your squad.', 3400);
    await d.snap('classic');
    await d.uncap();
    await d.card({ mark: '⭐', title: 'Play for your squad', sub: 'Show the trait, earn the points.' }, 3800);
  },

  async summit(d) {
    const panel = d.page.frameLocator('#hostFrame');
    // whatever the play panel is waiting for: roll, or the first choice it offers
    const advance = async (after = 4200) => {
      const roll = panel.locator('#roll');
      if (await roll.isVisible().catch(() => false)) return d.tap(roll, after);
      const pick = panel.locator('button:not([disabled])').filter({ visible: true }).first();
      if (await pick.isVisible().catch(() => false)) return d.tap(pick, after);
      await d.sleep(after);
    };
    await d.go('/?page=summit', 3500);
    await d.card({ mark: '🎲', title: 'Summit Party', sub: 'The squad party board game' });
    await d.page.fill('#pw', 'preview'); await d.page.click('#signin'); // staff sign-in, hidden under the title card
    await d.sleep(2500);
    await d.start();
    await d.sleep(1800);
    await d.uncard();
    await d.cap('Your teacher starts <b>Summit Party</b> on the big screen', 2800);
    await d.tap(d.$('#stScreen'), 4200);
    await d.snap('board');
    await d.cap('Every squad has a creature on the trail', 3000);
    await d.point(d.$('#hostFrame'), 300);
    await d.cap("When it's your squad's turn, come up and tap <b>ROLL</b>", 2200);
    await advance(4800);
    await d.snap('rolled');
    await d.cap('Blue spaces give coins. Red spaces take coins. <b>?</b> is a surprise!', 3800);
    await advance(4200);
    await d.cap('Some spaces let you pick: a duel, an item, or a path', 1200);
    await advance(4200);
    await d.point(d.text('Flags and coins', 'h3, h2'), 300).catch(() => {});
    await d.cap('Save up 20 coins to buy a <b>Summit Flag</b>. Most flags wins!', 3800);
    await d.point(d.$('#codeBig'), 300).catch(() => {});
    await d.cap('Playing on Chromebooks? Join with the <b>game code</b> and your 800#', 3400);
    await d.uncap();
    for (let t = 0; t < 6; t++) { // finish the round
      const start = panel.locator('button').filter({ hasText: /^Start$/ }).filter({ visible: true }).first();
      if (await start.isVisible().catch(() => false)) break;
      await advance(4000);
    }
    await d.snap('minigame');
    await d.cap('Every round ends with a <b>minigame</b>. Pass the keyboard and press Start!', 3400, true);
    const start = panel.locator('button').filter({ hasText: /^Start$/ }).filter({ visible: true }).first();
    if (await start.isVisible().catch(() => false)) {
      await d.tap(start, 2200);
      await d.cap('Winners earn coins for their squad', 400, true);
      for (let k = 0; k < 6; k++) { // play a little: tap whatever the minigame offers, and nudge the arrow keys
        const b = panel.locator('button:not([disabled])').filter({ visible: true }).last();
        if (await b.isVisible().catch(() => false)) await d.tap(b, 900).catch(() => {});
        await d.page.keyboard.press(k % 2 ? 'ArrowRight' : 'ArrowLeft'); await d.sleep(500);
      }
      await d.snap('playing');
    }
    await d.uncap();
    await d.card({ mark: '🚩', title: 'Race to the summit', sub: 'Play fair, cheer loud, climb together.' }, 3800);
  },
};
