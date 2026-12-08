#!/usr/bin/env node
// Build map screenshots from the layout lab (dev server only), headless Chrome over CDP.
//
//   npx vite --port 5199 --strictPort --host 127.0.0.1      (in another terminal)
//   node _deliverables/2026-12-06_build-map/capture.mjs
//
// Every state at 1440 and 390 wide (light), plus each state at 1440 in the dark theme.
// Uses the installed Chrome; downloads nothing. Output: this folder, <state>-<width>[-dark].png.
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const LAB = process.env.LAB_URL || 'http://127.0.0.1:5199/panel-lab.html';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9361;
const STATES = (process.env.STATES || 'planning,building,checking,fixing,done').split(',');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const profile = path.join(os.tmpdir(), `manasites-map-capture-${Date.now()}`);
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
  const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send('Page.enable');
  await send('Runtime.enable');

  const shots = [];
  for (const state of STATES) for (const [width, theme] of [[1440, 'light'], [390, 'light'], [1440, 'dark']]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Page.navigate', { url: `${LAB}?view=map&state=${state}&theme=${theme}&chrome=0` });
    const start = Date.now();
    while (Date.now() - start < 20_000) { if (await js('Boolean(document.querySelector(".bm") && document.fonts && document.fonts.status === "loaded")')) break; await sleep(200); }
    // Let the CSS settle on a mid-animation frame (motion is on; the clocks are frozen by chrome=0).
    await sleep(1200);
    const height = await js('Math.ceil(document.documentElement.scrollHeight)');
    const overflow = await js('document.documentElement.scrollWidth > window.innerWidth + 1');
    await send('Emulation.setDeviceMetricsOverride', { width, height: Math.max(600, height), deviceScaleFactor: 1, mobile: width < 600 });
    await sleep(300);
    const picture = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const name = `${state}-${width}${theme === 'dark' ? '-dark' : ''}.png`;
    writeFileSync(path.join(here, name), Buffer.from(picture.result.data, 'base64'));
    shots.push({ name, height, overflow });
    console.log(`${name}  height ${height}${overflow ? '  ** SIDEWAYS SCROLL **' : ''}`);
  }
  ws.close();
  if (shots.some((shot) => shot.overflow)) process.exitCode = 2;
} finally {
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold it */ }
}
