// The web app's small pieces of logic that decide what the customer sees: which page a hash opens
// (browser history), the one wizard stepper's "step N of 3", and the resume card that reads it back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

// The wizard's modules read window.location when they load (the setup-video address).
vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost' } }; });

import { brand, brandText, hostedViewFromHash, setHostedMode } from '../src/hosted/mode';
import { adminHash, adminRouteFromHash } from '../src/hosted/admin/route';
import { inviteCheckText, inviteCodeComplete, inviteCodeFromHash, tidyInviteCode } from '../src/hosted/invite';
import { installersMessage } from '../src/hosted/admin/CustomerPage';
import { SIGNUP_MODES, billingText, givesText } from '../src/hosted/admin/SettingsPage';
import { worstSeverity } from '../src/hosted/admin/SecurityPage';
import type { CustomerDetail } from '../src/hosted/admin/api';
import { stepperLabels, wizardPhase } from '../src/factory/EasyFlow';
import { clearWizardDraft, getWizardDraft, jobRequest, wizardReady, type JobForm } from '../src/factory/NewJobWizard';

describe('hosted pages in the address bar', () => {
  it('maps each page hash, and leaves anything after the page name to that page', () => {
    expect(hostedViewFromHash('#builds')).toBe('builds');
    expect(hostedViewFromHash('#new')).toBe('new');
    expect(hostedViewFromHash('#store')).toBe('store');
    expect(hostedViewFromHash('#settings')).toBe('settings');
    expect(hostedViewFromHash('#usage')).toBe('usage');
    expect(hostedViewFromHash('#/store')).toBe('store');
    expect(hostedViewFromHash('#builds/abc123')).toBe('builds');
    expect(hostedViewFromHash('#Settings')).toBe('settings');
  });
  it('an empty or unknown hash is no page (the app shows Builds and leaves the hash alone)', () => {
    expect(hostedViewFromHash('')).toBeNull();
    expect(hostedViewFromHash('#')).toBeNull();
    expect(hostedViewFromHash('#home')).toBeNull();
    expect(hostedViewFromHash('#preferences')).toBeNull();
  });
});

describe('the Admin console in the address bar', () => {
  it('reads each page, a customer and its tab', () => {
    expect(adminRouteFromHash('#admin')).toEqual({ page: 'home' });
    expect(adminRouteFromHash('#admin/customers')).toEqual({ page: 'customers' });
    expect(adminRouteFromHash('#admin/customers/acc_1')).toEqual({ page: 'customers', customerId: 'acc_1', tab: 'plan' });
    expect(adminRouteFromHash('#admin/customers/acc_1/computers')).toEqual({ page: 'customers', customerId: 'acc_1', tab: 'computers' });
    expect(adminRouteFromHash('#admin/customers/acc_1/nonsense')).toEqual({ page: 'customers', customerId: 'acc_1', tab: 'plan' });
    expect(adminRouteFromHash('#admin/invites')).toEqual({ page: 'invites' });
    expect(adminRouteFromHash('#admin/security')).toEqual({ page: 'security' });
    expect(adminRouteFromHash('#admin/whatever')).toEqual({ page: 'home' });
  });
  it('writes the same addresses back', () => {
    for (const hash of ['#admin', '#admin/customers', '#admin/customers/acc_1', '#admin/customers/acc_1/notes', '#admin/purchases', '#admin/activity', '#admin/security', '#admin/settings']) {
      expect(adminHash(adminRouteFromHash(hash))).toBe(hash);
    }
    expect(adminHash({ page: 'customers', customerId: 'a b/c' })).toBe('#admin/customers/a%20b%2Fc');
    expect(adminRouteFromHash('#admin/customers/a%20b%2Fc').customerId).toBe('a b/c');
  });
});

describe('the admin Settings and Security pages', () => {
  it('names the three sign-up modes, each with one line', () => {
    expect(SIGNUP_MODES.map((mode) => [mode.id, mode.label])).toEqual([['open', 'Open'], ['invite', 'Invite only'], ['closed', 'Closed']]);
    for (const mode of SIGNUP_MODES) expect(mode.line.length).toBeGreaterThan(20);
  });
  it('says what each catalog item gives and how it is billed', () => {
    const base = { priceId: 'price_x', creditsUsd: null };
    expect(givesText({ ...base, key: 'studio-monthly', kind: 'subscription', plan: 'desktop_studio', seats: 3, days: null })).toBe('Studio plan, 3 users, while the subscription is paid');
    expect(givesText({ ...base, key: 'agency-license', kind: 'license', plan: 'desktop_agency', seats: 10, days: 365 })).toBe('Agency plan, 10 users, 365 days');
    expect(givesText({ ...base, key: 'starter', kind: 'credits', plan: null, seats: null, days: null, creditsUsd: 100 })).toBe('$100.00 of web credits');
    expect(billingText({ kind: 'license', days: 30 })).toBe('One-time, 30 days');
    expect(billingText({ kind: 'subscription', days: null })).toMatch(/^Subscription/);
  });
  it('ranks an account by its worst flag', () => {
    expect(worstSeverity([{ severity: 'low' }, { severity: 'high' }, { severity: 'medium' }])).toBe('high');
    expect(worstSeverity([{ severity: 'medium' }])).toBe('medium');
    expect(worstSeverity([])).toBe('low');
  });
});

describe('invite codes on the sign-in page', () => {
  it('takes the code from the invite link', () => {
    expect(inviteCodeFromHash('#signin?code=MS-ABCD-EFGH')).toBe('MS-ABCD-EFGH');
    expect(inviteCodeFromHash('#signin?code=ms-abcd-efgh')).toBe('MS-ABCD-EFGH');
    expect(inviteCodeFromHash('#signin?code=msabcd%20efgh')).toBe('MS-ABCD-EFGH');
    expect(inviteCodeFromHash('#signin')).toBeNull();
    expect(inviteCodeFromHash('#builds')).toBeNull();
  });
  it('tidies what was typed and knows when it is long enough to check', () => {
    expect(tidyInviteCode(' ms abcd efgh ')).toBe('MS-ABCD-EFGH');
    expect(inviteCodeComplete('ms-abcd-efg')).toBe(false);
    expect(inviteCodeComplete('ms-abcd-efgh')).toBe(true);
  });
  it('says what a code gives, or why it cannot be used', () => {
    expect(inviteCheckText({ ok: true, plan: 'desktop_studio', days: 30 })).toEqual({ ok: true, text: 'Studio for 30 days' });
    expect(inviteCheckText({ ok: false, reason: 'used' }).text).toMatch(/already been used/);
    expect(inviteCheckText({ ok: false, reason: 'expired' }).text).toMatch(/expired/);
    expect(inviteCheckText({ ok: false, reason: 'unknown' }).text).toMatch(/typos/);
  });
});

describe('the "Send the installers" message', () => {
  const detail = { account: { id: 'acc_1', email: 'vivien@huya.example', name: 'Vivien Huya', plan: 'desktop_studio', seats: 2, status: 'active', expiresAt: '2026-12-28T00:00:00Z', createdAt: null } } as unknown as CustomerDetail;
  const links = { windows: { url: 'https://dl.example/win.exe', version: '1.4.0' }, macArm: { url: 'https://dl.example/arm.dmg', version: '1.4.0' }, macIntel: { url: '', version: '' }, note: 'On a Mac, right-click → Open the first time.' };
  it('greets them, lists only the links that exist, and says how to sign in', () => {
    const text = installersMessage(detail, links);
    expect(text).toMatch(/^Hi Vivien,/);
    expect(text).toContain('Windows: https://dl.example/win.exe');
    expect(text).toContain('Apple silicon');
    expect(text).not.toContain('Intel');
    expect(text).toContain('vivien@huya.example');
    expect(text).toContain('Studio plan, 2 users');
    expect(text).toContain('right-click');
    expect(text).not.toMatch(/Claude|Vibeport|ThemeBot/);
  });
});

describe('brand', () => {
  afterEach(() => setHostedMode(false));
  it('is Manasites online and in the desktop app (renamed 2026-11-26)', () => {
    setHostedMode(true);
    expect(brand()).toBe('Manasites');
    setHostedMode(false);
    expect(brand()).toBe('Manasites');
  });
  it('shows server and Cloud text under the new name', () => {
    expect(brandText('Sign in to Vibeport again, then press Resume')).toBe('Sign in to Manasites again, then press Resume');
    expect(brandText('Could not reach ThemeBot Cloud')).toBe('Could not reach Manasites Cloud');
    expect(brandText('ManasitesBrowser stays')).toBe('ManasitesBrowser stays');
  });
});

describe('the one wizard stepper (the four-part ruler)', () => {
  it('online: website, store, app keys, review & start', () => {
    expect(stepperLabels(true, true)).toEqual(['Website', 'Store', 'App keys', 'Review & start']);
    expect(wizardPhase(0, true)).toBe(0); // about your website
    expect(wizardPhase(1, true)).toBe(0); // is this your website? (the picture)
    expect(wizardPhase(3, true, 0)).toBe(1); // pick the store
    expect(wizardPhase(3, true, 1)).toBe(2); // its keys and their permission check
    expect(wizardPhase(3, true, 2)).toBe(3); // review & start
  });
  it('desktop: the same four parts; the store is always connected by hand (owner 2026-12-11: no store bot)', () => {
    expect(stepperLabels(false)).toEqual(['Website', 'Store', 'App keys', 'Review & start']);
    expect(stepperLabels(false, false)).toEqual(['Website', 'Store', 'App keys', 'Review & start']);
    expect(wizardPhase(1, true)).toBe(0); // the picture
    expect(wizardPhase(3, true, 0)).toBe(1); // the store address
    expect(wizardPhase(3, true, 1)).toBe(2); // the two keys
    expect(wizardPhase(3, true, 2)).toBe(3); // review & start
  });
  it('online theme-zip build: website, delivery, review & start (no store, no permissions)', () => {
    expect(stepperLabels(true, true, true)).toEqual(['Website', 'Delivery', 'Review & start']);
    expect(wizardPhase(1, true, 0, true)).toBe(0); // the picture
    expect(wizardPhase(2, true, 0, true)).toBe(1); // how do you want the theme?
    expect(wizardPhase(3, true, 2, true)).toBe(2); // review & start
    expect(stepperLabels(false, true, true)).toEqual(['Website', 'Store', 'App keys', 'Review & start']); // desktop: never
  });
});

describe('a theme-zip build on the web (no store needed)', () => {
  const form: JobForm = {
    name: 'Golden Crumb', reactUrl: 'https://golden.example', reactFilesPath: '',
    storeUrl: '', clientId: '', clientSecret: '', savedStoreId: null, storefrontPassword: '',
    prefix: 'gc', devThemeName: 'Golden Crumb (Manasites draft)', autoswap: true, autoQa: true, qaMode: 'both', qaEngine: 'playwright',
    maxIterations: 5, threshold: 0.92, rightsConfirmed: true,
  };
  it('is ready to start with the store and key fields empty', () => {
    expect(wizardReady(form, { delivery: 'download', hosted: true, filesOk: false })).toEqual({ step1Ready: true, step2Ready: true, step3Ready: true });
    // Sending it to a store still needs the store and its keys, and the desktop always does.
    expect(wizardReady(form, { delivery: 'store', hosted: true, filesOk: false })).toMatchObject({ step1Ready: false, step2Ready: false });
    expect(wizardReady(form, { delivery: 'download', hosted: false, filesOk: false })).toMatchObject({ step1Ready: false, step2Ready: false });
  });
  it('sends delivery "download" and no store fields, and never publishes by itself', () => {
    const body = jobRequest(form, 'download');
    expect(body).toMatchObject({ delivery: 'download', name: 'Golden Crumb', reactUrl: 'https://golden.example', prefix: 'gc', autoswap: false, rightsConfirmed: true });
    for (const key of ['storeUrl', 'clientId', 'clientSecret', 'savedStoreId', 'storefrontPassword']) expect(body).not.toHaveProperty(key);
  });
  it('a store build sends what it always did (no delivery field: the server default is "store")', () => {
    const body = jobRequest({ ...form, storeUrl: 'https://admin.shopify.com/store/golden-crumb/themes', clientId: 'a'.repeat(32), clientSecret: 'shpss_x' }, 'store');
    expect(body).toMatchObject({ storeUrl: 'golden-crumb.myshopify.com', clientId: 'a'.repeat(32), clientSecret: 'shpss_x', autoswap: true });
    expect(body).not.toHaveProperty('delivery');
  });
});

describe('the draft card on Builds', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    });
    setHostedMode(true);
  });
  afterEach(() => { vi.unstubAllGlobals(); setHostedMode(false); });

  const easy = (step: number, delivery: 'store' | 'download' = 'store') => store.set('factory-easy-draft', JSON.stringify({ step, storeName: 'Golden Crumb', siteUrl: 'https://golden.example', setupMode: 'manual', delivery }));
  const expert = (step: number) => store.set('factory-wizard-draft', JSON.stringify({ step, name: 'Golden Crumb', reactUrl: 'https://golden.example' }));

  it('never counts past "step 4 of 4"', () => {
    easy(0); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 1, total: 4 });
    easy(1); expect(getWizardDraft()?.step).toBe(1);
    easy(3); expert(0); expect(getWizardDraft()?.step).toBe(2);
    easy(3); expert(1); expect(getWizardDraft()?.step).toBe(3);
    easy(3); expert(2); expect(getWizardDraft()?.step).toBe(4);
  });
  it('a store-screens draft on its own still reads as step 2, 3 or 4', () => {
    expert(1); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 3, total: 4 });
    expert(2); expect(getWizardDraft()?.step).toBe(4);
  });
  it('a theme-zip draft counts three steps: website, delivery, review', () => {
    easy(0, 'download'); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 1, total: 3 });
    easy(2, 'download'); expect(getWizardDraft()?.step).toBe(2);
    easy(3, 'download'); expert(2); expect(getWizardDraft()).toEqual({ name: 'Golden Crumb', step: 3, total: 3 });
  });
  it('throwing the draft away clears both parts, so no card is left', () => {
    easy(3); expert(2);
    clearWizardDraft();
    expect(getWizardDraft()).toBeNull();
  });
});

describe('fonts in production', () => {
  // The headings use Sora from Google Fonts (index.html). The web app's Content-Security-Policy must let
  // the stylesheet and the font files load, or production falls back to a thin system face.
  const csp = /'Content-Security-Policy',"([^"]+)"/.exec(readFileSync('server/index.ts', 'utf8'))?.[1] ?? '';
  const directive = (name: string) => csp.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name} `)) ?? '';
  it('allows fonts.googleapis.com for styles and fonts.gstatic.com for fonts, and stays strict elsewhere', () => {
    expect(directive('style-src')).toContain('https://fonts.googleapis.com');
    expect(directive('font-src')).toContain('https://fonts.gstatic.com');
    expect(directive('script-src')).toBe("script-src 'self'");
    expect(directive('default-src')).toBe("default-src 'self'");
  });
  it('index.html asks for Sora 600 and IBM Plex Mono', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toMatch(/fonts\.googleapis\.com\/css2\?[^"]*family=Sora:wght@[^"&]*600/);
    expect(html).toMatch(/family=IBM\+Plex\+Mono/);
  });
});

describe('the Stores page', () => {
  it('spots a connect test that hit the store password page (More options then opens at the password field)', async () => {
    const { mentionsPasswordPage } = await import('../src/hosted/StorePage');
    expect(mentionsPasswordPage({ ok: false, detail: 'The store shows a password page.' })).toBe(true);
    expect(mentionsPasswordPage({ ok: false, detail: 'Shopify said HTTP 401 while minting a token.' })).toBe(false);
    expect(mentionsPasswordPage({ ok: true, detail: 'password' })).toBe(false);
    expect(mentionsPasswordPage(null)).toBe(false);
  });
  it('the setup video is served in hosted mode too, and the web-app package carries it', () => {
    const server = readFileSync('server/index.ts', 'utf8');
    expect(server.indexOf("app.get('/api/setup-video'")).toBeGreaterThan(-1);
    expect(server.indexOf("app.get('/api/setup-video'")).toBeLessThan(server.indexOf('if(config.hosted){'));
    expect(readFileSync('deploy/app/deploy-app.sh', 'utf8')).toContain('video/setup-guide/out/setup-guide.mp4');
  });
});

describe('credits words (the credits button and Settings)', async () => {
  const { holdText, requestText, topupProblem } = await import('../src/hosted/CreditsPill');
  it('explains a hold: how much, by how many builds, and that the rest comes back', () => {
    expect(holdText({ count: 1, usd: 40 })).toBe('$40.00 held by 1 running build — you get back what it doesn’t use.');
    expect(holdText({ count: 2, usd: 15 })).toBe('$15.00 held by 2 running builds — you get back what they don’t use.');
    expect(holdText({ count: 0, usd: 0 }, 0)).toBeNull();
    expect(holdText(null, 12)).toBe('$12.00 held by running builds — you get back what they don’t use.');
  });
  it('says plainly what a budget buys', () => {
    // Add credits: whole dollars from the minimum to the maximum.
    const limits = { minUsd: 10, maxUsd: 1000 };
    expect(topupProblem('25', limits)).toBeNull();
    expect(topupProblem('', limits)).toBe('Type an amount in dollars.');
    expect(topupProblem('12.5', limits)).toBe('Use whole dollars.');
    expect(topupProblem('5', limits)).toBe('From $10.00 to $1,000.00.');
    expect(topupProblem('1001', limits)).toBe('From $10.00 to $1,000.00.');
  });
  it('tells the customer where their credit request stands', () => {
    const base = { id: 'cr_1', amountUsd: 25, note: null, createdAt: '2026-11-29T00:00:00Z', decidedAt: null, reply: null, grantedUsd: null };
    expect(requestText({ ...base, status: 'open' })).toBe('You asked for $25.00. Waiting for an answer.');
    expect(requestText({ ...base, status: 'approved', grantedUsd: 20, reply: 'Enjoy' })).toBe('Approved: $20.00 added to your credits. “Enjoy”');
    expect(requestText({ ...base, status: 'declined' })).toBe('Your request for $25.00 was declined.');
  });
});

describe('Admin → AI engine and Credit requests', async () => {
  const { hostsFromText, rolesChange } = await import('../src/hosted/admin/AiEnginePage');
  it('have their own addresses', () => {
    expect(adminRouteFromHash('#admin/ai-engine')).toEqual({ page: 'ai-engine' });
    expect(adminRouteFromHash('#admin/credit-requests')).toEqual({ page: 'credit-requests' });
    expect(adminHash({ page: 'credit-requests' })).toBe('#admin/credit-requests');
  });
  it('reads the OpenRouter host order', () => {
    expect(hostsFromText('')).toBeNull();
    expect(hostsFromText(' any ')).toEqual([]);
    expect(hostsFromText('Fireworks, google-vertex')).toEqual(['fireworks', 'google-vertex']);
  });
  it('sends only what changed; empty means back to the server default', () => {
    const tiers = { opus: { model: '', effort: '' as const }, sonnet: { model: '', effort: '' as const }, haiku: { model: '', effort: '' as const } };
    const saved = { orchestrator: 'opus' as const, fixes: '' as const, tiers, hosts: '' };
    expect(rolesChange(saved, saved)).toEqual({});
    expect(rolesChange(saved, { ...saved, orchestrator: '', tiers: { ...tiers, haiku: { model: 'deepseek/deepseek-v4.1-flash-1017', effort: '' } }, hosts: 'fireworks' }))
      .toEqual({ orchestrator: null, tiers: { haiku: { model: 'deepseek/deepseek-v4.1-flash-1017', effort: null } }, providers: ['fireworks'] });
  });
});
