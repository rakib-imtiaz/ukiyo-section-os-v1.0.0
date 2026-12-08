// Stripe billing (src/billing) against a fake Stripe API: no network, no real keys.
import { generateKeyPairSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CloudContext } from '../src/context';
import { parseCatalog, stripeSignatureHeader, stripeStartupWarnings, verifyStripeSignature } from '../src/billing';
import { isOurStripeObject, isOurStripeTag, OLD_STRIPE_PRODUCT_TAGS, STRIPE_PRODUCT_TAG } from '../src/billing/stripe';
import { CATALOG, DAY, ENV, FakeStripe, KEY, PERIOD_END, WHSEC, completed, disputeEvent, event, iso, refundEvent, sec, send, subscriptionEvent, type Obj } from './fake-stripe';
import { MINUTE, START, startTestCloud, type TestCloud } from './helpers';

const PRODUCTION = {
  NODE_ENV: 'production',
  CLOUD_SIGNING_KEY: generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  RESEND_API_KEY: 're_test_only',
  MAIL_FROM: 'Manasites <login@example.com>',
};

let t: TestCloud;
let stripe: FakeStripe;
beforeEach(async () => { stripe = new FakeStripe(); t = await startTestCloud(ENV, { stripeFetch: stripe.fetch }); });
afterEach(async () => { await t.close(); });

async function withCloud(env: Record<string, string>, run: (cloud: TestCloud, fake: FakeStripe) => Promise<void>) {
  const fake = new FakeStripe();
  const cloud = await startTestCloud(env, { stripeFetch: fake.fetch });
  try { await run(cloud, fake); } finally { await cloud.close(); }
}

const accountOf = async (cloud: TestCloud, email = 'buyer@example.com') => (await cloud.admin('GET', `/accounts?email=${email}`)).body.accounts[0] as Obj | undefined;
const account = (email?: string) => accountOf(t, email);
const balance = async (cloud: TestCloud = t, email = 'buyer@example.com') => (await accountOf(cloud, email))?.credits.balanceUsd as number | undefined;
const auditOf = async (action: string) => ((await t.admin('GET', '/audit?limit=300')).body.entries as Obj[]).filter((entry) => entry.action === action);
const confirm = (sessionId: string, cloud: TestCloud = t) => cloud.call('POST', '/v1/billing/confirm', { sessionId });

describe('Stripe-Signature', () => {
  const raw = Buffer.from('{"id":"evt_1"}');
  it('accepts a good signature, refuses a wrong, stale or missing one, and takes any matching v1', () => {
    const good = stripeSignatureHeader(raw, WHSEC, START);
    expect(verifyStripeSignature(raw, good, [WHSEC], START)).toBe('ok');
    expect(verifyStripeSignature(raw, good, [WHSEC], START + 4 * MINUTE)).toBe('ok');
    expect(verifyStripeSignature(raw, stripeSignatureHeader(raw, 'whsec_other', START), [WHSEC], START)).toBe('mismatch');
    expect(verifyStripeSignature(Buffer.from('{"id":"evt_2"}'), good, [WHSEC], START)).toBe('mismatch');
    expect(verifyStripeSignature(raw, good, [WHSEC], START + 6 * MINUTE)).toBe('stale');
    expect(verifyStripeSignature(raw, good, [WHSEC], START - 6 * MINUTE)).toBe('stale');
    expect(verifyStripeSignature(raw, '', [WHSEC], START)).toBe('missing');
    expect(verifyStripeSignature(raw, `t=${sec(START)}`, [WHSEC], START)).toBe('missing');
    // Several v1 values (Stripe sends one per active secret): any match counts.
    const [t1, v1] = good.split(',');
    expect(verifyStripeSignature(raw, `${t1},v1=${'0'.repeat(64)},${v1},v0=abc`, [WHSEC], START)).toBe('ok');
    // During a secret roll the Cloud may hold two secrets.
    expect(verifyStripeSignature(raw, good, ['whsec_new', WHSEC], START)).toBe('ok');
  });

  it('the webhook refuses bad and stale signatures (401) and answers 503 without its secrets', async () => {
    const session = stripe.checkout('starter');
    const payload = completed(session);
    expect((await send(t, payload, { secret: 'whsec_wrong' })).body).toMatchObject({ code: 'BAD_SIGNATURE' });
    const stale = await send(t, payload, { at: t.now() - 10 * MINUTE });
    expect(stale).toMatchObject({ status: 401, body: { code: 'BAD_SIGNATURE', message: expect.stringMatching(/too old/) } });
    expect((await send(t, payload, { header: '' })).status).toBe(401);
    expect(await account()).toBeUndefined();
    expect(stripe.calls).toHaveLength(0);
    expect((await send(t, payload)).body).toMatchObject({ ok: true, action: 'created' });
    await withCloud({ ...ENV, STRIPE_WEBHOOK_SECRET: '' }, async (bare) => { expect((await send(bare, payload)).status).toBe(503); });
  });
});

describe('checkout links', () => {
  const open = (cloud: TestCloud, path: string, headers: Record<string, string> = {}) => fetch(`${cloud.base}/v1/billing/checkout/${path}`, { redirect: 'manual', headers });

  it('a desktop plan opens a subscription Checkout Session and answers 303 to Stripe', async () => {
    const response = await open(t, 'solo-monthly?email=Buyer@Example.com');
    expect(response.status).toBe(303);
    const [call] = stripe.calls;
    expect(call).toMatchObject({ method: 'POST', path: '/v1/checkout/sessions', auth: `Bearer ${KEY}`, version: '2024-06-20' });
    const fields = Object.fromEntries(call.body.entries());
    expect(response.headers.get('location')).toBe(`https://checkout.stripe.com/c/pay/${[...stripe.sessions.keys()][0]}`);
    expect(fields).toMatchObject({
      mode: 'subscription', 'line_items[0][price]': 'price_SoloM', 'line_items[0][quantity]': '1', client_reference_id: 'solo-monthly',
      'metadata[product]': 'manasites', 'metadata[catalog_key]': 'solo-monthly', 'subscription_data[metadata][product]': 'manasites',
      allow_promotion_codes: 'true', customer_email: 'buyer@example.com',
      success_url: 'http://127.0.0.1:5199/thanks.html?session_id={CHECKOUT_SESSION_ID}', cancel_url: 'http://127.0.0.1:5199/#pricing',
    });
    expect(fields['payment_intent_data[metadata][product]']).toBeUndefined();
  });

  it('a one-time license opens a payment session (no email means no prefill); a credit pack is sold in the web app only (410)', async () => {
    const pack = await open(t, 'starter');
    expect(pack.status).toBe(410);
    expect(await pack.json()).toMatchObject({ code: 'BUY_IN_APP', message: expect.stringMatching(/Settings → Credits/) });
    expect(stripe.calls).toHaveLength(0);
    expect((await open(t, 'agency-license')).status).toBe(303);
    const [license] = stripe.calls.map((call) => Object.fromEntries(call.body.entries()));
    expect(license).toMatchObject({ mode: 'payment', 'line_items[0][price]': 'price_AgencyLic', 'metadata[catalog_key]': 'agency-license', 'payment_intent_data[metadata][product]': 'manasites', customer_creation: 'always' });
    expect(license.customer_email).toBeUndefined();
    expect(license['subscription_data[metadata][product]']).toBeUndefined();
    expect(stripe.calls[0].idempotencyKey).toMatch(/^manasites-/);
  });

  it('an unknown key is 404 (plain text for a browser); no key configured is 503; a Stripe error is 502', async () => {
    const json = await open(t, 'platinum');
    expect(json.status).toBe(404);
    expect(await json.json()).toMatchObject({ code: 'NOT_FOUND', message: expect.stringMatching(/not on sale/) });
    const browser = await open(t, 'platinum', { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' });
    expect(browser.status).toBe(404);
    expect(browser.headers.get('content-type')).toMatch(/^text\/plain/);
    expect(await browser.text()).toMatch(/^That plan or pack is not on sale/);
    expect(stripe.calls).toHaveLength(0);
    await withCloud({ ...ENV, STRIPE_SECRET_KEY: '' }, async (off) => { expect((await open(off, 'agency-license')).status).toBe(503); });
    await withCloud({ ...ENV, STRIPE_SECRET_KEY: 'sk_test_revoked' }, async (revoked) => {
      const failed = await open(revoked, 'agency-license');
      expect(failed.status).toBe(502);
      expect(await failed.json()).toMatchObject({ code: 'STRIPE_ERROR' });
    });
  });

  it('GET /v1/billing/catalog lists what is on sale (no price ids), with CORS for the landing page only', async () => {
    const response = await fetch(`${t.base}/v1/billing/catalog`, { headers: { Origin: 'http://127.0.0.1:5199' } });
    expect(response.headers.get('access-control-allow-origin')).toBe('http://127.0.0.1:5199');
    const body = await response.json() as Obj;
    // testMode: the key is a test key, so the landing page keeps its prices hidden unless ?pilot=1 (D4).
    expect(body).toMatchObject({ enabled: true, testMode: true, items: { 'solo-monthly': { kind: 'subscription', plan: 'desktop_solo', seats: 1 }, 'agency-license': { kind: 'license', days: 365 } } });
    // Credit packs are sold in the web app only (billing/topups.ts).
    expect(body.items.starter).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/price_/);
    const other = await fetch(`${t.base}/v1/billing/catalog`, { headers: { Origin: 'https://evil.example' } });
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
    const preflight = await fetch(`${t.base}/v1/billing/confirm`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5199', 'Access-Control-Request-Method': 'POST' } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('http://localhost:5199');
    expect(preflight.headers.get('access-control-allow-methods')).toMatch(/POST/);
    await withCloud({ ...ENV, STRIPE_SECRET_KEY: '' }, async (off) => {
      expect((await off.call('GET', '/v1/billing/catalog')).body).toEqual({ enabled: false, testMode: false, items: {} });
    });
  });
});

describe('paid checkouts', () => {
  it('checkout.session.completed creates the account with the plan and seats, from the session read back from Stripe', async () => {
    const session = stripe.checkout('studio-monthly');
    expect((await send(t, completed(session))).body).toMatchObject({ ok: true, action: 'created' });
    expect(await account()).toMatchObject({
      email: 'buyer@example.com', plan: 'desktop_studio', seats: 3, status: 'active', usable: true, desktop: true, source: 'stripe',
      expiresAt: iso(PERIOD_END + 7 * DAY),
      stripe: { subscriptionId: session.subscription, sessionId: session.id, customerId: session.customer, priceId: 'price_StudioM', status: 'active', paidThrough: iso(PERIOD_END) },
    });
    const read = stripe.calls.find((call) => call.path === `/v1/checkout/sessions/${session.id}`)!;
    expect([...read.query.values()]).toEqual(expect.arrayContaining(['line_items', 'subscription']));
    // The new customer can sign in to the desktop app right away.
    expect((await t.signIn('buyer@example.com', { fingerprint: 'a'.repeat(64) })).status).toBe(200);
  });

  it('a credit pack creates a web account with the credits and nothing else', async () => {
    const session = stripe.checkout('starter', { email: 'packs@example.com' });
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'created', reason: 'credit pack +$100.00' });
    expect(await account('packs@example.com')).toMatchObject({ plan: 'web', seats: 1, desktop: false, expiresAt: null, credits: { balanceUsd: 100 } });
  });

  it('an unpaid session grants nothing, whatever the event body says; async_payment_succeeded applies it later', async () => {
    const session = stripe.checkout('growth', { paid: false });
    const early = await send(t, completed(session));
    expect(early.body).toMatchObject({ action: 'ignored', reason: 'not paid (payment status: unpaid)' });
    expect(await account()).toBeUndefined();
    stripe.sessions.get(session.id)!.payment_status = 'paid';
    expect((await send(t, completed(session, 'checkout.session.async_payment_succeeded'))).body).toMatchObject({ action: 'created' });
    expect(await balance()).toBe(330);
  });

  it('a replayed event and a second event for the same session never grant twice', async () => {
    const session = stripe.checkout('starter');
    const payload = completed(session);
    expect((await send(t, payload)).body.action).toBe('created');
    expect((await send(t, payload)).body).toMatchObject({ action: 'ignored', duplicate: true });
    expect((await send(t, completed(session, 'checkout.session.async_payment_succeeded'))).body).toMatchObject({ action: 'ignored', reason: 'checkout already applied' });
    expect(await balance()).toBe(100);
    const audited = await auditOf('billing.stripe.checkout.session.completed');
    expect(audited.map((entry) => entry.detail.duplicate)).toEqual([true, false]);
  });

  it('the webhook and the confirm route apply one session once, in either order', async () => {
    const first = stripe.checkout('starter');
    const confirmed = await confirm(first.id);
    expect(confirmed.body).toMatchObject({ status: 'paid', applied: true, held: false, kind: 'credits', key: 'starter', creditsUsd: 100, email: 'b•••@example.com' });
    expect((await send(t, completed(first))).body).toMatchObject({ action: 'ignored', reason: 'checkout already applied' });
    expect((await confirm(first.id)).body).toMatchObject({ status: 'paid', applied: true });
    expect(await balance()).toBe(100);

    const second = stripe.checkout('starter');
    expect((await send(t, completed(second))).body.action).toBe('updated');
    expect((await confirm(second.id)).body).toMatchObject({ status: 'paid', applied: true });
    expect(await balance()).toBe(200);
  });

  it('confirm says pending for an unpaid session and 404 for unknown or foreign sessions', async () => {
    expect((await confirm(stripe.checkout('starter', { paid: false }).id)).body).toEqual({ status: 'pending', applied: false });
    expect((await confirm('cs_test_doesnotexist')).status).toBe(404);
    expect((await confirm(stripe.checkout('starter', { metadata: { workspace: 'manahouse' } }).id)).status).toBe(404);
    expect((await t.call('POST', '/v1/billing/confirm', { sessionId: '../../v1/charges/ch_1' })).status).toBe(400);
    expect(await account()).toBeUndefined();
  });
});

describe('only Manasites objects count (shared Stripe account)', () => {
  // The mark is "manasites" since 2026-12-06. Objects already in Stripe carry the old "vibeport" mark.
  it('the mark: new objects get "manasites"; "manasites" and the old "vibeport" are ours, nothing else is', () => {
    expect(STRIPE_PRODUCT_TAG).toBe('manasites');
    expect(OLD_STRIPE_PRODUCT_TAGS).toEqual(['vibeport']);
    for (const ours of ['manasites', 'vibeport']) expect(isOurStripeObject({ metadata: { product: ours } })).toBe(true);
    for (const other of ['manahouse', 'Manasites', 'VIBEPORT', 'themebot', '', undefined, null, 1]) expect(isOurStripeTag(other)).toBe(false);
    expect(isOurStripeObject({ metadata: {} })).toBe(false);
    expect(isOurStripeObject(null)).toBe(false);
  });

  it('a session made before the new mark ("vibeport") still grants; a Manahouse session with the same price does not', async () => {
    const old = stripe.checkout('starter', { metadata: { product: 'vibeport', catalog_key: 'starter' } });
    expect((await send(t, completed(old))).body).toMatchObject({ ok: true, action: 'created' });
    expect((await confirm(old.id)).body).toMatchObject({ status: 'paid', applied: true });
    expect(await balance()).toBe(100);
    const foreign = stripe.checkout('starter', { metadata: { product: 'manahouse', catalog_key: 'starter' }, email: 'mh@example.com' });
    expect((await send(t, completed(foreign))).body).toMatchObject({ action: 'ignored', reason: 'not a Manasites object' });
    expect((await confirm(foreign.id)).status).toBe(404);
    expect(await account('mh@example.com')).toBeUndefined();
  });

  it('a subscription event with the old mark reads as ours (not linked yet); another product\'s does not', async () => {
    const oldSub = event('customer.subscription.updated', { id: 'sub_oldmark', object: 'subscription', status: 'active', customer: 'cus_x', metadata: { product: 'vibeport' } });
    expect((await send(t, oldSub)).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/^a Manasites subscription not linked/) });
    const newSub = event('customer.subscription.updated', { id: 'sub_newmark', object: 'subscription', status: 'active', customer: 'cus_y', metadata: { product: 'manasites' } });
    expect((await send(t, newSub)).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/^a Manasites subscription not linked/) });
    const other = event('customer.subscription.updated', { id: 'sub_other', object: 'subscription', status: 'active', customer: 'cus_z', metadata: { product: 'manahouse' } });
    expect((await send(t, other)).body).toMatchObject({ action: 'ignored', reason: 'not a Manasites object' });
  });

  it('a foreign subscription.deleted, invoice.paid, charge.refunded and dispute change nothing and read nothing from Stripe', async () => {
    const session = stripe.checkout('solo-monthly');
    await send(t, completed(session));
    const before = await account();
    const reads = stripe.calls.length;
    const foreign = [
      event('customer.subscription.deleted', { id: 'sub_manahouse1', object: 'subscription', status: 'canceled', customer: 'cus_manahouse', metadata: { workspace: 'w1' } }),
      event('invoice.paid', { id: 'in_manahouse1', object: 'invoice', subscription: 'sub_manahouse1', customer: 'cus_manahouse' }),
      event('charge.refunded', { id: 'ch_manahouse1', object: 'charge', amount: 250000, amount_refunded: 250000, refunded: true, customer: 'cus_manahouse', payment_intent: 'pi_manahouse' }),
      event('checkout.session.completed', { id: 'cs_test_manahouse', object: 'checkout.session', metadata: {}, payment_status: 'paid' }),
    ];
    for (const payload of foreign) expect(await send(t, payload)).toMatchObject({ status: 200, body: { ok: true, action: 'ignored', reason: 'not a Manasites object' } });
    expect(stripe.calls.length).toBe(reads);
    // A dispute carries no customer, so its charge is read once and found to be someone else's.
    stripe.charges.set('ch_manahouse2', { id: 'ch_manahouse2', object: 'charge', amount: 5000, customer: 'cus_manahouse', payment_intent: 'pi_manahouse2', invoice: null });
    expect((await send(t, disputeEvent(stripe.charges.get('ch_manahouse2')!))).body).toMatchObject({ action: 'ignored', reason: 'not a Manasites object' });
    expect(await account()).toEqual(before);
    expect((await auditOf('billing.stripe.customer.subscription.deleted'))[0].detail).toMatchObject({ action: 'ignored', reason: 'not a Manasites object', object: 'sub_manahouse1' });
  });

  it('a price not in the catalog is acknowledged and ignored; after the admin adds it, a resend applies it', async () => {
    const session = stripe.checkout('starter', { price: 'price_Unlisted' });
    const payload = completed(session);
    const first = await send(t, payload);
    expect(first).toMatchObject({ status: 200, body: { action: 'ignored', reason: 'price price_Unlisted is not in the Manasites catalog' } });
    expect(await account()).toBeUndefined();
    expect((await t.admin('POST', '/settings', { stripeCatalog: { promo: { price: 'price_Unlisted', credits: 5 } } })).status).toBe(200);
    expect((await send(t, payload)).body).toMatchObject({ action: 'created', reason: 'credit pack +$5.00' });
  });
});

describe('test mode', () => {
  it('production refuses test-mode payments unless STRIPE_ALLOW_TEST_MODE=1', async () => {
    await withCloud({ ...PRODUCTION, ...ENV }, async (live, fake) => {
      const session = fake.checkout('starter');
      expect((await send(live, completed(session))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/test mode/) });
      expect((await confirm(session.id, live))).toMatchObject({ status: 409, body: { code: 'TEST_MODE' } });
      expect(await accountOf(live)).toBeUndefined();
    });
    // With STRIPE_ALLOW_TEST_MODE=1 a test purchase applies, but never creates an account in
    // production (D4, STRIPE_TEST_NEW_ACCOUNTS is ignored there): it is held until the email has one.
    await withCloud({ ...PRODUCTION, ...ENV, STRIPE_ALLOW_TEST_MODE: '1' }, async (live, fake) => {
      const payload = completed(fake.checkout('starter'));
      expect((await send(live, payload)).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/no Manasites account; held for the admin/) });
      expect(await accountOf(live)).toBeUndefined();
      await live.admin('POST', '/accounts', { email: 'buyer@example.com', plan: 'web' });
      expect((await send(live, payload)).body).toMatchObject({ action: 'updated', reason: 'credit pack +$100.00' });
    });
  });

  it('dev accepts test mode; an event whose mode differs from the key is ignored', async () => {
    const session = stripe.checkout('starter');
    expect((await send(t, { ...completed(session), livemode: true })).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/live-mode event, but STRIPE_SECRET_KEY is a test key/) });
    expect((await send(t, completed(session))).body.action).toBe('created');
  });

  it('warns at start about a test key, a missing webhook secret and an empty catalog in production', () => {
    const ctx = (production: boolean, stripe: Obj) => ({
      config: { production, stripe: { secretKey: KEY, webhookSecrets: [], catalog: {}, catalogErrors: [], allowTestMode: false, successUrl: 'https://x/thanks?session_id={CHECKOUT_SESSION_ID}', cancelUrl: 'https://x/', siteOrigins: [], ...stripe } },
      db: { getSetting: () => null },
    }) as unknown as CloudContext;
    expect(stripeStartupWarnings(ctx(true, {}))).toEqual([expect.stringMatching(/TEST key/), expect.stringMatching(/STRIPE_WEBHOOK_SECRET not set/), expect.stringMatching(/catalog is empty/)]);
    const ok = parseCatalog(JSON.stringify(CATALOG)).catalog;
    expect(stripeStartupWarnings(ctx(true, { secretKey: 'sk_live_x', webhookSecrets: ['whsec_x'], catalog: ok }))).toEqual([]);
    expect(stripeStartupWarnings(ctx(false, { catalog: ok }))).toEqual([]);
  });
});

describe('subscriptions', () => {
  async function subscribe(key = 'solo-monthly') {
    const session = stripe.checkout(key);
    await send(t, completed(session));
    return stripe.subscriptions.get(session.subscription)!;
  }

  it('invoice.paid extends the end date to the new period end; past_due alone does not', async () => {
    const sub = await subscribe();
    const next = PERIOD_END + 30 * DAY;
    sub.current_period_end = sec(next); // Stripe moves the period when it bills the renewal
    sub.status = 'past_due';
    await send(t, subscriptionEvent('customer.subscription.updated', sub));
    expect(await account()).toMatchObject({ status: 'active', expiresAt: iso(PERIOD_END + 7 * DAY), stripe: { status: 'past_due', paidThrough: iso(PERIOD_END) } });
    sub.status = 'active';
    const { invoice } = stripe.invoice(sub.id, next);
    // The newer event shape (invoice.parent.subscription_details) is understood too.
    expect((await send(t, event('invoice.paid', { id: invoice.id, object: 'invoice', parent: { subscription_details: { subscription: sub.id, metadata: sub.metadata } } }))).body.action).toBe('updated');
    expect(await account()).toMatchObject({ status: 'active', usable: true, expiresAt: iso(next + 7 * DAY), stripe: { status: 'active', paidThrough: iso(next) } });
  });

  it('a plan change follows the price; cancel at period end ends access at the period end', async () => {
    const sub = await subscribe();
    sub.items.data[0].price.id = 'price_StudioM';
    await send(t, subscriptionEvent('customer.subscription.updated', sub));
    expect(await account()).toMatchObject({ plan: 'desktop_studio', seats: 3, stripe: { priceId: 'price_StudioM' } });
    sub.cancel_at_period_end = true;
    sub.cancel_at = sec(PERIOD_END);
    await send(t, subscriptionEvent('customer.subscription.updated', sub));
    expect(await account()).toMatchObject({ status: 'active', expiresAt: iso(PERIOD_END) });
  });

  it('customer.subscription.deleted ends access', async () => {
    const sub = await subscribe();
    t.advance(12 * DAY);
    Object.assign(sub, { status: 'canceled', ended_at: sec(t.now()) });
    expect((await send(t, subscriptionEvent('customer.subscription.deleted', sub))).body).toMatchObject({ action: 'updated', reason: 'subscription canceled' });
    expect(await account()).toMatchObject({ status: 'inactive', usable: false, expiresAt: iso(t.now()), stripe: { status: 'canceled' } });
  });

  it('a full refund of a subscription payment ends access; a partial refund does not', async () => {
    const sub = await subscribe();
    const { charge } = stripe.invoice(sub.id, PERIOD_END);
    charge.amount_refunded = 1000;
    expect((await send(t, refundEvent(charge))).body).toMatchObject({ action: 'ignored', reason: 'partial refund (nothing taken back)' });
    expect((await account())?.usable).toBe(true);
    Object.assign(charge, { amount_refunded: charge.amount, refunded: true });
    expect((await send(t, refundEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'subscription payment refunded' });
    expect(await account()).toMatchObject({ status: 'inactive', usable: false, stripe: { status: 'refunded' } });
    // The subscription still runs in Stripe: a status update alone doesn't bring access back…
    expect((await send(t, subscriptionEvent('customer.subscription.updated', sub))).body).toMatchObject({ action: 'ignored', reason: expect.stringMatching(/last payment was refunded/) });
    expect((await account())?.usable).toBe(false);
    // …the next paid period does.
    const next = PERIOD_END + 30 * DAY;
    sub.current_period_end = sec(next);
    const renewal = stripe.invoice(sub.id, next);
    expect((await send(t, event('invoice.paid', { id: renewal.invoice.id, object: 'invoice', subscription: sub.id }))).body.action).toBe('updated');
    expect(await account()).toMatchObject({ status: 'active', usable: true, expiresAt: iso(next + 7 * DAY), stripe: { status: 'active' } });
  });

  it('a dispute of a subscription payment ends access', async () => {
    const sub = await subscribe();
    const { charge } = stripe.invoice(sub.id, PERIOD_END);
    expect((await send(t, disputeEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'subscription payment disputed' });
    expect(await account()).toMatchObject({ status: 'inactive', stripe: { status: 'disputed' } });
  });
});

describe('refunds and disputes of one-time payments', () => {
  it('refunds take credits back in proportion (partial refunds too), once each; a later dispute takes nothing twice', async () => {
    const session = stripe.checkout('starter');
    await send(t, completed(session));
    const charge = stripe.chargeOf(session);
    charge.amount_refunded = 2000; // $20.00 of $99.00 back → 100 × 20/99 = $20.20 of credits
    expect((await send(t, refundEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'credits refunded −$20.20' });
    expect(await balance()).toBe(79.8);
    expect((await send(t, refundEvent(charge))).body).toMatchObject({ action: 'ignored', reason: 'nothing left to take back' });
    expect(await balance()).toBe(79.8);
    Object.assign(charge, { amount_refunded: charge.amount, refunded: true });
    expect((await send(t, refundEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'credits refunded −$79.80' });
    expect(await balance()).toBe(0);
    expect((await send(t, disputeEvent(charge))).body).toMatchObject({ action: 'updated', reason: 'nothing left to take back; top-ups and new builds are paused' });
    expect(await balance()).toBe(0);
  });

  it('a dispute takes a credit pack back', async () => {
    const session = stripe.checkout('growth');
    await send(t, completed(session));
    expect((await send(t, disputeEvent(stripe.chargeOf(session)))).body).toMatchObject({ action: 'updated', reason: 'credits disputed −$330.00; top-ups and new builds are paused' });
    expect(await balance()).toBe(0);
  });

  it('a payment refunded before it was applied grants nothing', async () => {
    const session = stripe.checkout('starter');
    Object.assign(stripe.chargeOf(session), { refunded: true, amount_refunded: 9900 });
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'ignored', reason: 'the payment was refunded or disputed before it was applied' });
    expect(await account()).toBeUndefined();
  });
});

describe('one-time desktop license (plan + seats + days)', () => {
  it('sets plan, seats and an end date; a second one extends from the current end; refunds and disputes take the days back', async () => {
    const first = stripe.checkout('agency-license');
    expect((await send(t, completed(first))).body.action).toBe('created');
    expect(await account()).toMatchObject({ plan: 'desktop_studio', seats: 3, status: 'active', desktop: true, expiresAt: iso(START + 365 * DAY), stripe: { sessionId: first.id, subscriptionId: null, status: 'paid' } });
    t.advance(100 * DAY);
    const second = stripe.checkout('agency-license');
    expect((await send(t, completed(second))).body).toMatchObject({ action: 'updated', reason: 'license extended from the current end date' });
    expect(await account()).toMatchObject({ expiresAt: iso(START + 730 * DAY), stripe: { sessionId: second.id } });
    Object.assign(stripe.chargeOf(second), { refunded: true, amount_refunded: 9900 });
    expect((await send(t, refundEvent(stripe.chargeOf(second)))).body).toMatchObject({ action: 'updated', reason: 'license refunded: 365 days taken back' });
    expect(await account()).toMatchObject({ usable: true, expiresAt: iso(START + 365 * DAY) });
    expect((await send(t, disputeEvent(stripe.chargeOf(first)))).body).toMatchObject({ action: 'updated', reason: 'license disputed' });
    expect(await account()).toMatchObject({ status: 'inactive', usable: false, stripe: { status: 'disputed' } });
  });

  it('a web account that buys a license gets the desktop plan and keeps its credits', async () => {
    await send(t, completed(stripe.checkout('starter')));
    await send(t, completed(stripe.checkout('agency-license')));
    expect(await account()).toMatchObject({ plan: 'desktop_studio', seats: 3, desktop: true, expiresAt: iso(START + 365 * DAY), credits: { balanceUsd: 100 } });
  });
});

describe('one account follows one purchase', () => {
  it('a subscription bought under an admin-granted lifetime account is held for the admin, who can adopt it', async () => {
    const comp = await t.createAccount('buyer@example.com', { plan: 'desktop_studio', seats: 3, expiresAt: null });
    const session = stripe.checkout('solo-monthly');
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'conflict', account: comp.id });
    expect(await account()).toMatchObject({ plan: 'desktop_studio', seats: 3, expiresAt: null, billingConflicts: [{ source: `subscription:${session.subscription}`, seats: 1 }] });
    // The thanks page says it was received but held.
    expect((await confirm(session.id)).body).toMatchObject({ status: 'paid', applied: true, held: true, expiresAt: null });
    const adopted = await t.admin('POST', `/accounts/${comp.id}/billing-conflicts`, { source: `subscription:${session.subscription}`, action: 'adopt' });
    expect(adopted.body.account).toMatchObject({ plan: 'desktop_solo', seats: 1, expiresAt: iso(PERIOD_END + 7 * DAY), stripe: { subscriptionId: session.subscription }, billingConflicts: [] });
  });

  it('a web account that buys a desktop plan gets it; when the subscription ends, the web plan stays for its credits', async () => {
    await send(t, completed(stripe.checkout('starter')));
    const session = stripe.checkout('solo-monthly');
    expect((await send(t, completed(session))).body).toMatchObject({ action: 'updated', reason: 'a web account bought a desktop plan' });
    expect(await account()).toMatchObject({ plan: 'desktop_solo', desktop: true, credits: { balanceUsd: 100 } });
    const sub = stripe.subscriptions.get(session.subscription)!;
    Object.assign(sub, { status: 'canceled', ended_at: sec(t.now()) });
    expect((await send(t, subscriptionEvent('customer.subscription.deleted', sub))).body.reason).toMatch(/web plan stays/);
    expect(await account()).toMatchObject({ plan: 'web', status: 'active', usable: true, desktop: false, expiresAt: null, credits: { balanceUsd: 100 } });
  });
});

describe('catalog', () => {
  it('parses the three kinds and reports bad entries without dropping the good ones', () => {
    const parsed = parseCatalog(JSON.stringify({
      ...CATALOG,
      'Bad Key': { price: 'price_A', credits: 1 },
      nopr: { price: 'prod_123', credits: 1 },
      both: { price: 'price_B', credits: 5, plan: 'desktop_solo', seats: 1 },
      webplan: { price: 'price_C', plan: 'web', seats: 1 },
      noseats: { price: 'price_D', plan: 'desktop_solo' },
      longlicense: { price: 'price_E', plan: 'desktop_solo', seats: 1, days: 99999 },
    }));
    expect(Object.keys(parsed.catalog).sort()).toEqual(Object.keys(CATALOG).sort());
    expect(parsed.catalog['agency-license']).toMatchObject({ kind: 'license', days: 365, seats: 3 });
    expect(parsed.catalog['solo-monthly'].kind).toBe('subscription');
    expect(parsed.catalog.starter).toMatchObject({ kind: 'credits', creditsUsd: 100 });
    expect(parsed.errors).toHaveLength(6);
    expect(parseCatalog('{not json').errors).toEqual(['not valid JSON']);
  });

  it('the admin stripeCatalog setting adds, overrides and removes keys; bad input and duplicate prices are refused', async () => {
    const saved = await t.admin('POST', '/settings', { stripeCatalog: { 'solo-monthly': null, starter: { price: 'price_Starter', credits: 120 } } });
    expect(saved.status).toBe(200);
    expect(saved.body.stripe).toMatchObject({ configured: true, keyMode: 'test', webhook: true, catalog: { starter: { creditsUsd: 120 } } });
    expect(saved.body.stripe.catalog['solo-monthly']).toBeUndefined();
    expect((await fetch(`${t.base}/v1/billing/checkout/solo-monthly`, { redirect: 'manual' })).status).toBe(404);
    expect((await t.admin('POST', '/settings', { stripeCatalog: { x: { price: 'nope', credits: 1 } } })).status).toBe(400);
    const duplicate = await t.admin('POST', '/settings', { stripeCatalog: { copy: { price: 'price_Growth', credits: 1 } } });
    expect(duplicate).toMatchObject({ status: 400, body: { message: expect.stringMatching(/same price/) } });
    expect((await t.admin('POST', '/settings', { stripeCatalog: [] })).status).toBe(400);
  });
});
