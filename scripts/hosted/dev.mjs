#!/usr/bin/env node
// npm run hosted:dev — Manasites hosted mode, all on this computer, to click through in a browser:
// sign in → connect a store → build → watch progress and cost → sign out.
//
//   Manasites Cloud   http://127.0.0.1:8810   accounts, sign-in codes (printed here), credits
//   App server       http://127.0.0.1:8797   MANASITES_HOSTED=1, local demo (no store is ever contacted)
//   Web app (Vite)   http://127.0.0.1:5187   ← open this
//   Demo website     http://127.0.0.1:5197   a small site to build from
//
// No real AI and no Shopify: builds run Manasites Engine on a scripted fake model
// (scripts/hosted/demo-model.json). Everything is kept in .hosted-dev/ (gitignored); delete it to
// start fresh. Ports: HOSTED_CLOUD_PORT, HOSTED_API_PORT, HOSTED_UI_PORT, HOSTED_SITE_PORT.
// HOSTED_DEV_FAKE_STRIPE=1: card payments in Stripe test mode with a fake Stripe (no account, no network;
// scripts/hosted/cloud-fake-stripe.ts), to click through Add credits, auto-recharge and Manage billing.
// HOSTED_DEV_DIR: another data folder (a second copy of the demo).
// Ctrl+C stops everything.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { envAny } from '../../engine/src/env-names.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dataDir = path.resolve(process.env.HOSTED_DEV_DIR || path.join(root, '.hosted-dev'));
const port = (name, fallback) => Number(process.env[name] || fallback);
const ports = { cloud: port('HOSTED_CLOUD_PORT', 8810), api: port('HOSTED_API_PORT', 8797), ui: port('HOSTED_UI_PORT', 5187), site: port('HOSTED_SITE_PORT', 5197) };
const urls = { cloud: `http://127.0.0.1:${ports.cloud}`, api: `http://127.0.0.1:${ports.api}`, ui: `http://127.0.0.1:${ports.ui}`, site: `http://127.0.0.1:${ports.site}/` };

mkdirSync(dataDir, { recursive: true });
const tokenFile = path.join(dataDir, 'service-token');
if (!existsSync(tokenFile)) writeFileSync(tokenFile, `svc_${randomBytes(32).toString('base64url')}\n`, { mode: 0o600 });
const serviceToken = readFileSync(tokenFile, 'utf8').trim();
// The Cloud's ADMIN_TOKEN, in the file the Cloud itself keeps it in (dev), handed to the app too: the
// owner's Admin console (#admin) calls the Cloud's admin API with it (MANASITES_CLOUD_ADMIN_TOKEN).
const adminTokenFile = path.join(dataDir, 'cloud', 'admin-token');
mkdirSync(path.dirname(adminTokenFile), { recursive: true });
if (!existsSync(adminTokenFile) || !readFileSync(adminTokenFile, 'utf8').trim()) writeFileSync(adminTokenFile, `tba_${randomBytes(24).toString('base64url')}\n`, { mode: 0o600 });
const adminToken = readFileSync(adminTokenFile, 'utf8').trim();

const children = [];
let stopping = false;

function killTree(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else { try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch { /* gone */ } } }
}

function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) killTree(child);
  site.close();
  setTimeout(() => process.exit(code), 300);
}

function run(label, args, env) {
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: process.platform !== 'win32' });
  children.push(child);
  const print = (chunk) => { for (const line of chunk.toString('utf8').split(/\r?\n/)) if (line.trim()) process.stdout.write(`[${label}] ${line}\n`); };
  child.stdout.on('data', print);
  child.stderr.on('data', print);
  child.on('exit', (code) => { if (!stopping) { process.stdout.write(`[hosted:dev] ${label} stopped (exit ${code}) — stopping everything.\n`); stopAll(1); } });
  return child;
}

async function waitFor(url, label) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try { const response = await fetch(url); if (response.ok || response.status < 500) return; } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${label} did not start (${url}).`);
}

// The demo website the builds copy from.
const siteDir = path.join(root, 'scripts', 'hosted', 'demo-site');
const site = createServer((request, response) => {
  const name = decodeURIComponent((request.url ?? '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(siteDir, path.basename(name === 'about' ? 'about.html' : name));
  if (!existsSync(file)) { response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
  response.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' }).end(readFileSync(file));
});
/** A port someone else already uses would make "ready" lie: check them all first. */
async function portFree(number) {
  return new Promise((resolve) => {
    const probe = createTcpServer();
    probe.once('error', () => resolve(false));
    probe.listen(number, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
}
for (const [name, number] of Object.entries(ports)) {
  if (!(await portFree(number))) {
    process.stdout.write(`[hosted:dev] port ${number} (${name}) is already in use — stop what uses it, or pick another with HOSTED_${name.toUpperCase()}_PORT.\n`);
    process.exit(1);
  }
}
site.listen(ports.site, '127.0.0.1');

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

try {
  const fakeStripe = process.env.HOSTED_DEV_FAKE_STRIPE === '1';
  run('cloud', ['--import', 'tsx', fakeStripe ? 'scripts/hosted/cloud-fake-stripe.ts' : 'cloud/src/index.ts'], {
    ...(fakeStripe ? { CLOUD_APP_URL: urls.ui } : {}),
    NODE_ENV: 'development', CLOUD_PORT: String(ports.cloud), CLOUD_HOST: '127.0.0.1', CLOUD_DATA_DIR: path.join(dataDir, 'cloud'),
    HOSTED_SERVICE_TOKEN: serviceToken, ADMIN_TOKEN: adminToken, CLOUD_SIGNUP_CREDITS_USD: '15', CLOUD_CREDIT_MARKUP: '2', CLOUD_WEB_SIGNUP: 'open', RESEND_API_KEY: '',
  });
  await waitFor(`${urls.cloud}/v1/health`, 'Manasites Cloud');

  run('app', ['--import', 'tsx', 'server/index.ts'], {
    NODE_ENV: 'development', PORT: String(ports.api), HOST: '127.0.0.1', APP_URL: urls.ui,
    // MANASITES_HOSTED_DEV: hosted mode outside production starts only with this flag (SEC-14).
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEV: '1', MANASITES_HOSTED_DEMO: '1', MANASITES_HOSTED_ALLOW_PRIVATE_URLS: '1',
    // The owner's Usage page: these demo accounts see it (MANASITES_ADMIN_EMAILS to change).
    MANASITES_ADMIN_EMAILS: envAny('MANASITES_ADMIN_EMAILS') || 'owner@manasites.test,site-capture@manasites.test',
    MANASITES_CLOUD_URL: urls.cloud, MANASITES_HOSTED_SERVICE_TOKEN: serviceToken, MANASITES_CLOUD_ADMIN_TOKEN: adminToken, MANASITES_CLOUD_PUBKEY: '',
    MANASITES_DATA_DIR: path.join(dataDir, 'app'), FACTORY_WORKSPACE_ROOT: path.join(dataDir, 'builds'),
    // The scripted stand-in for the AI: no API key, no API call.
    MANASITES_ENGINE_FAKE_SCRIPT: path.join(root, 'scripts', 'hosted', 'demo-model.json'), MANASITES_ENGINE_API_KEY: '',
    FACTORY_LAUNCH_STAGGER_SEC: '0', DATABASE_URL: '', MANASITES_DESKTOP: '', MANASITES_BUILD_ENGINE: '',
  });
  await waitFor(`${urls.api}/api/health`, 'the app server');

  run('web', [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(ports.ui), '--strictPort', '--host', '127.0.0.1'], { MANASITES_API_TARGET: urls.api });
  await waitFor(urls.ui, 'the web app');

  process.stdout.write([
    '',
    '────────────────────────────────────────────────────────────────────────',
    ` Manasites hosted mode (local demo) is running — open ${urls.ui}`,
    ` Sign in with any email: the 6-digit code is printed above/below as "[cloud] … sign-in code".`,
    ` Owner's Usage page and Admin console (#usage, #admin): sign in as owner@manasites.test.`,
    ' New accounts get $15 of demo credits. Builds use a scripted fake AI and never contact Shopify.',
    ` Demo website to build from: ${urls.site}`,
    ` Add credits (admin):  curl -H "Authorization: Bearer ${adminToken}" -H "Content-Type: application/json" \\`,
    `   -d '{"amountUsd":20}' ${urls.cloud}/v1/admin/accounts/<accountId>/credits`,
    `   (account ids: curl -H "Authorization: Bearer ${adminToken}" ${urls.cloud}/v1/admin/accounts)`,
    ` Data: ${dataDir} (delete it to start fresh) · Ctrl+C stops everything`,
    '────────────────────────────────────────────────────────────────────────',
    '',
  ].join('\n') + '\n');
  process.stdout.write('[hosted:dev] ready\n');
} catch (error) {
  process.stdout.write(`[hosted:dev] ${error instanceof Error ? error.message : String(error)}\n`);
  stopAll(1);
}
