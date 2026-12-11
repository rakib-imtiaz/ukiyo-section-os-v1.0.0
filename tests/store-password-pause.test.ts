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
    expect(page).toContain('await api.storefrontPassword(current.id, password); await api.check(current.id);');
    const api = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'api.ts'), 'utf8');
    expect(api).toContain('`/jobs/${id}/storefront-password`');
    const routes = readFileSync(path.join(__dirname, '..', 'server', 'factory', 'routes.ts'), 'utf8');
    expect(routes).toMatch(/needs_store_password, \.\.\.\(cost/);
    expect(routes).toContain('storefront-password|sync|export'); // the route exists in the web app
  });
});
