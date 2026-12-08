#!/usr/bin/env node
// Look at the real build panel in the local hosted demo (npm run hosted:dev must be running).
// Signs in as owner@manasites.test (code read from the demo log), opens the first build that has
// progress, and saves screenshots of the build map at 1440 and 390 wide. No store, no AI.
//
//   node _deliverables/2026-12-06_build-map/check-real-panel.mjs [path-to-demo-log]
import { spawn } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const LOG = process.argv[2] || path.join(root, '.hosted-dev', 'dev-run.log');
const UI = 'http://127.0.0.1:5187/';
const EMAIL = process.env.EMAIL || 'owner@manasites.test';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9363;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const profile = path.join(os.tmpdir(), `manasites-real-panel-${Date.now()}`);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 80; i += 1) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => { ws.onopen = resolve; });
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails?.exception?.description || message.params.exceptionDetails?.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
  };
  const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: UI });
  await sleep(2500);

  // Sign in: ask for a code, read it from the demo log, send it back (the cookie lands in this browser).
  const before = readFileSync(LOG, 'utf8').length;
  console.log('start', await js(`fetch('/api/hosted/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ${JSON.stringify(EMAIL)} }) }).then((r) => r.status)`));
  let code = null;
  for (let i = 0; i < 40 && !code; i += 1) { await sleep(250); const fresh = readFileSync(LOG, 'utf8').slice(before); code = fresh.match(/sign-in code[^\n]*?(\d{6})/i)?.[1] ?? fresh.match(/(\d{6})[^\n]*sign-in code/i)?.[1] ?? null; }
  if (!code) throw new Error('no sign-in code in the demo log');
  console.log('verify', await js(`fetch('/api/hosted/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: ${JSON.stringify(EMAIL)}, code: ${JSON.stringify(code)}, remember: true }) }).then((r) => r.status)`));

  const jobs = await js(`fetch('/api/factory/jobs').then((r) => r.json()).then((d) => d.jobs.map((j) => ({ id: j.id, name: j.name, status: j.status })))`);
  console.log('jobs', JSON.stringify(jobs));
  if (!jobs?.length) throw new Error('this account has no builds');
  const pick = process.env.JOB_ID ? jobs.find((job) => job.id === process.env.JOB_ID) : jobs[0];
  const progress = await js(`fetch('/api/factory/jobs/${pick.id}/progress').then((r) => r.json())`);
  console.log('progress keys', Object.keys(progress || {}).join(','), 'steps', progress?.steps?.length ?? 0, 'pages', progress?.pages?.length ?? 0);

  await send('Page.navigate', { url: UI });
  await sleep(3000);
  // Open the build: click the element that shows its name.
  const opened = await js(`(() => { const name = ${JSON.stringify(pick.name)}; const nodes = [...document.querySelectorAll('button, a, [role="button"], li, tr, article, div')].filter((el) => el.textContent.trim().startsWith(name) || el.textContent.includes(name)); const target = nodes.reverse().find((el) => el.matches('button, a, [role="button"]') || el.onclick || el.closest('button, a, [role="button"]')); const click = target?.closest('button, a, [role="button"]') || target; if (!click) return false; click.click(); return click.tagName + ' ' + click.className; })()`);
  console.log('opened', opened);
  for (let i = 0; i < 40; i += 1) { if (await js('Boolean(document.querySelector(".bm"))')) break; await sleep(300); }
  const hasMap = await js('Boolean(document.querySelector(".bm"))');
  console.log('map on page', hasMap);
  if (hasMap) {
    for (const width of [1440, 390]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
      await sleep(1200);
      await js(`document.querySelector('.bm').scrollIntoView({ block: 'start' })`);
      await sleep(400);
      const box = await js(`(() => { const card = document.querySelector('.bp--map') || document.querySelector('.bm'); const r = card.getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(window.innerWidth, r.width + 16), height: r.height + 16 }; })()`);
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 }, captureBeyondViewport: true });
      const name = `real-panel-${width}.png`;
      writeFileSync(path.join(here, name), Buffer.from(shot.result.data, 'base64'));
      console.log(name, JSON.stringify(box), 'sideways scroll', await js('document.documentElement.scrollWidth > window.innerWidth + 1'));
    }
    console.log('summary', await js(`document.querySelector('.bm [role="img"]')?.getAttribute('aria-label')`));
  }
  console.log('page errors', errors.length ? errors.slice(0, 5) : 'none');
  ws.close();
} finally {
  chrome.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* still held */ }
}
