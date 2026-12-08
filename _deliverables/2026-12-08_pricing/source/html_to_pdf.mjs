// Print an HTML file to PDF with headless Chrome over CDP (footer with page numbers; waits for the inlined fonts).
//   node html_to_pdf.mjs <in.html> <out.pdf> "<footer title>"
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const [IN, OUT, FOOT = ''] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9300 + Math.floor(Math.random() * 300);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mh-pdf-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--disable-extensions', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
const bye = (c) => { try { chrome.kill(); } catch {} try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} process.exit(c); };
setTimeout(() => { console.log('TIMEOUT'); bye(2); }, 120000).unref();
let ok = false;
for (let i = 0; i < 40 && !ok; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); ok = true; } catch { await sleep(250); } }
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setEmulatedMedia', { media: 'print', features: [{ name: 'prefers-color-scheme', value: 'light' }] });
await send('Page.navigate', { url: pathToFileURL(path.resolve(IN)).href });
for (let i = 0; i < 60; i++) { const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }); if (r.result?.result?.value === 'complete') break; await sleep(200); }
const fonts = await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).join(","))', awaitPromise: true, returnByValue: true });
console.log('fonts loaded:', fonts.result?.result?.value);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const footer = `<div style="width:100%;font-family:Segoe UI,Arial,sans-serif;font-size:7.5pt;color:#66736C;padding:0 15mm;display:flex;justify-content:space-between;">
  <span>${esc(FOOT)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
  headerTemplate: '<div></div>', footerTemplate: footer, marginTop: 0.63, marginBottom: 0.71, marginLeft: 0.59, marginRight: 0.59 });
if (!pdf.result?.data) { console.log('print failed', JSON.stringify(pdf).slice(0, 300)); bye(1); }
fs.writeFileSync(OUT, Buffer.from(pdf.result.data, 'base64'));
console.log('pdf', OUT, fs.statSync(OUT).size);
bye(0);
