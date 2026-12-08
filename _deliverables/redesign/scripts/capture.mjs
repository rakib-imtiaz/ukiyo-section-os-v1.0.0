// Redesign step 1: capture every page of the web app as it renders today, from the LOCAL demo only.
//   HOSTED_DEV_FAKE_STRIPE=1 HOSTED_CLOUD_PORT=8800 npm run hosted:dev   (app 5187, Cloud 8800, fake Stripe)
//   npm run site:dev                                                      (landing page 5199)
//   node _deliverables/redesign/scripts/capture.mjs [stage,stage…]
// Stages: signedout, newuser, payments, customer, building, waiting, admin, landing, lab (default: all).
// Safety: no real AI (the demo runs a scripted stand-in), no Shopify (demo mode never contacts a store),
// no real Stripe (the fake Stripe stand-in pages). The only build started is a demo build on the scripted
// stand-in, for the "building" pictures. Output: _deliverables/redesign/2026-12-06-capture/*.png + index.json.
import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELPERS, launch, readCode, sleep } from './cdp-lite.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..', '..', '..');
const OUT = path.resolve(HERE, '..', '2026-12-06-capture');
const LOG = process.env.DEMO_LOG || 'C:/Users/USER/.claude/jobs/56a32334/tmp/redesign/hosted-dev.log';
const APP = 'http://127.0.0.1:5187';
const SITE = 'http://127.0.0.1:5199';
const ZIP = path.join(PROJECT, '_qa', 'store-optional', 'hearth-and-wick.zip');
const stages = (process.argv[2] || 'all').split(',');
const want = (stage) => stages.includes('all') || stages.includes(stage);

const ACCOUNTS = {
  fresh: 'redesign-new@manasites.test',        // brand-new customer (welcome credit, nothing else)
  customer: 'docs-capture@themebot.test',      // customer with stores and a finished store build
  waiting: 'zipcheck@themebot.test',           // customer with a theme-zip build waiting for a build slot
  owner: 'owner@manasites.test',               // super admin (Admin console)
};
const JOBS = { wildSacred: 'a7616209-65ae-4830-9422-c0edee163c84', zipWaiting: '98f255dd-88c4-4277-8e14-d3dd65b30c4d' };

const indexFile = path.join(OUT, 'index.json');
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {};
const misses = [];
const W = { desk: [1440, 900, false], phone: [390, 844, true] };
const ALL4 = [['light', 'desk'], ['light', 'phone'], ['dark', 'desk'], ['dark', 'phone']];

const { page, close } = await launch({ port: 9393 });
const js = page.js;
let vcount = 0;
const bust = () => `v=${Date.now()}${vcount++}`;

async function helpers() { await js(HELPERS); }
async function setView(kind, extraHeight = 0) { const [w, h, m] = W[kind]; await page.view(w, h + extraHeight, m); }
async function setTheme(theme) {
  await js(`localStorage.setItem('factory-theme', ${JSON.stringify(theme)}); document.documentElement.setAttribute('data-app-theme', ${JSON.stringify(theme)}); true`).catch(() => {});
}
async function go(hash, { query = '', settle = 1800 } = {}) {
  await page.goto(`${APP}/?${bust()}${query}${hash}`, settle);
  await helpers();
}
function record(file, meta) { index[file] = { ...meta, bytes: statSync(path.join(OUT, file)).size }; writeFileSync(indexFile, JSON.stringify(index, null, 1)); console.log(`  + ${file}`); }

/** Full-page picture: grow the window until nothing scrolls, shoot, shrink back. */
async function full(file, meta = {}) {
  const { width, height, mobile } = page.size;
  await helpers();
  await js('__p.top()');
  let h = height; let previous = Infinity;
  for (let pass = 0; pass < 5; pass += 1) {
    const extra = await js(`(() => {
      let extra = Math.max(0, document.scrollingElement.scrollHeight - innerHeight);
      for (const el of document.querySelectorAll('*')) {
        if (el.clientHeight < innerHeight * 0.55 || el.clientWidth < 240) continue;
        if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
        extra = Math.max(extra, el.scrollHeight - el.clientHeight);
      }
      return Math.round(extra);
    })()`);
    if (extra <= 4 || extra >= previous - 4) break;
    previous = extra;
    h = Math.min(9000, h + extra);
    await page.view(width, h, mobile);
    await sleep(600);
    await js('__p.top()');
  }
  await sleep(300);
  await page.raw(path.join(OUT, file));
  record(file, { ...meta, width, height: h, full: true });
  if (h !== height) { await page.view(width, height, mobile); await sleep(300); }
}
/** Just the window (menus, dialogs, toasts). */
async function view(file, meta = {}) {
  await sleep(500);
  await page.raw(path.join(OUT, file));
  record(file, { ...meta, ...page.size, full: false });
}
async function attempt(label, fn) {
  try { await fn(); } catch (error) {
    misses.push(`${label}: ${error.message}`);
    console.log(`  ! ${label}: ${error.message}`);
    try { await page.raw(path.join(OUT, '_debug', `${label.replace(/\W+/g, '-')}.png`)); } catch { /* ignore */ }
  }
}
/** One page in light/dark × desktop/phone. `open` navigates and waits; `prep` sets a state. */
async function set(base, open, { variants = ALL4, prep, meta = {} } = {}) {
  for (const [theme, kind] of variants) {
    const width = W[kind][0];
    await attempt(`${base}-${width}-${theme}`, async () => {
      await setView(kind);
      await setTheme(theme);
      await open();
      if (prep) await prep();
      await full(`${base}-${width}-${theme}.png`, { page: base, theme, ...meta });
    });
  }
}

async function signOut() { await page.clearCookies(); }
async function signIn(email) {
  await signOut();
  await page.goto(`${APP}/?${bust()}#builds`, 1200);
  const before = readFileSync(LOG, 'utf8').length;
  const started = await js(`fetch('/api/hosted/auth/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)} }) }).then((r) => r.status)`);
  if (started >= 400) throw new Error(`auth/start ${started}`);
  let code = null;
  for (let i = 0; i < 60 && !code; i += 1) { await sleep(250); code = readCode(LOG, email, before); }
  if (!code) throw new Error(`no sign-in code for ${email}`);
  const verified = await js(`fetch('/api/hosted/auth/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email: ${JSON.stringify(email)}, code: '${code}', remember: true }) }).then((r) => r.status)`);
  if (verified >= 400) throw new Error(`auth/verify ${verified}`);
  console.log(`signed in: ${email}`);
}
const waitText = (text, timeout = 20000) => page.until(`document.body && document.body.innerText.includes(${JSON.stringify(text)})`, text, timeout);
const waitSel = (selector, timeout = 20000) => page.until(`!!document.querySelector(${JSON.stringify(selector)})`, selector, timeout);
const esc = async () => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(300); };
/** "Is this your website?": wait for the picture, a failure or an error; returns which. Then move on. */
async function passWebsiteCheck(shotName, wait = 150000) {
  try {
    await page.until(`[...document.querySelectorAll('button')].some((n) => (n.textContent.includes("Yes, that's my website") && !n.disabled) || n.textContent.includes('Skip this check')) || /already running|could not show|Could not start/.test(document.body.innerText)`, 'website check outcome', wait);
  } catch { console.log('  website check still working after', wait / 1000, 's: moving on with Next'); }
  await sleep(1000);
  if (shotName) await full(shotName, { page: 'new build', state: 'Is this your website? (outcome)' });
  const how = await js(`(() => {
    const yes = [...document.querySelectorAll('button')].find((n) => n.textContent.includes("Yes, that's my website") && !n.disabled);
    if (yes) { yes.click(); return 'yes'; }
    if (__p.tryClick('Skip this check')) return 'skip';
    __p.click('Next', null, true); return 'next';
  })()`);
  console.log('  website check passed by:', how);
  return how;
}
const clearDraft = () => js(`for (const k of Object.keys(localStorage)) if (/draft|wizard|easy/i.test(k)) localStorage.removeItem(k); true`);

try {
  await page.goto(`${APP}/`, 1000);

  // ───────────── Signed out: sign in, create account, code step, errors ─────────────
  if (want('signedout')) {
    console.log('== signed out');
    await signOut();
    await set('signin', async () => { await go('#signin'); await waitText('Sign in to Manasites'); });
    await set('signin-create-account', async () => { await go('#signup'); await waitText('Create'); }, { variants: [['light', 'desk'], ['light', 'phone']] });
    await attempt('signin-email-error', async () => {
      await setView('desk'); await setTheme('light'); await go('#signin'); await waitText('Sign in to Manasites');
      await js(`__p.click('Email me a code')`); await waitText('Enter your email address');
      await full('signin-email-error-1440-light.png', { page: 'signin', state: 'email error' });
    });
    let n = 0;
    for (const [theme, kind] of [['light', 'desk'], ['light', 'phone'], ['dark', 'desk']]) {
      n += 1;
      const width = W[kind][0];
      await attempt(`signin-code-${width}-${theme}`, async () => {
        await setView(kind); await setTheme(theme); await go('#signin'); await waitText('Sign in to Manasites');
        await js(`__p.fill('input[type=email], input[placeholder="you@company.com"]', 'redesign-visitor${n}@manasites.test')`);
        await js(`__p.click('Email me a code')`); await waitText('Check your email');
        await full(`signin-code-${width}-${theme}.png`, { page: 'signin', state: 'code step' });
        if (n === 1) {
          await js(`__p.fill('input[inputmode=numeric], input[autocomplete=one-time-code], input[placeholder="123456"]', '000000')`);
          await js(`__p.click('Sign in', null, true)`);
          await waitText("isn't right", 10000);
          await full('signin-wrong-code-1440-light.png', { page: 'signin', state: 'wrong code' });
        }
      });
    }
  }

  // ───────────── Brand-new customer: empty states, credits menu, Stores, Settings, the wizard ─────────────
  if (want('newuser')) {
    console.log('== new customer');
    await signIn(ACCOUNTS.fresh);
    await set('builds-empty', async () => { await go('#builds'); await page.until(`__p.has('Welcome to Manasites') || __p.has('No builds yet')`, 'builds empty'); });
    for (const [theme, kind] of [['light', 'desk'], ['dark', 'desk'], ['light', 'phone']]) {
      const width = W[kind][0];
      await attempt(`credits-menu-${width}-${theme}`, async () => {
        await setView(kind); await setTheme(theme); await go('#builds'); await waitSel('button[aria-label="Credits"]');
        await js(`document.querySelector('button[aria-label="Credits"]').click(); true`);
        await waitSel('[role=dialog][aria-label="Credits"]');
        await view(`credits-menu-${width}-${theme}.png`, { page: 'credits menu', theme });
        if (theme === 'light') {
          await js(`__p.click('Add credits', document.querySelector('[role=dialog][aria-label="Credits"]'))`);
          await sleep(600);
          await view(`credits-menu-add-credits-${width}-${theme}.png`, { page: 'credits menu', state: 'Add credits form', theme });
        }
      });
    }
    for (const theme of ['light', 'dark']) {
      await attempt(`phone-more-sheet-${theme}`, async () => {
        await setView('phone'); await setTheme(theme); await go('#builds'); await waitSel('.mm-tabs');
        await js(`__p.click('More', document.querySelector('.mm-tabs'))`);
        await waitSel('.mm-more__sheet');
        await view(`phone-more-sheet-390-${theme}.png`, { page: 'phone More sheet', theme });
      });
    }
    await set('stores-empty', async () => { await go('#store'); await waitText('Connect your store'); });
    await attempt('stores-guide-open', async () => {
      await setView('desk'); await setTheme('light'); await go('#store'); await waitText('Connect your store');
      await js(`__p.click('Show the detailed steps')`); await sleep(700);
      await full('stores-guide-open-1440-light.png', { page: 'stores', state: 'detailed steps open' });
      await js(`__p.click('Test & connect')`); await sleep(900);
      await full('stores-validation-1440-light.png', { page: 'stores', state: 'field errors' });
    });
    await set('settings-new', async () => { await go('#settings'); await waitText('Budget per build'); });

  }

  // ───────────── New build wizard (theme-zip path; nothing is started) ─────────────
  if (want('wizard')) {
    console.log('== wizard');
    await signIn(ACCOUNTS.fresh);
    await attempt('wizard', async () => {
      await setView('desk'); await setTheme('light'); await go('#builds'); await clearDraft();
      await set('new-1-website', async () => { await go('#new'); await waitSel('input[placeholder="Wild & Sacred"]'); });
      for (const kind of ['desk', 'phone']) {
        await setView(kind); await setTheme('light'); await go('#new'); await waitSel('input[placeholder="Wild & Sacred"]');
        await js(`__p.click('Next', null, true)`); await sleep(700);
        await full(`new-1-website-errors-${W[kind][0]}-light.png`, { page: 'new build', state: 'step 1 errors' });
      }
      await setView('desk'); await setTheme('light'); await go('#new'); await waitSel('input[placeholder="Wild & Sacred"]');
      await js(`__p.fill('input[placeholder="Wild & Sacred"]', 'Hearth and Wick')`);
      const zip = readFileSync(ZIP).toString('base64');
      await js(`(() => {
        const bytes = Uint8Array.from(atob('${zip}'), (c) => c.charCodeAt(0));
        const file = new File([bytes], 'hearth-and-wick.zip', { type: 'application/zip' });
        const input = document.querySelector('input[type=file]');
        const list = new DataTransfer(); list.items.add(file); input.files = list.files;
        input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      await page.until(`/Project received|could not be read|No package.json/i.test(document.body.innerText)`, 'zip upload', 60000);
      await js(`__p.fill('input[placeholder="https://my-website.vercel.app"]', 'http://127.0.0.1:5197/')`);
      await sleep(600);
      await full('new-1-website-filled-1440-light.png', { page: 'new build', state: 'step 1 filled, project zip received' });
      await js(`__p.click('Next', null, true)`);
      await sleep(1500);
      await full('new-1b-website-check-working-1440-light.png', { page: 'new build', state: 'Is this your website? (working)' });
      await page.until(`[...document.querySelectorAll('button')].some((n) => (n.textContent.includes("Yes, that's my website") && !n.disabled) || n.textContent.includes('Skip this check')) || /already running|could not show|Could not start/.test(document.body.innerText)`, 'website check outcome', 150000);
      await sleep(1000);
      await full('new-1b-website-check-result-1440-light.png', { page: 'new build', state: 'Is this your website? (outcome)' });
      await setView('phone'); await sleep(600);
      await full('new-1b-website-check-result-390-light.png', { page: 'new build', state: 'Is this your website? (outcome)' });
      await setView('desk'); await sleep(400);
      await passWebsiteCheck(null);
      await waitText('How do you want the theme?');
      await set('new-2-delivery', async () => { await go('#new'); await waitText('How do you want the theme?'); });
      // Store path, then back to download.
      await setView('desk'); await setTheme('light'); await go('#new'); await waitText('How do you want the theme?');
      await js(`__p.click('Send it to my Shopify store')`); await sleep(300); await js(`__p.click('Next', null, true)`);
      await waitText('Which store');
      await full('new-2b-store-no-saved-store-1440-light.png', { page: 'new build', state: 'store step, no saved store' });
      await js(`__p.fill('input[placeholder="wild-sacred.myshopify.com"]', 'redesign-demo')`); await sleep(300);
      await js(`__p.click('Next', null, true)`); await sleep(1200);
      await full('new-2c-permissions-keys-1440-light.png', { page: 'new build', state: 'store connection keys' });
      await js(`__p.click('Back')`); await sleep(800); await js(`__p.tryClick('Back')`); await sleep(800);
      await page.until(`__p.has('How do you want the theme?')`, 'back to delivery', 8000).catch(async () => { await go('#new'); });
      await js(`__p.click('Download a theme zip')`); await sleep(300); await js(`__p.click('Next', null, true)`);
      await waitText('How it runs');
      await set('new-3-review', async () => { await go('#new'); await waitText('How it runs'); });
      await setView('desk'); await setTheme('light'); await go('#new'); await waitText('How it runs');
      await js(`__p.tick('I own this website')`); await sleep(400);
      await full('new-3-review-rights-ticked-1440-light.png', { page: 'new build', state: 'review, rights ticked (not started)' });
      await js(`__p.tick('I own this website')`).catch(() => {});
      await js(`__p.click('Cancel')`); await sleep(700);
      await view('new-discard-dialog-1440-light.png', { page: 'new build', state: 'throw away dialog' });
      await esc();
      await go('#builds'); await sleep(800);
      await full('builds-draft-card-1440-light.png', { page: 'builds', state: 'draft card' });
    });
  }

  // ───────────── Payments: Add credits → test pay page → back → auto-recharge → Manage billing ─────────────
  if (want('payments')) {
    console.log('== payments (fake Stripe)');
    await signIn(ACCOUNTS.fresh);
    await attempt('topup', async () => {
      await setView('desk'); await setTheme('light'); await go('#settings'); await waitText('Test mode');
      await js(`__p.click('$25', null, true)`);
      await js(`__p.tick('Make these credits usable now')`);
      await js(`__p.tick('Save this card for auto-recharge')`);
      await sleep(400);
      await full('settings-add-credits-ready-1440-light.png', { page: 'settings', state: 'Add credits filled, ready to pay' });
      await js(`__p.click('by card')`);
      await page.until(`location.href.includes('/dev/fake-checkout/')`, 'test pay page');
      await helpers();
      await full('pay-test-checkout-1440-light.png', { page: 'test pay page', state: 'local stand-in for Stripe Checkout' });
      await setView('phone'); await sleep(500);
      await full('pay-test-checkout-390-light.png', { page: 'test pay page' });
      await setView('desk');
      await js(`[...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Pay')).click(); true`);
      await page.until(`location.href.startsWith('${APP}') && document.body && /Credits added|Payment in progress/.test(document.body.innerText)`, 'back from pay', 30000);
      await helpers();
      await view('pay-return-credits-added-1440-light.png', { page: 'settings', state: 'back from payment: Credits added toast' });
      await full('settings-after-topup-1440-light.png', { page: 'settings', state: 'after a test top-up' });
    });
    await attempt('auto-recharge', async () => {
      await setView('desk'); await setTheme('light'); await go('#settings'); await waitText('Saved card');
      await js(`__p.tick('Turn on auto-recharge')`); await sleep(500);
      await full('settings-auto-recharge-consent-1440-light.png', { page: 'settings', state: 'auto-recharge consent' });
      await js(`__p.tick('I let Manasites charge my saved card')`); await sleep(300);
      await js(`__p.click('Save', document.querySelector('[aria-label="Auto-recharge"]') || document)`);
      await waitText('Auto-recharge is on', 10000);
      await sleep(600);
    });
    await set('settings-paid', async () => { await go('#settings'); await waitText('Budget per build'); });
    await attempt('manage-billing', async () => {
      await setView('desk'); await setTheme('light'); await go('#settings'); await waitText('Manage billing');
      await js(`__p.click('Manage billing')`);
      await page.until(`location.href.includes('/dev/fake-portal/')`, 'portal stand-in');
      await full('pay-billing-portal-standin-1440-light.png', { page: 'Manage billing', state: 'local stand-in for the Stripe portal' });
      await js(`document.querySelector('a').click(); true`);
      await page.until(`location.href.startsWith('${APP}')`, 'back from portal');
    });
    await attempt('back-to-build', async () => {
      await setView('desk'); await setTheme('light'); await go('#new'); await waitSel('button[aria-label="Credits"]');
      await js(`document.querySelector('button[aria-label="Credits"]').click(); true`); await sleep(600);
      const dialog = `document.querySelector('[role=dialog][aria-label="Credits"]')`;
      await js(`__p.tryClick('Add credits', ${dialog})`); await sleep(500);
      await js(`__p.tryClick('$10', ${dialog}, true)`);
      await js(`(() => { const box = [...${dialog}.querySelectorAll('label')].find((n) => n.textContent.includes('Make these credits usable now')).querySelector('input'); if (!box.checked) box.click(); return true; })()`);
      await sleep(300);
      await js(`__p.click('by card', ${dialog})`);
      await page.until(`location.href.includes('/dev/fake-checkout/')`, 'pay page from pill');
      await js(`[...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Pay')).click(); true`);
      await page.until(`location.href.startsWith('${APP}') && document.body && /Back to your build|Go back/.test(document.body.innerText)`, 'back-to-build banner', 30000);
      await helpers();
      await view('pay-return-back-to-your-build-1440-light.png', { page: 'settings', state: 'back from payment: Back to your build banner' });
      await setView('phone'); await sleep(600);
      await view('pay-return-back-to-your-build-390-light.png', { page: 'settings', state: 'back from payment: banner (phone)' });
    });
  }

  // ───────────── Customer with stores and a finished build ─────────────
  if (want('customer')) {
    console.log('== customer with a finished build');
    await signIn(ACCOUNTS.customer);
    await set('builds-finished', async () => { await go('#builds'); await waitSel('[aria-label^="Actions for"]'); });
    await attempt('builds-card-menu', async () => {
      await setView('desk'); await setTheme('light'); await go('#builds'); await waitSel('[aria-label^="Actions for"]');
      await js(`document.querySelector('[aria-label^="Actions for"]').click(); true`);
      await view('builds-card-menu-1440-light.png', { page: 'builds', state: 'card menu' });
      await js(`__p.click('Delete', document.querySelector('[role=menu]') || document)`); await sleep(700);
      await view('builds-delete-dialog-1440-light.png', { page: 'builds', state: 'delete dialog (cancelled)' });
      await js(`__p.click('Cancel')`); await sleep(400);
    });
    const panel = async (tab) => {
      await go(`#builds/${JOBS.wildSacred}`); await waitSel('[aria-label="Close panel"]'); await sleep(1200);
      if (tab) { await js(`__p.click(${JSON.stringify(tab)}, document.querySelector('.job-tabs') || document)`); await sleep(1500); }
    };
    await set('panel-done-overview', () => panel());
    await set('panel-done-livecode', () => panel('Live code'), { variants: [['light', 'desk'], ['dark', 'desk'], ['light', 'phone']] });
    await attempt('panel-menus', async () => {
      await setView('desk'); await setTheme('light'); await panel();
      await js(`(document.querySelector('[aria-label="More actions"]') || __p.clickable('…')).click(); true`); await sleep(500);
      await view('panel-more-menu-1440-light.png', { page: 'build panel', state: '… menu' });
      await esc();
      await panel();
      await js(`__p.click('Fix differences')`); await sleep(500);
      await view('panel-fix-menu-1440-light.png', { page: 'build panel', state: 'Fix differences menu (before a check)' });
    });
    await set('stores-saved', async () => { await go('#store'); await waitText('Your stores'); });
    await attempt('stores-test-result', async () => {
      await setView('desk'); await setTheme('light'); await go('#store'); await waitText('Your stores');
      await js(`(() => { const b = [...document.querySelectorAll('button')].filter((n) => n.textContent.trim() === 'Test'); b[0].scrollIntoView({ block: 'center' }); b[0].click(); return true; })()`);
      await sleep(1500);
      await full('stores-test-result-1440-light.png', { page: 'stores', state: 'saved store Test result (demo)' });
    });
    await set('settings-customer', async () => { await go('#settings'); await waitText('Budget per build'); }, { variants: [['light', 'desk'], ['light', 'phone']] });
  }

  // ───────────── Rebuild dialog on the finished build (cancelled, nothing starts) ─────────────
  if (want('rebuild')) {
    console.log('== rebuild dialog');
    await signIn(ACCOUNTS.customer);
    await attempt('rebuild-dialog', async () => {
      await setView('desk'); await setTheme('light');
      await go(`#builds/${JOBS.wildSacred}`, { settle: 1200 }); await waitSel('[aria-label="Close panel"]');
      await js(`(() => { const b = [...document.querySelectorAll('button')].find((n) => __p.vis(n) && n.textContent.trim() === 'Rebuild'); if (!b) throw new Error('no Rebuild button'); b.click(); return true; })()`); await sleep(800);
      await view('panel-rebuild-dialog-1440-light.png', { page: 'build panel', state: 'Rebuild dialog (cancelled)' });
      await js(`__p.tryClick('Cancel', null, true) || __p.tryClick('Cancel')`); await sleep(400);
    });
  }

  // ───────────── A build in progress (demo build on the scripted stand-in; never contacts Shopify) ─────────────
  if (want('building')) {
    console.log('== building (demo stand-in)');
    await signIn(ACCOUNTS.customer);
    await attempt('start-demo-build', async () => {
      await setView('desk'); await setTheme('light'); await go('#builds'); await clearDraft();
      await go('#new'); await waitSel('input[placeholder="Wild & Sacred"]');
      await js(`__p.fill('input[placeholder="Wild & Sacred"]', 'Fern & Fable')`);
      const zipFile = readFileSync(ZIP).toString('base64');
      await js(`(() => {
        const bytes = Uint8Array.from(atob('${zipFile}'), (c) => c.charCodeAt(0));
        const file = new File([bytes], 'hearth-and-wick.zip', { type: 'application/zip' });
        const input = document.querySelector('input[type=file]');
        const list = new DataTransfer(); list.items.add(file); input.files = list.files;
        input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      await page.until(`/Project received|could not be read|No package.json/i.test(document.body.innerText)`, 'zip upload', 60000);
      await js(`__p.fill('input[placeholder="https://my-website.vercel.app"]', 'http://127.0.0.1:5197/')`);
      await sleep(400); await js(`__p.click('Next', null, true)`);
      await sleep(1500);
      await full('new-1b-website-check-working-b-1440-light.png', { page: 'new build', state: 'Is this your website? (working, second account)' });
      await passWebsiteCheck(null, 45000);
      await waitText('How do you want the theme?');
      await js(`__p.click('Send it to my Shopify store')`); await sleep(300); await js(`__p.click('Next', null, true)`);
      await waitText('Which store');
      await waitSel('select'); await sleep(600); await js(`__p.selectByText('select', 'Fern & Fable')`); await sleep(400);
      await full('new-2b-store-picked-1440-light.png', { page: 'new build', state: 'store step, saved store picked' });
      await js(`__p.click('Next', null, true)`);
      await waitText('How it runs');
      await full('new-3-review-store-build-1440-light.png', { page: 'new build', state: 'review (store build)' });
      await js(`__p.tick('I own this website')`); await sleep(300);
      await js(`__p.click('Start building')`);
      await page.until(`location.hash.startsWith('#builds')`, 'back on Builds', 20000);
      await helpers();
      await sleep(1500);
      await full('builds-building-1440-light.png', { page: 'builds', state: 'a build running' });
      const id = await js(`fetch('/api/factory/jobs', { credentials: 'include' }).then((r) => r.json()).then((d) => (d.jobs || d).find((j) => j.name === 'Fern & Fable')?.id)`);
      if (!id) throw new Error('new demo build not found');
      JOBS.fern = id;
      console.log('demo build id', id);
      const states = [['light', 'desk', null], ['light', 'desk', 'Live code'], ['light', 'phone', null], ['dark', 'desk', null], ['dark', 'phone', null], ['dark', 'desk', 'Live code']];
      for (const [theme, kind, tab] of states) {
        const status = await js(`fetch('/api/factory/jobs/${id}', { credentials: 'include' }).then((r) => r.json()).then((d) => (d.job || d).status)`);
        if (!['queued', 'scaffolding', 'cloning', 'qa_running', 'fixing'].includes(status)) { console.log('  build finished at', status); break; }
        await setView(kind); await setTheme(theme);
        await go(`#builds/${id}`, { settle: 1200 }); await waitSel('[aria-label="Close panel"]');
        if (tab) { await js(`__p.click('Live code', document.querySelector('.job-tabs') || document)`); await sleep(1200); }
        await full(`panel-building${tab ? '-livecode' : ''}-${W[kind][0]}-${theme}.png`, { page: 'build panel', state: `building, status ${status}`, theme });
      }
    });
  }

  // ───────────── Theme-zip build waiting for a build slot ─────────────
  if (want('waiting')) {
    console.log('== waiting theme-zip build');
    await signIn(ACCOUNTS.waiting);
    await set('builds-waiting', async () => { await go('#builds'); await waitSel('[aria-label^="Actions for"]'); }, { variants: [['light', 'desk'], ['light', 'phone']] });
    await set('panel-waiting-themezip', async () => { await go(`#builds/${JOBS.zipWaiting}`); await waitSel('[aria-label="Close panel"]'); await sleep(1200); }, { variants: [['light', 'desk'], ['light', 'phone'], ['dark', 'desk']] });
  }

  // ───────────── The finished demo build and the finished-build list (after "building") ─────────────
  if (want('after')) {
    console.log('== after the demo build');
    await signIn(ACCOUNTS.customer);
    await set('builds-two', async () => { await go('#builds'); await waitSel('[aria-label^="Actions for"]'); }, { variants: [['light', 'desk'], ['dark', 'desk']] });
    const id = await js(`fetch('/api/factory/jobs', { credentials: 'include' }).then((r) => r.json()).then((d) => (d.jobs || d).find((j) => j.name === 'Fern & Fable')?.id)`);
    if (id) await set('panel-fern-after', async () => { await go(`#builds/${id}`); await waitSel('[aria-label="Close panel"]'); await sleep(1200); }, { variants: [['light', 'desk'], ['light', 'phone']] });
  }

  // ───────────── Admin console (capture only) ─────────────
  if (want('admin')) {
    console.log('== admin console');
    await signIn(ACCOUNTS.owner);
    const pages = ['#admin', '#admin/customers', '#admin/customers/acc_PEOGqFcyEPBCn63H', '#admin/customers/acc_PEOGqFcyEPBCn63H/credits', '#admin/customers/acc_PEOGqFcyEPBCn63H/builds', '#admin/builds', '#admin/purchases', '#admin/invites', '#admin/activity', '#admin/security', '#admin/build-stores', '#admin/settings', '#admin/ai-engine', '#admin/credit-requests', '#usage'];
    const scrubKeys = `(() => { for (const el of document.querySelectorAll('.mm-mono')) if (/[…]|sk-|rk_|sk_|key/i.test(el.textContent)) el.textContent = '•••• (hidden in capture)'; return true; })()`;
    for (const hash of pages) {
      const base = `admin-${hash.replace(/^#/, '').replace(/acc_[A-Za-z0-9_-]+/, 'customer').replace(/\//g, '-')}`;
      const variants = ['#admin', '#admin/customers', '#usage', '#admin/purchases', '#admin/customers/acc_PEOGqFcyEPBCn63H'].includes(hash) ? [['light', 'desk'], ['light', 'phone'], ['dark', 'desk']] : [['light', 'desk'], ['light', 'phone']];
      await set(base, async () => { await go(hash, { settle: 2600 }); }, { variants, prep: async () => { if (hash.includes('ai-engine')) await js(scrubKeys); } });
    }
  }

  // ───────────── Landing page pricing → Subscribe → test pay page → Payment received ─────────────
  if (want('landing')) {
    console.log('== landing pricing');
    const pricing = async (query) => {
      await page.goto(`${SITE}/${query}#pricing`, 2500); await helpers();
      await js(`document.getElementById('pricing')?.scrollIntoView({ block: 'start' }); true`); await sleep(1500);
    };
    await attempt('landing-public', async () => { await setView('desk'); await pricing(''); await view('landing-pricing-public-1440.png', { page: 'landing pricing', state: 'public (Card checkout soon)' }); });
    await attempt('landing-pilot', async () => {
      await setView('phone'); await pricing('?pilot=1'); await view('landing-pricing-pilot-390.png', { page: 'landing pricing', state: 'pilot (Subscribe shown)' });
      await setView('desk'); await pricing('?pilot=1'); await view('landing-pricing-pilot-1440.png', { page: 'landing pricing', state: 'pilot (Subscribe shown)' });
      const href = await js(`(() => { const a = [...document.querySelectorAll('a[data-checkout]')].find((n) => !n.hidden && n.href.includes('/v1/billing/checkout/')); return a ? a.href : null; })()`);
      if (!href) throw new Error('no Subscribe link');
      await page.goto(href, 2500); await helpers();
      await full('pay-subscribe-test-checkout-1440.png', { page: 'test pay page', state: 'Subscribe (desktop plan)' });
      const isPay = await js(`!!document.querySelector('button') && location.href.includes('/dev/fake-checkout/')`);
      if (isPay) {
        await js(`[...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Pay')).click(); true`);
        await sleep(4000); await helpers();
        await full('pay-thanks-1440.png', { page: 'thanks page', state: 'after Subscribe' });
        await setView('phone'); await sleep(800);
        await full('pay-thanks-390.png', { page: 'thanks page', state: 'after Subscribe' });
      }
    });
  }

  // ───────────── Build map fixtures (panel lab): states the demo cannot reach ─────────────
  if (want('lab')) {
    console.log('== panel lab fixtures');
    const shots = [['planning', 'light', 'desk'], ['building', 'light', 'desk'], ['checking', 'light', 'desk'], ['fixing', 'light', 'desk'], ['done', 'light', 'desk'], ['building', 'dark', 'desk'], ['checking', 'light', 'phone'], ['fixing', 'dark', 'phone']];
    for (const [state, theme, kind] of shots) {
      await attempt(`lab-${state}`, async () => {
        await setView(kind);
        await page.goto(`${APP}/panel-lab.html?view=map&state=${state}&theme=${theme}&chrome=0`, 2200); await helpers();
        await full(`fixture-buildmap-${state}-${W[kind][0]}-${theme}.png`, { page: 'build map (panel lab fixture)', state, theme });
      });
    }
  }
} finally {
  writeFileSync(indexFile, JSON.stringify(index, null, 1));
  if (misses.length) { console.log(`\nMISSES (${misses.length}):`); for (const m of misses) console.log(` - ${m}`); }
  await close();
}
