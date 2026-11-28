import { describe, expect, it } from 'vitest';
import { runConnectFlow } from '../lib/flow.js';
import { createProgress, STEP_IDS } from '../lib/progress.js';
import { FlowError, ERROR_CODES } from '../lib/protocol.js';
import { REQUIRED_SCOPES } from '../lib/scopes.js';
import { isDriverUrl } from '../lib/selectors.js';
import { createFakeShopify } from './helpers/fake-shopify.mjs';

const SHOP = 'acme-dev.myshopify.com';

async function run(fake, { shop = SHOP, appName = 'Manasites', signal, timing, onEvent } = {}) {
  const events = [];
  const progress = createProgress((event) => { events.push(event); onEvent?.(event); });
  let error = null;
  let result = null;
  try {
    result = await runConnectFlow({ shop, appName, scopes: REQUIRED_SCOPES }, { browser: fake.browser, progress, signal, now: fake.now, sleep: fake.sleep, timing });
  } catch (caught) { error = caught; }
  return { result, error, events };
}

const stepsOf = (events) => [...new Set(events.map((e) => e.step))];

describe('connect flow — happy paths', () => {
  it('creates the app in the org that owns the store, releases scopes, installs, returns keys', async () => {
    const fake = createFakeShopify({ lastOrg: '1111' }); // dashboard opens on ANOTHER org first
    const { result, error, events } = await run(fake);
    expect(error).toBeNull();
    const app = fake.state.apps[0];
    expect(app.org).toBe('4242');                       // never the last-used org 1111
    expect(result).toEqual({ clientId: app.clientId, clientSecret: app.secret, shop: SHOP });
    expect(app.released.at(-1)).toBe(REQUIRED_SCOPES);
    expect(fake.state.installs).toEqual([{ handle: 'acme-dev', appId: app.id, scopes: REQUIRED_SCOPES }]);
    expect(stepsOf(events)).toEqual(STEP_IDS);
    expect(events.at(-1)).toMatchObject({ step: 'done', status: 'done' });
  });

  it('progress only moves forward and never carries a key', async () => {
    const fake = createFakeShopify();
    const { result, events } = await run(fake);
    const indexes = events.map((e) => e.index);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
    const text = JSON.stringify(events);
    expect(text).not.toContain(result.clientSecret);
    expect(text).not.toContain(result.clientId);
  });

  it('reuses an existing app with the same name instead of creating a duplicate', async () => {
    const fake = createFakeShopify({ apps: [{ id: '555', org: '4242', name: 'Manasites', clientId: 'b'.repeat(32), secret: 'shpss_existing' }] });
    const { result, error, events } = await run(fake);
    expect(error).toBeNull();
    expect(fake.state.createCalls).toBe(0);
    expect(fake.state.apps).toHaveLength(1);
    expect(result.clientSecret).toBe('shpss_existing');
    expect(events.some((e) => /Reusing your existing app/.test(e.message))).toBe(true);
  });

  it('does not reuse an app from another organization', async () => {
    const fake = createFakeShopify({ apps: [{ id: '555', org: '1111', name: 'Manasites', clientId: 'b'.repeat(32), secret: 'shpss_other' }] });
    const { result } = await run(fake);
    expect(fake.state.createCalls).toBe(1);
    expect(result.clientSecret).not.toBe('shpss_other');
  });

  it('handles the Sept 2026 "Release version" dialog after Create app', async () => {
    const fake = createFakeShopify({ quirks: { firstReleaseDialog: true } });
    const { result, error } = await run(fake);
    expect(error).toBeNull();
    expect(result.clientId).toMatch(/^[0-9a-f]{32}$/);
    expect(fake.state.createCalls).toBe(1);
  });

  it('skips an already-installed app on the install screen', async () => {
    const fake = createFakeShopify();
    await run(fake);
    const again = await run(fake);
    expect(again.error).toBeNull();
    expect(fake.state.installs).toHaveLength(1);
    expect(fake.state.createCalls).toBe(1);
  });

  it('only ever opens dev.shopify.com and admin.shopify.com pages', async () => {
    const fake = createFakeShopify();
    await run(fake);
    expect(fake.state.navigations.length).toBeGreaterThan(5);
    expect(fake.state.navigations.every(isDriverUrl)).toBe(true);
  });
});

describe('connect flow — sign-in', () => {
  it('waits for the user to sign in, then carries on', async () => {
    const fake = createFakeShopify({ signedIn: false, signInAt: 90_000 });
    const { result, error, events } = await run(fake);
    expect(error).toBeNull();
    expect(result.shop).toBe(SHOP);
    const waiting = events.find((e) => e.status === 'waiting');
    expect(waiting).toMatchObject({ step: 'open_dashboard' });
    expect(waiting.message).toMatch(/sign in/i);
    expect(fake.tab.focused).toBeGreaterThan(0);
  });

  it('gives up with NOT_SIGNED_IN when nobody signs in', async () => {
    const fake = createFakeShopify({ signedIn: false });
    const { error } = await run(fake);
    expect(error).toBeInstanceOf(FlowError);
    expect(error.code).toBe(ERROR_CODES.NOT_SIGNED_IN);
    expect(fake.state.createCalls).toBe(0);
  });
});

describe('connect flow — store problems', () => {
  it('STORE_NOT_IN_ORG when the signed-in account cannot open the store', async () => {
    const fake = createFakeShopify({ stores: [{ handle: 'acme-dev', org: '4242', plan: true, access: false }] });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.STORE_NOT_IN_ORG);
    expect(fake.state.createCalls).toBe(0);
  });

  it('STORE_NOT_IN_ORG when the store is missing from the org install list', async () => {
    const fake = createFakeShopify();
    // The org's install picker lists one store, and it isn't ours.
    const original = fake.browser.run;
    fake.browser.run = async (id, op, args) => (op === 'installPicker' ? { crossOrg: false, href: null, storeCount: 1 } : original(id, op, args));
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.STORE_NOT_IN_ORG);
    expect(error.step).toBe('install');
  });

  it('STORE_NOT_IN_ORG on the cross-organization banner', async () => {
    const fake = createFakeShopify({ quirks: { crossOrgPicker: true } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.STORE_NOT_IN_ORG);
  });

  it('NO_PLAN when Install is disabled', async () => {
    const fake = createFakeShopify({ stores: [{ handle: 'acme-dev', org: '4242', plan: false, access: true }] });
    const { error, events } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.NO_PLAN);
    expect(error.step).toBe('install');
    expect(fake.tab.closed).toBe(false);
    expect(events.at(-1).step).toBe('install');
  });

  it('stops before creating anything when the owning org cannot be read', async () => {
    const fake = createFakeShopify({ quirks: { noOrgLink: true } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.SELECTOR_CHANGED);
    expect(fake.state.createCalls).toBe(0);
  });
});

describe('connect flow — Shopify UI changed', () => {
  it.each([
    ['noNameField', 'create_app'],
    ['noTextarea', 'set_permissions'],
    ['noReleaseButton', 'release'],
    ['noClientId', 'install'],
    ['noReveal', 'read_keys'],
  ])('%s → SELECTOR_CHANGED at %s', async (quirk, step) => {
    const fake = createFakeShopify({ quirks: { [quirk]: true } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.SELECTOR_CHANGED);
    expect(error.step).toBe(step);
  });

  it('a disabled Release on a reused app means nothing new to release', async () => {
    const fake = createFakeShopify({ apps: [{ id: '555', org: '4242', name: 'Manasites', clientId: 'c'.repeat(32), secret: 'shpss_x' }], quirks: { releaseDisabled: true } });
    const { error, result } = await run(fake);
    expect(error).toBeNull();
    expect(result.clientSecret).toBe('shpss_x');
  });

  it('a disabled Release on a NEW app is an error', async () => {
    const fake = createFakeShopify({ quirks: { releaseDisabled: true } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.SELECTOR_CHANGED);
  });

  it('reports what Shopify said when Create app fails', async () => {
    const fake = createFakeShopify({ quirks: { createFails: 'App name is already taken' } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.SHOPIFY_ERROR);
    expect(error.message).toContain('already taken');
  });
});

describe('connect flow — cancel and time limits', () => {
  it('CANCELLED when the page aborts mid-run', async () => {
    const fake = createFakeShopify();
    const controller = new AbortController();
    const { error } = await run(fake, {
      signal: controller.signal,
      onEvent: (e) => { if (e.step === 'set_permissions') controller.abort(new FlowError(ERROR_CODES.CANCELLED, 'stop')); },
    });
    expect(error.code).toBe(ERROR_CODES.CANCELLED);
    expect(fake.state.installs).toHaveLength(0);
  });

  it('CANCELLED when the user closes the Shopify tab', async () => {
    const fake = createFakeShopify({ onOp: (op, ctx) => { if (op === 'release') ctx.tab.closed = true; } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.CANCELLED);
  });

  it('TIMEOUT when the dashboard never opens', async () => {
    const fake = createFakeShopify({ quirks: { dashboardStuck: true } });
    const { error } = await run(fake);
    expect(error.code).toBe(ERROR_CODES.TIMEOUT);
  });

  it('TIMEOUT when the whole run exceeds its limit', async () => {
    const fake = createFakeShopify({ signedIn: false });
    const { error } = await run(fake, { timing: { overallMs: 60_000 } });
    expect(error.code).toBe(ERROR_CODES.TIMEOUT);
  });
});
