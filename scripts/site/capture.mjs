#!/usr/bin/env node
// Product images for the landing page (site/img), taken from the local hosted demo.
//
//   npm run hosted:dev          (in another terminal — the demo must be running)
//   npm run site:capture
//
// Headless Chrome over CDP. Signs in as a demo account through the app's own API (the code is read
// from .hosted-dev/dev.log, where the local Cloud prints it), then walks the build wizard twice:
//   820 wide @2x → app-wizard-*-card-wide.webp (just the wizard card, for tablet and desktop)
//   430 wide @2x → app-wizard-*-card.webp (just the wizard card, for phones)
// It also captures the demo website itself (site-golden-crumb.webp) and where its sections sit
// (site-golden-crumb.json), for the landing page's "your site → Shopify sections" picture.
// Demo-only details (the "Local demo" badge and notices, test email, 127.0.0.1 address, demo budget)
// are swapped for neutral sample values before each shot. Nothing here talks to Shopify or a real AI.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, 'site', 'img');
const logFile = path.join(root, '.hosted-dev', 'dev.log');
const APP = process.env.HOSTED_UI_URL || 'http://127.0.0.1:5187';
const SITE = process.env.HOSTED_SITE_URL || 'http://127.0.0.1:5197/';
const EMAIL = process.env.CAPTURE_EMAIL || 'site-capture@themebot.test';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9351;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SWAPS = [
  [EMAIL, 'hello@goldencrumb.com'],
  [SITE, 'https://goldencrumb.com'],
  ['golden-crumb-demo.myshopify.com', 'golden-crumb.myshopify.com'],
  ['Automatic checking is turned off — you review the result yourself.', 'It then compares the two sites (quietly, in the background) and fixes differences, up to 5 rounds, until they match at least 92%.'],
  ['$10.00', '$35.00'],
  ['$11.13', '$110.00'],
];

mkdirSync(outDir, { recursive: true });
const profile = path.join(os.tmpdir(), `themebot-site-capture-${Date.now()}`);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

try {
  let up = false;
  for (let i = 0; i < 120 && !up; i += 1) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); up = true; } catch { await sleep(250); } }
  if (!up) throw new Error('Chrome debugging port never came up');
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (event) => { const message = JSON.parse(event.data); if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); } };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => {
    const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (answer.result?.exceptionDetails) throw new Error(`page script failed: ${answer.result.exceptionDetails.exception?.description ?? answer.result.exceptionDetails.text}`);
    return answer.result?.result?.value;
  };
  const until = async (expression, label, timeoutMs = 20_000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) { if (await js(expression)) return; await sleep(250); }
    const debug = path.join(os.tmpdir(), 'themebot-site-capture-timeout.png');
    const picture = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(debug, Buffer.from(picture.result.data, 'base64'));
    throw new Error(`timed out waiting for ${label} (page: ${await js('location.href')}; screenshot: ${debug})`);
  };
  // Page helpers: click by visible text, type into React-controlled fields, dress the page, find a card.
  const helpers = `
    window.__tb = {
      click(text) {
        const all = [...document.querySelectorAll('button, a, [role="button"], label')];
        const el = all.find((node) => node.offsetParent !== null && node.textContent.trim().replace(/\\s+/g, ' ').includes(text));
        if (!el) throw new Error('no clickable element with text: ' + text);
        el.click(); return true;
      },
      fill(selector, value) {
        const el = document.querySelector(selector);
        if (!el) throw new Error('no field ' + selector);
        const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        return true;
      },
      has(text) { return document.body.innerText.includes(text); },
      dress() {
        const swaps = ${JSON.stringify(SWAPS)};
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const [from, to] of swaps) if (node.nodeValue.includes(from)) node.nodeValue = node.nodeValue.split(from).join(to);
        }
        for (const el of document.querySelectorAll('span, div, a, button')) if (el.textContent.trim() === 'Local demo') el.style.display = 'none';
        // The "Local demo: …" notice: from its bold label, climb to the outermost box holding only that notice.
        for (const label of document.querySelectorAll('b, strong')) {
          if (label.textContent.trim() !== 'Local demo:') continue;
          let box = label.parentElement;
          while (box.parentElement && box.parentElement.textContent.trim() === box.textContent.trim()) box = box.parentElement;
          box.style.display = 'none';
        }
        return true;
      },
      // The wizard card holding a heading: the nearest rounded ancestor with its own background.
      card(heading) {
        const title = [...document.querySelectorAll('h1, h2, h3, h4, p, div')].find((n) => n.children.length === 0 && n.textContent.trim() === heading);
        if (!title) throw new Error('no heading ' + heading);
        let box = title.parentElement;
        while (box && box !== document.body) {
          const style = getComputedStyle(box);
          const bg = style.backgroundColor.match(/[\\d.]+/g) ?? [];
          const opaque = bg.length >= 3 && (bg.length < 4 || Number(bg[3]) > 0.3);
          if (parseFloat(style.borderTopLeftRadius) >= 10 && opaque) break;
          box = box.parentElement;
        }
        const r = (box ?? title).getBoundingClientRect();
        return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height };
      },
    }; true`;

  let view = null;
  async function shot(name, cardHeading = null) {
    await sleep(700);
    await js(helpers);
    await js(`__tb.dress()`);
    await sleep(150);
    let params = { format: 'webp', quality: 88 };
    if (cardHeading) {
      const box = await js(`__tb.card(${JSON.stringify(cardHeading)})`);
      const pad = 10;
      params = { ...params, captureBeyondViewport: true, clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + pad * 2, height: box.height + pad * 2, scale: 1 } };
    }
    const answer = await send('Page.captureScreenshot', params);
    writeFileSync(path.join(outDir, name), Buffer.from(answer.result.data, 'base64'));
    console.log(`-> site/img/${name}`);
  }

  async function setView(next) {
    view = next;
    await send('Emulation.setDeviceMetricsOverride', { width: next.width, height: next.height, deviceScaleFactor: 2, mobile: next.mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: next.mobile });
  }

  await send('Page.enable');
  await setView({ name: 'desktop', width: 1440, height: 900, mobile: false });

  // 1. The demo website itself, and where its sections are.
  await send('Page.navigate', { url: SITE });
  await sleep(1500);
  await js(`(() => { const f = document.querySelector('footer'); if (f) f.textContent = 'Golden Crumb Bakery · Open daily from 7am'; return true; })()`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 2, mobile: false });
  await sleep(500);
  const layout = await js(`(() => {
    const height = document.documentElement.scrollHeight;
    const part = (selector, name) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); return { name, top: +(100 * (r.top + scrollY) / height).toFixed(2), height: +(100 * r.height / height).toFixed(2) }; };
    return { width: 1200, height, sections: [part('header.nav', 'Header'), part('section.hero', 'Hero'), part('section.features', 'Product cards'), part('section.cta', 'Call to action'), part('footer', 'Footer')].filter(Boolean) };
  })()`);
  const siteShot = await send('Page.captureScreenshot', { format: 'webp', quality: 90, captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1200, height: layout.height, scale: 1 } });
  writeFileSync(path.join(outDir, 'site-golden-crumb.webp'), Buffer.from(siteShot.result.data, 'base64'));
  writeFileSync(path.join(outDir, 'site-golden-crumb.json'), JSON.stringify(layout, null, 2) + '\n');
  console.log('-> site/img/site-golden-crumb.webp + .json', JSON.stringify(layout.sections));
  await setView({ name: 'desktop', width: 1440, height: 900, mobile: false });

  // 2. Sign in through the app's API; the local Cloud prints the code to the dev log.
  await send('Page.navigate', { url: APP });
  await sleep(2500);
  const before = readFileSync(logFile, 'utf8').length;
  await js(`fetch('/api/hosted/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ${JSON.stringify(EMAIL)} }) }).then((r) => r.status)`);
  let code = null;
  for (let i = 0; i < 40 && !code; i += 1) {
    code = readFileSync(logFile, 'utf8').slice(before).match(new RegExp(`to ${escapeRe(EMAIL)}: (\\d{6})`))?.[1] ?? null;
    if (!code) await sleep(250);
  }
  if (!code) throw new Error('no sign-in code appeared in .hosted-dev/dev.log — is npm run hosted:dev running?');
  const verified = await js(`fetch('/api/hosted/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ${JSON.stringify(EMAIL)}, code: '${code}' }) }).then((r) => r.status)`);
  if (verified !== 200) throw new Error(`sign-in failed (${verified})`);
  // Make sure this account has the fake demo store saved (the demo never contacts Shopify).
  await js(`(async () => {
    const list = await (await fetch('/api/factory/stores')).json();
    if ((list.stores ?? []).some((store) => store.shop_domain === 'golden-crumb-demo.myshopify.com')) return true;
    const saved = await fetch('/api/factory/stores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeUrl: 'golden-crumb-demo.myshopify.com', clientId: '0123456789abcdef0123456789abcdef', clientSecret: 'shpss_demo0123456789abcdef', label: 'Golden Crumb' }) });
    if (!saved.ok) throw new Error('could not save the demo store: ' + saved.status + ' ' + await saved.text());
    return true;
  })()`);

  // 3. The wizard, on desktop (whole window) and on a phone (just the card).
  async function wizard(suffix, crop) {
    // Start from an empty wizard: the app keeps an unfinished wizard as a draft in localStorage, and an
    // open wizard writes it back — so clear it from the builds page.
    await send('Page.navigate', { url: `${APP}/?v=${Date.now()}#builds` });
    await sleep(2000);
    await js(`localStorage.clear(); sessionStorage.clear(); true`); // a throwaway headless profile: nothing else to keep
    // The app mirrors its view in the address (#new = the wizard), which works at any width.
    await send('Page.navigate', { url: `${APP}/?v=${Date.now()}#new` }); // the query forces a real load, not a same-page hash change
    await sleep(2500);
    await js(helpers);
    await until(`!!document.querySelector('input[placeholder="Wild & Sacred"]')`, 'wizard');
    await js(`__tb.fill('input[placeholder="Wild & Sacred"]', 'Golden Crumb')`);
    await js(`__tb.fill('input[placeholder="https://my-website.vercel.app"]', 'https://goldencrumb.com')`);
    await sleep(300);
    await js(`__tb.fill('input[placeholder="https://my-website.vercel.app"]', ${JSON.stringify(SITE)})`);
    await sleep(300);
    await js(`__tb.click('Next')`);
    await until(`(() => { const b = [...document.querySelectorAll('button')].find((n) => n.textContent.includes("Yes, that's my website")); return b && !b.disabled; })()`, 'website picture', 90_000);
    await sleep(1200);
    await shot(`app-wizard-preview${suffix}.webp`, crop ? 'Is this your website?' : null);
    await js(`__tb.click("Yes, that's my website")`);
    await until(`!!document.querySelector('select[aria-label="Your Shopify store"]')`, 'store picker');
    await js(`(() => { const s = document.querySelector('select[aria-label="Your Shopify store"]'); const o = [...s.options].find((n) => n.textContent.includes('golden-crumb-demo')); if (!o) throw new Error('demo store not connected for this account'); return __tb.fill('select[aria-label="Your Shopify store"]', o.value); })()`);
    await sleep(300);
    await js(`__tb.click('Next')`);
    await until(`__tb.has('Client Secret already saved')`, 'store keys step');
    await shot(`app-wizard-store${suffix}.webp`, crop ? 'Connect Manasites to your store' : null);
    await js(`__tb.click('Next')`);
    await until(`__tb.has('WHAT WILL HAPPEN') || __tb.has('What will happen')`, 'review step');
    await shot(`app-wizard-review${suffix}.webp`, crop ? 'Review & start' : null);
    await js(`__tb.click('Cancel')`);
    await sleep(800);
  }

  // Wide screens: the same cards from a medium-width window, so they stay sharp and readable when large.
  await setView({ name: 'wide', width: 820, height: 2400, mobile: false });
  await wizard('-card-wide', true);
  // Tall enough that each card fits on screen (the app scrolls inside its own panel, so off-screen parts would be blank).
  await setView({ name: 'phone', width: 430, height: 2400, mobile: true });
  await wizard('-card', true);

  ws.close();
} finally {
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
}
