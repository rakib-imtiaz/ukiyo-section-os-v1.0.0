// A check that saw only the store's password page (owner 2026-12-10, Patrick's build "Omari`" on a
// locked store): the customer gets a plain reason and a "Store password" field, not "contact support".
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOSTED_CHECK_FAILED_THEME, HOSTED_CHECK_STORE_PASSWORD, hostedDetail, needsStorePassword } from '../server/factory/customer-text';

// The raw stop text qa-cloud.ts writes (problems from cloud/src/qa/segment.ts).
const PASSWORD_STOP = 'QA capture failed — no page could be captured (14 of 14 failed). / (shopify): the storefront password page is still showing — check the store password; /about (shopify): the storefront password page is still showing — check the store password';
// The wording of the server's own check (section-compare.mjs), as on Patrick's build on 2026-12-10.
const SERVER_PASSWORD_STOP = 'QA capture failed — the check could not read the draft theme on 26 of 26 pages (the storefront password page showed instead of the theme)';
const LOAD_STOP = 'QA capture failed — no page could be captured (14 of 14 failed). / (shopify): page did not load (net::ERR_TIMED_OUT)';

describe('check stopped on the store password page', () => {
  it('says so in plain words, with no support detour', () => {
    expect(hostedDetail(PASSWORD_STOP)).toBe(HOSTED_CHECK_STORE_PASSWORD);
    expect(hostedDetail(SERVER_PASSWORD_STOP)).toBe(HOSTED_CHECK_STORE_PASSWORD);
    expect(HOSTED_CHECK_STORE_PASSWORD).toMatch(/asks for a password/);
    expect(HOSTED_CHECK_STORE_PASSWORD).not.toMatch(/support/i);
  });

  it('keeps the general text for other capture failures', () => {
    expect(hostedDetail(LOAD_STOP)).toBe(HOSTED_CHECK_FAILED_THEME);
  });

  it('flags the build for the password field (status line or error)', () => {
    expect(needsStorePassword({ status_detail: PASSWORD_STOP, error: null, delivery: 'store' })).toBe(true);
    expect(needsStorePassword({ status_detail: SERVER_PASSWORD_STOP, error: null, delivery: 'store' })).toBe(true);
    expect(needsStorePassword({ status_detail: null, error: PASSWORD_STOP, delivery: null })).toBe(true);
    expect(needsStorePassword({ status_detail: LOAD_STOP, error: null, delivery: 'store' })).toBe(false);
    expect(needsStorePassword({ status_detail: null, error: null })).toBe(false);
  });

  it('never asks on a Manasites build store (download builds: the password is ours)', () => {
    expect(needsStorePassword({ status_detail: PASSWORD_STOP, error: null, delivery: 'download' })).toBe(false);
  });

  it('the build page shows the field and saves, then runs the check', () => {
    const page = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'JobDetail.tsx'), 'utf8');
    expect(page).toContain('current.needs_store_password');
    expect(page).toContain("onSave={(password) => savePassword(current, password, 'check')}");
    expect(page).toMatch(/const savePassword = [\s\S]*?await api\.storefrontPassword\(current\.id, password\);[\s\S]*?api\.check\(current\.id\)/);
    const api = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'api.ts'), 'utf8');
    expect(api).toContain('`/jobs/${id}/storefront-password`');
    const routes = readFileSync(path.join(__dirname, '..', 'server', 'factory', 'routes.ts'), 'utf8');
    expect(routes).toMatch(/needs_store_password, store_password_resume, store_password_rebuild, \.\.\.\(cost/);
    expect(routes).toContain('storefront-password|sync|export'); // the route exists in the web app
  });
});

// 2026-12-13 (owner: "why the fuck it blocks"): Axiom on a locked test store stopped at a build step
// with the AI's raw BLOCKED.md, and the build page showed no password field.
describe('a build step stopped on the store password page', () => {
  const AXIOM_BLOCK = '# BLOCKED — verify-services (Services page, /services)\n\n## Blocker\n\nThe storefront `https://v7qtng-ms.myshopify.com` is password-protected, and no password is on disk.\n\n- `TARGET_SITE_INFO.txt` has an empty `store pass:` line.';
  const OTHER_BLOCK = '# BLOCKED — page-home\n\n## Blocker\n\nThe React site did not answer.';

  it('asks for the password with Save and resume, in plain words', async () => {
    const { STORE_PASSWORD_RESUME_TEXT, storePasswordResume, STORE_LOCKED_DETAIL } = await import('../server/factory/customer-text');
    expect(needsStorePassword({ status_detail: AXIOM_BLOCK, delivery: 'store' })).toBe(true);
    expect(storePasswordResume({ status_detail: AXIOM_BLOCK, delivery: 'store' })).toBe(true);
    expect(storePasswordResume({ status_detail: STORE_LOCKED_DETAIL, delivery: 'store' })).toBe(true);
    expect(needsStorePassword({ status_detail: OTHER_BLOCK, delivery: 'store' })).toBe(false);
    expect(needsStorePassword({ status_detail: AXIOM_BLOCK, delivery: 'download' })).toBe(false);
    expect(hostedDetail(AXIOM_BLOCK)).toBe(STORE_PASSWORD_RESUME_TEXT);
    // The check's own stop still runs the check again (not a resume).
    expect(storePasswordResume({ status_detail: SERVER_PASSWORD_STOP, delivery: 'store' })).toBe(false);
  });

  it('the build page and the desktop text use the same words', async () => {
    const { STORE_PASSWORD_RESUME_TEXT } = await import('../server/factory/customer-text');
    const client = await import('../src/factory/StorePasswordFix');
    expect(client.STORE_PASSWORD_RESUME_TEXT).toBe(STORE_PASSWORD_RESUME_TEXT);
    const detail = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'JobDetail.tsx'), 'utf8');
    expect(detail).toContain('actionLabel="Save and resume"');
    expect(detail).toContain("onSave={(password) => savePassword(current, password, 'resume')}");
    expect(detail).toMatch(/const savePassword = [\s\S]*?await api\.storefrontPassword\(current\.id, password\);[\s\S]*?api\.retry\(current\.id\)/);
  });

  it('Start, Resume, Fix and Check ask for the password first on a locked store; a new build too', () => {
    const routes = readFileSync(path.join(__dirname, '..', 'server', 'factory', 'routes.ts'), 'utf8');
    expect(routes.match(/if \(await storePasswordMissing\(job, response\)\) return;/g)?.length).toBe(4);
    expect(routes).toContain("asks visitors for a password, so the build could not open its pages. Enter the store password in the Store step");
  });
});

describe('the store lock check', () => {
  it('a home page that sends visitors to /password is locked; an open one is not; no answer is unknown', async () => {
    const { vi } = await import('vitest');
    const sync = await import('../server/factory/theme-sync');
    const vitest = process.env.VITEST;
    delete process.env.VITEST;
    try {
      const answer = (status: number, location?: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status, headers: location ? { location } : {} })));
      answer(302, 'https://shop.example/password'); expect(await sync.storefrontLocked('shop.example')).toBe(true);
      answer(302, '/password'); expect(await sync.storefrontLocked('shop.example')).toBe(true);
      answer(301, 'https://www.shop.example/'); expect(await sync.storefrontLocked('shop.example')).toBeNull();
      answer(302, '/passwords-guide'); expect(await sync.storefrontLocked('shop.example')).toBeNull();
      answer(200); expect(await sync.storefrontLocked('shop.example')).toBe(false);
      answer(503); expect(await sync.storefrontLocked('shop.example')).toBeNull();
      vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); })); expect(await sync.storefrontLocked('shop.example')).toBeNull();
    } finally { process.env.VITEST = vitest; vi.unstubAllGlobals(); }
  });
});
