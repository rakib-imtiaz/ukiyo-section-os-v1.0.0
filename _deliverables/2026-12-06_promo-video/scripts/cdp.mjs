// Small CDP helper: the installed Chrome, headless, driven over the DevTools protocol.
// No downloads. Used by capture.mjs (stills at 2x) and screencast.mjs (short motion bursts).
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ port = 9377 } = {}) {
  const profile = path.join(os.tmpdir(), `manasites-promo-${Date.now()}`);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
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
  const listeners = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); return; }
    if (message.method && listeners.has(message.method)) for (const fn of listeners.get(message.method)) fn(message.params);
  };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(`JS error: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`);
    return r.result?.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');

  const page = {
    send, on, js,
    async viewport(width, height, scale = 2, mobile = false) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    },
    async goto(url, { settle = 800 } = {}) {
      await send('Page.navigate', { url });
      const start = Date.now();
      while (Date.now() - start < 20000) {
        try { if (await js('document.readyState === "complete" && (!document.fonts || document.fonts.status === "loaded")')) break; } catch { /* navigating */ }
        await sleep(150);
      }
      await sleep(settle);
    },
    async waitFor(expression, timeout = 15000) {
      const start = Date.now();
      while (Date.now() - start < timeout) { try { if (await js(expression)) return true; } catch { /* not yet */ } await sleep(150); }
      throw new Error(`Timed out waiting for: ${expression}`);
    },
    async css(text) {
      await js(`(() => { let s = document.getElementById('__promo_css'); if (!s) { s = document.createElement('style'); s.id='__promo_css'; document.head.appendChild(s); } s.textContent += ${JSON.stringify(text)}; })()`);
    },
    async shot(file, clip) {
      mkdirSync(path.dirname(file), { recursive: true });
      const params = { format: 'png', captureBeyondViewport: Boolean(clip) };
      if (clip) params.clip = { ...clip, scale: 1 };
      const picture = await send('Page.captureScreenshot', params);
      if (!picture.result) throw new Error(`screenshot failed: ${JSON.stringify(picture.error)}`);
      writeFileSync(file, Buffer.from(picture.result.data, 'base64'));
      return file;
    },
    async rect(selector) {
      return js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
    },
  };
  const close = async () => {
    try { ws.close(); } catch { /* gone */ }
    chrome.kill();
    await sleep(600);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
  };
  return { page, close };
}
