// v3 captures (2026-12-07): the web app in its new clean look (white + onyx/lime), from the LOCAL demo only
// (npm run hosted:dev -> http://127.0.0.1:5187). Nothing here starts a build, a website check or anything
// that calls the AI engine: it opens pages, fills the New build form (and throws it away), opens menus and tabs.
//
// Sample builds: this capture browser answers the build list and the progress of the sample builds itself
// (a fetch wrapper added with Page.addScriptToEvaluateOnNewDocument). Only this browser sees them; the
// demo's data is unchanged. The state comes from localStorage '__v3' (page cells done, the step, the match).
// Money (credits, costs), the Local demo pill and the welcome card are hidden with injected CSS.
//
//   DEMO_LOG=<demo log> [ONLY=home,cells,match,menu,new,panel,stores,phone,signin] node scripts/capture-v3.mjs
// Output: public/cap/v3/*.png (+ rects.json with element boxes in image pixels).
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { signIn, APP } from './signin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'cap', 'v3');
const ONLY = (process.env.ONLY || 'home,cells,match,menu,new,panel,stores,phone,signin').split(',');
const EMAIL = process.env.EMAIL || 'owner@themebot.test';
mkdirSync(OUT, { recursive: true });
const RECTS_FILE = path.join(OUT, 'rects.json');
const rects = existsSync(RECTS_FILE) ? JSON.parse(readFileSync(RECTS_FILE, 'utf8')) : {};

const MOCK = String.raw`(() => {
  const real = window.fetch.bind(window);
  const st = () => { try { return JSON.parse(localStorage.getItem('__v3') || '{}'); } catch { return {}; } };
  const now = Date.now(); const ago = (min) => new Date(now - min * 60000).toISOString();
  const base = { slug: 'x', workspace_path: '/tmp/x', store_url: 'https://manasites-build-1.myshopify.com', prefix: 'x', dev_theme_name: 'x', autoswap: false, auto_qa: true, qa_mode: 'full', error: null, running: false, delivery: 'download', referenceLabel: null, score_history: [], started_at: null, finished_at: null, iteration: 0, max_iterations: 5, score_threshold: 0.92, last_score: null, status_detail: null, cost: null };
  const STEPS = ['Planning the pages', 'Building the home page', 'Building the shop page', 'Building the collection page', 'Building the product page', 'Building the about page', 'Building the journal page', 'Building the article page', 'Building the contact page', 'Building the FAQ page', 'Building the cart page', 'Building the search page', 'Checking every page against the original'];
  const jobs = (s, realJobs) => {
    const gc = realJobs.find((j) => j.name === 'Golden Crumb Bakery');
    const m = s.match || 'r3';
    const score = { r1: 0.85, r2: 0.91, r3: 0.94 }[m];
    const it = { r1: 1, r2: 2, r3: 3 }[m];
    const hist = [{ iter: 1, score: 0.85, at: ago(70) }, { iter: 2, score: 0.91, at: ago(64) }, { iter: 3, score: 0.94, at: ago(58) }].slice(0, it);
    const gold = gc ? [{ ...gc, referenceLabel: null, react_url: 'https://goldencrumbbakery.com', store_url: 'https://goldencrumb.myshopify.com', status: m === 'r3' ? 'converged' : 'fixing', running: m !== 'r3', iteration: it, last_score: score, score_history: hist, score_threshold: 0.92, max_iterations: 5, auto_qa: true, status_detail: m === 'r3' ? 'Draft theme ready in your store' : 'Fixing the differences on 3 pages', cost: null }] : [];
    return [
      { ...base, id: 'mock-run', name: 'Aurelune', react_url: 'https://aurelune.com', status: 'cloning', running: true, created_at: ago(14), updated_at: ago(0), started_at: ago(14) },
      ...gold,
      { ...base, id: 'mock-linen', name: 'Linen Home', react_url: 'https://linenhome.co', status: 'converged', iteration: 2, last_score: 0.96, score_history: [{ iter: 1, score: 0.9, at: ago(170) }, { iter: 2, score: 0.96, at: ago(160) }], status_detail: 'Theme zip ready to download', created_at: ago(220), updated_at: ago(160), started_at: ago(210), finished_at: ago(160) },
      { ...base, id: 'mock-trail', name: 'Trailbound', react_url: 'https://trailbound.co', status: 'exhausted', iteration: 5, last_score: 0.89, score_history: [{ iter: 1, score: 0.82, at: ago(300) }, { iter: 2, score: 0.89, at: ago(280) }], status_detail: '2 pages are below the goal', created_at: ago(340), updated_at: ago(280), started_at: ago(330), finished_at: ago(280) },
      { ...base, id: 'mock-field', name: 'Field Roast', react_url: 'https://fieldroast.coffee', status: 'queued', created_at: ago(3), updated_at: ago(3) },
    ];
  };
  const progress = (s) => {
    const total = 12; const done = Math.max(0, Math.min(total, s.done ?? 7));
    const step = s.step || STEPS[Math.min(STEPS.length - 1, done + 1)];
    return { step: { n: '3', label: step }, planned: true,
      pages: Array.from({ length: total }, (_, i) => ({ route: '/p' + i, name: 'Page ' + i, planned: 3, built: i < done ? 3 : i === done ? 1 : 0, hasTemplate: i <= done })),
      totals: { pagesPlanned: total, pagesStarted: Math.min(total, done + 1), pagesDone: done, sectionsPlanned: 36, sectionsBuilt: done * 3, changedThisRun: done * 3 },
      files: { sections: done * 3, templates: done, snippets: 4 }, startedAt: now - (2 + done * 1.6) * 60000, elapsedMs: (2 + done * 1.6) * 60000,
      etaMs: Math.max(1, total - done) * 60000 * 1.6, cost: null }; // about 20 min per build: real builds take 18 min or more
  };
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const s = st();
    if (!s.on) return real(input, init);
    if (/\/api\/factory\/jobs\/mock-[a-z]+\/progress/.test(url)) return json(progress(s));
    if (/\/api\/factory\/jobs(\?|$)/.test(url) && (!init || !init.method || init.method === 'GET')) {
      const answer = await real(input, init); const data = await answer.json();
      return json({ ...data, jobs: jobs(s, data.jobs || []) });
    }
    return real(input, init);
  };
})();`;

const HIDE_CSS = `
  .hosted-demo, .hosted-role, .hosted-offline, .hosted-credits-wrap, .wc, .ob-hint { display: none !important; }
  .cl-col-cost { display: none !important; }
  .cl-banner:has(.wc) { display: none !important; }
  .mm-lockup__pt { animation: none !important; }
  .cl-row { grid-template-columns: 56px minmax(160px, 1.2fr) minmax(200px, 1.5fr) 150px 96px 32px !important; }
  *, *::before, *::after { caret-color: transparent !important; }
`;
// Hide money and the local demo address (runs again after each view change).
const SCRUB = `(() => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hits = [];
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (/127\\.0\\.0\\.1:519[78]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/https?:\\/\\/127\\.0\\.0\\.1:519[78]\\/?|127\\.0\\.0\\.1:519[78]\\/?/g, 'goldencrumbbakery.com');
    if (/\\$\\s?\\d/.test(n.nodeValue)) hits.push(n.parentElement);
  }
  for (const el of hits) {
    const box = el.closest('.bm-counter, .cl-kv, [title*="Credits"], [title*="credits"], [title*="budget"]') || el;
    box.style.visibility = 'hidden';
  }
  return hits.length;
})()`;

const { page, close } = await launch({ port: 9384 });
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK });
let scale = 2;
const prep = async () => { await page.css(HIDE_CSS); return page.js(SCRUB); };
const setState = (s) => page.js(`localStorage.setItem('__v3', ${JSON.stringify(JSON.stringify({ on: 1, ...s }))}); true`);
const theme = (t) => page.js(`localStorage.setItem('factory-theme', '${t}'); true`);
const view = async (w, h, mobile = false) => { scale = mobile ? 3 : 2; await page.viewport(w, h, scale, mobile); };
const open = async (hash, settle = 2200) => { await page.goto(`${APP}/?v=${Date.now()}#${hash}`, { settle }); await prep(); await sleep(250); };
const box = (expr) => page.js(`(() => { const el = ${expr}; if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
const px = (r) => r && { x: Math.round(r.x * scale), y: Math.round(r.y * scale), w: Math.round(r.width * scale), h: Math.round(r.height * scale) };
// Grow the window to the whole page (the page scrolls inside .glass-main), then take it all.
const fullPage = async (name, w, mobile = false, minH = 900) => {
  const h = await page.js(`Math.ceil(Math.max(document.scrollingElement.scrollHeight, ...[...document.querySelectorAll('.glass-main')].map((el) => el.scrollHeight)))`);
  await view(w, Math.min(5000, Math.max(minH, h)), mobile);
  await sleep(700);
  await prep();
  await page.shot(path.join(OUT, name));
  console.log(name, w, 'x', h);
  return h;
};
const shotEl = async (expr, name, pad = 0) => {
  const r = await box(expr);
  if (!r) { console.log(`!! missing element for ${name}`); return null; }
  await page.shot(path.join(OUT, name), { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.width + 2 * pad, height: r.height + 2 * pad });
  return r;
};
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const rowOf = (name) => `[...document.querySelectorAll('.cl-row')].find(r => r.querySelector('.cl-row__name b')?.textContent.trim() === ${JSON.stringify(name)})`;
// Phone: put an element's top at y (CSS px) in the window, then take the whole window (bottom tabs included).
const scrollTo = (expr, y) => page.js(`(() => { const el = ${expr}; if (!el) return false; const m = document.querySelector('.glass-main');
  const d = el.getBoundingClientRect().top - ${y}; if (m && m.scrollHeight > m.clientHeight) m.scrollTop += d; else window.scrollBy(0, d); return true; })()`);
const click = (expr) => page.js(`(() => { const el = ${expr}; if (!el) return false; el.click(); return true; })()`);

try {
  await view(1440, 900);
  await signIn(page, EMAIL);
  await setState({ done: 7 });

  // ---------- Builds home, desktop, white and dark ----------
  if (ONLY.includes('home')) {
    for (const t of ['light', 'dark']) {
      await view(1440, 900);
      await theme(t);
      await setState({ done: 7, match: 'r3' });
      await open('builds', 2600);
      const r = {
        top: px(await box('document.querySelector(".hosted-topbar")')),
        hero: px(await box('document.querySelector(".cl-hero")')),
        counts: px(await box('document.querySelector(".cl-counts")')),
        live: px(await box('document.querySelector(".cl-live")')),
        cells: px(await box('document.querySelector(".cl-cells")')),
        listhead: px(await box('document.querySelector(".cl-listhead")')),
        rows: px(await box('document.querySelector(".cl-rows")')),
        gold: px(await box(rowOf('Golden Crumb Bakery'))),
      };
      rects[`home-${t}`] = r;
      await fullPage(`home-${t}.png`, 1440);
    }
    await theme('light');
  }

  // ---------- "Building now": the page cells filling in (desktop and phone) ----------
  if (ONLY.includes('cells')) {
    for (const [w, mobile, dir] of [[1440, false, 'cells'], [390, true, 'pcells']]) {
      mkdirSync(path.join(OUT, dir), { recursive: true });
      for (let k = 0; k <= 12; k += 1) {
        await view(w, mobile ? 844 : 900, mobile);
        await setState({ done: k, match: 'r3' });
        await open('builds', 1700);
        const file = `${dir}/${String(k).padStart(3, '0')}.png`;
        if (mobile) {
          await scrollTo('document.querySelector(".cl-live")', 110);
          await sleep(400);
          await page.shot(path.join(OUT, file));
          if (k === 0) rects.pcells = { live: px(await box('document.querySelector(".cl-live")')), cells: px(await box('document.querySelector(".cl-cells")')) };
        } else {
          await page.js(`document.querySelector('.cl-live')?.scrollIntoView({ block: 'center' }); true`);
          await sleep(300);
          const r = await shotEl('document.querySelector(".cl-live")', file, 0);
          if (k === 0) console.log(dir, r && `${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
    }
  }

  // ---------- Match: round 1 -> 2 -> 3 on the Golden Crumb row (desktop and phone) ----------
  if (ONLY.includes('match')) {
    for (const [w, mobile, pre] of [[1440, false, 'row'], [390, true, 'prow']]) {
      for (const m of ['r1', 'r2', 'r3']) {
        await view(w, mobile ? 844 : 900, mobile);
        await setState({ done: 7, match: m });
        await open('builds', 1900);
        if (mobile) {
          await scrollTo(rowOf('Golden Crumb Bakery'), 300);
          await sleep(400);
          await page.shot(path.join(OUT, `${pre}-${m}.png`));
          const rr = await page.js(`(() => { const r = (${rowOf('Golden Crumb Bakery')}).getBoundingClientRect(); const m = (${rowOf('Golden Crumb Bakery')}).querySelector('.cl-match').getBoundingClientRect(); return { row: { x: r.x * 3, y: r.y * 3, w: r.width * 3, h: r.height * 3 }, match: { x: m.x * 3, y: m.y * 3, w: m.width * 3, h: m.height * 3 } }; })()`);
          rects[`${pre}-${m}`] = rr;
          continue;
        }
        await page.js(`(${rowOf('Golden Crumb Bakery')})?.scrollIntoView({ block: 'center' }); true`);
        await sleep(300);
        const r = await shotEl(rowOf('Golden Crumb Bakery'), `${pre}-${m}.png`, 6);
        const mm = await box(`(${rowOf('Golden Crumb Bakery')}).querySelector('.cl-match')`);
        rects[`${pre}-${m}`] = { row: px(r), match: mm && px({ x: mm.x - r.x + 6, y: mm.y - r.y + 6, width: mm.width, height: mm.height }) };
      }
    }
  }

  // ---------- The row menu on the running build (Pause) ----------
  if (ONLY.includes('menu')) {
    for (const [w, mobile, name] of (process.env.MENU_DESKTOP_ONLY ? [[1440, false, 'menu-light.png']] : [[1440, false, 'menu-light.png'], [390, true, 'pmenu-light.png']])) {
      await view(w, mobile ? 844 : 900, mobile);
      await setState({ done: 7, match: 'r3' });
      await open('builds', 2200);
      if (mobile) await scrollTo(rowOf('Aurelune'), 330); else await page.js(`(${rowOf('Aurelune')})?.scrollIntoView({ block: 'start' }); true`);
      await sleep(300);
      await click(`(${rowOf('Aurelune')}).querySelector('.cl-row__menu button')`);
      await sleep(600);
      await prep();
      if (mobile) {
        await scrollTo(rowOf('Aurelune'), 330);
        await sleep(400);
        await page.shot(path.join(OUT, name));
        rects[name.replace('.png', '')] = await page.js(`(() => { const r = (${rowOf('Aurelune')}).getBoundingClientRect(); const m = document.querySelector('.tb-menu').getBoundingClientRect(); return { row: { x: r.x * 3, y: r.y * 3, w: r.width * 3, h: r.height * 3 }, menu: { x: m.x * 3, y: m.y * 3, w: m.width * 3, h: m.height * 3 } }; })()`);
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        continue;
      }
      const row = await box(rowOf('Aurelune'));
      const menu = await box('document.querySelector(".tb-menu")');
      if (!menu) { console.log('!! no menu'); continue; }
      const x0 = mobile ? 0 : row.x - 12; const x1 = mobile ? w : row.x + row.width + 12;
      const y0 = row.y - (mobile ? 20 : 150); const y1 = Math.max(menu.y + menu.height, row.y + row.height) + (mobile ? 30 : 60);
      await page.shot(path.join(OUT, name), { x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
      // the same part of the page with the menu closed (for the click)
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await click('document.body');
      await sleep(500);
      if (await box('document.querySelector(".tb-menu")')) await click(`(${rowOf('Aurelune')}).querySelector('.cl-row__menu button')`);
      await sleep(500);
      await page.shot(path.join(OUT, name.replace('-light', '-closed')), { x: x0, y: y0, width: x1 - x0, height: y1 - y0 });
      console.log('closed menu?', !(await box('document.querySelector(".tb-menu")')));
      await click(`(${rowOf('Aurelune')}).querySelector('.cl-row__menu button')`);
      await sleep(400);
      rects[name.replace('.png', '')] = { row: px({ x: row.x - x0, y: row.y - y0, width: row.width, height: row.height }), menu: px({ x: menu.x - x0, y: menu.y - y0, width: menu.width, height: menu.height }), items: await page.js(`[...document.querySelectorAll('.tb-menu [role=menuitem]')].map(b => b.textContent.trim() + (b.disabled ? ' (off)' : ''))`) };
      console.log(name, rects[name.replace('.png', '')].items.join(', '));
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
  }

  // ---------- New build: step 1 (link typed, not sent) and the delivery choice ----------
  if (ONLY.includes('new')) {
    const fill = (sel, value) => page.js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); return true; })()`);
    for (const [w, mobile, pre] of [[1440, false, ''], [390, true, 'p']]) {
      await view(w, mobile ? 844 : 900, mobile);
      await page.js(`localStorage.removeItem('factory-easy-draft'); true`);
      await open('new', 2400);
      // empty first (the link field and the drop zone, for the typing shot)
      rects[`${pre}new-step1`] = {
        name: px(await box('document.querySelector(\'input[placeholder="Wild & Sacred"]\')')),
        link: px(await box('document.querySelector(\'input[placeholder="https://my-website.vercel.app"]\')')),
        drop: px(await box(`[...document.querySelectorAll('div,label,button')].filter(e => e.textContent.trim().startsWith('Drop your project')).pop()?.closest('label, div')`)),
        next: px(await box(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('Next'))`)),
      };
      await fill('input[placeholder="Wild & Sacred"]', 'Aurelune');
      await sleep(300);
      await fullPage(`${pre}new-step1-empty.png`, w, mobile, mobile ? 844 : 900);
      await view(w, mobile ? 844 : 900, mobile);
      await fill('input[placeholder="https://my-website.vercel.app"]', 'https://aurelune.com');
      await sleep(400);
      await fullPage(`${pre}new-step1.png`, w, mobile, mobile ? 844 : 900);
      // the delivery step, opened from a saved form draft (no website check runs)
      await view(w, mobile ? 844 : 900, mobile);
      await page.js(`localStorage.setItem('factory-easy-draft', JSON.stringify({ step: 2, storeName: 'Aurelune', siteUrl: 'https://aurelune.com', intakeId: null, reactFilesPath: 'aurelune.zip', info: null, sourceKind: 'zip', confirmed: true, qaEngine: 'engine', setupMode: 'manual', shop: null, previewId: null, delivery: 'download' })); true`);
      await open('new', 2400);
      rects[`${pre}new-delivery`] = { cards: await page.js(`[...document.querySelectorAll('.setup-choice__card')].map(e => { const b = e.getBoundingClientRect(); return { x: Math.round((b.x + scrollX) * ${scale}), y: Math.round((b.y + scrollY) * ${scale}), w: Math.round(b.width * ${scale}), h: Math.round(b.height * ${scale}) }; })`) };
      await fullPage(`${pre}new-delivery.png`, w, mobile, mobile ? 844 : 900);
      await page.js(`localStorage.removeItem('factory-easy-draft'); true`);
    }
  }

  // ---------- Build panel of the demo build: overview, live code, compare ----------
  if (ONLY.includes('panel')) {
    await view(1440, 900);
    await setState({ done: 7, match: 'r3' });
    await open('builds', 2200);
    await click(`(${rowOf('Golden Crumb Bakery')})`);
    await sleep(2600);
    await prep();
    await page.shot(path.join(OUT, 'panel-overview.png'));
    for (const tab of ['Live code']) {
      const ok = await click(byText('button, [role="tab"]', tab));
      if (!ok) { console.log('!! no tab', tab); continue; }
      await sleep(2600);
      await prep();
      await page.shot(path.join(OUT, `panel-${tab.toLowerCase().replace(/\W+/g, '-')}.png`));
      console.log('panel', tab);
    }
    await page.js(`document.querySelector('.lc')?.scrollIntoView({ block: 'start' }); true`);
    await sleep(600);
    const lc = await shotEl('document.querySelector(".lc")', 'livecode.png', 0);
    rects.livecode = { box: px(lc), window: px(await box('document.querySelector(".lc-window")')) };
    console.log('livecode', lc && `${Math.round(lc.width)}x${Math.round(lc.height)}`);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  }

  // ---------- Stores ----------
  if (ONLY.includes('stores')) {
    for (const t of ['light', 'dark']) {
      await view(1440, 900);
      await theme(t);
      await open('store', 2200);
      await page.shot(path.join(OUT, `stores-${t}.png`));
    }
    await theme('light');
    await view(390, 844, true);
    await open('store', 2200);
    await page.shot(path.join(OUT, 'pstores-light.png'));
    await theme('light');
  }

  // ---------- Phone: Builds home with the bottom tabs ----------
  if (ONLY.includes('phone')) {
    for (const t of ['light', 'dark']) {
      await view(390, 844, true);
      await theme(t);
      await setState({ done: 7, match: 'r3' });
      await open('builds', 2400);
      await page.shot(path.join(OUT, `phone-${t}.png`));
      await page.js(`(() => { const m = document.querySelector('.glass-main'); if (m) m.scrollTop = document.querySelector('.cl-live').getBoundingClientRect().top - 120; else scrollTo(0, document.querySelector('.cl-live').getBoundingClientRect().top - 120); return true; })()`);
      await sleep(500);
      await page.shot(path.join(OUT, `phone-${t}-live.png`));
      await view(390, 844, true);
      await open('builds', 1800);
      await fullPage(`phone-home-${t}.png`, 390, true, 844);
    }
    await theme('light');
  }

  // ---------- Sign in (signed out) ----------
  if (ONLY.includes('signin')) {
    for (const [w, mobile, name] of [[1440, false, 'signin.png'], [390, true, 'psignin.png']]) {
      await view(w, mobile ? 844 : 900, mobile);
      await page.send('Network.enable');
      await page.send('Network.clearBrowserCookies');
      await page.goto(`${APP}/?v=${Date.now()}`, { settle: 2400 });
      await page.css(HIDE_CSS);
      await page.shot(path.join(OUT, name));
    }
  }
} finally {
  writeFileSync(RECTS_FILE, JSON.stringify(rects, null, 1));
  await page.js(`localStorage.removeItem('__v3'); localStorage.removeItem('factory-easy-draft'); localStorage.setItem('factory-theme', 'light'); true`).catch(() => {});
  await close();
}
