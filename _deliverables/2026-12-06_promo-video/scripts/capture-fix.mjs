// Second app pass (local demo only): the build panel without the cost meter and the demo notes, and the
// New build steps 2-3. For steps 2-3 the wizard needs files, so it gets a zip of the demo's own small
// test site (scripts/hosted/demo-site, zipped into the job tmp folder) and the demo site's local link.
// The wizard is cancelled and thrown away on the review screen: no build starts, nothing calls the AI.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { signIn, APP } from './signin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'cap', 'app');
const ZIP = 'C:/Users/USER/.claude/jobs/56a32334/tmp/aurelune-site.zip';
const ONLY = (process.env.ONLY || 'panel,wizard,phone').split(',');

const HIDE_CSS = `
  .hosted-demo, .hosted-role, .hosted-email, .hosted-offline, .hosted-credits-wrap, .ob-hint, .cm { display: none !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;
const SCRUB = `(() => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const kill = new Set(); let n = 0;
  while (walker.nextNode()) {
    const t = walker.currentNode;
    const v = t.nodeValue;
    if (/127\\.0\\.0\\.1:519[78]/.test(v)) t.nodeValue = v.replace(/https?:\\/\\/127\\.0\\.0\\.1:519[78]\\/?|127\\.0\\.0\\.1:519[78]\\/?/g, 'aurelune.com');
    if (/^\\s*Local demo/.test(v)) kill.add(t.parentElement.closest('p, span, div'));
    if (/^\\s*(FREE|Free)\\s*$/.test(v) && t.parentElement.closest('button')) kill.add(t.parentElement);
    if (/\\$\\s?\\d/.test(v)) { t.parentElement.style.visibility = 'hidden'; n += 1; }
  }
  for (const el of kill) if (el) el.style.display = 'none';
  // The cost meter's wrapper keeps its padding: hide an emptied card too.
  for (const el of document.querySelectorAll('.cm')) { const p = el.parentElement; if (p && p.innerText.trim() === '') p.style.display = 'none'; }
  return n;
})()`;
// Inputs keep their real value; only the drawn text is swapped (an overlay with the same font).
const MASK_INPUT = (selector, text) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
  el.style.color = 'transparent';
  const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  let o = document.getElementById('__mask_' + el.name + el.placeholder.length);
  if (!o) { o = document.createElement('div'); o.id = '__mask_' + el.name + el.placeholder.length; document.body.appendChild(o); }
  Object.assign(o.style, { position: 'absolute', left: (b.left + scrollX) + 'px', top: (b.top + scrollY) + 'px', width: b.width + 'px', height: b.height + 'px',
    font: cs.font, color: cs.color, paddingLeft: cs.paddingLeft, display: 'flex', alignItems: 'center', pointerEvents: 'none', zIndex: 99999, boxSizing: 'border-box',
    borderLeft: cs.borderLeftWidth + ' solid transparent' });
  o.textContent = ${JSON.stringify(text)}; return true; })()`;

const { page, close } = await launch({ port: 9383 });
const prep = async () => { await page.css(HIDE_CSS); return page.js(SCRUB); };
const click = (expr) => page.js(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const setInput = (selector, value) => page.js(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true })); el.blur(); return true; })()`);
const full = async (name) => { await page.shot(path.join(OUT, name)); console.log(name); };
const shotEl = async (expr, name, pad = 16) => {
  const ok = await page.js(`(() => { const el = ${expr}; if (!el) return false; el.scrollIntoView({ block: 'center' }); return true; })()`);
  if (!ok) { console.log(`!! missing element for ${name}`); return; }
  await sleep(600);
  const r = await page.js(`(() => { const b = (${expr}).getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
  await page.shot(path.join(OUT, name), { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + 2 * pad, height: r.height + 2 * pad });
  console.log(name, Math.round(r.width), 'x', Math.round(r.height));
};
const openPanel = async () => { await click(byText('h3, h2, b, strong, span, p', 'Golden Crumb Bakery')); await sleep(2500); await prep(); };

try {
  await page.viewport(1440, 900, 2);
  await signIn(page, 'owner@themebot.test');

  if (ONLY.includes('panel')) {
    await page.goto(`${APP}/?v=11#builds`, { settle: 2500 });
    await prep();
    await click('document.querySelector(".wc__close")');
    await openPanel();
    await page.js('document.querySelector("[aria-label=\\"Close panel\\"]")?.closest("aside, [role=dialog], div")?.scrollTo?.(0, 0); true');
    await full('panel-overview.png');
    await shotEl(`${byText('p, h3, h4, b, strong', 'Your draft theme is ready to look at')}?.closest('[class*="border"]')`, 'panel-whatnext.png', 0);
    await click(byText('button, [role="tab"]', 'Live code'));
    await sleep(2500);
    await prep();
    await full('panel-livecode.png');
    await shotEl(`${byText('p, h3, h4, b, strong, div', 'Live code')}?.parentElement?.querySelector('[class*="bg-"], pre, .lc') ?? null`, 'livecode-area.png', 0);
    await click('document.querySelector("[aria-label=\\"Close panel\\"]")');
    await sleep(800);
    // Dark panel
    await page.js(`localStorage.setItem('factory-theme', 'dark'); true`);
    await page.goto(`${APP}/?v=12#builds`, { settle: 2500 });
    await prep();
    await openPanel();
    await full('panel-dark.png');
    await click(byText('button, [role="tab"]', 'Live code'));
    await sleep(2500);
    await prep();
    await full('panel-dark-livecode.png');
    await page.js(`localStorage.setItem('factory-theme', 'light'); true`);
  }

  if (ONLY.includes('wizard')) {
    await page.goto(`${APP}/?v=13#new`, { settle: 2500 });
    await prep();
    await setInput('input[placeholder="Wild & Sacred"]', 'Aurelune');
    await setInput('input[placeholder="https://my-website.vercel.app"]', 'http://127.0.0.1:5197/');
    const doc = await page.send('DOM.getDocument', { depth: -1 });
    const q = await page.send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: 'input[type="file"][accept*="zip"]' });
    await page.send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [ZIP] });
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      const ready = await page.js(`!document.body.innerText.includes('Drop your project .zip here')`);
      if (ready) break;
      await sleep(800);
    }
    await sleep(1200);
    await prep();
    await page.js(MASK_INPUT('input[placeholder="https://my-website.vercel.app"]', 'https://aurelune.com'));
    await full('new-step1-files.png');
    await page.js(`document.querySelectorAll('[id^="__mask_"]').forEach(e => e.remove()); document.querySelectorAll('input').forEach(i => i.style.color = ''); true`);
    await click(byText('button', 'Next'));
    const t1 = Date.now();
    let state = '';
    while (Date.now() - t1 < 150000) {
      state = await page.js(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes("Yes, that's my website")); if (b && !b.disabled) return 'ready'; if (document.body.innerText.includes('How do you want the theme')) return 'delivery'; if (/couldn.t|could not/i.test(document.body.innerText) && document.body.innerText.includes('Skip this check')) return 'failed'; return ''; })()`);
      if (state) break;
      await sleep(1000);
    }
    console.log('preview state:', state || 'timeout', Math.round((Date.now() - t1) / 1000), 's');
    await prep();
    await full(`new-confirm-${state || 'waiting'}.png`);
    if (state === 'ready') await click(byText('button', "Yes, that's my website"));
    else if (state !== 'delivery') await click(byText('button', 'Skip this check'));
    await sleep(1500);
    await prep();
    await full('new-delivery.png');
    writeFileSync(path.join(OUT, 'new-delivery.json'), JSON.stringify(await page.js(`(() => [...document.querySelectorAll('button, label, [role=radio]')].filter(e => e.offsetParent).map(e => { const b = e.getBoundingClientRect(); return { t: e.innerText.trim().slice(0, 60), x: b.x, y: b.y, w: b.width, h: b.height }; }).filter(e => e.t))()`), null, 1));
    await click(byText('button', 'Next'));
    await sleep(1800);
    await prep();
    await full('new-review.png');
    await page.js('window.scrollTo(0, document.body.scrollHeight); document.querySelector(".glass-main")?.scrollTo?.(0, 99999); true');
    await sleep(700);
    await prep();
    await full('new-review-bottom.png');
    // Throw the form away (no build is started)
    await click(byText('button', 'Cancel'));
    await sleep(800);
    const thrown = await click(byText('button', 'Throw it away'));
    await sleep(1200);
    console.log('wizard thrown away:', thrown, '| now at', await page.js('location.hash'));
  }

  if (ONLY.includes('phone')) {
    await page.viewport(390, 844, 3, true);
    await page.goto(`${APP}/?v=14#builds`, { settle: 2500 });
    await prep();
    await click('document.querySelector(".wc__close")');
    await openPanel();
    await full('phone-panel.png');
    await page.js(`(() => { const el = ${byText('p, h3, h4, b, strong', 'Your draft theme is ready to look at')}; el?.scrollIntoView({ block: 'start' }); return true; })()`);
    await sleep(700);
    await prep();
    await full('phone-panel-next.png');
  }
} finally {
  await close();
}
