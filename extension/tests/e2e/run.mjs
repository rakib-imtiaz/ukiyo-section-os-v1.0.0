// End-to-end check of the REAL extension (service worker + injected driver) and the REAL web-app
// module (src/hosted/extensionConnect.ts) in headless Chromium, against local HTML fixtures that
// imitate the Shopify Dev Dashboard. It never contacts Shopify: every request is answered or
// aborted by context.route(), and DNS is switched off for everything but 127.0.0.1 as a second
// safety net.
//
// Run: npm run extension:e2e        (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFakeShopifyServer } from './fake-shopify-server.mjs';
import { REQUIRED_SCOPES } from '../../lib/scopes.js';
import { extensionIdFromKey } from '../../scripts/manifest-rules.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const extDir = path.resolve(here, '..', '..');
const repoRoot = path.resolve(extDir, '..');
const APP = 'http://127.0.0.1:5187/';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withTimeout = (promise, ms, what) => Promise.race([promise, sleep(ms).then(() => { throw new Error(`${what}: no answer after ${ms / 1000}s`); })]);

const bundle = await build({
  entryPoints: [path.join(repoRoot, 'src', 'hosted', 'extensionConnect.ts')],
  bundle: true, format: 'iife', globalName: 'ManasitesConnect', write: false, target: 'chrome116', logLevel: 'silent',
});
const server = createFakeShopifyServer({ fixturesDir: path.join(here, 'fixtures'), connectJs: bundle.outputFiles[0].text });
const manifest = JSON.parse(readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));

const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'manasites-ext-e2e-'));
const results = [];
let context = null;

async function test(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ok   ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    results.push({ name, ok: false });
    console.log(`  FAIL ${name}\n       ${String(error?.message ?? error).split('\n')[0]}`);
  }
}

try {
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium', // full Chromium in new headless mode: the headless shell can't load extensions
    headless: true,
    viewport: { width: 1100, height: 800 },
    args: [
      `--disable-extensions-except=${extDir}`,
      `--load-extension=${extDir}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-gpu',
      '--no-first-run', '--no-default-browser-check', '--renderer-process-limit=3',
    ],
  });
  await context.route('**/*', server.handle);

  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 20_000 });
  const extensionId = new URL(worker.url()).host;
  console.log(`Extension loaded: ${extensionId}`);

  const app = context.pages()[0] ?? await context.newPage();
  await app.goto(APP);
  const shopifyPages = () => context.pages().filter((p) => /shopify\.com/.test(p.url()));
  const closeShopifyPages = async () => { for (const p of shopifyPages()) await p.close().catch(() => {}); };
  const connect = async (shop, ms = 120_000) => {
    await app.evaluate(() => { window.progressLog = []; });
    return withTimeout(app.evaluate(([s, id]) => window.runConnect(s, id), [shop, extensionId]), ms, `connect ${shop}`);
  };
  const progress = () => app.evaluate(() => window.progressLog);
  const waitForProgress = async (predicate, ms = 60_000) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const log = await progress();
      if (log.some(predicate)) return log;
      await sleep(300);
    }
    throw new Error('expected progress event never came');
  };

  await test('the unpacked id comes from the manifest key', async () => {
    assert(extensionId === extensionIdFromKey(manifest.key), `id ${extensionId} != key id`);
  });

  await test('ping: the allowed page detects the extension and its version', async () => {
    const answer = await app.evaluate((id) => window.detect(id), extensionId);
    assert(answer.installed === true && answer.version === manifest.version, JSON.stringify(answer));
  });

  await test('pages outside the allowlist get no chrome.runtime at all', async () => {
    for (const url of ['http://127.0.0.1:5999/', 'https://evil.example/']) {
      const page = await context.newPage();
      await page.goto(url);
      const has = await page.evaluate(() => window.hasRuntime());
      const detected = await page.evaluate((id) => window.detect(id), extensionId);
      await page.close();
      assert(!has && detected.installed === false, `${url} can reach the extension`);
    }
  });

  await test('connect: creates the app in the store\'s org, releases scopes, installs, returns keys, closes the tab', async () => {
    const before = server.state.apps.length;
    const answer = await connect('acme-dev.myshopify.com');
    assert(answer.ok, `failed: ${answer.code} ${answer.message}`);
    const created = server.state.apps.slice(before);
    assert(created.length === 1, `expected 1 new app, got ${created.length}`);
    const [appRow] = created;
    assert(appRow.org === '4242' && appRow.name === 'Manasites', `wrong app ${JSON.stringify({ org: appRow.org, name: appRow.name })}`);
    assert(appRow.released.at(-1) === REQUIRED_SCOPES, 'scopes not released into the first textarea');
    assert(answer.keys.clientId === appRow.clientId && answer.keys.clientSecret === appRow.secret, 'keys differ from the app');
    assert(server.state.installs.some((i) => i.handle === 'acme-dev' && i.appId === appRow.id && i.scopes === REQUIRED_SCOPES), 'not installed on acme-dev');
    assert(!server.state.installs.some((i) => i.handle === 'acme-dev-2'), 'installed on the decoy store');
    const log = await progress();
    const steps = [...new Set(log.map((p) => p.step))];
    assert(steps.join(',') === 'open_dashboard,create_app,set_permissions,release,install,read_keys,done', `steps: ${steps}`);
    assert(!JSON.stringify(log).includes(appRow.secret), 'secret leaked into progress');
    await sleep(500);
    assert(shopifyPages().length === 0, 'Shopify tab left open after success');
  });

  await test('connect again: reuses the app (no duplicate), app already installed', async () => {
    const before = server.state.apps.length;
    const installs = server.state.installs.length;
    const answer = await connect('acme-dev');
    assert(answer.ok, `failed: ${answer.code} ${answer.message}`);
    assert(server.state.apps.length === before, 'created a duplicate app');
    assert(server.state.installs.length === installs, 'installed twice');
    const log = await progress();
    assert(log.some((p) => /Reusing your existing app/.test(p.message)), 'no reuse message');
  });

  await test('two runs at once: the second gets BUSY', async () => {
    const [a, b] = await withTimeout(app.evaluate((id) => Promise.all([window.runConnect('acme-dev', id), window.runConnect('acme-dev', id)]), extensionId), 120_000, 'parallel');
    const codes = [a, b].map((r) => (r.ok ? 'ok' : r.code)).sort();
    assert(codes.join(',') === 'BUSY,ok', `got ${codes}`);
  });

  await test('NO_PLAN: Install disabled → error, Shopify tab left open', async () => {
    const answer = await connect('noplan-dev.myshopify.com');
    assert(!answer.ok && answer.code === 'NO_PLAN' && answer.step === 'install', JSON.stringify(answer));
    assert(shopifyPages().length === 1, 'Shopify tab should stay open on error');
    await closeShopifyPages();
  });

  await test('STORE_NOT_IN_ORG: signed-in account cannot open the store → nothing created', async () => {
    const before = server.state.apps.length;
    const answer = await connect('theirs-dev.myshopify.com');
    assert(!answer.ok && answer.code === 'STORE_NOT_IN_ORG', JSON.stringify(answer));
    assert(server.state.apps.length === before, 'created an app anyway');
    await closeShopifyPages();
  });

  await test('SELECTOR_CHANGED: no "Reveal client secret" button', async () => {
    server.state.quirks.noReveal = true;
    try {
      const answer = await connect('acme-dev');
      assert(!answer.ok && answer.code === 'SELECTOR_CHANGED' && answer.step === 'read_keys', JSON.stringify(answer));
    } finally { server.state.quirks.noReveal = false; await closeShopifyPages(); }
  });

  await test('not signed in: shows "waiting", the user signs in (accounts.shopify.com), it carries on', async () => {
    server.state.signedIn = false;
    const pending = connect('acme-dev');
    const log = await waitForProgress((p) => p.status === 'waiting', 30_000);
    assert(/sign in/i.test(log.find((p) => p.status === 'waiting').message), 'no sign-in message');
    const login = shopifyPages().find((p) => p.url().startsWith('https://accounts.shopify.com/'));
    assert(login, 'no sign-in page open');
    await login.click('#go');
    const answer = await pending;
    assert(answer.ok, `failed after sign-in: ${answer.code} ${answer.message}`);
  });

  await test('CANCELLED: the user closes the Shopify tab mid-run', async () => {
    const pending = connect('acme-dev');
    await waitForProgress((p) => p.step === 'set_permissions');
    await closeShopifyPages();
    const answer = await pending;
    assert(!answer.ok && answer.code === 'CANCELLED', JSON.stringify(answer));
  });

  await test('popup shows the version and the idle status', async () => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
    await popup.waitForSelector('#status:not([hidden])', { timeout: 5_000 });
    const text = await popup.evaluate(() => `${document.getElementById('version').textContent} | ${document.getElementById('status').textContent}`);
    await popup.close();
    assert(text.includes(manifest.version) && /Idle/.test(text), text);
  });

  await test('no request ever left the fixtures for a real Shopify host', async () => {
    const leaked = server.state.blocked.filter((u) => /shopify|getvibeport|manasites/i.test(u));
    assert(leaked.length === 0, `unexpected: ${leaked.join(', ')}`);
  });
} catch (error) {
  console.log(`  FAIL setup: ${String(error?.message ?? error).split('\n')[0]}`);
  results.push({ name: 'setup', ok: false });
} finally {
  await context?.close().catch(() => {});
  rmSync(userDataDir, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed. Requests answered: ${server.state.seen.length}; aborted (non-fixture hosts): ${server.state.blocked.length}.`);
process.exit(failed ? 1 : 0);
