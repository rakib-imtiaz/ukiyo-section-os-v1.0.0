// The match check on a password-protected store (2026-11-29: after the password, Shopify lands on
// the HOME page, and a whole check round compared every page with it). A local store fixture does
// the same; the check must capture the page it asked for, with the preview bar hidden.
//
// Needs a browser: Playwright's Chromium, else the installed Chrome. Without one the tests skip.
// The full run of both check scripts (about a minute) is opt-in: QA_E2E=1. Generous timeouts: the
// browser is slow while the whole suite runs in parallel.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
import { startStoreFixture, STORE_PASSWORD, type StoreFixture } from './fixtures/qa/store-fixture';
// @ts-expect-error — plain-JS workspace template
import { gotoRoute, handlePassword, openShopify } from '../templates/factory/qa/qa-shared.mjs';
// @ts-expect-error — plain-JS capture library
import { gotoRoute as captureGotoRoute, gotoShopify } from '../templates/factory/qa-capture/capture-lib.mjs';

const repo = path.resolve(import.meta.dirname, '..');
let browser: Browser | null = null;
let channel = '';
let store: StoreFixture;

beforeAll(async () => {
  store = await startStoreFixture();
  const { chromium } = await import('playwright');
  for (const option of ['', 'chrome']) {
    try { browser = await chromium.launch({ headless: true, ...(option ? { channel: option } : {}) }); channel = option; break; } catch { /* try the next one */ }
  }
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await store?.close();
}, 60_000);

async function freshPage() {
  const context = await browser!.newContext({ viewport: { width: 1280, height: 800 } });
  return { context, page: await context.newPage() };
}

const previewBarShown = (page: import('playwright').Page) => page.evaluate(() => {
  const bar = document.getElementById('preview-bar-iframe');
  return Boolean(bar && getComputedStyle(bar).display !== 'none');
});

describe('match check on a password-protected store', () => {
  it('opens the asked page after the password (not the home page) and hides the preview bar', async (context) => {
    if (!browser) return context.skip();
    const { context: browserContext, page } = await freshPage();
    try {
      const response = await openShopify(page, `${store.shopifyBase}/pages/about?preview_theme_id=1`, STORE_PASSWORD);
      expect(response?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe('/pages/about');
      expect(await page.locator('h1').first().textContent()).toContain('A camping stove');
      expect(await previewBarShown(page)).toBe(false);
      // The fixture really sends the password form to the home page first.
      expect(store.shopifyRequests).toContain('/password');
    } finally { await browserContext.close(); }
  }, 60_000);

  it('gotoRoute (check scripts and capture) does the same', async (context) => {
    if (!browser) return context.skip();
    for (const go of [gotoRoute, captureGotoRoute]) {
      const { context: browserContext, page } = await freshPage();
      try {
        const result = await go(page, store.shopifyBase, '/products/fig-leaf', { password: STORE_PASSWORD });
        expect(result.ok).toBe(true);
        expect(new URL(page.url()).pathname).toBe('/products/fig-leaf');
        expect(await page.locator('h1').first().textContent()).toBe('Fig Leaf');
        expect(await previewBarShown(page)).toBe(false);
      } finally { await browserContext.close(); }
    }
  }, 60_000);

  it('the capture path (Cloud scoring) lands on the asked page too', async (context) => {
    if (!browser) return context.skip();
    const { context: browserContext, page } = await freshPage();
    try {
      const result = await gotoShopify(page, `${store.shopifyBase}/products/amber-hour?preview_theme_id=1`, STORE_PASSWORD);
      expect(result.status).toBe(200);
      expect(new URL(page.url()).pathname).toBe('/products/amber-hour');
    } finally { await browserContext.close(); }
  }, 60_000);

  it('does not wait for a password field on an open page', async (context) => {
    if (!browser) return context.skip();
    const { context: browserContext, page } = await freshPage();
    try {
      await openShopify(page, `${store.shopifyBase}/`, STORE_PASSWORD); // unlocks this context
      await page.goto(`${store.shopifyBase}/pages/about`);
      const started = Date.now();
      expect(await handlePassword(page, STORE_PASSWORD)).toBe(false);
      expect(Date.now() - started).toBeLessThan(2000); // the old check waited 3 s for the field
    } finally { await browserContext.close(); }
  }, 60_000);
});

function runScript(script: string, cwd: string, env: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, '1'], { cwd, env: { ...process.env, ...env }, windowsHide: true });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk: Buffer) => { output += chunk.toString('utf8'); });
    const timer = setTimeout(() => { child.kill(); reject(new Error(`${script} timed out\n${output}`)); }, 240_000);
    child.on('exit', (code) => { clearTimeout(timer); code === 0 ? resolve(output) : reject(new Error(`${script} exited ${code}\n${output}`)); });
  });
}

describe.skipIf(process.env.QA_E2E !== '1')('check scripts on the store fixture (QA_E2E=1)', () => {
  it('finds only the real difference, quickly, and writes its progress', async (context) => {
    if (!browser) return context.skip();
    const workspace = mkdtempSync(path.join(tmpdir(), 'tb-qa-store-'));
    try {
      mkdirSync(path.join(workspace, 'qa', 'state'), { recursive: true });
      writeFileSync(path.join(workspace, 'qa', 'state', 'handles.json'), JSON.stringify(store.handles));
      const env = { REACT_BASE: store.reactBase, SHOPIFY_BASE: store.shopifyBase, ITER: '1', STORE_PASSWORD, FACTORY_PW_ROOT: path.join(repo, 'node_modules'), QA_BROWSER_CHANNEL: channel };
      const qa = path.join(repo, 'templates', 'factory', 'qa');
      await runScript(path.join(qa, 'section-compare.mjs'), workspace, env);
      const progress = JSON.parse(readFileSync(path.join(workspace, 'qa', 'state', 'check-progress.json'), 'utf8'));
      expect(progress).toMatchObject({ stage: 'sections', done: 5, total: 5 });
      const started = Date.now();
      await runScript(path.join(qa, 'interaction-verify.mjs'), workspace, env);
      const clickSeconds = (Date.now() - started) / 1000;
      const reports = path.join(workspace, 'qa', 'reports', 'factory');
      const sections = JSON.parse(readFileSync(path.join(reports, 'sections-1.json'), 'utf8'));
      const clicks = JSON.parse(readFileSync(path.join(reports, 'interactions-1.json'), 'utf8'));
      // Only the about page's missing "Visit the workshop" band: no home-page bands, no price,
      // related-product or split-band noise.
      expect(sections.issues.map((issue: { kind: string; page: string }) => `${issue.kind} ${issue.page}`)).toEqual(['missing_section /about']);
      expect(sections.templates).toEqual(['product (3 pages)']);
      // Faster check (2026-12-08): 2 of the 3 product pages are compared in full; the third gets the
      // quick "does it load" test, which must pass the storefront password with the saved cookie.
      const quick = sections.pages.filter((page: { status: string }) => page.status === 'quick_checked');
      expect(quick.map((page: { route: string }) => page.route)).toHaveLength(1);
      expect(quick[0].reason).toMatch(/HTTP 200/);
      expect(clicks.interaction).toBe(1);
      expect(clicks.pages.filter((page: { mode?: string; status?: string }) => page.mode === 'light' && page.status !== 'quick_checked')).toHaveLength(1);
      expect(clicks.pages.find((page: { route: string }) => page.route === quick[0].route)?.status).toBe('quick_checked');
      expect(clickSeconds / 5).toBeLessThan(30);
    } finally { rmSync(workspace, { recursive: true, force: true }); }
  }, 300_000);
});
