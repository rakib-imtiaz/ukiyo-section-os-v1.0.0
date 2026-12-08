// Small CDP driver for the redesign capture (step 1). Headless system Chrome, no downloads, no Playwright.
// Pattern taken from _deliverables/2026-12-06_promo-video/scripts/cdp.mjs and the Stripe pilot capture.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ port = 9391 } = {}) {
  const profile = path.join(os.tmpdir(), `manasites-redesign-${Date.now()}`);
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--force-color-profile=srgb', '--disable-features=Translate', '--mute-audio',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  let up = false;
  for (let i = 0; i < 120 && !up; i += 1) {
    try { await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); up = true; } catch { await sleep(250); }
  }
  if (!up) throw new Error('Chrome debugging port never came up');
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => {
    const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (answer.result?.exceptionDetails) throw new Error(`page script: ${answer.result.exceptionDetails.exception?.description?.slice(0, 300) ?? answer.result.exceptionDetails.text}`);
    return answer.result?.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  // Stable stills: no half-finished rise-in animations in the pictures (colours are unchanged).
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  let size = { width: 1440, height: 900, mobile: false };
  const page = {
    send, js,
    get size() { return size; },
    async view(width, height, mobile = false) {
      size = { width, height, mobile };
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    },
    async goto(url, settle = 1800) {
      await send('Page.navigate', { url });
      const start = Date.now();
      while (Date.now() - start < 20000) {
        try { if (await js('document.readyState === "complete"')) break; } catch { /* navigating */ }
        await sleep(150);
      }
      await sleep(settle);
    },
    async until(expression, label, timeout = 20000) {
      const start = Date.now();
      while (Date.now() - start < timeout) { try { if (await js(expression)) return true; } catch { /* loading */ } await sleep(200); }
      throw new Error(`timed out waiting for ${label}`);
    },
    async raw(file, params = {}) {
      mkdirSync(path.dirname(file), { recursive: true });
      const picture = await send('Page.captureScreenshot', { format: 'png', ...params });
      if (!picture.result) throw new Error(`screenshot failed: ${JSON.stringify(picture.error)}`);
      writeFileSync(file, Buffer.from(picture.result.data, 'base64'));
      return file;
    },
    async clearCookies() { await send('Network.clearBrowserCookies'); },
  };
  const close = async () => {
    try { ws.close(); } catch { /* gone */ }
    chrome.kill();
    await sleep(700);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* still held */ }
  };
  return { page, close };
}

/** Text helpers injected into every page (window.__p). */
export const HELPERS = `window.__p = {
  vis(n) { return n && n.offsetParent !== null || (n && getComputedStyle(n).position === 'fixed'); },
  clickable(text, root, exact) {
    const all = [...(root || document).querySelectorAll('button, a, [role="button"], [role="tab"], [role="radio"], [role="menuitem"], label, summary')];
    const norm = (n) => n.textContent.trim().replace(/\\s+/g, ' ');
    return all.find((n) => __p.vis(n) && (exact ? norm(n) === text : norm(n).includes(text)));
  },
  click(text, root, exact) {
    const el = __p.clickable(text, root, exact);
    if (!el) throw new Error('no clickable element with text: ' + text);
    el.scrollIntoView({ block: 'center' }); el.click(); return true;
  },
  tryClick(text, root, exact) { try { return __p.click(text, root, exact); } catch { return false; } },
  tick(text) {
    const label = [...document.querySelectorAll('label')].find((n) => __p.vis(n) && n.textContent.includes(text));
    if (!label) throw new Error('no box with text: ' + text);
    const box = label.querySelector('input[type=checkbox]') || document.getElementById(label.htmlFor);
    if (!box.checked) box.click(); return true;
  },
  fill(selector, value) {
    const el = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!el) throw new Error('no field ' + selector);
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  },
  selectByText(selector, text) {
    const el = document.querySelector(selector);
    const option = [...el.options].find((o) => o.textContent.includes(text));
    if (!option) throw new Error('no option ' + text);
    return __p.fill(el, option.value);
  },
  has(text) { return document.body.innerText.includes(text); },
  top() { scrollTo(0, 0); for (const el of document.querySelectorAll('*')) { if (el.scrollTop) el.scrollTop = 0; } return true; },
  // How much taller the page is than the window: the largest overflow of the page or any big scroll box.
  overflow() {
    let extra = Math.max(0, document.scrollingElement.scrollHeight - innerHeight);
    for (const el of document.querySelectorAll('*')) {
      if (el.clientHeight < 240 || el.clientWidth < 240) continue;
      const cs = getComputedStyle(el);
      if (!/(auto|scroll)/.test(cs.overflowY)) continue;
      extra = Math.max(extra, el.scrollHeight - el.clientHeight);
    }
    return Math.round(extra);
  },
}; true`;

export function readCode(log, email, fromOffset) {
  const text = readFileSync(log, 'utf8').slice(fromOffset);
  const marker = `to ${email}:`;
  let at = text.lastIndexOf(marker);
  if (at < 0) return null;
  const chunk = text.slice(at, at + 600);
  return chunk.match(/\b(\d{6})\b/)?.[1] ?? null;
}
