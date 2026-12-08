// In-app credit top-ups (src/billing/topups.ts) against a fake Stripe API: no network, no real keys.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ENV as STRIPE_ENV, FakeStripe, completed, disputeEvent, event, refundEvent, send, type Obj } from './fake-stripe';
import { startTestCloud, type TestCloud } from './helpers';

const SERVICE = 'svc-test-token-0123456789abcdef0123456789';
const ENV = { ...STRIPE_ENV, HOSTED_SERVICE_TOKEN: SERVICE, CLOUD_APP_URL: 'https://app.example.test' };

let t: TestCloud;
let stripe: FakeStripe;
beforeEach(async () => { stripe = new FakeStripe(); t = await startTestCloud(ENV, { stripeFetch: stripe.fetch }); });
afterEach(async () => { await t.close(); });

const web = (cloud: TestCloud, method: string, route: string, body?: unknown, session?: string) =>
  cloud.call(method, `/v1/web${route}`, body, { Authorization: `Bearer ${SERVICE}`, 'X-Manasites-Client-IP': '203.0.113.7', ...(session ? { 'X-Manasites-Session': session } : {}) });

async function signIn(email: string, cloud: TestCloud = t) {
  await web(cloud, 'POST', '/auth/start', { email });
  const verified = await web(cloud, 'POST', '/auth/verify', { email, code: cloud.lastCode(email), userAgent: 'vitest' });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return verified.body as { sessionToken: string; account: { id: string } };
}

const sessionFields = (index = -1) => {
  const calls = stripe.calls.filter((call) => call.path === '/v1/checkout/sessions');
  return Object.fromEntries(calls.at(index)!.body.entries());
};
const credits = async (id: string, cloud: TestCloud = t) => (await web(cloud, 'GET', `/accounts/${id}/credits`)).body.credits as Obj;

/** Signs in, opens a top-up of `usd`, pays it in the fake Stripe and confirms it. */
async function buy(usd: number, email = 'buyer@example.com') {
  const me = await signIn(email);
  const started = await web(t, 'POST', '/topups', { amountUsd: usd, startNow: true }, me.sessionToken);
  expect(started.status, JSON.stringify(started.body)).toBe(200);
  stripe.pay(started.body.sessionId);
  const confirmed = await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, me.sessionToken);
  expect(confirmed.body).toMatchObject({ status: 'paid', applied: true, creditsUsd: usd });
  return { ...me, sessionId: started.body.sessionId as string, session: stripe.sessions.get(started.body.sessionId)! };
}

describe('top-up options and checkout', () => {
  it('lists the presets and limits; off without a Stripe key', async () => {
    expect((await web(t, 'GET', '/topups')).body).toEqual({ enabled: true, presetsUsd: [25, 50, 100, 250], minUsd: 10, maxUsd: 1000, currency: 'usd', testMode: true, testLimitUsd: 100000 });
    const off = await startTestCloud({ HOSTED_SERVICE_TOKEN: SERVICE });
    try {
      expect((await web(off, 'GET', '/topups')).body.enabled).toBe(false);
      const me = await signIn('a@example.com', off);
      expect((await web(off, 'POST', '/topups', { amountUsd: 25, startNow: true }, me.sessionToken)).status).toBe(503);
    } finally { await off.close(); }
  });

  it('needs a signed-in person and a whole amount from $10 to $1,000', async () => {
    expect((await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true })).body.code).toBe('SIGNED_OUT');
    const me = await signIn('buyer@example.com');
    for (const amountUsd of [5, 10.5, 1001, '', 'ten', null]) {
      expect((await web(t, 'POST', '/topups', { amountUsd, startNow: true }, me.sessionToken)).body).toMatchObject({ code: 'BAD_AMOUNT', minUsd: 10, maxUsd: 1000 });
    }
    expect(stripe.calls).toHaveLength(0);
  });

  it('needs the "make the credits usable now" box ticked (EU/UK consent): no Stripe call without it', async () => {
    const me = await signIn('buyer@example.com');
    for (const startNow of [undefined, false, 'yes', 1]) {
      expect((await web(t, 'POST', '/topups', { amountUsd: 25, startNow }, me.sessionToken)).body).toMatchObject({ code: 'START_NOW_NEEDED' });
    }
    expect(stripe.calls).toHaveLength(0);
  });

  it('opens Checkout for the signed-in account: its own Stripe customer (made once), the server-set amount, no promotion codes', async () => {
    const me = await signIn('buyer@example.com');
    const started = await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, me.sessionToken);
    expect(started.body.url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    const [customerCall] = stripe.calls;
    expect(customerCall).toMatchObject({ path: '/v1/customers', idempotencyKey: `manasites-customer:${me.account.id}` });
    expect(Object.fromEntries(customerCall.body.entries())).toMatchObject({ email: 'buyer@example.com', 'metadata[product]': 'manasites', 'metadata[account_id]': me.account.id });
    const customer = [...stripe.customers.keys()][0];
    expect(sessionFields()).toMatchObject({
      mode: 'payment', customer, client_reference_id: me.account.id,
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': '2500',
      'line_items[0][price_data][product_data][name]': 'Manasites credits',
      'metadata[product]': 'manasites', 'metadata[kind]': 'topup', 'metadata[account_id]': me.account.id, 'metadata[credits_usd]': '25', 'metadata[start_now]': 'yes',
      'payment_intent_data[metadata][account_id]': me.account.id,
      success_url: 'https://app.example.test/?topup={CHECKOUT_SESSION_ID}#settings', cancel_url: 'https://app.example.test/?topup=cancelled#settings',
      'custom_text[submit][message]': expect.stringMatching(/refund of unused credits within 14 days/),
    });
    const fields = sessionFields();
    expect(fields.allow_promotion_codes).toBeUndefined();
    expect(fields.customer_email).toBeUndefined();
    expect(fields['automatic_tax[enabled]']).toBeUndefined();
    expect(fields['tax_id_collection[enabled]']).toBeUndefined();
    expect(stripe.calls.at(-1)!.idempotencyKey).toMatch(/^manasites-/);
    // A second top-up uses the same customer.
    await web(t, 'POST', '/topups', { amountUsd: 100, startNow: true }, me.sessionToken);
    expect(stripe.calls.filter((call) => call.path === '/v1/customers')).toHaveLength(1);
    expect(sessionFields()).toMatchObject({ customer, 'line_items[0][price_data][unit_amount]': '10000' });
  });

  it('a stored customer Stripe no longer knows is replaced once', async () => {
    const me = await signIn('buyer@example.com');
    await web(t, 'POST', '/topups', { amountUsd: 50, startNow: true }, me.sessionToken);
    const first = [...stripe.customers.keys()][0];
    stripe.customers.clear(); // deleted in Stripe, or made with the other mode's key
    const started = await web(t, 'POST', '/topups', { amountUsd: 50, startNow: true }, me.sessionToken);
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    const made = [...stripe.customers.keys()];
    expect(made).toHaveLength(1);
    expect(made[0]).not.toBe(first);
    expect(sessionFields()).toMatchObject({ customer: made[0] });
    expect((await t.admin('GET', `/accounts?email=buyer@example.com`)).body.accounts[0].stripe.customerId).toBe(made[0]);
  });

  it('with STRIPE_AUTOMATIC_TAX=1, tax goes on top: the credits are the amount before tax', async () => {
    await t.close();
    stripe = new FakeStripe();
    t = await startTestCloud({ ...ENV, STRIPE_AUTOMATIC_TAX: '1', STRIPE_TAX_CODE: 'txcd_10105002' }, { stripeFetch: stripe.fetch });
    const me = await signIn('buyer@example.com');
    const started = await web(t, 'POST', '/topups', { amountUsd: 50, startNow: true }, me.sessionToken);
    expect(sessionFields()).toMatchObject({ 'automatic_tax[enabled]': 'true', 'customer_update[address]': 'auto', 'line_items[0][price_data][tax_behavior]': 'exclusive', 'line_items[0][price_data][product_data][tax_code]': 'txcd_10105002', 'tax_id_collection[enabled]': 'true' });
    stripe.pay(started.body.sessionId, { taxCents: 450 });
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, me.sessionToken)).body).toMatchObject({ applied: true, creditsUsd: 50, credits: { balanceUsd: 50 } });
  });
});

describe('paid top-ups', () => {
  it('grant to the signed-in account (not the Checkout email), once: confirm and webhook in any order', async () => {
    const { account, sessionId, session } = await buy(25);
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 25 });
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'ignored', reason: 'checkout already applied' });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 25 });
    // Nobody got an account from the email typed at Checkout.
    expect((await t.admin('GET', '/accounts?email=someone-else@example.com')).body.accounts).toHaveLength(0);
    const purchases = (await t.admin('GET', `/purchases?account=${account.id}`)).body;
    expect(JSON.stringify(purchases)).toContain(sessionId);
    // One confirmation email, to the account (never the Checkout email), with the consent and refund rule.
    const mails = t.sent.filter((mail) => /credits added/.test(mail.subject));
    // A test key: the email says it is a test (live mode has no "[Test]" and no test line).
    expect(mails.map((mail) => [mail.to, mail.subject])).toEqual([['buyer@example.com', '[Test] $25.00 of credits added to your Manasites account']]);
    expect(mails[0].text).toMatch(/^Test mode: no real money was taken\./);
    expect(mails[0].text).toMatch(/usable straight away/);
    expect(mails[0].text).toMatch(/Within 14 days of buying, you can ask for a refund of the credits you have not used/);
  });

  it('the webhook alone grants it too; only the buyer may confirm (404 for another account); unpaid is pending', async () => {
    const me = await signIn('buyer@example.com');
    const other = await signIn('other@example.com');
    const started = await web(t, 'POST', '/topups', { amountUsd: 40, startNow: true }, me.sessionToken);
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, me.sessionToken)).body).toMatchObject({ status: 'pending', applied: false });
    const session = stripe.pay(started.body.sessionId);
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, other.sessionToken)).status).toBe(404);
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'updated', reason: 'top-up +$40.00' });
    expect(await credits(me.account.id)).toMatchObject({ balanceUsd: 40 });
    expect(await credits(other.account.id)).toMatchObject({ balanceUsd: 0 });
    expect(t.sent.filter((mail) => /credits added/.test(mail.subject)).map((mail) => mail.to)).toEqual(['buyer@example.com']);
    expect((await web(t, 'POST', '/topups/confirm', { sessionId: started.body.sessionId }, me.sessionToken)).body).toMatchObject({ status: 'paid', applied: true, creditsUsd: 40 });
    expect(await credits(me.account.id)).toMatchObject({ balanceUsd: 40 });
  });

  it('a session whose paid amount does not match its top-up grants nothing', async () => {
    const me = await signIn('buyer@example.com');
    const started = await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, me.sessionToken);
    const session = stripe.pay(started.body.sessionId);
    session.metadata.credits_usd = '250';
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'ignored', reason: 'the paid amount does not match the top-up' });
    expect(await credits(me.account.id)).toMatchObject({ balanceUsd: 0 });
  });
});

describe('refunds and disputes of top-ups', () => {
  it('admin refund: only unused, unheld credits, in proportion; the later charge.refunded takes nothing twice', async () => {
    const { account, sessionId, session, sessionToken } = await buy(25);
    expect((await web(t, 'POST', `/accounts/${account.id}/credits/hold`, { ref: 'run-1', amountUsd: 10 })).status).toBe(200);
    expect((await t.admin('GET', `/accounts/${account.id}/topups`)).body).toMatchObject({ paused: false, purchases: [{ sessionId, creditsUsd: 25, refundableUsd: 15, status: 'paid' }] });
    const refunded = await t.admin('POST', `/accounts/${account.id}/topups/${sessionId}/refund`, {});
    expect(refunded.body, JSON.stringify(refunded.body)).toMatchObject({ refundedCreditsUsd: 15, refundUsd: 15, credits: { balanceUsd: 10, availableUsd: 0 } });
    const refundCall = stripe.calls.find((call) => call.path === '/v1/refunds')!;
    expect(Object.fromEntries(refundCall.body.entries())).toMatchObject({ payment_intent: session.payment_intent, amount: '1500', 'metadata[product]': 'manasites' });
    expect(refundCall.idempotencyKey).toMatch(new RegExp(`^stripe-reversal:${sessionId}:admin:`));
    // Stripe's charge.refunded comes after: the credits were already taken back.
    expect((await send(t, refundEvent(stripe.chargeOf(session)))).body).toMatchObject({ action: 'ignored', reason: 'nothing left to take back' });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 10 });
    expect((await t.admin('POST', `/accounts/${account.id}/topups/${sessionId}/refund`, {})).body.code).toBe('NOTHING_TO_REFUND');
    void sessionToken;
  });

  it('a refund Stripe refuses gives the credits back; a later refund.failed gives back once', async () => {
    const { account, sessionId, session } = await buy(30);
    stripe.failNextRefund = 'charge_already_refunded';
    expect((await t.admin('POST', `/accounts/${account.id}/topups/${sessionId}/refund`, { amountUsd: 10 })).body.code).toBe('STRIPE_ERROR');
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 30 });
    expect((await t.admin('POST', `/accounts/${account.id}/topups/${sessionId}/refund`, { amountUsd: 10 })).body).toMatchObject({ refundedCreditsUsd: 10, refundUsd: 10 });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 20 });
    const refund = [...stripe.refunds.values()][0];
    refund.status = 'failed';
    expect((await send(t, event('refund.failed', { ...refund }))).body).toMatchObject({ action: 'updated', reason: 'refund failed: +$10.00 of credits back' });
    expect((await send(t, event('charge.refund.updated', { ...refund }))).body).toMatchObject({ action: 'ignored', reason: 'credits already given back' });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 30 });
    void session;
  });

  it('a dispute takes the credits back (even if spent) and pauses top-ups and builds; a won dispute gives them back', async () => {
    const { account, session, sessionToken } = await buy(25);
    expect((await web(t, 'POST', `/accounts/${account.id}/credits/hold`, { ref: 'run-1', amountUsd: 10 })).status).toBe(200);
    expect((await web(t, 'POST', `/accounts/${account.id}/credits/settle`, { ref: 'run-1', engineUsd: 2 })).body.credits).toMatchObject({ balanceUsd: 19 });
    const charge = stripe.chargeOf(session);
    expect((await send(t, disputeEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'credits disputed −$25.00; top-ups and new builds are paused' });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: -6 });
    expect((await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, sessionToken)).body.code).toBe('ACCOUNT_PAUSED');
    expect((await web(t, 'POST', `/accounts/${account.id}/credits/hold`, { ref: 'run-2', amountUsd: 1 })).body.code).toBe('ACCOUNT_PAUSED');
    expect((await send(t, event('charge.dispute.closed', stripe.dispute(charge, 'won')))).body).toMatchObject({ action: 'updated', reason: 'dispute won: +$25.00 of credits back; the pause ends' });
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 19 });
    expect((await web(t, 'POST', `/accounts/${account.id}/credits/hold`, { ref: 'run-2', amountUsd: 1 })).status).toBe(200);
  });

  it('a lost dispute keeps the pause until an admin clears it', async () => {
    const { account, session, sessionToken } = await buy(25);
    const charge = stripe.chargeOf(session);
    await send(t, disputeEvent(charge));
    expect((await send(t, event('charge.dispute.closed', stripe.dispute(charge, 'lost')))).body).toMatchObject({ action: 'ignored', reason: 'dispute lost; the account stays paused until an admin clears it' });
    expect((await t.admin('GET', `/accounts/${account.id}/topups`)).body).toMatchObject({ paused: true, purchases: [{ refundableUsd: 0, status: 'disputed' }] });
    expect((await t.admin('POST', `/accounts/${account.id}/clear-dispute`, {})).body).toEqual({ cleared: 1, paused: false });
    expect((await web(t, 'POST', '/topups', { amountUsd: 25, startNow: true }, sessionToken)).status).toBe(200);
    expect(await credits(account.id)).toMatchObject({ balanceUsd: 0 });
  });
});

describe('admin grants with a ref', () => {
  it('apply once: a retried approve adds nothing twice', async () => {
    const me = await signIn('buyer@example.com');
    const grant = () => t.admin('POST', `/accounts/${me.account.id}/credits`, { amountUsd: 20, note: 'Credit request approved', ref: 'credit-request:cr_abc123' });
    expect((await grant()).body).toMatchObject({ duplicate: false, credits: { balanceUsd: 20 } });
    expect((await grant()).body).toMatchObject({ duplicate: true, credits: { balanceUsd: 20 } });
    expect((await t.admin('POST', `/accounts/${me.account.id}/credits`, { amountUsd: 5, ref: 'bad ref!' })).status).toBe(400);
    expect((await t.admin('POST', `/accounts/${me.account.id}/credits`, { amountUsd: 5 })).body).toMatchObject({ duplicate: false, credits: { balanceUsd: 25 } });
  });
});
