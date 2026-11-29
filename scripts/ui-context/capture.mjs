// Retakes the screenshots of docs/UI_CONTEXT.md (docs/ui-context/*.png) from the LOCAL DEMO only
// (`npm run hosted:dev`: UI 127.0.0.1:5187, scripted stand-in AI, no Shopify). It drives the web app
// in headless Chrome (Playwright, channel 'chrome': the Playwright browser is not installed here).
//
// Accounts (all in the local demo):
//   docs-newcomer@manasites.test   never gets a store or a build: sign-in, empty states, welcome card,
//                                 the store form and the first wizard screens.
//   docs-capture@manasites.test    the customer with stores and builds (the build states).
//   site-capture@manasites.test    an owner account of the demo (MANASITES_ADMIN_EMAILS), only for the
//                                 owner's Usage page. Read only.
// Sign-in: email → 6-digit code, read from .hosted-dev/dev.log (plain-text search, no regex). The
// Cloud allows 5 codes per email per 15 minutes, so each account's cookie is saved in
// .hosted-dev/ui-context/ and reused, and the newest printed code is tried before a new one is asked for.
//
// A full run makes two builds for docs-capture (about $6 of its demo credits): "Wild & Sacred" (left
// Done) and "Fern & Fable" (budget reached, stopped, deleted). Builds of earlier runs are deleted first.
// The wizard copies a small neutral demo website that this script serves itself (scripts/ui-context/demo-site).
//
// Usage:  node scripts/ui-context/capture.mjs [--phase signin,newcomer,stores,settings,build,done,needs,owner]
//         (default: every phase, in that order). Env: UI_URL, DEV_LOG, DOCS_EMAIL, NEWCOMER_EMAIL, OWNER_EMAIL.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import archiver from 'archiver';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const UI = process.env.UI_URL || 'http://127.0.0.1:5187';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(UI)) throw new Error('This script runs against the local demo only (http://127.0.0.1:<port>).');
const LOG = process.env.DEV_LOG || path.join(root, '.hosted-dev', 'dev.log');
const OUT = path.join(root, 'docs', 'ui-context');
const STATE = path.join(root, '.hosted-dev', 'ui-context');
mkdirSync(OUT, { recursive: true });
mkdirSync(STATE, { recursive: true });

const MAIN = process.env.DOCS_EMAIL || 'docs-capture@manasites.test';
const NEWCOMER = process.env.NEWCOMER_EMAIL || 'docs-newcomer@manasites.test';
const OWNER = process.env.OWNER_EMAIL || 'site-capture@manasites.test';
const STORE_1 = { label: 'Wild & Sacred demo', shop: 'wild-sacred-demo.myshopify.com' };
const STORE_2 = { label: 'Fern & Fable demo', shop: 'fern-fable-demo.myshopify.com' };
// Made-up keys in the right shape: the local demo never sends them to Shopify.
const CLIENT_ID = '9f3c2a7be41d4c6f8a0b5e7d3c1f2a90';
const CLIENT_SECRET = 'shpss_demo0000000000000000000000';

const PHASES = ['signin', 'newcomer', 'stores', 'settings', 'build', 'done', 'needs', 'owner'];
const phaseArg = process.argv.indexOf('--phase');
const phases = phaseArg > 0 ? process.argv[phaseArg + 1].split(',') : PHASES;
for (const phase of phases) if (!PHASES.includes(phase)) throw new Error(`Unknown phase "${phase}". Phases: ${PHASES.join(', ')}`);

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const taken = [];
const problems = [];

// ---------------------------------------------------------------------------------------------
// The demo website the wizard copies (a neutral bakery, so no old demo names show in the pictures).
const siteDir = path.join(here, 'demo-site');
const site = createServer((request, response) => {
  const name = decodeURIComponent((request.url ?? '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(siteDir, path.basename(name));
  if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end('Not found'); return; }
  response.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
  createReadStream(file).pipe(response);
});
const SITE_PORT = await new Promise((resolve) => {
  site.once('error', () => site.listen(0, '127.0.0.1', () => resolve(site.address().port)));
  site.listen(5198, '127.0.0.1', () => resolve(site.address().port));
});
const SITE_URL = `http://127.0.0.1:${SITE_PORT}`;

/** A small Vite + React project as a .zip (for "Project received"), and a file that is not a zip. */
async function makeUploads() {
  const dir = path.join(os.tmpdir(), 'manasites-ui-context');
  mkdirSync(dir, { recursive: true });
  const zipPath = path.join(dir, 'wild-sacred.zip');
  const textPath = path.join(dir, 'wild-sacred-notes.txt');
  writeFileSync(textPath, 'Not a project: used to show the "not a zip" message.\n');
  await new Promise((resolve, reject) => {
    const output = createWriteStream(zipPath);
    const zip = archiver('zip');
    output.on('close', resolve);
    zip.on('error', reject);
    zip.pipe(output);
    const pkg = { name: 'wild-sacred', private: true, scripts: { dev: 'vite', build: 'vite build' }, dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1', 'react-router-dom': '^6.26.0' }, devDependencies: { vite: '^5.4.0', '@vitejs/plugin-react': '^4.3.1' } };
    zip.append(JSON.stringify(pkg, null, 2), { name: 'wild-sacred/package.json' });
    zip.append('<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n', { name: 'wild-sacred/index.html' });
    zip.append("import { createRoot } from 'react-dom/client';\n", { name: 'wild-sacred/src/main.jsx' });
    zip.append('export default function Home() { return <h1>Bread worth getting up for</h1>; }\n', { name: 'wild-sacred/src/pages/index.jsx' });
    zip.append('export default function About() { return <h1>About us</h1>; }\n', { name: 'wild-sacred/src/pages/about.jsx' });
    zip.finalize();
  });
  return { zipPath, textPath };
}

// ---------------------------------------------------------------------------------------------
// Sign-in: the newest code printed for an email in the dev log (plain text search, no regex).
function lastCode(email, from = 0) {
  const text = readFileSync(LOG, 'utf8').slice(from);
  const at = text.lastIndexOf(`${email}: `);
  return at < 0 ? null : text.slice(at + email.length + 2, at + email.length + 8);
}
const logSize = () => readFileSync(LOG, 'utf8').length;
const stateFile = (email) => path.join(STATE, `${email.replace(/[^a-z0-9.-]/gi, '_')}.json`);

const api = (page, url, init) => page.evaluate(async ([target, options]) => {
  const response = await fetch(target, options ? { ...options, headers: { 'Content-Type': 'application/json' } } : undefined);
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: response.status, body };
}, [url, init ?? null]);

/** Signs the context in as `email` (API route: start + verify), unless its saved cookie still works. */
async function ensureSignedIn(context, email) {
  const page = await context.newPage();
  await page.goto(UI);
  const me = await api(page, '/api/hosted/me?fresh=1');
  if (!(me.body?.signedIn && me.body.account?.email === email)) {
    const verify = async (code) => (await api(page, '/api/hosted/auth/verify', { method: 'POST', body: JSON.stringify({ email, code }) })).status;
    const printed = lastCode(email);
    let status = printed ? await verify(printed) : 0;
    if (status !== 200) {
      const before = logSize();
      await api(page, '/api/hosted/auth/start', { method: 'POST', body: JSON.stringify({ email }) });
      let code = null;
      for (let tries = 0; tries < 120 && !code; tries += 1) { await wait(500); code = lastCode(email, before); }
      if (!code) throw new Error(`No sign-in code for ${email} in ${LOG}`);
      status = await verify(code);
    }
    if (status !== 200) throw new Error(`Sign-in for ${email} failed (HTTP ${status}). The Cloud allows 5 codes per 15 minutes; wait and run again.`);
  }
  await context.storageState({ path: stateFile(email) });
  await page.close();
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });

/** A browser context for one account (signed in) or signed out (email null). */
async function newContext(email, { viewport = DESKTOP, dark = false } = {}) {
  const saved = email && existsSync(stateFile(email)) ? stateFile(email) : undefined;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', storageState: saved, locale: 'en-US', timezoneId: 'UTC' });
  await context.grantPermissions(['clipboard-write'], { origin: UI });
  await context.addInitScript((theme) => { try { localStorage.setItem('factory-theme', theme); } catch { /* fine */ } }, dark ? 'dark' : 'light');
  if (email) await ensureSignedIn(context, email);
  return context;
}

// ---------------------------------------------------------------------------------------------
// Page helpers.
/** Opens a page of the app (a hash-only goto doesn't reload the app: goto, then reload). */
async function open(page, hash = '#builds') {
  await page.goto(`${UI}/${hash}`);
  await page.reload();
  await page.locator('.glass-main, .ob-root').first().waitFor({ timeout: 30_000 });
  await settle(page);
}
async function settle(page, ms = 700) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await wait(ms);
}
async function shot(page, name, { keepMouse = false } = {}) {
  // The pointer rests on an empty spot of the rail, so nothing shows a hover state by accident.
  if (!keepMouse) { await page.mouse.move(8, page.viewportSize().height - 160); await wait(150); }
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  taken.push(name);
  console.log(`  ✓ ${name}`);
}
async function dismissToasts(page) {
  for (const button of await page.getByRole('button', { name: 'Dismiss notification' }).all()) await button.click().catch(() => {});
  await wait(250);
}
/** The app's scrolling area (pages) — or the open side panel's. */
async function scrollTo(page, locator, block = 'start') {
  // In a page (not the side panel) the top bar floats over the content: keep the target below it.
  await locator.first().evaluate((node, where) => {
    node.scrollIntoView({ block: where });
    const main = node.closest('.glass-main');
    if (where === 'start' && main && !node.closest('.sheet-panel')) main.scrollBy({ top: -84 });
  }, block);
  await wait(400);
}
async function scrollMainTop(page) {
  await page.evaluate(() => { document.querySelector('.glass-main')?.scrollTo({ top: 0 }); });
  await wait(200);
}
const panel = (page) => page.locator('.sheet-panel');
async function closePanel(page) {
  await page.getByRole('button', { name: 'Close panel' }).click().catch(() => {});
  await wait(500);
}
async function hideWelcome(page) {
  const hide = page.getByRole('button', { name: 'Hide this card' });
  if (await hide.count()) { await hide.click(); await wait(300); }
}
function note(text) { problems.push(text); console.log(`  ! ${text}`); }

/** Waits until a build of this account (by name) has one of the statuses. */
async function waitForStatus(page, name, statuses, timeoutMs = 120_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const jobs = (await api(page, '/api/factory/jobs')).body?.jobs ?? [];
    const job = jobs.find((entry) => entry.name === name);
    if (job && statuses.includes(job.status) && (statuses.includes('cloning') || !job.running)) return job;
    await wait(400);
  }
  throw new Error(`"${name}" did not reach ${statuses.join(' / ')} in time`);
}
async function cardOf(page, name) {
  const card = page.locator('.build-card', { hasText: name }).first();
  await card.waitFor({ timeout: 30_000 });
  return card;
}

// ---------------------------------------------------------------------------------------------
// Phases.
const phase = {};

/** Signed out: Sign in and Create account, the code step and its errors; signs docs-newcomer in. */
phase.signin = async () => {
  const context = await newContext(null);
  const page = await context.newPage();
  await open(page, '');
  await page.getByRole('tab', { name: 'Sign in' }).waitFor();
  await settle(page, 900);
  await shot(page, '01-signin-email');
  await page.getByRole('tab', { name: 'Create account' }).click();
  await settle(page, 700);
  await shot(page, '01b-signin-create-account');
  await page.getByRole('tab', { name: 'Sign in' }).click();
  await settle(page, 500);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await wait(400);
  await shot(page, '02-signin-email-error');
  await page.getByRole('button', { name: 'Have an invite code?' }).click();
  await page.getByLabel('Invite code').fill('MS-7Q2K-ABCD');
  await wait(1800); // the code is checked as it is typed
  await shot(page, '01c-signin-invite-code');
  await page.getByLabel('Invite code').fill('');
  // The code step. This sends a real (local) code for docs-newcomer, used to sign in below.
  await page.getByLabel('Email').fill(NEWCOMER);
  const before = logSize();
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').waitFor();
  await settle(page, 700);
  await shot(page, '03-signin-code');
  await page.getByLabel('6-digit code').fill('123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await wait(400);
  await shot(page, '04-signin-code-error');
  let code = null;
  for (let tries = 0; tries < 120 && !code; tries += 1) { await wait(500); code = lastCode(NEWCOMER, before); }
  if (!code) throw new Error('No sign-in code for the newcomer in the dev log');
  const wrong = code === '000000' ? '111111' : '000000';
  await page.getByLabel('6-digit code').fill(wrong);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('.ob-error').waitFor();
  await wait(300);
  await shot(page, '05-signin-wrong-code');
  await page.getByLabel('6-digit code').fill(code);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.locator('.glass-main').waitFor({ timeout: 30_000 });
  await context.storageState({ path: stateFile(NEWCOMER) });
  await context.close();

  const phone = await newContext(null, { viewport: PHONE });
  const phonePage = await phone.newPage();
  await open(phonePage, '');
  await settle(phonePage, 900);
  await shot(phonePage, '06-phone-signin');
  await phone.close();

  const dark = await newContext(null, { dark: true });
  const darkPage = await dark.newPage();
  await open(darkPage, '');
  await settle(darkPage, 900);
  await shot(darkPage, '07-signin-dark');
  await dark.close();
};

/** docs-newcomer: empty pages, the welcome card, the store form and the first wizard screens. */
phase.newcomer = async () => {
  const context = await newContext(NEWCOMER);
  const page = await context.newPage();
  const stores = (await (async () => { await page.goto(UI); return api(page, '/api/factory/stores'); })()).body?.stores ?? [];
  const jobs = (await api(page, '/api/factory/jobs')).body?.jobs ?? [];
  if (stores.length || jobs.length) note(`${NEWCOMER} has ${stores.length} store(s) and ${jobs.length} build(s): the empty-state shots won't be empty`);
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('manasites-welcome-hidden') || key.startsWith('factory-wizard') || key.startsWith('factory-easy')) localStorage.removeItem(key); });

  await open(page, '#builds');
  await page.locator('.wc').waitFor({ timeout: 15_000 }).catch(() => note('The welcome card did not show for the newcomer'));
  await settle(page, 900);
  await shot(page, '60-empty-builds');
  await scrollTo(page, page.getByText('No builds yet'), 'center');
  await shot(page, '60b-empty-builds-scrolled');

  await open(page, '#store');
  await shot(page, '61-empty-store');
  await scrollTo(page, page.getByRole('heading', { name: 'Paste the two keys' }));
  await shot(page, '61b-empty-store-form');
  // The video modal (from the "Watch the 2-minute setup" card).
  await scrollMainTop(page);
  const video = page.getByRole('button', { name: /Watch the 2-minute setup/ });
  if (await video.count()) {
    await video.first().click();
    await page.locator('.gvid__overlay').waitFor();
    await wait(1500);
    await shot(page, '70b-new-video-modal');
    await page.getByRole('button', { name: 'Close video' }).click();
    await wait(400);
  } else note('No setup-video card on Stores (the video file is missing?)');
  // The detailed steps, with "Copy permissions" pressed.
  await page.getByRole('button', { name: /Show the detailed steps/ }).click();
  await wait(400);
  const copyInGuide = page.getByRole('list', { name: 'How to get the two keys' }).getByRole('button', { name: 'Copy permissions' });
  await scrollTo(page, page.getByRole('list', { name: 'How to get the two keys' }));
  await copyInGuide.click();
  await wait(300);
  await shot(page, '37-store-guide-copied');
  await page.getByRole('button', { name: /Show the detailed steps/ }).click();
  await wait(300);
  // Test & connect with nothing filled in: the field errors.
  await page.getByRole('button', { name: 'Test & connect' }).click();
  await wait(400);
  await scrollTo(page, page.getByRole('heading', { name: 'Paste the two keys' }));
  await shot(page, '31-store-validation');
  // Paste keys: headless Chrome refuses to read the clipboard here, so the paste field appears.
  await page.getByRole('button', { name: 'Paste keys' }).click();
  await page.getByLabel('Paste the copied keys').waitFor();
  await wait(300);
  await shot(page, '31b-store-paste-fallback');
  await page.getByLabel('Paste the copied keys').fill(`Client ID: ${CLIENT_ID}\nClient secret: ${CLIENT_SECRET}`);
  await wait(500);
  await shot(page, '31c-store-keys-pasted');
  await dismissToasts(page);
  await page.getByLabel('Store address').fill(STORE_1.shop.replace('.myshopify.com', ''));
  await wait(300);
  await scrollTo(page, page.getByRole('heading', { name: 'Paste the two keys' }));
  await shot(page, '32-store-ready');
  await page.getByRole('button', { name: /More options/ }).click();
  await wait(400);
  await scrollTo(page, page.getByRole('heading', { name: 'Connect', exact: true }));
  await shot(page, '31d-store-more-options');

  // Settings of a new account (welcome credits).
  await open(page, '#settings');
  await shot(page, '62-empty-settings');

  // The New build wizard, first screens (no store connected).
  const { zipPath, textPath } = await makeUploads();
  await open(page, '#new');
  await shot(page, '70-new-step1-empty');
  await page.getByRole('button', { name: /Next/ }).click();
  await wait(400);
  await shot(page, '71-new-step1-errors');
  await page.getByLabel('Name this project').fill('Wild & Sacred');
  await page.getByLabel('Link to your website').fill('wild-sacred.vercel');
  await wait(300);
  await shot(page, '72-new-step1-invalid-link');
  await page.getByLabel('Link to your website').fill(SITE_URL);
  await page.locator('input[type=file]').setInputFiles(textPath);
  await wait(400);
  await shot(page, '73c-new-step1-zip-error');
  await page.locator('input[type=file]').setInputFiles(zipPath);
  await page.getByText(/Project received/).waitFor({ timeout: 30_000 });
  await wait(300);
  await shot(page, '73b-new-step1-zip-received');
  await page.getByRole('button', { name: 'Change' }).click();
  await wait(300);
  await shot(page, '73-new-step1-filled');
  await page.setViewportSize(PHONE);
  await wait(500);
  await scrollMainTop(page);
  await shot(page, '73p-phone-new-step1');
  await page.setViewportSize(DESKTOP);
  await wait(300);
  await page.getByRole('button', { name: /Next/ }).click();
  await page.getByText('Is this your website?').first().waitFor();
  await wait(1200);
  await shot(page, '74-new-step2-loading');
  if ((await pictureStep(page)) === 'done') {
    await wait(800);
    await shot(page, '75-new-step2-preview');
  } else note('75-new-step2-preview: the server could not take the picture (its own browser is missing on this computer), so it was not retaken');
  // A link that doesn't answer: the failed picture, with Try again and Skip this check.
  await page.getByRole('button', { name: 'No, wrong one' }).click();
  await page.getByLabel('Link to your website').fill('https://wild-sacred-bakery.invalid');
  await dismissToasts(page);
  await page.getByRole('button', { name: /Next/ }).click();
  await pictureStep(page);
  await wait(500);
  await scrollTo(page, page.getByRole('button', { name: 'Skip this check' }), 'end');
  await shot(page, '75b-new-step2-failed');
  await page.getByRole('button', { name: 'Skip this check' }).click();
  await page.getByText('Which store should the theme go in?').waitFor();
  await wait(500);
  await shot(page, '76b-new-step3-no-saved-store');
  await page.getByLabel('Your Shopify store').fill(STORE_1.shop);
  await page.getByRole('button', { name: /Next/ }).click();
  await page.getByText(/Connect Manasites to your store/).waitFor();
  await wait(400);
  await shot(page, '79b-new-step4-keys-empty');
  await page.locator('#wizard-client-id').fill('186c0a1b');
  await page.getByLabel('Client Secret').fill('secret123');
  await page.getByRole('button', { name: /Next/ }).click();
  await wait(400);
  await shot(page, '79c-new-step4-keys-errors');
  await page.locator('#wizard-client-id').fill(CLIENT_ID);
  await page.getByLabel('Client Secret').fill(CLIENT_SECRET);
  await page.getByRole('button', { name: 'Test connection' }).click();
  await wait(1500);
  await shot(page, '80-new-step4-test');
  // Leave the wizard half-way: Builds shows the saved draft.
  await open(page, '#builds');
  await hideWelcome(page);
  await scrollMainTop(page);
  await shot(page, '85-builds-draft-card');
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await wait(300);
  await page.evaluate(() => { for (const key of Object.keys(localStorage)) if (key.startsWith('manasites-welcome-hidden')) localStorage.removeItem(key); });

  // Phone: empty Builds, the More sheet, Stores.
  await page.setViewportSize(PHONE);
  await open(page, '#builds');
  await shot(page, '63-phone-empty-builds');
  await page.locator('.mm-tabs button[aria-haspopup="dialog"]').click();
  await page.locator('.mm-more__sheet').waitFor();
  await wait(500);
  await shot(page, '63c-phone-more-sheet');
  await page.keyboard.press('Escape');
  await open(page, '#store');
  await shot(page, '35-phone-store');
  await context.close();
};

/** docs-capture: connects the two demo stores (S1 is removed and connected again, for the shots). */
phase.stores = async () => {
  const context = await newContext(MAIN);
  const page = await context.newPage();
  await open(page, '#builds');
  await hideWelcome(page);
  await open(page, '#store');
  const list = async () => (await api(page, '/api/factory/stores')).body?.stores ?? [];
  // S2 is only needed for builds: added through the API, no shots.
  if (!(await list()).some((store) => store.shop_domain === STORE_2.shop)) {
    const saved = await api(page, '/api/factory/stores', { method: 'POST', body: JSON.stringify({ label: STORE_2.label, storeUrl: STORE_2.shop, clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }) });
    if (saved.status >= 300) throw new Error(`Could not save ${STORE_2.shop}: ${JSON.stringify(saved.body)}`);
    await open(page, '#store');
  }
  // S1: Remove (the dialog), then connect it again through the form.
  if ((await list()).some((store) => store.shop_domain === STORE_1.shop)) {
    await page.getByRole('button', { name: `Remove ${STORE_1.shop}` }).click();
    await page.getByRole('alertdialog').waitFor();
    await wait(500);
    await shot(page, '34-store-remove-dialog');
    await page.getByRole('button', { name: 'Remove store' }).click();
    await wait(1200);
    await dismissToasts(page);
  } else note('34-store-remove-dialog: S1 was not connected yet, so it was not retaken this run (run the stores phase again)');
  await page.getByLabel('Store address').fill(STORE_1.shop);
  await page.getByLabel('Client ID').fill(CLIENT_ID);
  await page.getByLabel('Client Secret').fill(CLIENT_SECRET);
  await page.getByRole('button', { name: /More options/ }).click();
  await page.getByLabel('Store name').fill(STORE_1.label);
  await page.getByLabel('Storefront password').fill('demo-pass');
  await page.getByRole('button', { name: 'Test & connect' }).click();
  await page.getByText('Store connected').first().waitFor();
  await wait(300);
  await shot(page, '36-store-connected-toast');
  await scrollTo(page, page.getByText('Your stores', { exact: true }), 'center');
  await shot(page, '36b-store-list');
  await dismissToasts(page);
  await page.locator(`[data-store="${STORE_1.shop}"]`).getByRole('button', { name: 'Test' }).click();
  await wait(1500);
  await scrollTo(page, page.locator(`[data-store="${STORE_1.shop}"]`), 'center');
  await shot(page, '33-store-test-result');
  await open(page, '#store');
  await shot(page, '30-store-page');
  await context.close();
};

/** docs-capture: Settings, the budget error and "Saved"; leaves the budget at $10. */
phase.settings = async () => {
  const context = await newContext(MAIN);
  const page = await context.newPage();
  await open(page, '#settings');
  const budget = page.getByLabel('Budget per build');
  await budget.fill('5');
  if (await page.getByRole('button', { name: 'Save' }).isEnabled()) { await page.getByRole('button', { name: 'Save' }).click(); await wait(800); }
  await open(page, '#settings');
  await shot(page, '40-settings');
  await scrollTo(page, page.getByText('Credits', { exact: true }));
  await shot(page, '41-settings-scrolled');
  await scrollMainTop(page);
  await budget.fill('0.5');
  await wait(300);
  await scrollTo(page, page.getByText('Budget per build', { exact: true }).first(), 'center');
  await shot(page, '42-settings-budget-error');
  await budget.fill('10');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Each build can use up to').waitFor();
  await wait(300);
  await shot(page, '43-settings-saved-toast');
  await page.setViewportSize(PHONE);
  await open(page, '#settings');
  await shot(page, '44-phone-settings');
  await context.close();
};

/** Step 2 of the wizard: waits until the picture is ready ('done') or the server could not take it ('failed'). */
async function pictureStep(page) {
  const yes = page.getByRole('button', { name: "Yes, that's my website" }).and(page.locator(':not([disabled])'));
  const skip = page.getByRole('button', { name: 'Skip this check' });
  await yes.or(skip).first().waitFor({ timeout: 150_000 });
  return (await yes.count()) ? 'done' : 'failed';
}

/** Fills step 1 of the wizard and confirms the picture (or skips it when it can't be taken). */
async function wizardToStore(page, name) {
  await open(page, '#new');
  await page.getByLabel('Name this project').fill(name);
  await page.getByLabel('Link to your website').fill(SITE_URL);
  await page.getByRole('button', { name: /Next/ }).click();
  if ((await pictureStep(page)) === 'done') await page.getByRole('button', { name: "Yes, that's my website" }).click();
  else await page.getByRole('button', { name: 'Skip this check' }).click();
  await page.getByText('Which store should the theme go in?').waitFor();
  await wait(400);
}

/** docs-capture: the store and review screens, then "Wild & Sacred" builds; the running shots. */
phase.build = async () => {
  const context = await newContext(MAIN);
  const page = await context.newPage();
  await open(page, '#builds');
  await hideWelcome(page);
  // Builds of earlier runs go first, so the list shows only this run's builds.
  for (const job of (await api(page, '/api/factory/jobs')).body?.jobs ?? []) {
    if (!['converged', 'exhausted', 'aborted', 'failed', 'canceled', 'paused'].includes(job.status)) await api(page, `/api/factory/jobs/${job.id}/cancel`, { method: 'POST' });
    await wait(500);
    const removed = await api(page, `/api/factory/jobs/${job.id}?purgeWorkspace=1`, { method: 'DELETE' });
    if (removed.status >= 300) note(`Could not delete the earlier build "${job.name}" (HTTP ${removed.status})`);
  }
  const me = (await api(page, '/api/hosted/me?fresh=1')).body;
  if ((me?.credits?.availableUsd ?? 0) < 8) note(`${MAIN} has only $${me?.credits?.availableUsd} of free credits; a full run needs about $6 (add credits with the admin command hosted:dev prints)`);
  const stores = (await api(page, '/api/factory/stores')).body?.stores ?? [];
  const s1 = stores.find((store) => store.shop_domain === STORE_1.shop);
  if (!s1 || !stores.some((store) => store.shop_domain === STORE_2.shop)) throw new Error('Run the "stores" phase first (both demo stores must be connected)');

  await wizardToStore(page, 'Wild & Sacred');
  await shot(page, '76-new-step3-store');
  await page.getByRole('button', { name: /Next/ }).click();
  await wait(300);
  await shot(page, '77-new-step3-error');
  await page.getByLabel('Your Shopify store').selectOption(s1.id);
  await wait(300);
  await shot(page, '78-new-step3-picked');
  await page.getByLabel('Your Shopify store').selectOption('__other');
  await wait(300);
  await shot(page, '78b-new-step3-another-store');
  // Typed by hand, the store goes through the keys screen, where a connected store can be picked.
  await page.getByLabel('Your Shopify store').fill(STORE_1.shop);
  await page.getByRole('button', { name: /Next/ }).click();
  await page.getByLabel('Saved stores').selectOption(s1.id);
  await wait(400);
  await shot(page, '79-new-step4-connection');
  await page.getByRole('button', { name: /Next/ }).click();
  await page.locator('.mm-review').waitFor();
  await settle(page, 900);
  await shot(page, '81-new-step5-review');
  await page.getByRole('button', { name: /Advanced settings/ }).click();
  await wait(600);
  await scrollTo(page, page.getByRole('button', { name: /Advanced settings/ }));
  await shot(page, '83-new-advanced-open');
  await page.getByRole('button', { name: /Advanced settings/ }).click();
  await wait(400);
  await page.getByText("I own this website, or I have the owner's permission").click();
  await scrollTo(page, page.getByRole('button', { name: 'Start building' }), 'end');
  await shot(page, '82-new-step5-review-bottom');
  await page.setViewportSize(PHONE);
  await wait(500);
  await scrollMainTop(page);
  await shot(page, '81p-phone-new-review');
  await page.setViewportSize(DESKTOP);
  await wait(300);

  // Start: the stand-in AI takes about 20 seconds, so the running shots are taken quickly.
  // (The "Build started" toast is raised on the wizard page, which closes at once: it is never seen.)
  await page.getByRole('button', { name: 'Start building' }).click();
  const card = await cardOf(page, 'Wild & Sacred');
  await waitForStatus(page, 'Wild & Sacred', ['scaffolding', 'cloning'], 30_000);
  await wait(1000);
  await shot(page, '87-builds-building');
  await card.getByRole('button', { name: 'Actions for Wild & Sacred' }).click();
  await wait(300);
  await shot(page, '87b-builds-card-menu-running');
  await page.keyboard.press('Escape');
  await card.click();
  await panel(page).waitFor();
  await wait(1500);
  await shot(page, '88-detail-building');
  await page.setViewportSize(PHONE);
  await wait(700);
  await shot(page, '88p-phone-detail-building');
  await page.setViewportSize(DESKTOP);
  // The pages list appears once the build has planned its pages (a few seconds in).
  const pages = panel(page).getByRole('button', { name: /See all \d+ pages/ });
  if (await pages.waitFor({ timeout: 8000 }).then(() => true, () => false)) { await pages.click(); await wait(400); await shot(page, '88b-detail-building-pages'); }
  else note('88b-detail-building-pages: no pages list yet (the build had not planned its pages)');
  await panel(page).getByRole('tab', { name: /Live code/ }).click().catch(async () => { await panel(page).getByText('Live code', { exact: true }).click(); });
  await wait(1500);
  await shot(page, '89-detail-building-livecode');
  const job = (await api(page, '/api/factory/jobs')).body.jobs.find((entry) => entry.name === 'Wild & Sacred');
  if (!['scaffolding', 'cloning'].includes(job.status)) note(`The running shots may show a finished build: "Wild & Sacred" was already "${job.status}"`);
  await closePanel(page);
  await waitForStatus(page, 'Wild & Sacred', ['converged', 'exhausted', 'failed', 'blocked'], 180_000);
  await context.close();
};

/** docs-capture: "Wild & Sacred" is Done — the list, the panel, its tabs, dark mode, phone. */
phase.done = async () => {
  const context = await newContext(MAIN);
  const page = await context.newPage();
  await open(page, '#builds');
  await hideWelcome(page);
  await dismissToasts(page);
  const card = await cardOf(page, 'Wild & Sacred');
  await settle(page, 900);
  await shot(page, '10-builds-list');
  await card.getByRole('button', { name: 'Actions for Wild & Sacred' }).click();
  await wait(300);
  await shot(page, '11-builds-card-menu');
  await page.keyboard.press('Escape');
  await page.locator('.stat-tile', { hasText: 'Finished' }).click();
  await wait(500);
  await shot(page, '13-builds-filter-done');
  await page.locator('.stat-tile', { hasText: 'Finished' }).click();
  await page.locator('.stat-tile', { hasText: 'Building' }).click();
  await wait(500);
  await shot(page, '14-builds-filter-empty');
  await page.locator('.stat-tile', { hasText: 'Building' }).click();
  await wait(300);

  await card.click();
  await panel(page).waitFor();
  await settle(page, 1200);
  await shot(page, '15-detail-activity');
  await scrollTo(page, panel(page).getByText('Live activity', { exact: true }));
  await shot(page, '16-detail-activity-scrolled');
  await panel(page).locator('.sheet-panel .overflow-y-auto, .min-h-0.overflow-y-auto').first().evaluate((node) => node.scrollTo({ top: 0 })).catch(() => {});
  await panel(page).getByRole('button', { name: 'More actions' }).click();
  await wait(300);
  await shot(page, '17-detail-more-menu');
  // (Escape would close the whole panel, not only the menu: the menus are closed with their own button.)
  await panel(page).getByRole('button', { name: 'More actions' }).click();
  await panel(page).getByRole('button', { name: 'Fix differences' }).click();
  await wait(300);
  await shot(page, '18-detail-fix-menu');
  await panel(page).getByRole('button', { name: 'Fix differences' }).click();
  const tab = async (label) => { await panel(page).getByRole('tab', { name: new RegExp(label) }).click(); await wait(1200); };
  await tab('Live code');
  await shot(page, '19-detail-livecode');
  await tab('Differences');
  await shot(page, '20-detail-differences');
  await tab('Compare');
  await shot(page, '21-detail-compare');
  await tab('Overview');
  await panel(page).getByRole('button', { name: 'Rebuild' }).click();
  await page.getByRole('alertdialog').waitFor();
  await wait(500);
  await shot(page, '22-detail-rebuild-dialog');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await wait(400);

  // Phone.
  await page.setViewportSize(PHONE);
  await wait(800);
  await shot(page, '27-phone-detail');
  await scrollTo(page, panel(page).getByText('Live activity', { exact: true }));
  await shot(page, '28-phone-detail-scrolled');
  await closePanel(page);
  await open(page, '#builds');
  await shot(page, '25-phone-builds');
  await page.setViewportSize(DESKTOP);

  // Dark mode, with the rail's switch.
  await open(page, '#builds');
  await page.getByRole('switch', { name: 'Dark mode' }).first().click();
  await wait(1500);
  await shot(page, '23-builds-list-dark');
  await (await cardOf(page, 'Wild & Sacred')).click();
  await panel(page).waitFor();
  await settle(page, 1200);
  await shot(page, '24-detail-dark');
  await closePanel(page);
  await page.getByRole('switch', { name: 'Dark mode' }).first().click();
  await wait(800);
  await context.close();
};

/** docs-capture: "Fern & Fable" (budget $2): paused, a start error, budget reached, stopped, deleted. */
phase.needs = async () => {
  const context = await newContext(MAIN);
  const page = await context.newPage();
  await open(page, '#builds');
  await hideWelcome(page);
  const stores = (await api(page, '/api/factory/stores')).body?.stores ?? [];
  const s2 = stores.find((store) => store.shop_domain === STORE_2.shop);
  if (!s2) throw new Error('Run the "stores" phase first');
  const old = ((await api(page, '/api/factory/jobs')).body?.jobs ?? []).filter((job) => job.name.startsWith('Fern & Fable'));
  for (const job of old) {
    await api(page, `/api/factory/jobs/${job.id}/cancel`, { method: 'POST' });
    await wait(500);
    await api(page, `/api/factory/jobs/${job.id}?purgeWorkspace=1`, { method: 'DELETE' });
  }
  const budget = async (usd) => { const saved = await api(page, '/api/hosted/settings', { method: 'PUT', body: JSON.stringify({ budgetUsd: usd }) }); if (saved.status >= 300) throw new Error(`Could not set the budget: ${JSON.stringify(saved.body)}`); };
  await budget(2);
  // Created through the API, as the wizard does (the wizard screens are covered by "build").
  const created = await api(page, '/api/factory/jobs', { method: 'POST', body: JSON.stringify({
    name: 'Fern & Fable', reactUrl: SITE_URL, storeUrl: STORE_2.shop, clientId: s2.client_id, clientSecret: '', savedStoreId: s2.id,
    prefix: 'ff', devThemeName: 'Fern & Fable (Manasites draft)', autoswap: false, autoQa: false, qaMode: 'both', qaEngine: 'playwright', maxIterations: 5, scoreThreshold: 0.92, rightsConfirmed: true,
  }) });
  if (created.status >= 300) { await budget(10); throw new Error(`Could not create "Fern & Fable": ${JSON.stringify(created.body)}`); }
  await open(page, '#builds');
  const card = await cardOf(page, 'Fern & Fable');
  await waitForStatus(page, 'Fern & Fable', ['cloning'], 60_000);
  await card.click();
  await panel(page).waitFor();
  await wait(800);
  await panel(page).getByRole('button', { name: 'Pause' }).click();
  await waitForStatus(page, 'Fern & Fable', ['paused'], 60_000);
  await page.getByText('Build paused').first().waitFor().catch(() => {});
  await wait(1200);
  await shot(page, '90-detail-paused');
  await dismissToasts(page);
  await panel(page).getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await wait(500);
  await shot(page, '92-detail-cancel-dialog');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await closePanel(page);

  // A second build on the same store can't start while this one is paused: the error by Start.
  await wizardToStore(page, 'Fern & Fable, take two');
  await page.getByLabel('Your Shopify store').selectOption(s2.id);
  await page.getByRole('button', { name: /Next/ }).click();
  await page.locator('.mm-review').waitFor();
  await page.getByText("I own this website, or I have the owner's permission").click();
  await page.getByRole('button', { name: 'Start building' }).click();
  await page.getByText('Could not start the build').waitFor({ timeout: 30_000 });
  await scrollTo(page, page.getByText('Could not start the build'), 'center');
  await shot(page, '86-new-start-error');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await wait(500);
  await shot(page, '84-new-discard-dialog');
  await page.getByRole('button', { name: 'Throw it away' }).click();
  await wait(800);

  // Resume until the $2 budget is reached: "Paused, needs you".
  await open(page, '#builds');
  await (await cardOf(page, 'Fern & Fable')).click();
  await panel(page).waitFor();
  await panel(page).getByRole('button', { name: 'Resume' }).click();
  await waitForStatus(page, 'Fern & Fable', ['blocked', 'converged', 'failed'], 180_000);
  await wait(3500);
  const job = (await api(page, '/api/factory/jobs')).body.jobs.find((entry) => entry.name === 'Fern & Fable');
  if (job.status !== 'blocked') note(`93/94: "Fern & Fable" ended "${job.status}", not "Paused, needs you" (budget reached)`);
  await dismissToasts(page);
  // Resume switched the panel to Live code: the problem box is at the top of Overview.
  await panel(page).getByRole('tab', { name: /Overview/ }).click();
  await settle(page, 800);
  await scrollTo(page, panel(page).getByRole('tab', { name: /Overview/ }));
  await shot(page, '93-detail-budget-reached');
  await closePanel(page);
  await dismissToasts(page);
  await shot(page, '94-builds-needs-you');

  // Stop from the card menu: the dialog, its progress steps, then the toast.
  const fern = await cardOf(page, 'Fern & Fable');
  await fern.getByRole('button', { name: 'Actions for Fern & Fable' }).click();
  await page.getByRole('menuitem', { name: 'Stop' }).click().catch(async () => { await page.getByRole('button', { name: 'Stop', exact: true }).click(); });
  await page.getByRole('alertdialog').waitFor();
  await wait(500);
  await shot(page, '95-builds-stop-dialog');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Stop build' }).click();
  await wait(450);
  await shot(page, '95b-builds-stopping-steps');
  await page.getByText(/Fern & Fable: Stopped by you/).first().waitFor({ timeout: 15_000 }).catch(() => note('96: no "Stopped by you" toast seen'));
  await wait(300);
  await shot(page, '96-builds-stopped-toast');
  await dismissToasts(page);

  // Delete with its files.
  await fern.getByRole('button', { name: 'Actions for Fern & Fable' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click().catch(async () => { await page.getByRole('button', { name: 'Delete', exact: true }).click(); });
  await page.getByRole('alertdialog').waitFor();
  await page.getByRole('alertdialog').getByRole('checkbox').check();
  await wait(400);
  await shot(page, '97-builds-delete-dialog-checked');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete build' }).click();
  await wait(600);
  await shot(page, '97b-builds-deleting-steps');
  await page.getByText('“Fern & Fable” deleted').first().waitFor({ timeout: 15_000 });
  await wait(300);
  await shot(page, '98-builds-deleted-toast');
  await budget(10);
  await context.close();
};

/** The owner's Usage page (read only), with an owner account of the demo. */
phase.owner = async () => {
  // Reuse the cookie the admin QA scripts saved for the same account, when there is one.
  const qaAuth = path.join(root, '_qa', 'admin-responsive', '.auth.json');
  if (OWNER === 'site-capture@manasites.test' && !existsSync(stateFile(OWNER)) && existsSync(qaAuth)) copyFileSync(qaAuth, stateFile(OWNER));
  const context = await newContext(OWNER);
  const page = await context.newPage();
  await open(page, '#usage');
  await page.getByRole('button', { name: '7 days' }).waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: '7 days' }).click();
  await settle(page, 1500);
  const bars = page.locator('.recharts-bar-rectangle, [data-day], svg rect');
  const box = await page.locator('svg').filter({ has: page.locator('rect') }).first().boundingBox().catch(() => null);
  if (box) { await page.mouse.move(box.x + box.width * 0.93, box.y + box.height * 0.7); await wait(500); }
  void bars;
  await shot(page, '50b-usage-tooltip', { keepMouse: true });
  await page.mouse.move(5, 5);
  await scrollTo(page, page.getByRole('heading', { name: 'Builds', exact: true }).last());
  await shot(page, '50-usage-2');
  await scrollTo(page, page.getByText('By AI model', { exact: false }));
  await shot(page, '50-usage-3');
  await page.setViewportSize(PHONE);
  await open(page, '#usage');
  await shot(page, '51-phone-usage');
  await context.close();
};

// ---------------------------------------------------------------------------------------------
let failed = null;
try {
  for (const name of phases) {
    console.log(`\n${name}`);
    await phase[name]();
  }
} catch (error) {
  failed = error;
} finally {
  await browser.close();
  site.close();
}
console.log(`\n${taken.length} screenshots saved in ${path.relative(root, OUT)}`);
if (problems.length) console.log(`Notes:\n${problems.map((text) => `- ${text}`).join('\n')}`);
if (failed) { console.error(failed); process.exitCode = 1; }
