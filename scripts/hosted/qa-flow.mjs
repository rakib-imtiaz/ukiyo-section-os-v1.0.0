#!/usr/bin/env node
// npm run hosted:qa — clicks through Manasites hosted mode in a real (headless) browser, locally:
// sign in → connect a store → set the budget → start a build from a website link → watch progress
// and cost → done → sign out → a second account sees nothing of the first.
//
// Starts `npm run hosted:dev` itself on a fresh data folder (_qa/hosted/data), reads the sign-in
// codes from the Cloud's console, saves screenshots to _qa/hosted/ (gitignored) with a results.json,
// and stops every process it started. No real AI, no Shopify.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, '_qa', 'hosted');
const dataDir = path.join(outDir, 'data');
const ports = { cloud: 8811, api: 8798, ui: 5188, site: 5198 };
const ui = `http://127.0.0.1:${ports.ui}`;
const cloud = `http://127.0.0.1:${ports.cloud}`;
const site = `http://127.0.0.1:${ports.site}/`;
const A = 'baker@goldencrumb.example';
const B = 'someone-else@example.com';

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const results = { startedAt: new Date().toISOString(), steps: [], checks: {} };
const step = (text) => { results.steps.push(text); process.stdout.write(`[qa] ${text}\n`); };

// ---- the dev setup ---------------------------------------------------------------------------
const log = [];
const dev = spawn(process.execPath, [path.join(root, 'scripts', 'hosted', 'dev.mjs')], {
  cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, HOSTED_DEV_DIR: dataDir, HOSTED_CLOUD_PORT: String(ports.cloud), HOSTED_API_PORT: String(ports.api), HOSTED_UI_PORT: String(ports.ui), HOSTED_SITE_PORT: String(ports.site) },
});
const onOutput = (chunk) => { for (const line of chunk.toString('utf8').split(/\r?\n/)) if (line.trim()) log.push(line); };
dev.stdout.on('data', onOutput);
dev.stderr.on('data', onOutput);
const stopDev = () => {
  if (dev.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else dev.kill('SIGTERM');
};

async function until(check, label, ms = 90_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const value = await check(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 400)); }
  throw new Error(`timed out: ${label}`);
}
const codeFor = (email, after) => until(() => {
  for (let index = log.length - 1; index >= after; index -= 1) {
    const match = new RegExp(`to ${email.replace(/[.+]/g, '\\$&')}: (\\d{6}) is your Manasites sign-in code`).exec(log[index]);
    if (match) return match[1];
  }
  return null;
}, `sign-in code for ${email}`, 20_000);

let browser;
try {
  await until(() => log.some((line) => line.includes('[hosted:dev] ready')) || (dev.exitCode !== null && 'exited'), 'hosted:dev ready', 120_000);
  if (dev.exitCode !== null) throw new Error(`hosted:dev exited:\n${log.slice(-20).join('\n')}`);
  step('hosted:dev is running');

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (error) => { results.pageErrors ??= []; results.pageErrors.push(String(error)); });
  const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(outDir, `${name}.png`) }); step(`screenshot ${name}.png`); };
  const api = (route, init) => page.evaluate(async ([target, options]) => { const response = await fetch(target, options); let body = null; try { body = await response.json(); } catch { /* empty */ } return { status: response.status, body }; }, [route, init ?? {}]);

  const signIn = async (email) => {
    await page.goto(ui);
    await page.getByRole('heading', { name: 'Sign in to Manasites' }).waitFor();
    await page.locator('input[type=email]').fill(email);
    const before = log.length;
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await page.getByRole('heading', { name: 'Check your email' }).waitFor();
    const code = await codeFor(email, before);
    await page.getByLabel('6-digit code').fill(code);
    return code;
  };

  // 1. Sign in as A (a new email creates the account, with $15 of demo credits).
  await page.goto(ui);
  await page.getByRole('heading', { name: 'Sign in to Manasites' }).waitFor();
  await page.locator('input[type=email]').fill(A);
  await shot('01-sign-in');
  await signIn(A);
  await shot('02-code');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Builds', exact: true }).waitFor();
  await page.getByText(A).waitFor();
  await shot('03-signed-in-empty');
  const me = await api('/api/hosted/me');
  results.checks.signedInA = { email: me.body?.account?.email, credits: me.body?.credits };
  const cookies = await context.cookies();
  results.checks.cookie = cookies.filter((cookie) => cookie.name === 'tb_session').map(({ name, httpOnly, sameSite, secure, path: cookiePath }) => ({ name, httpOnly, sameSite, secure, path: cookiePath }));

  // 2. The admin grants credits (the operator's "grant credits" route).
  const adminToken = (await import('node:fs')).readFileSync(path.join(dataDir, 'cloud', 'admin-token'), 'utf8').trim();
  const admin = (route, init = {}) => fetch(`${cloud}/v1/admin${route}`, { ...init, headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } }).then((response) => response.json());
  const accountA = (await admin(`/accounts?email=${encodeURIComponent(A)}`)).accounts[0];
  const granted = await admin(`/accounts/${accountA.id}/credits`, { method: 'POST', body: JSON.stringify({ amountUsd: 10, note: 'QA top-up' }) });
  results.checks.adminGrant = granted.credits;
  await page.getByText('$25.00').first().waitFor({ timeout: 40_000 });
  step('admin granted $10: header shows $25.00');

  // 3. Connect a (fake) store.
  await page.getByRole('button', { name: 'Your store' }).click();
  await page.getByRole('heading', { name: 'Connect your store' }).waitFor();
  await page.getByLabel('Store address').fill('golden-crumb-demo.myshopify.com');
  await page.getByLabel('Client ID').fill('0123456789abcdef0123456789abcdef');
  await page.getByLabel('Client Secret').fill('shpss_demo0123456789abcdef');
  await page.getByLabel('Store name').fill('Golden Crumb');
  await page.getByRole('button', { name: 'Connect store' }).click();
  await page.locator('[data-store="golden-crumb-demo.myshopify.com"]').waitFor();
  await page.getByRole('button', { name: 'Test' }).click();
  await page.getByText(/Local demo: Manasites does not contact Shopify/).waitFor();
  await shot('04-store-connected');
  const stores = await api('/api/factory/stores');
  results.checks.storeAsSeenByBrowser = stores.body?.stores?.[0];

  // 4. Budget per build.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Budget per build').fill('6');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Each build can use up to $6.00 of credits.').first().waitFor();
  await shot('05-settings-budget');

  // 5. Start a build from a website link with the existing wizard.
  await page.getByRole('button', { name: 'New build' }).click();
  await page.getByRole('heading', { name: 'Build a Shopify store from your website' }).waitFor();
  await page.getByPlaceholder('Wild & Sacred').fill('Golden Crumb');
  await page.getByPlaceholder('https://my-website.vercel.app').fill(site);
  await shot('06-wizard-website');
  await page.getByRole('button', { name: /^Next/ }).click();
  await page.getByRole('button', { name: "Yes, that's my website" }).waitFor();
  await until(async () => page.getByRole('button', { name: "Yes, that's my website" }).isEnabled(), 'website picture', 90_000);
  await shot('07-wizard-preview');
  await page.getByRole('button', { name: "Yes, that's my website" }).click();
  await page.getByLabel('Your Shopify store').selectOption({ label: 'Golden Crumb (golden-crumb-demo.myshopify.com)' });
  await page.getByRole('button', { name: /^Next/ }).click();
  await page.getByText('Client Secret already saved.').waitFor();
  await shot('08-wizard-store-keys');
  await page.getByRole('button', { name: /^Next/ }).click();
  await page.getByText('Review & start').first().waitFor();
  await page.getByText(/I own this website/).click();
  await shot('09-wizard-review');
  await page.getByRole('button', { name: 'Start building' }).click();
  await page.getByRole('heading', { name: 'Builds', exact: true }).waitFor();
  const jobs = await api('/api/factory/jobs');
  const job = jobs.body.jobs[0];
  results.checks.jobCreated = { id: job.id, status: job.status, workspace_path: job.workspace_path, cost: job.cost };
  step(`build created: ${job.id}`);

  // 6. Watch it: progress and cost, live.
  await page.getByRole('link', { name: 'Open Golden Crumb' }).click();
  await page.locator('.bp').waitFor();
  await until(async () => (await page.locator('.bp-cost b').count()) > 0 && Number((await page.locator('.bp-cost b').innerText()).replace('$', '')) >= 1, 'cost moving', 60_000);
  await page.getByRole('tab', { name: /Live code/ }).click().catch(() => {});
  await page.waitForTimeout(1200);
  await shot('10-build-live-progress-cost');
  results.checks.liveCost = await page.locator('.bp-cost').innerText();
  results.checks.creditsWhileRunning = (await api('/api/hosted/me')).body.credits;
  await until(async () => (await api(`/api/factory/jobs/${job.id}`)).body?.job?.status === 'converged', 'build done', 120_000);
  await until(async () => (await api('/api/hosted/me')).body?.credits?.heldUsd === 0, 'credits settled', 60_000);
  await page.waitForTimeout(5500); // header + progress card poll
  await page.locator('.bp-cost').waitFor();
  await shot('11-build-done-cost');
  const finished = (await api(`/api/factory/jobs/${job.id}`)).body.job;
  const progress = (await api(`/api/factory/jobs/${job.id}/progress`)).body;
  results.checks.finished = { status: finished.status, detail: finished.status_detail, cost: finished.cost, progressCost: progress.cost, pages: progress.totals };
  results.checks.creditsAfter = (await api('/api/hosted/me')).body.credits;
  await page.getByRole('button', { name: 'Close panel' }).click();
  await shot('12-builds-list-cost');

  // 7. Not enough credits for the budget: refused before anything is created.
  await api('/api/hosted/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ budgetUsd: 50 }) });
  results.checks.tooBigBudget = await api('/api/factory/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Too Big', reactUrl: site, storeUrl: 'golden-crumb-demo.myshopify.com', savedStoreId: stores.body.stores[0].id, rightsConfirmed: true }) });
  await api('/api/hosted/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ budgetUsd: 6 }) });
  step(`budget above the free balance → ${results.checks.tooBigBudget.status} ${results.checks.tooBigBudget.body?.code}`);

  // 8. Sign out.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('heading', { name: 'Sign in to Manasites' }).waitFor();
  await shot('13-signed-out');
  results.checks.afterSignOut = { jobs: (await api('/api/factory/jobs')).status, me: (await api('/api/hosted/me')).body };

  // 9. Account B sees nothing of A.
  await signIn(B);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Builds', exact: true }).waitFor();
  await page.getByText(B).waitFor();
  await page.getByText('No builds yet').waitFor();
  await shot('14-account-b-no-builds');
  await page.getByRole('button', { name: 'Your store' }).click();
  await page.getByText('No store connected yet.').waitFor();
  await shot('15-account-b-no-stores');
  results.checks.accountB = {
    jobs: (await api('/api/factory/jobs')).body.jobs.length,
    stores: (await api('/api/factory/stores')).body.stores.length,
    jobOfA: (await api(`/api/factory/jobs/${job.id}`)).status,
    progressOfA: (await api(`/api/factory/jobs/${job.id}/progress`)).status,
    rebuildOfA: (await api(`/api/factory/jobs/${job.id}/rebuild`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status,
    deleteOfA: (await api(`/api/factory/jobs/${job.id}`, { method: 'DELETE' })).status,
    deleteStoreOfA: (await api(`/api/factory/stores/${stores.body.stores[0].id}`, { method: 'DELETE' })).status,
    credits: (await api('/api/hosted/me')).body.credits,
  };
  results.ok = results.checks.accountB.jobs === 0 && results.checks.accountB.stores === 0 && results.checks.accountB.jobOfA === 404 && results.checks.finished.status === 'converged' && results.checks.creditsAfter.heldUsd === 0;
  step(results.ok ? 'PASS' : 'CHECK RESULTS');
} catch (error) {
  results.ok = false;
  results.error = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stdout.write(`[qa] FAILED: ${results.error}\n`);
  try { const pages = browser?.contexts()[0]?.pages() ?? []; if (pages[0]) await pages[0].screenshot({ path: path.join(outDir, 'zz-failure.png') }); } catch { /* best effort */ }
} finally {
  results.finishedAt = new Date().toISOString();
  results.devLogTail = log.slice(-40);
  writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  await browser?.close().catch(() => {});
  stopDev();
  process.stdout.write(`[qa] results: ${path.join(outDir, 'results.json')}\n`);
  setTimeout(() => process.exit(results.ok ? 0 : 1), 500);
}
