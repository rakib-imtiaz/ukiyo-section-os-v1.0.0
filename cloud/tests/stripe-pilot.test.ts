// Stripe test pilot (docs/launch-setup/11-stripe-test-pilot.md): the test-mode guards (D1, D2, D4),
// "Manage billing", no charge for builds that fail on our side, auto-recharge and the go-live
// clean-up (D3), against a fake Stripe API. No network, no real keys.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseTopups } from '../src/config';
import { CloudDb } from '../src/db';
import { topupReceiptEmail } from '../src/mailer';
import { DAY, FakeStripe, PILOT_ENV, completed, event, intentEvent, send, type Obj } from './fake-stripe';
import { START, startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const ENV = { ...PILOT_ENV, HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_APP_URL: 'https://app.example.test' };

let t: TestCloud;
let stripe: FakeStripe;
beforeEach(async () => { stripe = new FakeStripe(); t = await startTestCloud(ENV, { stripeFetch: stripe.fetch }); });
afterEach(async () => { await t.close(); });

async function withCloud(env: Record<string, string>, run: (cloud: TestCloud, fake: FakeStripe) => Promise<void>) {
  const fake = new FakeStripe();
  const cloud = await startTestCloud(env, { stripeFetch: fake.fetch });
  try { await run(cloud, fake); } finally { await cloud.close(); }
}

const web = (cloud: TestCloud, method: string, route: string, body?: unknown, session?: string) =>
  cloud.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '203.0.113.7', ...(session ? { 'X-Manasites-Session': session } : {}) });

async function signIn(email: string, cloud: TestCloud = t) {
  await web(cloud, 'POST', '/auth/start', { email });
  const verified = await web(cloud, 'POST', '/auth/verify', { email, code: cloud.lastCode(email), userAgent: 'vitest' });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return verified.body as { sessionToken: string; account: { id: string } };
}

const credits = async (id: string, cloud: TestCloud = t) => (await web(cloud, 'GET', `/accounts/${id}/credits`)).body as { credits: Obj; ledger: Obj[] };
const auditOf = async (action: string, cloud: TestCloud = t) => ((await cloud.admin('GET', '/audit?limit=500')).body.entries as Obj[]).filter((entry) => entry.action === action);

/** Opens a top-up (already signed in), pays it in the fake Stripe and confirms it. */
async function topUp(me: { sessionToken: string }, usd: number, options: { saveCard?: boolean; card?: { brand: string; last4: string; country: string } } = {}) {
  const started = await web(t, 'POST', '/topups', { amountUsd: usd, startNow: true, ...(options.saveCard ? { saveCard: true } : {}) }, me.sessionToken);
  expect(started.status, JSON.stringify(started.body)).toBe(200);
  stripe.pay(started.body.sessionId, { card: options.card });
  const confirmed = await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, me.sessionToken);
  return { sessionId: started.body.sessionId as string, confirmed: confirmed.body as Obj };
}

/** One build run: hold `holdUsd`, then settle it with `engineUsd` of AI cost (× markup 3). */
async function buildRun(accountId: string, ref: string, holdUsd: number, engineUsd: number, waive?: string) {
  const held = await web(t, 'POST', `/accounts/${accountId}/credits/hold`, { ref, amountUsd: holdUsd, note: 'Test build' });
  expect(held.status, JSON.stringify(held.body)).toBe(200);
  const settled = await web(t, 'POST', `/accounts/${accountId}/credits/settle`, { ref, engineUsd, ...(waive ? { waive } : {}) });
  expect(settled.status, JSON.stringify(settled.body)).toBe(200);
  return settled.body as Obj;
}

describe('test-mode settings (D1)', () => {
  it('a test key defaults to presets $10 and $25, at most $25 a top-up and $50 of test credits; the owner can set them; a live key keeps the live defaults', () => {
    const errors: string[] = [];
    expect(parseTopups({}, errors, true)).toMatchObject({ presetsUsd: [10, 25], minUsd: 10, maxUsd: 25, testCreditLimitUsd: 50, autoRecharge: { perDay: 2, monthlyUsd: 200 } });
    expect(parseTopups({ STRIPE_TOPUP_PRESETS: '10,20', STRIPE_TOPUP_MAX_USD: '40', STRIPE_TEST_CREDIT_LIMIT_USD: '80' }, errors, true)).toMatchObject({ presetsUsd: [10, 20], maxUsd: 40, testCreditLimitUsd: 80 });
    expect(parseTopups({}, errors, false)).toMatchObject({ presetsUsd: [25, 50, 100, 250], maxUsd: 1000 });
    expect(errors).toEqual([]);
  });

  it('the top-up receipt email says "[Test]" only for a test-mode top-up', () => {
    const live = topupReceiptEmail('a@example.com', 10);
    const test = topupReceiptEmail('a@example.com', 10, true);
    expect(live.subject).toBe('$10.00 of credits added to your Manasites account');
    expect(live.text).not.toMatch(/test/i);
    expect(test.subject).toBe('[Test] $10.00 of credits added to your Manasites account');
    expect(test.text).toMatch(/^Test mode: no real money was taken\./);
  });

  it('GET /topups says test mode, the limit and what the signed-in account bought of it; "Manage billing" once it has a Stripe customer', async () => {
    expect((await web(t, 'GET', '/topups')).body).toEqual({ enabled: true, presetsUsd: [10, 25], minUsd: 10, maxUsd: 25, currency: 'usd', testMode: true, testLimitUsd: 50 });
    const me = await signIn('pilot@example.com');
    expect((await web(t, 'GET', '/topups', undefined, me.sessionToken)).body).toMatchObject({ testMode: true, testLimitUsd: 50, testBoughtUsd: 0, billing: false });
    await topUp(me, 25);
    expect((await web(t, 'GET', '/topups', undefined, me.sessionToken)).body).toMatchObject({ testBoughtUsd: 25, billing: true });
  });

  it('the catalog tells the landing page about test mode; a live key does not', async () => {
    expect((await t.call('GET', '/v1/billing/catalog')).body.testMode).toBe(true);
    await withCloud({ ...ENV, STRIPE_SECRET_KEY: 'rk_live_not_a_real_key' }, async (live) => {
      expect((await live.call('GET', '/v1/billing/catalog')).body.testMode).toBe(false);
      expect((await web(live, 'GET', '/topups')).body).toMatchObject({ testMode: false, maxUsd: 1000 });
    });
  });
});

describe('test credit limit (D1)', () => {
  it('refuses a top-up past $50 of test credits at checkout start, and again when a payment comes in', async () => {
    const me = await signIn('pilot@example.com');
    expect((await web(t, 'POST', '/topups', { amountUsd: 30, startNow: true }, me.sessionToken)).body).toMatchObject({ code: 'BAD_AMOUNT', maxUsd: 25 });
    await topUp(me, 25);
    // Two checkouts opened side by side: both pass the start (25 + 25 = 50), only the first one paid applies.
    const a = await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, me.sessionToken);
    const b = await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, me.sessionToken);
    stripe.pay(a.body.sessionId); stripe.pay(b.body.sessionId);
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: a.body.sessionId }, me.sessionToken)).body).toMatchObject({ status: 'paid', applied: true, creditsUsd: 25 });
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: b.body.sessionId }, me.sessionToken)).body).toMatchObject({ status: 'paid', applied: false });
    expect((await credits(me.account.id)).credits.balanceUsd).toBe(50);
    // Now the start refuses, with what is left.
    expect((await web(t, 'POST', '/topups', { amountUsd: 10, startNow: true }, me.sessionToken)).body).toMatchObject({ code: 'TEST_LIMIT', limitUsd: 50, leftUsd: 0 });
    // The held payment is listed for the admin, once, with the reason.
    const held = (await t.admin('GET', '/billing/test-held')).body;
    expect(held).toMatchObject({ testMode: true, held: [{ session: b.body.sessionId, email: 'pilot@example.com', item: 'topup', reason: expect.stringMatching(/at most \$50 of test credits/), applied: false }] });
    // The webhook for it is held too (and audited), never applied.
    expect((await send(t, completed(stripe.sessions.get(b.body.sessionId)!))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/test credit limit/) });
    expect((await credits(me.account.id)).credits.balanceUsd).toBe(50);
    expect((await auditOf('billing.test_held')).length).toBeGreaterThanOrEqual(2);
  });

  it('marks test credits "test" in the credit history and the admin view; the usage report counts them apart', async () => {
    const me = await signIn('pilot@example.com');
    await t.admin('POST', `/accounts/${me.account.id}/credits`, { amountUsd: 5, note: 'Welcome' });
    await topUp(me, 10);
    const { ledger } = await credits(me.account.id);
    expect(ledger.map((row) => [row.note, row.test])).toEqual([['Credits bought', true], ['Welcome', false]]);
    const admin = (await t.admin('GET', `/accounts?email=pilot@example.com`)).body.accounts[0];
    expect(admin.credits).toMatchObject({ balanceUsd: 15, testUsd: 10 });
    const report = (await t.admin('GET', '/usage')).body;
    expect(report.creditsIn).toEqual({ test: 10, grant: 5 });
  });
});

describe('test plan purchases (D4)', () => {
  it('never create an account: an unknown email is held for the admin; an invited (existing) account gets the plan', async () => {
    const unknown = stripe.checkout('solo-monthly', { email: 'stranger@example.com' });
    const payload = completed(unknown);
    expect((await send(t, payload)).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/no Manasites account; held for the admin/) });
    expect((await t.admin('GET', '/accounts?email=stranger@example.com')).body.accounts).toEqual([]);
    expect((await t.call('POST', '/v1/billing/confirm', { sessionId: unknown.id })).body).toMatchObject({ status: 'paid', applied: false, testHeld: true });
    expect((await t.admin('GET', '/billing/test-held')).body.held).toEqual([expect.objectContaining({ session: unknown.id, email: 'stranger@example.com', item: 'solo-monthly', applied: false })]);
    // The admin invites the email; Stripe's resend of the same event applies it (replayable).
    await t.admin('POST', '/accounts', { email: 'stranger@example.com', plan: 'web' });
    expect((await send(t, payload)).body).toMatchObject({ action: 'updated' });
    expect((await t.admin('GET', '/accounts?email=stranger@example.com')).body.accounts[0]).toMatchObject({ plan: 'desktop_solo' });
    expect((await t.admin('GET', '/billing/test-held')).body.held[0]).toMatchObject({ session: unknown.id, applied: true });

    await signIn('pilot@example.com');
    const license = stripe.checkout('agency-license', { email: 'pilot@example.com' });
    expect((await send(t, completed(license))).body).toMatchObject({ action: 'updated', reason: 'a web account bought a desktop license' });
  });
});

describe('Manage billing (Stripe customer portal)', () => {
  it('opens a portal session for the account’s own Stripe customer, back to Settings; 409 without one', async () => {
    const me = await signIn('pilot@example.com');
    expect((await web(t, 'POST', '/billing-portal', {}, me.sessionToken)).body).toMatchObject({ code: 'NO_BILLING' });
    expect((await web(t, 'POST', '/billing-portal', {})).body.code).toBe('SIGNED_OUT');
    await topUp(me, 10);
    const portal = await web(t, 'POST', '/billing-portal', {}, me.sessionToken);
    expect(portal.body.url).toMatch(/^https:\/\/billing\.stripe\.com\//);
    const customer = [...stripe.customers.keys()][0];
    expect(stripe.portalSessions).toEqual([expect.objectContaining({ customer, return_url: 'https://app.example.test/#settings' })]);
    expect(await auditOf('billing.portal_opened')).toHaveLength(1);
  });

  it('a desktop subscriber (customer from the landing-page checkout) reaches it from the web app too', async () => {
    const me = await signIn('pilot@example.com');
    await send(t, completed(stripe.checkout('solo-monthly', { email: 'pilot@example.com' })));
    const portal = await web(t, 'POST', '/billing-portal', {}, me.sessionToken);
    expect(portal.status, JSON.stringify(portal.body)).toBe(200);
  });
});

describe('no charge for builds that fail on our side (phase 2)', () => {
  it('waive: platform_failure settles with nothing charged, keeps the AI cost for the margin report, and is audited', async () => {
    const me = await signIn('pilot@example.com');
    await t.admin('POST', `/accounts/${me.account.id}/credits`, { amountUsd: 20 });
    const settled = await buildRun(me.account.id, 'job-x-run-1', 10, 2, 'platform_failure');
    expect(settled.hold).toMatchObject({ status: 'settled', chargedUsd: 0 });
    expect(settled.credits).toMatchObject({ balanceUsd: 20, availableUsd: 20 });
    expect(await auditOf('credits.waived')).toEqual([expect.objectContaining({ detail: expect.objectContaining({ ref: 'job-x-run-1', engineUsd: 2, chargedUsd: 0, reason: 'platform_failure' }) })]);
    expect((await t.admin('GET', '/usage')).body.totals).toMatchObject({ runs: 1, aiCostUsd: 2, chargedUsd: 0 });
    // A normal run is charged; an unknown waive reason is refused.
    expect((await buildRun(me.account.id, 'job-x-run-2', 10, 2)).hold.chargedUsd).toBe(6);
    await web(t, 'POST', `/accounts/${me.account.id}/credits/hold`, { ref: 'job-x-run-3', amountUsd: 5 });
    expect((await web(t, 'POST', `/accounts/${me.account.id}/credits/settle`, { ref: 'job-x-run-3', engineUsd: 1, waive: 'customer_asked' })).status).toBe(400);
  });
});

describe('auto-recharge', () => {
  /** A pilot with $25 of test credits bought with "Save this card" ticked, and auto-recharge on (low $10, refill to $50). */
  async function withSavedCard(email = 'pilot@example.com', card?: { brand: string; last4: string; country: string }) {
    const me = await signIn(email);
    const { sessionId } = await topUp(me, 25, { saveCard: true, card });
    const fields = Object.fromEntries(stripe.calls.filter((call) => call.path === '/v1/checkout/sessions').at(-1)!.body.entries());
    expect(fields).toMatchObject({ 'payment_intent_data[setup_future_usage]': 'off_session', 'metadata[save_card]': 'yes', 'metadata[consent_version]': 'auto-recharge-2026-12-06' });
    return { me, sessionId };
  }

  it('a top-up with "Save this card" keeps the card (off by default); turning it on needs the consent box; a top-up without the box saves nothing', async () => {
    const plain = await signIn('plain@example.com');
    await topUp(plain, 10);
    expect((await web(t, 'GET', '/auto-recharge', undefined, plain.sessionToken)).body).toMatchObject({ enabled: false, card: null });
    expect((await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50, consent: true }, plain.sessionToken)).body.code).toBe('NO_CARD');

    const { me } = await withSavedCard();
    expect((await web(t, 'GET', '/auto-recharge', undefined, me.sessionToken)).body).toMatchObject({
      available: true, enabled: false, lowUsd: 10, targetUsd: 50, card: { brand: 'visa', last4: '4242', country: 'US' }, cardSupported: true, testMode: true,
      limits: { perDay: 2, monthlyUsd: 200, maxPerPaymentUsd: 25 },
    });
    expect((await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50 }, me.sessionToken)).body.code).toBe('CONSENT_NEEDED');
    expect((await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 15, consent: true }, me.sessionToken)).body.code).toBe('BAD_REQUEST');
    const on = await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50, consent: true }, me.sessionToken);
    expect(on.body).toMatchObject({ enabled: true, consentVersion: 'auto-recharge-2026-12-06' });
    expect(await auditOf('billing.auto_recharge_on')).toEqual([expect.objectContaining({ detail: expect.objectContaining({ consentVersion: 'auto-recharge-2026-12-06', lowUsd: 10, targetUsd: 50 }) })]);
    expect(await auditOf('billing.card_saved')).toHaveLength(1);
  });

  it('after a build leaves free credits below the low mark: one off-session payment with an idempotency key, credits once, a receipt; the webhook adds nothing twice', async () => {
    const { me } = await withSavedCard();
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50, consent: true }, me.sessionToken);
    // A run that leaves $13 free: above the mark, no payment.
    expect((await buildRun(me.account.id, 'job-a-run-1', 20, 4)).autoRecharge).toMatchObject({ attempted: false });
    // $13 − $6 = $7 free: below $10 → refill to $50 = $43, limited to $25 a top-up in test mode (and $25 of test credits left).
    const settled = await buildRun(me.account.id, 'job-a-run-2', 10, 2);
    expect(settled.autoRecharge).toMatchObject({ attempted: true, status: 'succeeded', amountUsd: 25 });
    expect(settled.credits.availableUsd).toBe(32);
    const call = stripe.calls.find((entry) => entry.path === '/v1/payment_intents')!;
    const fields = Object.fromEntries(call.body.entries());
    expect(fields).toMatchObject({ amount: '2500', currency: 'usd', off_session: 'true', confirm: 'true', 'metadata[product]': 'manasites', 'metadata[kind]': 'auto_recharge', 'metadata[account_id]': me.account.id });
    expect(fields.customer).toMatch(/^cus_/);
    expect(fields.payment_method).toMatch(/^pm_/);
    expect(call.idempotencyKey).toBe(`recharge:${fields['metadata[attempt_id]']}`);
    const { ledger } = await credits(me.account.id);
    expect(ledger[0]).toMatchObject({ amountUsd: 25, note: 'Auto-recharge', kind: 'purchase', test: true });
    expect(t.sent.at(-1)).toMatchObject({ to: 'pilot@example.com', subject: '[Test] Auto-recharge: $25.00 of credits added' });
    // payment_intent.succeeded for the same payment: nothing twice.
    const intent = [...stripe.intents.values()].at(-1)!;
    expect((await send(t, intentEvent('payment_intent.succeeded', intent))).body).toMatchObject({ action: 'ignored', reason: 'auto-recharge already applied' });
    expect((await credits(me.account.id)).credits.balanceUsd).toBe(32);
    // Refunds work like a top-up's: the admin sees it among the purchases.
    expect((await t.admin('GET', `/accounts/${me.account.id}/topups`)).body.purchases[0]).toMatchObject({ item: 'auto_recharge', creditsUsd: 25 });
  });

  it('a declined card: the attempt fails, auto-recharge turns off, one email; payment_failed later changes nothing', async () => {
    const { me } = await withSavedCard();
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 20, targetUsd: 50, consent: true }, me.sessionToken);
    stripe.nextIntent = 'card_declined';
    const settled = await buildRun(me.account.id, 'job-b-run-1', 10, 2);
    expect(settled.autoRecharge).toMatchObject({ attempted: true, status: 'failed', reason: 'card_declined' });
    expect((await web(t, 'GET', '/auto-recharge', undefined, me.sessionToken)).body).toMatchObject({ enabled: false, offReason: 'the card payment did not go through', lastAttempt: { status: 'failed', amountUsd: 25 } });
    expect(t.sent.filter((mail) => /Auto-recharge is off/.test(mail.subject))).toHaveLength(1);
    const intent = [...stripe.intents.values()].at(-1)!;
    expect((await send(t, intentEvent('payment_intent.payment_failed', intent))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/already failed/) });
    expect(t.sent.filter((mail) => /Auto-recharge is off/.test(mail.subject))).toHaveLength(1);
    // A bank that asks the customer to confirm ends the same way.
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 20, targetUsd: 50, consent: true }, me.sessionToken);
    stripe.nextIntent = 'authentication_required';
    expect((await buildRun(me.account.id, 'job-b-run-2', 2, 0.1)).autoRecharge).toMatchObject({ status: 'failed', reason: 'authentication_required' });
    expect(t.sent.at(-1)!.text).toMatch(/your bank asked you to confirm the payment/);
  });

  it('a payment Stripe is still processing waits for payment_intent.succeeded; only one attempt runs at a time', async () => {
    const { me } = await withSavedCard();
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 20, targetUsd: 50, consent: true }, me.sessionToken);
    stripe.nextIntent = 'processing';
    expect((await buildRun(me.account.id, 'job-c-run-1', 10, 2)).autoRecharge).toMatchObject({ attempted: true, status: 'pending' });
    expect((await buildRun(me.account.id, 'job-c-run-2', 2, 0.1)).autoRecharge).toMatchObject({ attempted: false, reason: 'a payment is still in progress' });
    const intent = [...stripe.intents.values()].at(-1)!;
    Object.assign(intent, { status: 'succeeded', amount_received: intent.amount });
    expect((await send(t, intentEvent('payment_intent.succeeded', intent))).body).toMatchObject({ action: 'updated', reason: 'auto-recharge +$25.00' });
    expect((await web(t, 'GET', '/auto-recharge', undefined, me.sessionToken)).body.lastAttempt).toMatchObject({ status: 'succeeded' });
  });

  it('limits: payments per day, the test credit limit (turns it off), India-issued cards, and a card removed in Stripe', async () => {
    await withCloud({ ...ENV, STRIPE_AUTO_RECHARGE_PER_DAY: '1', STRIPE_TEST_CREDIT_LIMIT_USD: '200' }, async (cloud, fake) => {
      const [saveT, saveStripe] = [t, stripe];
      t = cloud; stripe = fake;
      try {
        const { me } = await withSavedCard();
        await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 20, targetUsd: 30, consent: true }, me.sessionToken);
        expect((await buildRun(me.account.id, 'job-d-run-1', 10, 3)).autoRecharge).toMatchObject({ status: 'succeeded' });
        expect((await buildRun(me.account.id, 'job-d-run-2', 30, 8)).autoRecharge).toMatchObject({ attempted: false, reason: 'daily limit (1 a day)' });
        t.advance(DAY);
        expect((await buildRun(me.account.id, 'job-d-run-3', 2, 0.1)).autoRecharge).toMatchObject({ status: 'succeeded' });
      } finally { t = saveT; stripe = saveStripe; }
    });

    // $25 bought + $25 by auto-recharge = the $50 test limit: the next time it turns off.
    const { me } = await withSavedCard();
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 20, targetUsd: 50, consent: true }, me.sessionToken);
    expect((await buildRun(me.account.id, 'job-e-run-1', 10, 2)).autoRecharge).toMatchObject({ status: 'succeeded', amountUsd: 25 });
    expect((await buildRun(me.account.id, 'job-e-run-2', 30, 10)).autoRecharge).toMatchObject({ attempted: false, reason: 'test credit limit reached' });
    expect((await web(t, 'GET', '/auto-recharge', undefined, me.sessionToken)).body).toMatchObject({ enabled: false, offReason: expect.stringMatching(/\$50 test credit limit/) });

    const india = await withSavedCard('india@example.com', { brand: 'visa', last4: '0003', country: 'IN' });
    expect((await web(t, 'GET', '/auto-recharge', undefined, india.me.sessionToken)).body).toMatchObject({ cardSupported: false });
    expect((await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50, consent: true }, india.me.sessionToken)).body.code).toBe('CARD_NOT_SUPPORTED');

    const removed = await withSavedCard('removed@example.com');
    await web(t, 'PUT', '/auto-recharge', { enabled: true, lowUsd: 10, targetUsd: 50, consent: true }, removed.me.sessionToken);
    const method = [...stripe.intents.values()].at(-1)!.payment_method as string;
    expect((await send(t, event('payment_method.detached', { id: method, object: 'payment_method' }))).body).toMatchObject({ action: 'updated', reason: 'saved card removed; auto-recharge is off' });
    expect((await web(t, 'GET', '/auto-recharge', undefined, removed.me.sessionToken)).body).toMatchObject({ enabled: false, card: null });
    // "Remove card" in Settings does the same.
    const other = await withSavedCard('other@example.com');
    expect((await web(t, 'PUT', '/auto-recharge', { removeCard: true }, other.me.sessionToken)).body).toMatchObject({ enabled: false, card: null });
  });

  it('a Checkout payment_intent.succeeded is not an auto-recharge; another product’s is not ours', async () => {
    expect((await send(t, event('payment_intent.succeeded', { id: 'pi_x', object: 'payment_intent', metadata: { product: 'manasites', kind: 'topup' } }))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/checkout payment/) });
    // The old mark (objects made before 2026-12-06) is ours too.
    expect((await send(t, event('payment_intent.succeeded', { id: 'pi_old', object: 'payment_intent', metadata: { product: 'vibeport', kind: 'topup' } }))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/checkout payment/) });
    expect((await send(t, event('payment_intent.succeeded', { id: 'pi_y', object: 'payment_intent', metadata: { product: 'manahouse' } }))).body).toMatchObject({ action: 'ignored', reason: 'not a Manasites object' });
  });
});

describe('go-live clean-up (D3)', () => {
  it('dry run first: lists test credits, test plans and saved test cards with a draft email; nothing changes', async () => {
    const pilot = await signIn('pilot@example.com');
    await t.admin('POST', `/accounts/${pilot.account.id}/credits`, { amountUsd: 5, note: 'Welcome' });
    await topUp(pilot, 25, { saveCard: true });
    await buildRun(pilot.account.id, 'job-f-run-1', 10, 1); // $3 spent
    await send(t, completed(stripe.checkout('solo-monthly', { email: 'pilot@example.com' })));
    const bystander = await signIn('real@example.com');
    await t.admin('POST', `/accounts/${bystander.account.id}/credits`, { amountUsd: 40 });

    const dry = (await t.admin('POST', '/billing/test-cleanup', {})).body;
    expect(dry).toMatchObject({ dryRun: true, run: null, totals: { accounts: 1, creditsRemovedUsd: 25, plansEnded: 1, cardsForgotten: 1, skipped: 0, emailsSent: 0 } });
    expect(dry.accounts[0]).toMatchObject({
      email: 'pilot@example.com', testCreditsUsd: 25, freeUsd: 27, removeUsd: 25, autoRechargeOff: true, forgetCustomer: true,
      plan: { before: { plan: 'desktop_solo' }, after: { plan: 'web', seats: 1, status: 'active', expiresAt: null } },
      draft: { to: 'pilot@example.com', subject: 'Manasites: the payment test is over', text: expect.stringMatching(/removed the test credits that were left on your account \(\$25\.00\)/) },
    });
    expect((await credits(pilot.account.id)).credits.balanceUsd).toBe(27);
    expect((await t.admin('POST', '/billing/test-cleanup', { dryRun: false })).body.code).toBe('CONFIRM_NEEDED');
    expect(t.sent.filter((mail) => /payment test is over/.test(mail.subject))).toHaveLength(0);
  });

  it('the real run removes what is left of the test credits (never more than is free), ends test plans, forgets test cards, emails only when asked; a second run removes nothing twice', async () => {
    const pilot = await signIn('pilot@example.com');
    await t.admin('POST', `/accounts/${pilot.account.id}/credits`, { amountUsd: 5, note: 'Welcome' });
    await topUp(pilot, 25, { saveCard: true });
    await buildRun(pilot.account.id, 'job-g-run-1', 30, 8); // $24 spent: $6 free
    await send(t, completed(stripe.checkout('solo-monthly', { email: 'pilot@example.com' })));
    const running = await signIn('busy@example.com');
    await topUp(running, 10);
    await web(t, 'POST', `/accounts/${running.account.id}/credits/hold`, { ref: 'job-h-run-1', amountUsd: 5 });

    const result = (await t.admin('POST', '/billing/test-cleanup', { dryRun: false, confirm: 'remove test data', sendEmails: true })).body;
    expect(result).toMatchObject({ dryRun: false, totals: { accounts: 2, creditsRemovedUsd: 6, plansEnded: 1, skipped: 1, emailsSent: 1 } });
    expect(result.accounts.find((entry: Obj) => entry.email === 'busy@example.com')).toMatchObject({ skipped: expect.stringMatching(/a build is running/) });
    expect((await credits(pilot.account.id)).credits.balanceUsd).toBe(0);
    expect((await credits(pilot.account.id)).ledger[0]).toMatchObject({ amountUsd: -6, kind: 'adjust', note: 'Test credits removed: the payment test is over', test: true });
    const account = (await t.admin('GET', '/accounts?email=pilot@example.com')).body.accounts[0];
    expect(account).toMatchObject({ plan: 'web', seats: 1, status: 'active', expiresAt: null, stripe: { subscriptionId: null, customerId: null, status: 'test ended' } });
    expect(account.autoRecharge).toMatchObject({ enabled: false, card: null });
    expect(t.sent.filter((mail) => /payment test is over/.test(mail.subject)).map((mail) => mail.to)).toEqual(['pilot@example.com']);
    expect(await auditOf('billing.test_cleanup')).toHaveLength(1);
    // Again: nothing left for the pilot (the welcome credits are not test credits).
    await t.admin('POST', `/accounts/${pilot.account.id}/credits`, { amountUsd: 7, note: 'Real credits later' });
    const again = (await t.admin('POST', '/billing/test-cleanup', { dryRun: true })).body;
    expect(again.accounts.find((entry: Obj) => entry.email === 'pilot@example.com')).toBeUndefined();
    expect((await credits(pilot.account.id)).credits.balanceUsd).toBe(7);
  });
});

describe('migration 10', () => {
  it('upgrades a version-9 database: test marks on credits from test sessions, auto-recharge tables; running it again changes nothing', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'cloud-m10-'));
    const file = path.join(dir, 'cloud.db');
    try {
      const fresh = new CloudDb(file);
      const account = fresh.createAccount('pilot@example.com', { plan: 'web', seats: 1 }, START);
      const checkout = fresh.sql.prepare(`INSERT INTO stripe_checkouts (session_id, account_id, catalog_key, price_id, kind, outcome, livemode, customer_id, subscription_id, payment_intent_id, credits_micros, applied_at, applied_by)
        VALUES (?, ?, 'topup', 'price_data', 'credits', 'updated', ?, 'cus_1', NULL, ?, ?, ?, 'webhook')`);
      checkout.run('cs_test_a', account.id, 0, 'pi_a', 25_000_000, START);
      checkout.run('cs_live_b', account.id, 1, 'pi_b', 10_000_000, START);
      const ledger = fresh.sql.prepare("INSERT INTO credit_ledger (account_id, amount_micros, kind, ref, note, created_at) VALUES (?, ?, ?, ?, 'x', ?)");
      ledger.run(account.id, 25_000_000, 'purchase', 'stripe-session:cs_test_a', START);
      ledger.run(account.id, -5_000_000, 'refund', 'stripe-reversal:cs_test_a:refund:500', START);
      ledger.run(account.id, 10_000_000, 'purchase', 'stripe-session:cs_live_b', START);
      ledger.run(account.id, 3_000_000, 'grant', 'admin:welcome', START);
      fresh.close();
      const old = new DatabaseSync(file);
      old.exec('DROP TABLE auto_recharge_attempts; DROP TABLE auto_recharge; ALTER TABLE credit_ledger DROP COLUMN test; PRAGMA user_version = 9;');
      old.close();

      const db = new CloudDb(file);
      expect(Number((db.sql.prepare('PRAGMA user_version').get() as { user_version: number }).user_version)).toBe(11); // 11 (build heartbeats, D2) on top
      const marks = db.sql.prepare('SELECT ref, test FROM credit_ledger ORDER BY id').all() as Obj[];
      expect(marks.map((row) => [row.ref, row.test])).toEqual([
        ['stripe-session:cs_test_a', 1], ['stripe-reversal:cs_test_a:refund:500', 1], ['stripe-session:cs_live_b', 0], ['admin:welcome', 0],
      ]);
      const tables = (db.sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Obj[]).map((row) => row.name);
      expect(tables).toEqual(expect.arrayContaining(['auto_recharge', 'auto_recharge_attempts']));
      db.close();
      const again = new DatabaseSync(file);
      again.exec('PRAGMA user_version = 9;');
      again.close();
      const reopened = new CloudDb(file);
      expect(Number((reopened.sql.prepare('SELECT COUNT(*) AS n FROM credit_ledger WHERE test = 1').get() as { n: number }).n)).toBe(2);
      reopened.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
