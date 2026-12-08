// A fake Stripe API for src/billing tests (no network, no real keys), shared by stripe.test.ts and
// admin-console.test.ts. Every call is recorded.
import { stripeSignatureHeader, type FetchLike } from '../src/billing';
import { MINUTE, START, type TestCloud } from './helpers';

export type Obj = Record<string, any>;

export const DAY = 24 * 60 * MINUTE;
export const KEY = 'sk_test_vitest_only';
export const WHSEC = 'whsec_vitest_only';
export const CATALOG: Record<string, Obj> = {
  'solo-monthly': { price: 'price_SoloM', plan: 'desktop_solo', seats: 1 },
  'studio-monthly': { price: 'price_StudioM', plan: 'desktop_studio', seats: 3 },
  'agency-license': { price: 'price_AgencyLic', plan: 'desktop_studio', seats: 3, days: 365 },
  starter: { price: 'price_Starter', credits: 100 },
  growth: { price: 'price_Growth', credits: 330 },
};
/** The bare test-mode settings: the pilot guards are on (D1 limits, D4 no new accounts). stripe-pilot.test.ts uses these. */
export const PILOT_ENV = { STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: WHSEC, STRIPE_CATALOG: JSON.stringify(CATALOG) };
/**
 * The test key with the pilot guards set out of the way, so the older suites keep testing the rules
 * a live key follows: live presets and limits, no test credit limit, new accounts from purchases.
 */
export const ENV = { ...PILOT_ENV, STRIPE_TEST_NEW_ACCOUNTS: '1', STRIPE_TOPUP_PRESETS: '25,50,100,250', STRIPE_TOPUP_MAX_USD: '1000', STRIPE_TEST_CREDIT_LIMIT_USD: '100000' };
export const PERIOD_END = START + 30 * DAY;
export const iso = (ms: number) => new Date(ms).toISOString();
export const sec = (ms: number) => Math.floor(ms / 1000);

/** The parts of the Stripe API the Cloud uses, in memory. Every call is recorded. */
export class FakeStripe {
  calls: Array<{ method: string; path: string; query: URLSearchParams; body: URLSearchParams; auth: string | null; version: string | null; idempotencyKey: string | null }> = [];
  sessions = new Map<string, Obj>();
  subscriptions = new Map<string, Obj>();
  invoices = new Map<string, Obj>();
  charges = new Map<string, Obj>();
  intents = new Map<string, Obj>();
  customers = new Map<string, Obj>();
  refunds = new Map<string, Obj>();
  disputes = new Map<string, Obj>();
  /** Idempotency-Key → the first answer (Stripe replays it for 24 h). */
  private replays = new Map<string, unknown>();
  /** Set to make the next POST /v1/refunds fail like Stripe (e.g. 'charge_already_refunded'). */
  failNextRefund: string | null = null;
  /** How the next off-session POST /v1/payment_intents ends (auto-recharge): succeeded unless told otherwise. */
  nextIntent: 'succeeded' | 'card_declined' | 'authentication_required' | 'processing' | 'requires_action' = 'succeeded';
  portalSessions: Obj[] = [];
  private count = 0;
  next(prefix: string) { this.count += 1; return `${prefix}_${this.count}`; }

  fetch: FetchLike = async (input, init = {}) => {
    const url = new URL(input);
    const headers = new Headers(init.headers);
    const method = init.method ?? 'GET';
    const body = new URLSearchParams(typeof init.body === 'string' ? init.body : '');
    const idempotencyKey = headers.get('idempotency-key');
    this.calls.push({ method, path: url.pathname, query: url.searchParams, body, auth: headers.get('authorization'), version: headers.get('stripe-version'), idempotencyKey });
    const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } });
    if (method === 'POST' && idempotencyKey && this.replays.has(idempotencyKey)) return reply(200, this.replays.get(idempotencyKey));
    const fresh = (json: Obj) => { if (idempotencyKey) this.replays.set(idempotencyKey, json); return reply(200, json); };
    const missing = () => reply(404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object' } });
    if (url.origin !== 'https://api.stripe.com') return reply(500, {});
    if (headers.get('authorization') !== `Bearer ${KEY}`) return reply(401, { error: { message: 'Invalid API Key provided' } });
    const expand = [...url.searchParams.entries()].filter(([key]) => key.startsWith('expand[')).map(([, value]) => value);
    const parts = url.pathname.split('/').filter(Boolean);
    if (method === 'POST' && url.pathname === '/v1/customers') {
      const id = this.next('cus');
      const customer = { id, object: 'customer', email: body.get('email'), metadata: { product: body.get('metadata[product]'), account_id: body.get('metadata[account_id]') } };
      this.customers.set(id, customer);
      return fresh(customer);
    }
    if (method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      const fields = Object.fromEntries(body.entries());
      if (fields.customer && !this.customers.has(fields.customer)) return reply(400, { error: { type: 'invalid_request_error', code: 'resource_missing', message: `No such customer: '${fields.customer}'` } });
      const id = this.next('cs_test');
      const session = { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, mode: fields.mode, status: 'open', payment_status: 'unpaid', livemode: false };
      const metadata = Object.fromEntries(Object.entries(fields).filter(([key]) => /^metadata\[/.test(key)).map(([key, value]) => [key.slice(9, -1), value]));
      const cents = Number(fields['line_items[0][price_data][unit_amount]'] ?? 0);
      const lines = cents ? [{ price: { id: this.next('price') }, quantity: 1, currency: fields['line_items[0][price_data][currency]'], amount_subtotal: cents, amount_discount: 0, amount_tax: 0, amount_total: cents }] : [];
      this.sessions.set(id, { ...session, metadata, client_reference_id: fields.client_reference_id ?? null, customer: fields.customer ?? null, currency: 'usd', amount_total: cents || null, line_items: { object: 'list', data: lines }, payment_intent: null, invoice: null, created_with: fields });
      return fresh(session);
    }
    if (method === 'POST' && url.pathname === '/v1/billing_portal/sessions') {
      const customer = body.get('customer') ?? '';
      if (!customer.startsWith('cus_')) return missing();
      const id = this.next('bps');
      const portal = { id, object: 'billing_portal.session', customer, return_url: body.get('return_url'), url: `https://billing.stripe.com/p/session/${id}` };
      this.portalSessions.push(portal);
      return fresh(portal);
    }
    if (method === 'POST' && url.pathname === '/v1/payment_intents') {
      const fields = Object.fromEntries(body.entries());
      const metadata = Object.fromEntries(Object.entries(fields).filter(([key]) => /^metadata\[/.test(key)).map(([key, value]) => [key.slice(9, -1), value]));
      const id = this.next('pi');
      const amount = Number(fields.amount);
      const outcome = this.nextIntent;
      this.nextIntent = 'succeeded';
      const intent: Obj = { id, object: 'payment_intent', amount, amount_received: 0, currency: fields.currency, customer: fields.customer, payment_method: fields.payment_method, metadata, livemode: false, status: 'processing', latest_charge: null, last_payment_error: null, created_with: fields };
      this.intents.set(id, intent);
      if (outcome === 'succeeded') {
        const charge = this.next('ch');
        this.charges.set(charge, { id: charge, object: 'charge', currency: 'usd', amount, amount_refunded: 0, refunded: false, disputed: false, payment_intent: id, customer: fields.customer, invoice: null, metadata, livemode: false });
        Object.assign(intent, { status: 'succeeded', amount_received: amount, latest_charge: charge });
        return fresh(structuredClone(intent));
      }
      if (outcome === 'processing' || outcome === 'requires_action') { intent.status = outcome; return fresh(structuredClone(intent)); }
      Object.assign(intent, { status: 'requires_payment_method', last_payment_error: { code: outcome, type: 'card_error' } });
      const error = { error: { type: 'card_error', code: outcome, message: outcome === 'card_declined' ? 'Your card was declined.' : 'This payment requires authentication.', payment_intent: structuredClone(intent) } };
      if (idempotencyKey) this.replays.set(idempotencyKey, error);
      return reply(402, error);
    }
    if (method === 'POST' && url.pathname === '/v1/refunds') {
      if (this.failNextRefund) { const code = this.failNextRefund; this.failNextRefund = null; return reply(400, { error: { type: 'invalid_request_error', code, message: 'Refund refused' } }); }
      const intent = body.get('payment_intent') ?? '';
      const charge = this.charges.get(this.intents.get(intent)?.latest_charge);
      if (!charge) return missing();
      const amount = Number(body.get('amount') ?? charge.amount - charge.amount_refunded);
      const id = this.next('re');
      const refund = { id, object: 'refund', amount, charge: charge.id, payment_intent: intent, status: 'succeeded', metadata: { product: body.get('metadata[product]'), account_id: body.get('metadata[account_id]'), session: body.get('metadata[session]'), ledger_ref: body.get('metadata[ledger_ref]') } };
      this.refunds.set(id, refund);
      charge.amount_refunded += amount;
      charge.refunded = charge.amount_refunded >= charge.amount;
      return fresh(refund);
    }
    if (method !== 'GET') return reply(400, { error: { message: 'unexpected call' } });
    if (url.pathname.startsWith('/v1/checkout/sessions/')) {
      const found = this.sessions.get(parts[3]);
      if (!found) return missing();
      const session = structuredClone(found);
      if (!expand.includes('line_items')) delete session.line_items;
      if (expand.includes('subscription') && session.subscription) session.subscription = structuredClone(this.subscriptions.get(session.subscription));
      if (expand.includes('payment_intent.latest_charge') && session.payment_intent) {
        const intent = structuredClone(this.intents.get(session.payment_intent)!);
        intent.latest_charge = structuredClone(this.charges.get(intent.latest_charge));
        session.payment_intent = intent;
      }
      return reply(200, session);
    }
    const table = ({ subscriptions: this.subscriptions, invoices: this.invoices, charges: this.charges, refunds: this.refunds, disputes: this.disputes, payment_intents: this.intents } as Record<string, Map<string, Obj>>)[parts[1]];
    const found = table?.get(parts[2]);
    if (!found) return missing();
    const object = structuredClone(found);
    if (parts[1] === 'charges' && expand.includes('invoice') && object.invoice) object.invoice = structuredClone(this.invoices.get(object.invoice));
    return reply(200, object);
  };

  /** A completed Checkout Session for a catalog key (paid unless told otherwise), with its subscription or payment. */
  checkout(key: string, options: { email?: string; paid?: boolean; livemode?: boolean; metadata?: Obj; price?: string } = {}) {
    const item = CATALOG[key] ?? {};
    const price = options.price ?? item.price;
    const subscription = !item.credits && !item.days;
    const id = this.next(options.livemode ? 'cs_live' : 'cs_test');
    const customer = this.next('cus');
    const session: Obj = {
      id, object: 'checkout.session', mode: subscription ? 'subscription' : 'payment', status: 'complete', payment_status: options.paid === false ? 'unpaid' : 'paid',
      livemode: options.livemode ?? false, metadata: options.metadata ?? { product: 'manasites', catalog_key: key }, customer,
      amount_total: subscription ? 2900 : 9900, currency: 'usd', invoice: null,
      customer_details: { email: options.email ?? 'Buyer@Example.com' }, line_items: { object: 'list', data: [{ price: { id: price }, quantity: 1 }] },
      subscription: null, payment_intent: null,
    };
    if (subscription) session.subscription = this.subscription({ customer, price }).id;
    else {
      const intent = this.next('pi');
      const charge = this.next('ch');
      this.intents.set(intent, { id: intent, latest_charge: charge });
      this.charges.set(charge, { id: charge, object: 'charge', currency: 'usd', amount: 9900, amount_refunded: 0, refunded: false, disputed: false, payment_intent: intent, customer, invoice: null });
      session.payment_intent = intent;
    }
    this.sessions.set(id, session);
    return session;
  }

  subscription(fields: { customer?: string; price?: string } = {}) {
    const id = this.next('sub');
    const sub: Obj = {
      id, object: 'subscription', status: 'active', customer: fields.customer ?? this.next('cus'), current_period_start: sec(START), current_period_end: sec(PERIOD_END),
      cancel_at_period_end: false, cancel_at: null, ended_at: null, items: { object: 'list', data: [{ price: { id: fields.price ?? 'price_SoloM' } }] }, metadata: { product: 'manasites' },
    };
    this.subscriptions.set(id, sub);
    return sub;
  }

  /** A paid renewal invoice of a subscription for the period ending at periodEnd, with its charge. */
  invoice(subId: string, periodEnd: number, status = 'paid') {
    const id = this.next('in');
    const charge = this.next('ch');
    const sub = this.subscriptions.get(subId)!;
    this.invoices.set(id, { id, object: 'invoice', status, subscription: subId, amount_paid: 7900, currency: 'usd', billing_reason: 'subscription_cycle', livemode: false, customer: sub.customer, charge, subscription_details: { metadata: sub.metadata }, lines: { data: [{ period: { start: sec(periodEnd - 30 * DAY), end: sec(periodEnd) }, subscription: subId }] } });
    this.charges.set(charge, { id: charge, object: 'charge', amount: 7900, amount_refunded: 0, refunded: false, payment_intent: this.next('pi'), customer: sub.customer, invoice: id });
    return { invoice: this.invoices.get(id)!, charge: this.charges.get(charge)! };
  }

  chargeOf(session: Obj) { return this.charges.get(this.intents.get(session.payment_intent)!.latest_charge)!; }

  /** The buyer pays a session the Cloud opened (a top-up): complete, paid, with its payment intent and charge. */
  pay(sessionId: string, options: { taxCents?: number; card?: { brand: string; last4: string; country: string } } = {}) {
    const session = this.sessions.get(sessionId)!;
    const line = session.line_items.data[0];
    const tax = options.taxCents ?? 0;
    if (line) { line.amount_tax = tax; line.amount_total = line.amount_subtotal + tax; }
    const total = (line?.amount_subtotal ?? 0) + tax;
    const intent = this.next('pi');
    const charge = this.next('ch');
    const card = options.card ?? { brand: 'visa', last4: '4242', country: 'US' };
    // "Save this card": Checkout keeps the card for off-session payments (payment_intent_data.setup_future_usage).
    const saved = session.created_with?.['payment_intent_data[setup_future_usage]'] === 'off_session';
    const method = this.next('pm');
    this.intents.set(intent, { id: intent, object: 'payment_intent', latest_charge: charge, metadata: session.metadata, payment_method: method, setup_future_usage: saved ? 'off_session' : null, status: 'succeeded', livemode: false });
    this.charges.set(charge, { id: charge, object: 'charge', currency: 'usd', amount: total, amount_refunded: 0, refunded: false, disputed: false, payment_intent: intent, customer: session.customer, invoice: null, metadata: session.metadata, livemode: false, payment_method_details: { type: 'card', card } });
    Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: intent, amount_total: total, customer_details: { email: 'someone-else@example.com' } });
    return session;
  }

  /** A closed dispute of a charge (status won / lost / warning_closed). */
  dispute(charge: Obj, status: string) {
    const id = `dp_${charge.id}`;
    const dispute = { id, object: 'dispute', charge: charge.id, payment_intent: charge.payment_intent, amount: charge.amount, status };
    this.disputes.set(id, dispute);
    return dispute;
  }
}

let eventCount = 0;
export const event = (type: string, object: Obj, extra: Obj = {}) => ({ id: `evt_${(eventCount += 1)}`, object: 'event', type, livemode: false, created: sec(START), data: { object }, ...extra });
export const completed = (session: Obj, type = 'checkout.session.completed') => event(type, { id: session.id, object: 'checkout.session', metadata: session.metadata, payment_status: 'paid' }, { livemode: session.livemode });
export const subscriptionEvent = (type: string, sub: Obj) => event(type, { ...sub });
export const refundEvent = (charge: Obj) => event('charge.refunded', { ...charge });
export const intentEvent = (type: string, intent: Obj) => event(type, { id: intent.id, object: 'payment_intent', metadata: intent.metadata, status: intent.status });
export const disputeEvent = (charge: Obj) => event('charge.dispute.created', { id: `dp_${charge.id}`, object: 'dispute', charge: charge.id, payment_intent: charge.payment_intent, amount: charge.amount });

export async function send(cloud: TestCloud, payload: unknown, options: { header?: string; secret?: string; at?: number } = {}) {
  const raw = JSON.stringify(payload);
  const header = options.header ?? stripeSignatureHeader(raw, options.secret ?? WHSEC, options.at ?? cloud.now());
  const response = await fetch(`${cloud.base}/v1/webhooks/stripe`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': header }, body: raw });
  return { status: response.status, body: await response.json() as Obj };
}
