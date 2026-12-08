// The web app's payment-pilot pieces (top-ups phase 2 and 3, docs/launch-setup/11-stripe-test-pilot.md):
// the test-mode limit left, the way back to a build after Stripe, the auto-recharge consent text, and
// customer-visible wording (AI engine, never a model name or an AI price).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost', hash: '' } }; });

import { SAVE_CARD_TEXT, START_NOW_TEXT, TEST_CARD, rememberTopupReturn, takeTopupReturn, testCreditsLeft } from '../src/hosted/CreditsPill';
import { autoRechargeConsent } from '../src/hosted/AutoRecharge';

function fakeSession() {
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); } });
  return store;
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('test mode on "Add credits"', () => {
  it('knows what is left of the test credit limit; nothing outside test mode', () => {
    expect(testCreditsLeft({ testMode: true, testLimitUsd: 50, testBoughtUsd: 35 })).toBe(15);
    expect(testCreditsLeft({ testMode: true, testLimitUsd: 50, testBoughtUsd: 60 })).toBe(0);
    expect(testCreditsLeft({ testMode: true, testLimitUsd: 50 })).toBe(50);
    expect(testCreditsLeft({ testMode: false, testLimitUsd: 50, testBoughtUsd: 0 })).toBeNull();
    expect(TEST_CARD).toBe('4242 4242 4242 4242');
  });
});

describe('back to the build after Stripe', () => {
  it('remembers where "Add credits" was pressed, gives it back once, never Settings itself', () => {
    const store = fakeSession();
    (window.location as { hash: string }).hash = '#new';
    rememberTopupReturn();
    expect(takeTopupReturn()).toBe('#new');
    expect(takeTopupReturn()).toBeNull();
    (window.location as { hash: string }).hash = '#settings';
    rememberTopupReturn();
    expect(takeTopupReturn()).toBeNull();
    store.set('manasites-topup-return', 'javascript:alert(1)');
    expect(takeTopupReturn()).toBeNull();
    store.set('manasites-topup-return', '#builds/abc-123');
    expect(takeTopupReturn()).toBe('#builds/abc-123');
  });
});

describe('auto-recharge consent', () => {
  it('names the low mark, the refill amount and every limit, and that it can be turned off', () => {
    const text = autoRechargeConsent({ limits: { perDay: 2, monthlyUsd: 200, maxPerPaymentUsd: 25 } }, 10, 50);
    expect(text).toContain('below $10.00');
    expect(text).toContain('up to $50.00');
    expect(text).toContain('at most $25.00 a payment, 2 payments a day and $200.00 a month');
    expect(text).toContain('I can turn this off at any time.');
  });
});

describe('customer-visible wording', () => {
  it('says "AI engine", never Claude or a model name, and shows no AI prices or markup', () => {
    const files = ['src/hosted/CreditsPill.tsx', 'src/hosted/AutoRecharge.tsx', 'src/hosted/BuildQuote.tsx', 'src/hosted/SettingsPage.tsx'];
    const all = [START_NOW_TEXT, SAVE_CARD_TEXT, ...files.map((file) => readFileSync(file, 'utf8'))].join('\n');
    expect(all).not.toMatch(/\bClaude\b|\bOpus\b|\bSonnet\b|\bHaiku\b|Anthropic/);
    // The estimate's code (comments left out) never handles AI prices or the markup.
    expect(readFileSync('src/hosted/BuildQuote.tsx', 'utf8').replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/markup|aiUsd|per page \$/i);
  });
});
