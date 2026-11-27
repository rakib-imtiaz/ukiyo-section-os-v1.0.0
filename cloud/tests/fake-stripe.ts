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
export const ENV = { STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: WHSEC, STRIPE_CATALOG: JSON.stringify(CATALOG) };
export const PERIOD_END = START + 30 * DAY;
export const iso = (ms: number) => new Date(ms).toISOString();
export const sec = (ms: number) => Math.floor(ms / 1000);

/** The parts of the Stripe API the Cloud uses, in memory. Every call is recorded. */
export class FakeStripe {
  calls: Array<{ method: string; path: string; query: URLSearchParams; body: URLSearchParams; auth: string | null; version: string | null }> = [];
  sessions = new Map<string, Obj>();
  subscriptions = new Map<string, Obj>();
  invoices = new Map<string, Obj>();
  charges = new Map<string, Obj>();
  intents = new Map<string, Obj>();
  private count = 0;
  next(prefix: string) { this.count += 1; return `${prefix}_${this.count}`; }

  fetch: FetchLike = async (input, init = {}) => {
    const url = new URL(input);
    const headers = new Headers(init.headers);
    const method = init.method ?? 'GET';
    const body = new URLSearchParams(typeof init.body === 'string' ? init.body : '');
    this.calls.push({ method, path: url.pathname, query: url.searchParams, body, auth: headers.get('authorization'), version: headers.get('stripe-version') });
    const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } });
    const missing = () => reply(404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object' } });
    if (url.origin !== 'https://api.stripe.com') return reply(500, {});
    if (headers.get('authorization') !== `Bearer ${KEY}`) return reply(401, { error: { message: 'Invalid API Key provided' } });
    const expand = [...url.searchParams.entries()].filter(([key]) => key.startsWith('expand[')).map(([, value]) => value);
    const parts = url.pathname.split('/').filter(Boolean);
    if (method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      const fields = Object.fromEntries(body.entries());
      const id = this.next('cs_test');
      const session = { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, mode: fields.mode, status: 'open', payment_status: 'unpaid', livemode: false };
      this.sessions.set(id, { ...session, metadata: { product: fields['metadata[product]'] }, line_items: { data: [] } });
      return reply(200, session);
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
    const table = ({ subscriptions: this.subscriptions, invoices: this.invoices, charges: this.charges } as Record<string, Map<string, Obj>>)[parts[1]];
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
      livemode: options.livemode ?? false, metadata: options.metadata ?? { product: 'vibeport', catalog_key: key }, customer,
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
      cancel_at_period_end: false, cancel_at: null, ended_at: null, items: { object: 'list', data: [{ price: { id: fields.price ?? 'price_SoloM' } }] }, metadata: { product: 'vibeport' },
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
}

let eventCount = 0;
export const event = (type: string, object: Obj, extra: Obj = {}) => ({ id: `evt_${(eventCount += 1)}`, object: 'event', type, livemode: false, created: sec(START), data: { object }, ...extra });
export const completed = (session: Obj, type = 'checkout.session.completed') => event(type, { id: session.id, object: 'checkout.session', metadata: session.metadata, payment_status: 'paid' }, { livemode: session.livemode });
export const subscriptionEvent = (type: string, sub: Obj) => event(type, { ...sub });
export const refundEvent = (charge: Obj) => event('charge.refunded', { ...charge });
export const disputeEvent = (charge: Obj) => event('charge.dispute.created', { id: `dp_${charge.id}`, object: 'dispute', charge: charge.id, payment_intent: charge.payment_intent, amount: charge.amount });

export async function send(cloud: TestCloud, payload: unknown, options: { header?: string; secret?: string; at?: number } = {}) {
  const raw = JSON.stringify(payload);
  const header = options.header ?? stripeSignatureHeader(raw, options.secret ?? WHSEC, options.at ?? cloud.now());
  const response = await fetch(`${cloud.base}/v1/webhooks/stripe`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': header }, body: raw });
  return { status: response.status, body: await response.json() as Obj };
}
