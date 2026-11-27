import { describe, expect, it } from 'vitest';
import { HOSTS, SELECTORS, URLS, isDriverUrl, rx, toRegExp } from '../lib/selectors.js';

const isRx = (v) => v && typeof v === 'object' && typeof v.re === 'string' && typeof v.flags === 'string';

describe('selector map', () => {
  it('is JSON-safe (it is passed to the content script through chrome.scripting args)', () => {
    expect(JSON.parse(JSON.stringify(SELECTORS))).toEqual(SELECTORS);
    for (const [name, value] of Object.entries(SELECTORS)) {
      expect(typeof value === 'string' || typeof value === 'number' || isRx(value), name).toBe(true);
    }
  });

  it('every pattern compiles', () => {
    for (const [name, value] of Object.entries(SELECTORS)) if (isRx(value)) expect(() => toRegExp(value), name).not.toThrow();
    expect(toRegExp(rx('a', 'i')).test('A')).toBe(true);
    const re = /x/;
    expect(toRegExp(re)).toBe(re);
  });

  it('CSS selectors look like selectors (no stray regex syntax)', () => {
    const css = Object.entries(SELECTORS).filter(([, v]) => typeof v === 'string');
    expect(css.length).toBeGreaterThan(8);
    for (const [name, value] of css) {
      expect(value.trim(), name).toBe(value);
      expect(value, name).not.toMatch(/^\/|\\d/);
      expect(value.split('[').length, name).toBe(value.split(']').length);
    }
  });

  it('URL facts from the calibrated dashboard', () => {
    const org = toRegExp(SELECTORS.dashboardOrgUrl);
    expect(org.exec('https://dev.shopify.com/dashboard/213631064/apps')?.[1]).toBe('213631064');
    expect(org.exec('https://dev.shopify.com/dashboard/213631064')?.[1]).toBe('213631064');
    expect(org.test('https://dev.shopify.com/dashboard')).toBe(false);
    expect(org.test('https://dev.shopify.com/dashboard/onboarding')).toBe(false);
    expect(org.test('https://evil.com/?https://dev.shopify.com/dashboard/1/')).toBe(false);

    const app = toRegExp(SELECTORS.appUrl);
    expect(app.exec('https://dev.shopify.com/dashboard/1/apps/987/versions/new')?.[1]).toBe('987');
    expect(app.test('https://dev.shopify.com/dashboard/1/apps/new')).toBe(false);

    const login = toRegExp(SELECTORS.loginUrl);
    expect(login.test('https://accounts.shopify.com/lookup?rid=1')).toBe(true);
    expect(login.test('https://dev.shopify.com/dashboard/1/apps')).toBe(false);

    const store = toRegExp(SELECTORS.storeAdminUrl);
    expect(store.exec('https://admin.shopify.com/store/acme-dev/settings/apps/development')?.[1]).toBe('acme-dev');
    expect(toRegExp(SELECTORS.crossOrgText).test('Apps can only be installed on stores that are part of the same organization.')).toBe(true);
    expect(toRegExp(SELECTORS.installButtonText).test('Install')).toBe(true);
    expect(toRegExp(SELECTORS.installButtonText).test('Install app')).toBe(true);
    expect(toRegExp(SELECTORS.installButtonText).test('Uninstall')).toBe(false);
    expect(toRegExp(SELECTORS.releaseButtonText).test(' Release ')).toBe(true);
    expect(toRegExp(SELECTORS.releaseButtonText).test('Release notes')).toBe(false);
  });

  it('builds the org-scoped URLs', () => {
    expect(URLS.apps('42')).toBe('https://dev.shopify.com/dashboard/42/apps');
    expect(URLS.appsNew('42')).toBe('https://dev.shopify.com/dashboard/42/apps/new');
    expect(URLS.versionsNew('42', '7')).toBe('https://dev.shopify.com/dashboard/42/apps/7/versions/new');
    expect(URLS.settings('42', '7')).toBe('https://dev.shopify.com/dashboard/42/apps/7/settings');
    expect(URLS.storeDevApps('acme')).toBe('https://admin.shopify.com/store/acme/settings/apps/development');
    const picker = new URL(URLS.installPicker('42', 'ab'.repeat(16)));
    expect(picker.hostname).toBe(HOSTS.admin);
    expect(picker.searchParams.get('organization_id')).toBe('42');
    expect(picker.searchParams.get('no_redirect')).toBe('true');
    expect(picker.searchParams.get('redirect')).toBe(`/oauth/redirect_from_developer_dashboard?client_id=${'ab'.repeat(16)}`);
  });

  it('isDriverUrl allows only https on the two Shopify hosts', () => {
    expect(isDriverUrl('https://dev.shopify.com/dashboard')).toBe(true);
    expect(isDriverUrl('https://admin.shopify.com/store/x')).toBe(true);
    for (const bad of ['http://dev.shopify.com/', 'https://dev.shopify.com.evil.com/', 'https://accounts.shopify.com/', 'https://evil.com/dev.shopify.com', 'javascript:alert(1)', '', null, 42]) {
      expect(isDriverUrl(bad), String(bad)).toBe(false);
    }
  });
});
