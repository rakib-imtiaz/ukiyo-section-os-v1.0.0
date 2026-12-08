import { describe, expect, it } from 'vitest';
import { ALLOWED_ORIGINS, ERROR_CODES, PORT_NAME, PORT_NAMES, isAllowedSender, isOurPortName, normalizeAppName, normalizeShop, validateRequest, successResult, errorResult } from '../lib/protocol.js';

const page = (origin, extra = {}) => ({ origin, url: `${origin}/store`, frameId: 0, tab: { id: 3 }, ...extra });

describe('port names', () => {
  // "manasites-connect" since 2026-12-06; web app pages from before still open "vibeport-connect".
  it('answers the new name and the old one, nothing else', () => {
    expect(PORT_NAME).toBe('manasites-connect');
    expect(PORT_NAMES).toEqual(['manasites-connect', 'vibeport-connect']);
    expect(isOurPortName('manasites-connect')).toBe(true);
    expect(isOurPortName('vibeport-connect')).toBe(true);
    for (const other of ['themebot-connect', 'Manasites-Connect', '', undefined, null, 42]) expect(isOurPortName(other)).toBe(false);
    expect(Object.isFrozen(PORT_NAMES)).toBe(true);
  });
});

describe('isAllowedSender', () => {
  it('accepts exactly the two allowed origins', () => {
    expect(ALLOWED_ORIGINS).toEqual(['https://app.manasites.com', 'https://app.getvibeport.com', 'http://127.0.0.1:5187']);
    expect(isAllowedSender(page('https://app.manasites.com'))).toBe(true);
    expect(isAllowedSender(page('https://app.getvibeport.com'))).toBe(true);
    expect(isAllowedSender(page('http://127.0.0.1:5187'))).toBe(true);
  });

  it.each([
    'https://getvibeport.com',
    'https://www.getvibeport.com',
    'http://app.getvibeport.com',            // not https
    'https://app.getvibeport.com.evil.com',
    'https://evil.com',
    'http://127.0.0.1:5188',                 // other port
    'http://localhost:5187',                 // other host name
    'https://127.0.0.1:5187',
    'chrome-extension://abcdefghijklmnopabcdefghijklmnop',
    'null',
  ])('refuses %s', (origin) => {
    expect(isAllowedSender(page(origin))).toBe(false);
  });

  it('checks sender.url when origin is missing (older Chrome) and vice versa', () => {
    expect(isAllowedSender({ url: 'https://app.getvibeport.com/x', frameId: 0 })).toBe(true);
    expect(isAllowedSender({ url: 'https://evil.com/?https://app.getvibeport.com', frameId: 0 })).toBe(false);
    expect(isAllowedSender({ origin: 'https://app.getvibeport.com', frameId: 0 })).toBe(true);
  });

  it('refuses a mismatch between origin and url', () => {
    expect(isAllowedSender({ origin: 'https://app.getvibeport.com', url: 'https://evil.com/', frameId: 0 })).toBe(false);
    expect(isAllowedSender({ origin: 'https://evil.com', url: 'https://app.getvibeport.com/', frameId: 0 })).toBe(false);
  });

  it('refuses frames inside the page and senders with no origin at all', () => {
    expect(isAllowedSender(page('https://app.getvibeport.com', { frameId: 2 }))).toBe(false);
    expect(isAllowedSender({ id: 'someotherextension' })).toBe(false);
    expect(isAllowedSender(null)).toBe(false);
    expect(isAllowedSender(undefined)).toBe(false);
    expect(isAllowedSender({ url: 'not a url' })).toBe(false);
  });
});

describe('normalizeShop', () => {
  it.each([
    ['acme', 'acme.myshopify.com'],
    ['ACME.myshopify.com', 'acme.myshopify.com'],
    ['https://acme-2.myshopify.com/admin/apps', 'acme-2.myshopify.com'],
    ['admin.shopify.com/store/acme', 'acme.myshopify.com'],
    ['https://admin.shopify.com/store/acme/settings', 'acme.myshopify.com'],
    ['  acme.myshopify.com  ', 'acme.myshopify.com'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeShop(input)).toBe(expected);
  });

  it.each(['', 'shop.com', 'acme.myshopify.com.evil.com', '-acme', 'ac me', 'javascript:alert(1)', 42, null, {}])('rejects %s', (input) => {
    expect(normalizeShop(input)).toBeNull();
  });
});

describe('normalizeAppName', () => {
  it('defaults to Manasites and accepts sane names up to 30 characters', () => {
    expect(normalizeAppName(undefined)).toBe('Manasites');
    expect(normalizeAppName('')).toBe('Manasites');
    expect(normalizeAppName('  My  shop_bot ')).toBe('My shop_bot');
    expect(normalizeAppName('a'.repeat(30))).toBe('a'.repeat(30));
  });
  it('rejects long, odd or non-string names', () => {
    expect(normalizeAppName('a'.repeat(31))).toBeNull();
    expect(normalizeAppName('<script>')).toBeNull();
    expect(normalizeAppName(12)).toBeNull();
  });
});

describe('validateRequest', () => {
  it('accepts ping, cancel and a well-formed connect', () => {
    expect(validateRequest({ type: 'ping' })).toEqual({ ok: true, value: { type: 'ping' } });
    expect(validateRequest({ type: 'cancel' })).toEqual({ ok: true, value: { type: 'cancel' } });
    expect(validateRequest({ type: 'connect', shop: 'Acme' })).toEqual({ ok: true, value: { type: 'connect', shop: 'acme.myshopify.com', appName: 'Manasites' } });
    expect(validateRequest({ type: 'connect', shop: 'acme.myshopify.com', appName: 'Acme bot' }).value.appName).toBe('Acme bot');
  });

  it('ignores extra fields such as scopes (the extension decides those)', () => {
    const checked = validateRequest({ type: 'connect', shop: 'acme', scopes: 'write_orders', redirect: 'https://evil.com' });
    expect(checked.value).toEqual({ type: 'connect', shop: 'acme.myshopify.com', appName: 'Manasites' });
  });

  it.each([
    [null], [undefined], ['ping'], [[{ type: 'ping' }]], [{}], [{ type: 'steal' }],
    [{ type: 'connect' }], [{ type: 'connect', shop: 'evil.com' }], [{ type: 'connect', shop: 'acme', appName: 'x'.repeat(40) }],
  ])('rejects %j with BAD_REQUEST', (message) => {
    const checked = validateRequest(message);
    expect(checked.ok).toBe(false);
    expect(checked.error).toMatchObject({ ok: false, code: ERROR_CODES.BAD_REQUEST });
  });
});

describe('results', () => {
  it('builds the one success shape and error shapes', () => {
    expect(successResult({ clientId: 'a', clientSecret: 'b', shop: 'c', extra: 1 })).toEqual({ ok: true, clientId: 'a', clientSecret: 'b', shop: 'c' });
    expect(errorResult(ERROR_CODES.NO_PLAN, 'no plan', { step: 'install' })).toEqual({ ok: false, code: 'NO_PLAN', message: 'no plan', step: 'install' });
  });

  it('has the required error codes', () => {
    for (const code of ['NOT_SIGNED_IN', 'STORE_NOT_IN_ORG', 'NO_PLAN', 'SELECTOR_CHANGED', 'CANCELLED', 'TIMEOUT']) expect(ERROR_CODES[code]).toBe(code);
  });
});
