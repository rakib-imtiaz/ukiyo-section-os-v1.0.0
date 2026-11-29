// Hosted mode on the Cloud: web sessions (email code → session token), the per-account credit
// balance (admin grants, holds, settle with markup, release), and Lemon Squeezy credit packs.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, MINUTE, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const ENV = { HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_SIGNUP_CREDITS_USD: '5', CLOUD_CREDIT_MARKUP: '2', LEMONSQUEEZY_VARIANT_CREDITS: '777:25,778:100' };
const DAY = 24 * 60 * MINUTE;

let t: TestCloud;
beforeEach(async () => { t = await startTestCloud(ENV); });
afterEach(async () => { await t.close(); });

/** A call as the hosted app server, for a browser at `ip`, optionally signed in. */
const web = (method: string, route: string, body?: unknown, session?: string, ip = '203.0.113.7') =>
  t.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': ip, ...(session ? { 'X-Manasites-Session': session } : {}) });

async function signInWeb(email: string) {
  expect((await web('POST', '/auth/start', { email })).status).toBe(200);
  const verified = await web('POST', '/auth/verify', { email, code: t.lastCode(email.trim().toLowerCase()), userAgent: 'vitest' });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return verified.body as { sessionToken: string; account: { id: string; email: string }; credits: Record<string, number> };
}

describe('web sessions', () => {
  it('needs the service token, and is off (503) without one', async () => {
    expect((await t.call('POST', '/v1/web/auth/start', { email: 'a@example.com' })).status).toBe(401);
    expect((await t.call('POST', '/v1/web/auth/start', { email: 'a@example.com' }, { Authorization: `Bearer ${SERVICE}x` })).body.code).toBe('UNAUTHORIZED');
    const bare = await startTestCloud({});
    try { expect((await bare.call('POST', '/v1/web/auth/start', { email: 'a@example.com' }, { Authorization: `Bearer ${SERVICE}` })).status).toBe(503); }
    finally { await bare.close(); }
  });

  it('open sign-up: a new email gets a code, the first sign-in creates the account with welcome credits', async () => {
    const first = await signInWeb('New.Person@Example.com ');
    expect(first.sessionToken).toMatch(/^tbw_/);
    expect(first.account).toMatchObject({ email: 'new.person@example.com', usable: true });
    expect(first.credits).toMatchObject({ balanceUsd: 5, heldUsd: 0, availableUsd: 5, markup: 2 });
    const session = await web('GET', '/session', undefined, first.sessionToken);
    expect(session.body.account.id).toBe(first.account.id);
    // A second sign-in reuses the account and does not grant the welcome credits again.
    const again = await signInWeb('new.person@example.com');
    expect(again.account.id).toBe(first.account.id);
    expect(again.credits.balanceUsd).toBe(5);
    const admin = (await t.admin('GET', '/accounts?email=new.person@example.com')).body.accounts[0];
    expect(admin).toMatchObject({ plan: 'web', source: 'web', credits: { balanceUsd: 5 } });
  });

  it('signing out ends that session only; expired and made-up tokens are refused', async () => {
    const a = await signInWeb('two@example.com');
    const b = await signInWeb('two@example.com');
    expect((await web('POST', '/signout', undefined, a.sessionToken)).body).toEqual({ ok: true });
    expect((await web('GET', '/session', undefined, a.sessionToken)).body.code).toBe('SIGNED_OUT');
    expect((await web('GET', '/session', undefined, b.sessionToken)).status).toBe(200);
    expect((await web('GET', '/session', undefined, `tbw_${'x'.repeat(43)}`)).status).toBe(401);
    expect((await web('GET', '/session')).status).toBe(401);
    t.advance(31 * DAY);
    expect((await web('GET', '/session', undefined, b.sessionToken)).body.code).toBe('SIGNED_OUT');
  });

  it('closed sign-up only signs in existing accounts; a revoked account is refused at once', async () => {
    const closed = await startTestCloud({ ...ENV, CLOUD_WEB_SIGNUP: 'closed' });
    try {
      const call = (route: string, body: unknown) => closed.call('POST', `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}` });
      expect((await call('/auth/start', { email: 'stranger@example.com' })).status).toBe(200);
      expect(closed.sent).toHaveLength(0);
      expect((await call('/auth/verify', { email: 'stranger@example.com', code: '123456' })).body.code).toBe('INVALID_CODE');
      const account = await closed.createAccount('member@example.com', { seats: 1 });
      await call('/auth/start', { email: 'member@example.com' });
      const verified = await call('/auth/verify', { email: 'member@example.com', code: closed.lastCode('member@example.com') });
      expect(verified.body.account.id).toBe(account.id);
      await closed.admin('POST', `/accounts/${account.id}/revoke`);
      const after = await closed.call('GET', '/v1/web/session', undefined, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Session': verified.body.sessionToken });
      expect(after).toMatchObject({ status: 403, body: { code: 'ACCOUNT_INACTIVE' } });
    } finally { await closed.close(); }
  });

  it('a wrong code counts against the code, like the desktop sign-in', async () => {
    await web('POST', '/auth/start', { email: 'typo@example.com' });
    const wrong = await web('POST', '/auth/verify', { email: 'typo@example.com', code: t.lastCode('typo@example.com') === '000000' ? '111111' : '000000' });
    expect(wrong.body).toMatchObject({ code: 'INVALID_CODE', attemptsLeft: 4 });
    expect((await web('POST', '/auth/verify', { email: 'typo@example.com', code: 'abc' })).body.code).toBe('INVALID_CODE');
  });

  it('rate limits sign-in starts per browser address, not per app server', async () => {
    for (let i = 0; i < 20; i += 1) expect((await web('POST', '/auth/start', { email: `flood${i}@example.com` }, undefined, '198.51.100.1')).status).toBe(200);
    expect((await web('POST', '/auth/start', { email: 'flood-last@example.com' }, undefined, '198.51.100.1')).status).toBe(429);
    expect((await web('POST', '/auth/start', { email: 'other@example.com' }, undefined, '198.51.100.2')).status).toBe(200);
  });
});

describe('credits', () => {
  it('admin grants (and takes back) credits; the balance shows on the account', async () => {
    const { account } = await signInWeb('buyer@example.com');
    const granted = await t.admin('POST', `/accounts/${account.id}/credits`, { amountUsd: 20, note: 'Launch promo' });
    expect(granted.body.credits).toMatchObject({ balanceUsd: 25, availableUsd: 25 });
    expect((await t.admin('POST', `/accounts/${account.id}/credits`, { amountUsd: -2.5 })).body.credits.balanceUsd).toBe(22.5);
    expect((await t.admin('POST', `/accounts/${account.id}/credits`, { amountUsd: 0 })).status).toBe(400);
    expect((await t.admin('POST', '/accounts/acc_nope/credits', { amountUsd: 1 })).status).toBe(404);
    const ledger = (await t.admin('GET', `/accounts/${account.id}/credits`)).body.ledger as Array<Record<string, unknown>>;
    expect(ledger.map((entry) => [entry.kind, entry.amountUsd])).toEqual([['adjust', -2.5], ['grant', 20], ['signup', 5]]);
    expect((await t.call('POST', `/v1/admin/accounts/${account.id}/credits`, { amountUsd: 100 })).status).toBe(401);
  });

  it('a hold needs that much free balance; settling charges engine cost × markup, capped at the hold', async () => {
    const { account } = await signInWeb('builder@example.com'); // $5 welcome credits
    const id = account.id;
    expect((await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-1:1', amountUsd: 6 })).body).toMatchObject({ code: 'INSUFFICIENT_CREDITS', neededUsd: 6, availableUsd: 5 });
    const hold = await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-1:1', amountUsd: 3, note: 'Demo Bakery' });
    expect(hold.body).toMatchObject({ hold: { status: 'open', amountUsd: 3 }, credits: { balanceUsd: 5, heldUsd: 3, availableUsd: 2 } });
    // Same ref again: the same hold (an app retry), not a second one.
    expect((await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-1:1', amountUsd: 3 })).body.credits.heldUsd).toBe(3);
    // Another build can't take more than what is free.
    expect((await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-2:1', amountUsd: 2.5 })).status).toBe(402);
    const settled = await web('POST', `/accounts/${id}/credits/settle`, { ref: 'job-1:1', engineUsd: 1.2 });
    expect(settled.body).toMatchObject({ hold: { status: 'settled', chargedUsd: 2.4 }, credits: { balanceUsd: 2.6, heldUsd: 0, availableUsd: 2.6 } });
    // Idempotent: settling again charges nothing more.
    expect((await web('POST', `/accounts/${id}/credits/settle`, { ref: 'job-1:1', engineUsd: 9 })).body.credits.balanceUsd).toBe(2.6);
    expect((await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-1:1', amountUsd: 1 })).body.code).toBe('HOLD_CLOSED');
    // An engine overshoot is never charged beyond the hold.
    await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-3:1', amountUsd: 1 });
    expect((await web('POST', `/accounts/${id}/credits/settle`, { ref: 'job-3:1', engineUsd: 5 })).body).toMatchObject({ hold: { chargedUsd: 1 }, credits: { balanceUsd: 1.6 } });
    // Released: nothing charged.
    await web('POST', `/accounts/${id}/credits/hold`, { ref: 'job-4:1', amountUsd: 1.5 });
    expect((await web('POST', `/accounts/${id}/credits/release`, { ref: 'job-4:1' })).body).toMatchObject({ hold: { status: 'released', chargedUsd: 0 }, credits: { balanceUsd: 1.6, availableUsd: 1.6 } });
    const ledger = (await web('GET', `/accounts/${id}/credits`)).body.ledger as Array<Record<string, unknown>>;
    expect(ledger.filter((entry) => entry.kind === 'charge').map((entry) => entry.amountUsd)).toEqual([-1, -2.4]);
  });

  it('the admin markup setting wins; holds left open stop counting after 48 hours', async () => {
    const { account } = await signInWeb('markup@example.com');
    await t.admin('POST', '/settings', { creditMarkup: 3 });
    expect((await t.admin('GET', '/settings')).body.creditMarkup).toBe(3);
    await web('POST', `/accounts/${account.id}/credits/hold`, { ref: 'r1', amountUsd: 4 });
    expect((await web('POST', `/accounts/${account.id}/credits/settle`, { ref: 'r1', engineUsd: 0.5 })).body.hold.chargedUsd).toBe(1.5);
    await web('POST', `/accounts/${account.id}/credits/hold`, { ref: 'r2', amountUsd: 3 });
    expect((await web('GET', `/accounts/${account.id}/credits`)).body.credits.availableUsd).toBe(0.5);
    t.advance(49 * 60 * MINUTE);
    expect((await web('GET', `/accounts/${account.id}/credits`)).body.credits.availableUsd).toBe(3.5);
    expect((await t.admin('POST', '/settings', { creditMarkup: 0.5 })).status).toBe(400);
  });

  it('refuses holds for inactive accounts and bad input', async () => {
    const { account } = await signInWeb('lapsed@example.com');
    expect((await web('POST', `/accounts/${account.id}/credits/hold`, { ref: 'bad ref!', amountUsd: 1 })).status).toBe(400);
    expect((await web('POST', `/accounts/${account.id}/credits/hold`, { ref: 'ok', amountUsd: -1 })).status).toBe(400);
    expect((await web('POST', '/accounts/acc_missing/credits/hold', { ref: 'ok', amountUsd: 1 })).status).toBe(404);
    await t.admin('POST', `/accounts/${account.id}/revoke`);
    expect((await web('POST', `/accounts/${account.id}/credits/hold`, { ref: 'ok', amountUsd: 1 })).body.code).toBe('ACCOUNT_INACTIVE');
  });
});

describe('cost tracking (usage report)', () => {
  const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  it('each settled run keeps its real AI cost next to its charge; the report totals them by day and account', async () => {
    const a = await signInWeb('shop-a@example.com'); // $5 welcome credits each
    const b = await signInWeb('shop-b@example.com');
    await t.admin('POST', `/accounts/${a.account.id}/credits`, { amountUsd: 20, note: 'Tester' });
    await web('POST', `/accounts/${a.account.id}/credits/hold`, { ref: 'job-j1-run-1', amountUsd: 10, note: 'Bakery' });
    await web('POST', `/accounts/${a.account.id}/credits/settle`, { ref: 'job-j1-run-1', engineUsd: 1.2345 });
    await web('POST', `/accounts/${b.account.id}/credits/hold`, { ref: 'job-j2-run-1', amountUsd: 2, note: 'Florist' });
    await web('POST', `/accounts/${b.account.id}/credits/settle`, { ref: 'job-j2-run-1', engineUsd: 3 }); // capped at the $2 hold
    await web('POST', `/accounts/${b.account.id}/credits/hold`, { ref: 'job-j3-run-1', amountUsd: 1, note: 'Still running' });

    const today = isoDay(t.now());
    const report = (await t.admin('GET', `/usage?from=${today}&to=${today}`)).body;
    expect(report.totals).toMatchObject({ runs: 3, aiCostUsd: 4.2345, chargedUsd: 4.469, marginUsd: 0.2345, openHoldsUsd: 1 });
    expect(report.runs.map((run: Record<string, unknown>) => [run.ref, run.email, run.status, run.aiCostUsd, run.chargedUsd, run.marginUsd])).toEqual([
      ['job-j1-run-1', 'shop-a@example.com', 'settled', 1.2345, 2.469, 1.2345],
      ['job-j2-run-1', 'shop-b@example.com', 'settled', 3, 2, -1],
      ['job-j3-run-1', 'shop-b@example.com', 'open', null, 0, null],
    ]);
    expect(report.byDay).toEqual([expect.objectContaining({ day: today, runs: 3, aiCostUsd: 4.2345 })]);
    expect(report.byAccount.map((row: Record<string, unknown>) => [row.email, row.aiCostUsd, row.chargedUsd])).toEqual([['shop-b@example.com', 3, 2], ['shop-a@example.com', 1.2345, 2.469]]);
    expect(report.creditsIn).toEqual({ signup: 10, grant: 20 });

    // The app server reads the same report with its service token; strangers can't.
    expect((await web('GET', `/usage?from=${today}&to=${today}`)).body.totals.runs).toBe(3);
    expect((await t.call('GET', `/v1/admin/usage`)).status).toBe(401);
    expect((await t.call('GET', `/v1/web/usage`)).status).toBe(401);
    // A window with nothing in it, and bad windows.
    expect((await t.admin('GET', '/usage?from=2020-01-01&to=2020-01-31')).body.totals.runs).toBe(0);
    expect((await t.admin('GET', '/usage?from=yesterday')).status).toBe(400);
    expect((await t.admin('GET', `/usage?from=${today}&to=2020-01-01`)).status).toBe(400);

    const csv = await fetch(`${t.base}/v1/admin/usage?from=${today}&to=${today}&format=csv`, { headers: { Authorization: `Bearer ${ADMIN}` } });
    const lines = (await csv.text()).split('\n');
    expect(lines[0]).toBe('when,account,build,run,status,held_usd,ai_cost_usd,charged_usd,margin_usd');
    expect(lines[1]).toContain(',shop-a@example.com,Bakery,job-j1-run-1,settled,10,1.2345,2.469,1.2345');
  });
});

describe('Lemon Squeezy credit packs', () => {
  const pack = (id: string, variant: number, attributes: Record<string, unknown> = {}, event = 'order_created') => ({
    meta: { event_name: event },
    data: { type: 'orders', id, attributes: { store_id: 1, customer_id: 9, user_email: 'Packs@Example.com', status: 'paid', refunded: false, test_mode: false, first_order_item: { product_id: 50, variant_id: variant, product_name: 'ThemeBot credits' }, ...attributes } },
  });

  it('a paid pack adds its credits once (creating the account), a full refund takes them back', async () => {
    const bought = await t.webhook(pack('ord_c1', 777));
    expect(bought.body).toMatchObject({ action: 'created', reason: 'credit pack +$25.00' });
    const account = (await t.admin('GET', '/accounts?email=packs@example.com')).body.accounts[0];
    expect(account).toMatchObject({ plan: 'web', credits: { balanceUsd: 25 } });
    // The same order again (a new delivery body) is not applied twice.
    expect((await t.webhook(pack('ord_c1', 777, { updated_at: '2026-10-02T00:00:00Z' }))).body).toMatchObject({ action: 'ignored', reason: 'credit pack already applied' });
    expect((await t.webhook(pack('ord_c2', 778))).body.action).toBe('updated');
    expect((await t.admin('GET', `/accounts/${account.id}/credits`)).body.credits.balanceUsd).toBe(125);
    expect((await t.webhook(pack('ord_c2', 778, { refunded: true, status: 'refunded' }, 'order_refunded'))).body).toMatchObject({ action: 'updated' });
    expect((await t.webhook(pack('ord_c2', 778, { refunded: true, status: 'refunded', refunded_at: 'x' }, 'order_refunded'))).body.reason).toBe('refund already applied');
    expect((await t.admin('GET', `/accounts/${account.id}/credits`)).body.credits.balanceUsd).toBe(25);
    // Packs never touch plan or seats; a pending order adds nothing.
    expect((await t.webhook(pack('ord_c3', 777, { status: 'pending' }))).body.action).toBe('ignored');
    expect((await t.admin('GET', '/accounts?email=packs@example.com')).body.accounts[0]).toMatchObject({ plan: 'web', seats: 1, status: 'active' });
  });

  it('the admin variantCredits setting adds packs at runtime', async () => {
    expect((await t.webhook(pack('ord_r1', 901))).body.action).not.toBe('created');
    await t.admin('POST', '/settings', { variantCredits: { 902: 10 } });
    expect((await t.webhook(pack('ord_r2', 902))).body).toMatchObject({ reason: 'credit pack +$10.00' });
    expect((await t.admin('POST', '/settings', { variantCredits: { 903: -1 } })).status).toBe(400);
  });
});
