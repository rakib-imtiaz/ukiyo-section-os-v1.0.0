// Web app captures from the LOCAL demo only (npm run hosted:dev -> http://127.0.0.1:5187).
// Nothing here starts a build, a chat, a check or anything that calls the AI engine: it only opens
// pages, fills the New build form (and throws it away), opens menus and switches tabs.
// Dev-only parts (Local demo pill, demo hints), e-mail addresses and money amounts are hidden in the
// capture browser with injected CSS/JS; the app's source is not touched.
// Also captures the build map from the panel lab (/panel-lab.html?view=map, fixtures only).
// Output: public/cap/app/*.png and public/cap/app/map-live/*.jpg (+ timestamps.json).
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { signIn, APP } from './signin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'cap', 'app');
const ONLY = (process.env.ONLY || 'map,app,phone,signin').split(',');
mkdirSync(OUT, { recursive: true });
const DEMO_HOST = 'goldencrumb.demo';

const HIDE_CSS = `
  .hosted-demo, .hosted-role, .hosted-email, .hosted-offline, .hosted-credits-wrap, .ob-hint { display: none !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;
// Hide money (credits, budgets) and the local demo address; runs again after each view change.
const SCRUB = `(() => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (/127\\.0\\.0\\.1:519[78]\\/?/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/https?:\\/\\/127\\.0\\.0\\.1:519[78]\\/?|127\\.0\\.0\\.1:519[78]\\/?/g, '${DEMO_HOST}');
    if (/Hearth and Wick/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/Hearth and Wick/g, 'Aurelune');
    if (/\\$\\s?\\d/.test(n.nodeValue)) hits.push(n.parentElement);
  }
  for (const el of hits) {
    const box = el.closest('.bm-counter, [title*="Credits"], [title*="credits"], [title*="budget"]') || el;
    box.style.visibility = 'hidden';
  }
  return hits.length;
})()`;

const { page, close } = await launch({ port: 9382 });
const prep = async () => { await page.css(HIDE_CSS); return page.js(SCRUB); };
const click = (expr) => page.js(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const setInput = (selector, value) => page.js(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  el.blur(); return true; })()`);
const shotEl = async (expr, name, pad = 16) => {
  const r = await page.js(`(() => { const el = ${expr}; if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
  if (!r) { console.log(`!! missing element for ${name}`); return false; }
  await sleep(500);
  const r2 = await page.js(`(() => { const b = (${expr}).getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
  await page.shot(path.join(OUT, name), { x: Math.max(0, r2.x - pad), y: Math.max(0, r2.y - pad), width: r2.width + 2 * pad, height: r2.height + 2 * pad });
  console.log(name, Math.round(r2.width), 'x', Math.round(r2.height));
  return true;
};
const full = async (name) => { await page.shot(path.join(OUT, name)); console.log(name); };

try {
  // ---------- Build map (panel lab, fixtures only; dark console in both themes) ----------
  if (ONLY.includes('map')) {
    for (const state of ['planning', 'building', 'checking', 'fixing', 'done']) {
      await page.viewport(1440, 900, 2);
      await page.goto(`${APP}/panel-lab.html?view=map&state=${state}&theme=dark&chrome=0`, { settle: 1500 });
      await page.waitFor('Boolean(document.querySelector(".bm"))');
      await prep();
      await sleep(900);
      await shotEl('document.querySelector(".bm")', `map-${state}.png`, 0);
    }
    // A short screencast of the building state: the cursor writing, the pulse and the flashes are CSS motion.
    await page.viewport(1440, 900, 2);
    await page.goto(`${APP}/panel-lab.html?view=map&state=building&theme=dark&chrome=0`, { settle: 1500 });
    await prep();
    const r = await page.rect('.bm');
    await page.js(`window.scrollTo(0, ${Math.max(0, r.y - 20)}); true`);
    await sleep(400);
    const rr = await page.js('(() => { const b = document.querySelector(".bm").getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })()');
    const dir = path.join(OUT, 'map-live');
    mkdirSync(dir, { recursive: true });
    const stamps = [];
    let n = 0;
    page.on('Page.screencastFrame', async (params) => {
      if (n < 90) {
        const name = `${String(n).padStart(3, '0')}.jpg`;
        writeFileSync(path.join(dir, name), Buffer.from(params.data, 'base64'));
        stamps.push({ name, t: params.metadata.timestamp });
        n += 1;
      }
      await page.send('Page.screencastFrameAck', { sessionId: params.sessionId });
    });
    await page.send('Page.startScreencast', { format: 'jpeg', quality: 84, maxWidth: 2880, maxHeight: 1800, everyNthFrame: 1 });
    await sleep(4200);
    await page.send('Page.stopScreencast');
    await sleep(300);
    writeFileSync(path.join(dir, 'timestamps.json'), JSON.stringify({ viewport: { width: 1440, height: 900, scale: 2 }, bm: rr, frames: stamps }, null, 1));
    console.log(`map-live: ${stamps.length} frames over ${stamps.length ? (stamps.at(-1).t - stamps[0].t).toFixed(2) : 0}s`);
  }

  // ---------- The web app, signed in as the demo customer ----------
  if (ONLY.includes('app')) {
    await page.viewport(1440, 900, 2);
    await signIn(page, 'owner@themebot.test');
    await page.goto(`${APP}/?v=1#builds`, { settle: 2500 });
    await prep();
    await click('document.querySelector(".wc__close")');
    await sleep(600);
    await prep();
    await full('builds-light.png');

    // Card menu (all actions listed; unavailable ones greyed)
    await click('document.querySelector("[aria-label^=\\"Actions for\\"]")');
    await sleep(500);
    await prep();
    await full('builds-menu.png');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await click('document.body');
    await sleep(400);

    // Build panel: Overview (what next), then Live code
    await click(byText('h3, h2, b, strong, span, p', 'Golden Crumb Bakery'));
    await sleep(2500);
    await prep();
    await full('panel-overview.png');
    await shotEl(`(${byText('h3, h4, p, b, strong', 'Your theme is ready to download')} || ${byText('h3, h4, p, b, strong', 'Your draft theme is ready')})?.closest('section, .rounded-xl, .rounded-2xl, div')`, 'panel-whatnext.png', 12);
    await click(byText('button, [role="tab"]', 'Live code'));
    await sleep(2500);
    await prep();
    await full('panel-livecode.png');
    await shotEl('document.querySelector(".livecode, [class*=\\"live-code\\"], [class*=\\"code-window\\"]") || [...document.querySelectorAll("div")].find(d => getComputedStyle(d).backgroundColor === "rgb(15, 23, 42)" && d.getBoundingClientRect().height > 300)', 'livecode-window.png', 0);
    await click(byText('button, [role="tab"]', 'Compare'));
    await sleep(1500);
    await prep();
    await full('panel-compare-tab.png');
    await click('document.querySelector("[aria-label=\\"Close panel\\"]")');
    await sleep(900);

    // Stores (optional store connection)
    await page.goto(`${APP}/?v=2#store`, { settle: 2500 });
    await prep();
    await full('stores.png');

    // New build: step 1 with a link typed (not sent), then the delivery choice with the local demo site
    await page.goto(`${APP}/?v=3#new`, { settle: 2500 });
    await prep();
    await setInput('input[placeholder="Wild & Sacred"]', 'Aurelune');
    await setInput('input[placeholder="https://my-website.vercel.app"]', 'https://aurelune.com');
    await sleep(500);
    await prep();
    await full('new-step1.png');
    const rects = await page.js(`(() => { const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
      const drop = [...document.querySelectorAll('div,label,button')].filter(e => e.textContent.trim().startsWith('Drop your project')).pop();
      return { viewport: { width: innerWidth, height: innerHeight }, name: r(document.querySelector('input[placeholder="Wild & Sacred"]')), link: r(document.querySelector('input[placeholder="https://my-website.vercel.app"]')), drop: r(drop?.closest('label, div')), next: r([...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Next'))) }; })()`);
    writeFileSync(path.join(OUT, 'new-step1.json'), JSON.stringify(rects, null, 1));
    await setInput('input[placeholder="https://my-website.vercel.app"]', 'http://127.0.0.1:5197/');
    await sleep(300);
    await click(byText('button', 'Next'));
    // "Is this your website?": wait for the picture or the failure (a link that never answers takes up to 90 s)
    const start = Date.now();
    let state = '';
    while (Date.now() - start < 120000) {
      state = await page.js(`(() => { const t = document.body.innerText; if (t.includes("Yes, that's my website") && ![...document.querySelectorAll('button')].find(b => b.textContent.includes("Yes, that's my website"))?.disabled) return 'ready'; if (t.includes('Skip this check')) return 'failed'; return ''; })()`);
      if (state) break;
      await sleep(1000);
    }
    console.log('preview state:', state || 'timeout');
    await prep();
    await full(`new-confirm-${state || 'waiting'}.png`);
    if (state === 'ready') await click(byText('button', "Yes, that's my website"));
    else await click(byText('button', 'Skip this check'));
    await sleep(1500);
    await prep();
    await full('new-delivery.png');
    await click(byText('button', 'Next'));
    await sleep(1500);
    await prep();
    await full('new-review.png');
    await page.js('window.scrollTo(0, document.body.scrollHeight); true');
    await sleep(600);
    await prep();
    await full('new-review-bottom.png');
    // Throw the form away (no build is started)
    await click(byText('button', 'Cancel'));
    await sleep(700);
    await click(byText('button', 'Throw it away'));
    await sleep(1000);

    // Dark mode
    await page.goto(`${APP}/?v=4#builds`, { settle: 2000 });
    await page.js(`localStorage.setItem('factory-theme', 'dark'); true`);
    await page.goto(`${APP}/?v=5#builds`, { settle: 2500 });
    await prep();
    await full('builds-dark.png');
    await click(byText('h3, h2, b, strong, span, p', 'Golden Crumb Bakery'));
    await sleep(2500);
    await prep();
    await full('panel-dark.png');
    await page.js(`localStorage.setItem('factory-theme', 'light'); true`);
  }

  // ---------- Phone ----------
  if (ONLY.includes('phone')) {
    await page.viewport(390, 844, 3, true);
    if (!ONLY.includes('app')) await signIn(page, 'owner@themebot.test');
    await page.goto(`${APP}/?v=6#builds`, { settle: 2500 });
    await prep();
    await click('document.querySelector(".wc__close")');
    await sleep(500);
    await prep();
    await full('phone-builds.png');
    await click(byText('h3, h2, b, strong, span, p', 'Golden Crumb Bakery'));
    await sleep(2500);
    await prep();
    await full('phone-panel.png');
  }

  // ---------- Sign in (signed out) ----------
  if (ONLY.includes('signin')) {
    await page.viewport(1440, 900, 2);
    await page.send('Network.enable');
    await page.send('Network.clearBrowserCookies');
    await page.goto(`${APP}/?v=7`, { settle: 2500 });
    await page.css(HIDE_CSS);
    await setInput('input[type="email"]', '');
    await sleep(400);
    await full('signin.png');
  }
} finally {
  await close();
}
