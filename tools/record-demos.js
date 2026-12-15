// Records the short "how to" videos for students from the local practice site (made-up students,
// nothing touches the real Sheet). Each video gets a title card, a visible pointer, big step captions
// and an end card, then is saved as an MP4 you can voice over.
//
//   1. node tests/build-preview.js            (the practice site on http://localhost:3041)
//   2. In a scratch folder: npm i playwright-core ffmpeg-static
//   3. set NODE_PATH=<scratch folder>\node_modules   then   node tools/record-demos.js [video names]
//      Video names: tour, climb, arcade, summit (all four if none given). MP4s land in videos/.
//
// Uses the installed Microsoft Edge. The captions, pointer and cards exist only in the recording.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright-core');
const FFMPEG = require('ffmpeg-static');

const SITE = 'http://localhost:3041';
const OUT = path.join(__dirname, '..', 'videos');
const W = 1280, H = 720;

// Drawn into every page of the recording: the pointer, the caption bar and the title/end cards.
const OVERLAY = () => {
  const g = Storage.prototype.getItem; // skip Cliff's first-visit tour
  Storage.prototype.getItem = function (k) { return /^cliff-tour-/.test(k) ? '1' : g.call(this, k); };
  // Summit Party's one-screen play panel is an iframe of the live site. In the recording it loads the
  // practice copy instead, and talks to the board's practice server (each page has its own copy).
  if (location.hostname === 'localhost') {
    const sd = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
    Object.defineProperty(HTMLIFrameElement.prototype, 'src', { configurable: true, get() { return sd.get.call(this); },
      set(v) { sd.set.call(this, String(v).replace(/^https:\/\/(www\.)?clashofclasses\.org\//, location.origin + '/')); } });
    if (window.top !== window) {
      let own = null;
      Object.defineProperty(window, 'google', { configurable: true, set(v) { own = v; },
        get() { return own && { script: { get run() { return window.parent.google.script.run; }, url: own.script.url } }; } });
    }
  }
  if (window.top !== window) return; // pointer and captions live in the top page only
  const css = `
  #__cur{position:fixed;left:0;top:0;width:34px;height:34px;z-index:2147483647;pointer-events:none;transform:translate(-4px,-3px);filter:drop-shadow(0 2px 3px #0009);transition:transform .08s}
  #__cur.dn{transform:translate(-4px,-3px) scale(.85)}
  .__rip{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:4px solid #ffe100;z-index:2147483646;pointer-events:none;animation:__rip .6s ease-out forwards}
  @keyframes __rip{to{transform:scale(4.5);opacity:0}}
  #__cap{position:fixed;left:50%;bottom:34px;transform:translate(-50%,30px);opacity:0;max-width:1080px;z-index:2147483645;pointer-events:none;
    background:#490e6f;color:#fff;border:4px solid #ffe100;border-radius:22px;padding:16px 30px 18px;box-shadow:0 10px 40px #000a;
    font:800 34px/1.25 "DM Sans","Segoe UI",system-ui,sans-serif;text-align:center;transition:opacity .35s,transform .35s;letter-spacing:.01em}
  #__cap.on{opacity:1;transform:translate(-50%,0)}
  #__cap.top{bottom:auto;top:22px}
  #__cap b{color:#ffe100}
  #__card{position:fixed;inset:0;z-index:2147483644;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;
    background:radial-gradient(circle at 50% 35%,#6b1fa8 0%,#490e6f 45%,#1c0530 100%);color:#fff;font-family:"DM Sans","Segoe UI",system-ui,sans-serif;opacity:0;transition:opacity .5s;pointer-events:none}
  #__card.on{opacity:1}
  #__card .k{font:800 26px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.3em;color:#ffe100;text-transform:uppercase}
  #__card .t{font:900 84px/1.05 "Fraunces",Georgia,serif;max-width:1100px}
  #__card .s{font:600 34px/1.3 "Segoe UI",system-ui,sans-serif;color:#f3edf8;max-width:980px}
  #__card .m{font-size:64px;line-height:1}`;
  const add = () => {
    if (document.getElementById('__cur')) return;
    const st = document.createElement('style'); st.textContent = css; document.documentElement.appendChild(st);
    const cur = document.createElement('div'); cur.id = '__cur';
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#1c0530" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    cur.style.left = (window.__cx || 640) + 'px'; cur.style.top = (window.__cy || 400) + 'px';
    const cap = document.createElement('div'); cap.id = '__cap';
    const card = document.createElement('div'); card.id = '__card';
    document.documentElement.append(cur, cap, card);
    addEventListener('mousemove', e => { window.__cx = e.clientX; window.__cy = e.clientY; cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', e => { cur.classList.add('dn'); const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
    addEventListener('mouseup', () => cur.classList.remove('dn'), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  window.__caption = (html, top) => { add(); const c = document.getElementById('__cap'); if (!html) { c.classList.remove('on'); return; } c.innerHTML = html; c.classList.toggle('top', !!top); c.classList.add('on'); };
  // The hidden recording browser leaves a finished flip-board letter blank (a normal browser shows it): fill settled letters in.
  setInterval(() => document.querySelectorAll('.flap').forEach(f => { if (f._goal != null) return; const c = f.getAttribute('data-c') || ' ';
    f.querySelectorAll('i').forEach(i => { if (i.textContent !== c) i.textContent = c; });
    if (!f._settled) { f._settled = setTimeout(() => { f.classList.remove('go', 'go2', 'go3'); f.querySelectorAll('.leaf').forEach(l => { l.style.animation = 'none'; l.style.visibility = 'hidden'; }); }, 2500); } }), 400);
  window.__card = (o) => { add(); const c = document.getElementById('__card'); document.getElementById('__cur').style.visibility = o ? 'hidden' : '';
    if (!o) { c.classList.remove('on'); return; }
    c.innerHTML = (o.mark ? '<div class="m">' + o.mark + '</div>' : '') + '<div class="k">' + (o.kicker || 'Clash of Classes') + '</div><div class="t">' + o.title + '</div>' + (o.sub ? '<div class="s">' + o.sub + '</div>' : ''); c.classList.add('on'); };
  // Trait Arcade: keep the last game deck the practice server sent, so the demo player can answer right.
  const jp = JSON.parse;
  JSON.parse = function (s, r) { const v = jp.call(this, s, r); try { if (v && v.cards && v.key != null && Array.isArray(v.cards)) window.__deck = v; } catch (e) {} return v; };
};

// ---------- a tiny script language for each video ----------
function director(page) {
  const sleep = ms => page.waitForTimeout(ms);
  const d = {
    sleep,
    async go(url, settle = 2500) { await page.goto(SITE + url, { waitUntil: 'load' }); await sleep(settle); },
    async card(o, hold = 3200) { await page.evaluate(o => window.__card(o), o); await sleep(hold); },
    async uncard(after = 700) { await page.evaluate(() => window.__card(null)); await sleep(after); },
    async cap(html, hold = 2600, top = false) { await page.evaluate(([h, t]) => window.__caption(h, t), [html, top]); await sleep(hold); },
    async uncap(after = 400) { await page.evaluate(() => window.__caption(null)); await sleep(after); },
    async moveTo(x, y, steps = 28) { await page.mouse.move(x, y, { steps }); await sleep(250); },
    async point(loc, hold = 600) { // glide the pointer to an element
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      const b = await loc.boundingBox(); if (!b) throw new Error('not on screen: ' + loc);
      await d.moveTo(b.x + b.width / 2, b.y + Math.min(b.height / 2, 40)); await sleep(hold); return b;
    },
    async tap(loc, after = 1500) { await d.point(loc, 350); await loc.click(); await sleep(after); }, // glide there, then a real click
    async type(loc, text, after = 800) { await d.tap(loc, 300); await page.keyboard.type(text, { delay: 120 }); await sleep(after); },
    async scrollTo(y, ms = 1400) { await page.evaluate(y => window.scrollTo({ top: y, behavior: 'smooth' }), y); await sleep(ms); },
    async scrollBy(dy, ms = 1400) { await page.evaluate(dy => window.scrollBy({ top: dy, behavior: 'smooth' }), dy); await sleep(ms); },
    async scrollToEl(loc, offset = 90, ms = 1400) { const y = await loc.evaluate((e, o) => e.getBoundingClientRect().top + scrollY - o, offset); await d.scrollTo(y, ms); },
    text: (t, sel = 'button,a,[role=tab]') => page.locator(sel).filter({ hasText: t }).filter({ visible: true }).first(),
    $: sel => page.locator(sel).filter({ visible: true }).first(),
    page,
  };
  return d;
}

// ---------- recording: CDP screencast frames (sharp), then ffmpeg ----------
async function record(browser, name, script) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await ctx.addInitScript(OVERLAY);
  // never touch the real site or Google from a recording
  await ctx.route(/^https:\/\/((www\.)?clashofclasses\.org|script\.google\.com|script\.googleusercontent\.com)\//, r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  page.on('dialog', dl => dl.accept().catch(() => {})); // "Are you sure?" boxes
  const d = director(page);
  const dir = path.join(OUT, '.frames-' + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const shots = path.join(OUT, '.keyframes', name); fs.mkdirSync(shots, { recursive: true });
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  let rec = false;
  cdp.on('Page.screencastFrame', async f => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (!rec) return;
    const file = path.join(dir, String(frames.length).padStart(6, '0') + '.jpg');
    fs.writeFileSync(file, Buffer.from(f.data, 'base64')); frames.push({ file, t: f.metadata.timestamp });
  });
  d.start = async () => { await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 }); rec = true; };
  let k = 0; d.snap = async (label) => { await page.screenshot({ path: path.join(shots, String(++k).padStart(2, '0') + '-' + label + '.png') }); };
  // keep frames flowing while nothing moves (the screencast only sends changed frames)
  const tick = setInterval(() => page.evaluate(() => { const c = document.getElementById('__cur'); if (c) c.style.opacity = c.style.opacity === '0.999' ? '1' : '0.999'; }).catch(() => {}), 120);
  try { await script(d); } finally { clearInterval(tick); }
  await page.waitForTimeout(400); rec = false;
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  if (frames.length < 10) throw new Error(name + ': only ' + frames.length + ' frames');
  const list = frames.map((f, i) => "file '" + f.file.replace(/\\/g, '/') + "'\nduration " + Math.max(0.001, ((frames[i + 1] || f).t - f.t)).toFixed(4)).join('\n') + "\nfile '" + frames[frames.length - 1].file.replace(/\\/g, '/') + "'\n";
  const lst = path.join(dir, 'list.txt'); fs.writeFileSync(lst, list);
  const mp4 = path.join(OUT, name + '.mp4');
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-vf', 'scale=1280:720:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  fs.rmSync(dir, { recursive: true, force: true });
  const secs = (frames[frames.length - 1].t - frames[0].t).toFixed(1);
  console.log(name + '.mp4  ' + secs + ' s  ' + frames.length + ' frames' + (errs.length ? '  page errors: ' + [...new Set(errs)].join(' | ').slice(0, 300) : ''));
}

module.exports = { OVERLAY };
if (require.main === module) (async () => {
  const VIDEOS = require('./demo-videos.js');
  fs.mkdirSync(OUT, { recursive: true });
  const want = process.argv.slice(2);
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    for (const [name, script] of Object.entries(VIDEOS)) if (!want.length || want.includes(name)) await record(browser, name, script);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
