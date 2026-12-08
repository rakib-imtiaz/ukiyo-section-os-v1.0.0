// Stripe payments → accounts. Mirrors the Lemon Squeezy rules (src/webhooks.ts) for Stripe.
//
// - Grants come only from Stripe's own data: the webhook (signature checked) and the confirm route
//   use the event or the session id only to find the object, then read it again from the Stripe API
//   (a Checkout Session with its line items, a subscription, an invoice, a charge) and apply that.
// - One paid Checkout Session grants once. Its row in stripe_checkouts is written in the same
//   transaction as the grant, so the webhook and the confirm route can't both apply it. Each event
//   is applied once (webhook_events, source 'stripe', keyed by the event id).
// - Shared Stripe account: other products (Manahouse) send events here too. Only our objects count:
//   a price in the catalog, a session / subscription / customer / payment intent we stored, and the
//   metadata.product = "manasites" mark on every object we create (objects made before 2026-12-06
//   carry the old mark "vibeport", which still counts). Everything else is answered 200
//   and audited as "not a Manasites object", without reading anything from Stripe where possible.
// - Catalog kinds (billing/catalog.ts):
//     subscription  plan + seats; status and end date follow Stripe (below)
//     license       plan + seats for `days`, one-time; extends from the current end date if active
//     credits       USD of web credits, once per session; never changes plan, seats or dates
// - Subscription end date: the paid-through date (stripe_period_end, moved forward only by the paid
//   checkout and by invoice.paid) + 7 days of grace, so a late renewal webhook locks nobody out and a
//   missed one can't keep an ended subscription alive forever. A subscription set to cancel ends at
//   its cancel date. active / trialing / past_due keep access (past_due never extends it); every
//   other status ends it.
// - One account follows one purchase (its subscription, or its license session). Another purchase
//   under the same email never takes access away: it takes the account over when the account has no
//   access, is on the web-only plan, or (no subscription) gets at least the same seats and end date;
//   otherwise it is held for the admin (`billing.conflict`, the same list as Lemon Squeezy's).
// - Credits (packs and in-app top-ups, billing/topups.ts): a refund takes credits back in proportion
//   to the money given back (partial refunds too), a dispute takes back all that is left and pauses
//   the account's top-ups and new builds; a won dispute gives them back. A full refund or a dispute
//   takes a license's days back (ends it when nothing is left) and ends a subscription's access;
//   partial refunds of those change nothing.
// - In-app top-ups (metadata.kind = "topup") grant to metadata.account_id, never by email.
// - Ending desktop access never locks paid web credits: an active account with credits left goes
//   back to the web plan instead of becoming inactive. (Lemon Squeezy makes it inactive.)
// - Test mode (a test key; production only with STRIPE_ALLOW_TEST_MODE=1; pilot plan
//   docs/launch-setup/11-stripe-test-pilot.md): credits from a test payment are marked test in the
//   ledger and an account may buy at most STRIPE_TEST_CREDIT_LIMIT_USD of them (D1, checked again
//   here at grant time); a test purchase never creates an account: an email with no account is held
//   for the admin (`billing.test_held`, D4), and a resend after the admin invites that email applies it.
// - Auto-recharge (billing/auto-recharge.ts): a top-up with "save this card" ticked stores the card;
//   payment_intent.succeeded / payment_failed with metadata.kind = "auto_recharge" grant or stop it,
//   payment_method.detached forgets a saved card.
// - Money events go to `purchases` too (src/purchases.ts), in the same transaction as the grant: the
//   paid checkout (amount_total), renewals (invoice.paid amount_paid), refunds and disputes (negative
//   rows). Each has a unique ref, so a retried webhook writes nothing twice.
import { accountUsable, WEB_ONLY_PLANS } from '../accounts';
import { normalizeEmail, type CloudContext } from '../context';
import { addCredits, creditSummary, testCreditsBoughtMicros, toMicros, toUsd } from '../credits';
import type { AccountPatch, AccountRow, AccountStatus } from '../db';
import { cents, currencyOf, originalPurchase, recordPurchase, refundedCents, setPurchaseStatus } from '../purchases';
import { topupReceiptEmail, type MailMessage } from '../mailer';
import { failover, type HeldPurchase } from '../webhooks';
import { applyRechargeFailed, applyRechargeSucceeded, forgetCard, isRechargeIntent, saveCardFromSession } from './auto-recharge';
import { mergeCatalogs, type Catalog, type CatalogItem, type CatalogKind } from './catalog';
import { isStripeId, type StripeClient, type StripeObject } from './stripe-api';

const DAY = 24 * 60 * 60 * 1000;
export const RENEWAL_GRACE_MS = 7 * DAY;
export const NOT_OURS = 'not a Manasites object';
const NOT_LINKED = 'a Manasites subscription not linked to an account yet; its paid checkout applies its current state';
/** Stripe subscription statuses that keep access. */
const ACTIVE_SUBSCRIPTION = new Set(['active', 'trialing', 'past_due']);
const LS_ACTIVE = new Set(['on_trial', 'active', 'past_due', 'cancelled']);

export interface StripeOutcome {
  action: 'created' | 'updated' | 'ignored' | 'conflict';
  account?: string;
  reason?: string;
  /** Recorded as a `billing.conflict` audit entry (a purchase the account doesn't follow). */
  held?: HeldPurchase;
  /** Ignored because of configuration (catalog, test mode, key mode): not marked delivered, so a resend applies it. */
  replayable?: boolean;
  duplicate?: boolean;
  /** A top-up was applied: the confirmation email to send once the transaction has committed (sendTopupReceipt). */
  receipt?: { to: string; creditsUsd: number; test?: boolean };
  /** Another email to send once the transaction has committed (auto-recharge receipt or failure). */
  notice?: MailMessage;
  /** A test-mode payment not applied (D1 limit, or D4: no account for the email): audited as `billing.test_held`. */
  testHeld?: TestHeld;
}

/** A test-mode payment held for the admin (`billing.test_held`, listed by heldTestPayments). */
export interface TestHeld { session: string; email: string | null; item: string; reason: string }

export interface CheckoutRow {
  session_id: string; account_id: string; catalog_key: string; price_id: string; kind: CatalogKind; outcome: string;
  livemode: number; customer_id: string | null; subscription_id: string | null; payment_intent_id: string | null;
  credits_micros: number | null; days: number | null; applied_at: number; applied_by: string; reversed_at: number | null; reversed_reason: string | null;
}

type Grant = AccountPatch & { status: AccountStatus; expires_at: number | null };

// ---- reading Stripe objects (event bodies come in the endpoint's API version: accept both shapes) -----

const idOf = (value: unknown): string | null => {
  if (typeof value === 'string') return value || null;
  return value && typeof value === 'object' && typeof (value as StripeObject).id === 'string' ? (value as StripeObject).id : null;
};
const ms = (seconds: unknown): number | null => { const n = Number(seconds); return Number.isFinite(n) && n > 0 ? n * 1000 : null; };
const items = (value: unknown): StripeObject[] => (value && typeof value === 'object' && Array.isArray((value as StripeObject).data) ? (value as StripeObject).data : []);
const objectOr = (value: unknown): StripeObject | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as StripeObject : null);
/** The metadata.product mark on every Stripe object we create: "manasites" since 2026-12-06. */
export const STRIPE_PRODUCT_TAG = 'manasites';
/** Marks of objects made before 2026-12-06 (sessions, subscriptions, customers, payment intents and
 *  refunds already in Stripe carry "vibeport"). They still count as ours. */
export const OLD_STRIPE_PRODUCT_TAGS = ['vibeport'] as const;
const OUR_STRIPE_TAGS: ReadonlySet<unknown> = new Set([STRIPE_PRODUCT_TAG, ...OLD_STRIPE_PRODUCT_TAGS]);
/** Is this metadata.product value ours (the new or an old mark)? The Stripe account is shared with
 *  Manahouse: any other value, or none, is not ours. */
export const isOurStripeTag = (value: unknown) => OUR_STRIPE_TAGS.has(value);
export const isOurStripeObject = (object: StripeObject | null | undefined) => isOurStripeTag(object?.metadata?.product);
const maxOf = (...values: Array<number | null | undefined>) => { const known = values.filter((v): v is number => typeof v === 'number'); return known.length ? Math.max(...known) : null; };
const endOf = (expiresAt: number | null | undefined) => expiresAt ?? Number.POSITIVE_INFINITY;

function subscriptionPeriodEnd(sub: StripeObject): number | null {
  return ms(sub.current_period_end) ?? maxOf(...items(sub.items).map((item) => ms(item.current_period_end)));
}

function invoiceSubscriptionId(invoice: StripeObject): string | null {
  const line = items(invoice.lines)[0] ?? {};
  return idOf(invoice.subscription) ?? idOf(invoice.parent?.subscription_details?.subscription)
    ?? idOf(line.subscription) ?? idOf(line.parent?.subscription_item_details?.subscription);
}

const invoiceMetadata = (invoice: StripeObject) => objectOr(invoice.subscription_details?.metadata) ?? objectOr(invoice.parent?.subscription_details?.metadata);
const invoicePeriodEnd = (invoice: StripeObject) => maxOf(...items(invoice.lines).map((line) => ms(line.period?.end)));

// ---- catalog and modes ------------------------------------------------------------------------------

/** STRIPE_CATALOG + the admin `stripeCatalog` setting (admin wins per key). */
export function stripeCatalog(ctx: CloudContext): { catalog: Catalog; errors: string[] } {
  let stored: unknown = null;
  const raw = ctx.db.getSetting('stripeCatalog');
  if (raw) { try { stored = JSON.parse(raw) as unknown; } catch { stored = null; } }
  return mergeCatalogs(ctx.config.stripe.catalog, stored);
}

const itemByPrice = (catalog: Catalog, price: string | null) => (price ? Object.values(catalog).find((item) => item.price === price) ?? null : null);

export function keyMode(secretKey: string): 'test' | 'live' | null {
  if (/^(sk|rk)_test_/.test(secretKey)) return 'test';
  if (/^(sk|rk)_live_/.test(secretKey)) return 'live';
  return null;
}

/** Production refuses test-mode payments unless STRIPE_ALLOW_TEST_MODE=1. Dev accepts them. */
export const testModeRefused = (ctx: CloudContext, livemode: unknown) => ctx.config.production && !ctx.config.stripe.allowTestMode && livemode !== true;

/**
 * The Cloud takes test payments now: the key is a test key (production refuses test payments anyway
 * unless STRIPE_ALLOW_TEST_MODE=1). The web app shows the test banner, the landing page keeps its
 * prices hidden unless ?pilot=1 (D2, D4), and the D1 limits apply.
 */
export const stripeTestMode = (ctx: CloudContext) => keyMode(ctx.config.stripe.secretKey) === 'test';

export const TEST_NO_ACCOUNT = 'a test-mode purchase for an email with no Manasites account; held for the admin (invite the email, then resend the event in Stripe)';

/** D1: would `usd` more test credits take this account over its limit? → the reason, else null. */
export function testLimitProblem(ctx: CloudContext, accountId: string, usd: number): string | null {
  const limit = ctx.config.stripe.topups.testCreditLimitUsd;
  const bought = toUsd(testCreditsBoughtMicros(ctx, accountId));
  if (bought + usd <= limit + 1e-9) return null;
  return `test credit limit: an account can buy at most $${limit} of test credits ($${bought.toFixed(2)} bought)`;
}

/** Printed by index.ts at start. */
export function stripeStartupWarnings(ctx: CloudContext): string[] {
  const settings = ctx.config.stripe;
  const merged = stripeCatalog(ctx);
  const warnings = [...settings.catalogErrors, ...merged.errors];
  if (!settings.secretKey) {
    if (settings.webhookSecrets.length) warnings.push('STRIPE_WEBHOOK_SECRET is set but STRIPE_SECRET_KEY is not: /v1/webhooks/stripe answers 503.');
    return warnings;
  }
  const mode = keyMode(settings.secretKey);
  if (!mode) warnings.push('STRIPE_SECRET_KEY does not look like a Stripe secret key (sk_test_…, sk_live_…, rk_…).');
  if (ctx.config.production && mode === 'test') warnings.push('STRIPE_SECRET_KEY is a TEST key: checkouts take no real money, and production applies test payments only with STRIPE_ALLOW_TEST_MODE=1.');
  if (ctx.config.production && !settings.webhookSecrets.length) warnings.push('STRIPE_WEBHOOK_SECRET not set: /v1/webhooks/stripe answers 503, so renewals, cancellations and refunds are not applied; a new purchase is applied only when its thanks page confirms it.');
  if (ctx.config.production && settings.allowTestMode) warnings.push('STRIPE_ALLOW_TEST_MODE=1: test-mode payments create real accounts in production.');
  if (!Object.keys(merged.catalog).length) warnings.push('The Stripe catalog is empty (STRIPE_CATALOG / admin stripeCatalog): every checkout link answers 404 and no payment grants anything.');
  if (!settings.successUrl.includes('{CHECKOUT_SESSION_ID}')) warnings.push('STRIPE_SUCCESS_URL has no {CHECKOUT_SESSION_ID}: the thanks page cannot confirm the payment.');
  return warnings;
}

// ---- local records ----------------------------------------------------------------------------------

export function checkoutBy(ctx: CloudContext, column: 'session_id' | 'payment_intent_id' | 'subscription_id' | 'customer_id', id: string | null): CheckoutRow | null {
  if (!id) return null;
  return (ctx.db.sql.prepare(`SELECT * FROM stripe_checkouts WHERE ${column} = ? ORDER BY applied_at DESC LIMIT 1`).get(id) as CheckoutRow | undefined) ?? null;
}

function accountByStripe(ctx: CloudContext, column: 'stripe_subscription_id' | 'stripe_customer_id', id: string | null): AccountRow | null {
  if (!id) return null;
  return (ctx.db.sql.prepare(`SELECT * FROM accounts WHERE ${column} = ? ORDER BY updated_at DESC LIMIT 1`).get(id) as AccountRow | undefined) ?? null;
}

/** Is this one of our customers (an account follows it, or one of our checkouts made it)? */
const ourCustomer = (ctx: CloudContext, customer: string | null) => Boolean(accountByStripe(ctx, 'stripe_customer_id', customer) ?? checkoutBy(ctx, 'customer_id', customer));
const ourSubscription = (ctx: CloudContext, subscription: string | null) => Boolean(accountByStripe(ctx, 'stripe_subscription_id', subscription) ?? checkoutBy(ctx, 'subscription_id', subscription));

/** Does this charge belong to a Manasites purchase? (payment intent, customer, or our metadata mark) */
function ourCharge(ctx: CloudContext, charge: StripeObject): boolean {
  const invoice = objectOr(charge.invoice);
  return Boolean(checkoutBy(ctx, 'payment_intent_id', idOf(charge.payment_intent))) || ourCustomer(ctx, idOf(charge.customer)) || isOurStripeObject(charge)
    || (invoice != null && ourSubscription(ctx, invoiceSubscriptionId(invoice)));
}

/** Follows a subscription that still runs (Stripe or Lemon Squeezy). */
function followsSubscription(account: AccountRow): boolean {
  return (account.stripe_subscription_id != null && ACTIVE_SUBSCRIPTION.has(account.stripe_status ?? ''))
    || (account.ls_subscription_id != null && LS_ACTIVE.has(account.ls_status ?? ''));
}

// ---- grants -------------------------------------------------------------------------------------------

/** What a subscription gives, from Stripe's current state and the paid-through date. */
function subscriptionGrant(sub: StripeObject, catalog: Catalog, paidThrough: number | null, now: number): { grant: Grant; item: CatalogItem | null } {
  const prices = items(sub.items).map((entry) => idOf(entry.price));
  const item = prices.map((price) => itemByPrice(catalog, price)).find((found) => found?.kind === 'subscription') ?? null;
  const status = String(sub.status ?? '');
  const active = ACTIVE_SUBSCRIPTION.has(status);
  const paid = paidThrough ?? subscriptionPeriodEnd(sub) ?? now;
  let expiresAt: number;
  if (!active) expiresAt = Math.min(now, ms(sub.ended_at) ?? now);
  else {
    const cancelAt = ms(sub.cancel_at) ?? (sub.cancel_at_period_end === true ? subscriptionPeriodEnd(sub) ?? paid : null);
    expiresAt = cancelAt == null ? paid + RENEWAL_GRACE_MS : Math.min(cancelAt, paid + RENEWAL_GRACE_MS);
  }
  return {
    item,
    grant: {
      ...(item ? { plan: item.plan, seats: item.seats } : {}),
      status: active ? 'active' : 'inactive',
      expires_at: expiresAt,
      stripe_subscription_id: String(sub.id),
      stripe_customer_id: idOf(sub.customer) ?? undefined,
      stripe_price_id: item?.price ?? prices[0] ?? null,
      stripe_status: status,
      stripe_period_end: paid,
    },
  };
}

function hold(account: AccountRow, kind: 'subscription' | 'order', id: string, grant: Grant, reason: string, now: number): StripeOutcome {
  return {
    action: grant.status === 'active' ? 'conflict' : 'ignored',
    account: account.id,
    reason,
    held: { source: `${kind}:${id}`, kind, id, orderId: null, updatedAt: now, reason, candidate: grant },
  };
}

/**
 * Desktop access ends (subscription ended, refund, dispute). A held subscription that still runs
 * takes over; else an active account with web credits left keeps the web plan; else it is inactive.
 */
function endAccess(ctx: CloudContext, account: AccountRow, patch: Grant, now: number, why: string): StripeOutcome {
  const updated = ctx.db.updateAccount(account.id, { ...patch, status: 'inactive' }, now);
  if (failover(ctx, updated, now, 'stripe')) return { action: 'updated', account: account.id, reason: `${why}; a held subscription took over` };
  if (account.status === 'active' && creditSummary(ctx, account.id).balanceUsd > 0) {
    ctx.db.updateAccount(account.id, { plan: 'web', seats: 1, status: 'active', expires_at: null }, now);
    return { action: 'updated', account: account.id, reason: `${why}; desktop access ended, the web plan stays for the credits left` };
  }
  return { action: 'updated', account: account.id, reason: why };
}

/** A subscription under an account's email that the account doesn't follow (checkout or a held one's event). */
function placeSubscription(ctx: CloudContext, account: AccountRow, subId: string, grant: Grant, now: number): StripeOutcome {
  const adopt = (reason: string): StripeOutcome => ({ action: 'updated', account: ctx.db.updateAccount(account.id, grant, now).id, reason });
  const active = grant.status === 'active';
  if (!accountUsable(account, now)) return active ? adopt(`the account had no access; it now follows subscription ${subId}`) : hold(account, 'subscription', subId, grant, 'another subscription, not active', now);
  if (!active) return hold(account, 'subscription', subId, grant, 'another subscription, not active', now);
  if (WEB_ONLY_PLANS.has(account.plan)) return adopt('a web account bought a desktop plan');
  if (!followsSubscription(account) && (grant.seats ?? 0) >= account.seats && endOf(grant.expires_at) >= endOf(account.expires_at)) {
    return adopt(`subscription ${subId} gives at least the current seats and end date`);
  }
  return hold(account, 'subscription', subId, grant, followsSubscription(account)
    ? `the account follows subscription ${account.stripe_subscription_id ?? account.ls_subscription_id}; held for the admin`
    : 'the account already has access with more seats or a later end date; held for the admin', now);
}

/** D4: a test-mode purchase never creates an account. Replayable: once the admin invites the email, a resend applies it. */
function heldTest(session: StripeObject, email: string, item: CatalogItem): StripeOutcome {
  return { action: 'ignored', reason: TEST_NO_ACCOUNT, replayable: true, testHeld: { session: String(session.id), email, item: item.key, reason: TEST_NO_ACCOUNT } };
}

function grantSubscription(ctx: CloudContext, session: StripeObject, item: CatalogItem, email: string, now: number): StripeOutcome {
  const sub = objectOr(session.subscription);
  if (!sub || !isStripeId(sub.id)) return { action: 'ignored', reason: 'the checkout has no subscription' };
  const { grant } = subscriptionGrant(sub, stripeCatalog(ctx).catalog, subscriptionPeriodEnd(sub), now);
  // The plan comes from the subscription's price; the paid line item's price is the fallback.
  grant.plan ??= item.plan;
  grant.seats ??= item.seats;
  grant.stripe_session_id = String(session.id);
  grant.stripe_customer_id ??= idOf(session.customer) ?? undefined;
  const own = accountByStripe(ctx, 'stripe_subscription_id', sub.id);
  if (own) return { action: 'updated', account: ctx.db.updateAccount(own.id, grant, now).id, reason: 'the account already follows this subscription' };
  const account = ctx.db.accountByEmail(email);
  if (!account && session.livemode !== true && !ctx.config.stripe.testNewAccounts) return heldTest(session, email, item);
  if (!account) return { action: 'created', account: ctx.db.createAccount(email, { source: 'stripe', ...grant }, now).id };
  return placeSubscription(ctx, account, sub.id, grant, now);
}

/** A one-time license: plan + seats for `days`, from now or from the current end date while active. */
function grantLicense(ctx: CloudContext, session: StripeObject, item: CatalogItem, email: string, now: number): StripeOutcome {
  const days = (item.days ?? 0) * DAY;
  const grantFrom = (from: number): Grant => ({
    plan: item.plan, seats: item.seats, status: 'active', expires_at: from + days,
    stripe_session_id: String(session.id), stripe_subscription_id: null, stripe_price_id: item.price, stripe_status: 'paid', stripe_period_end: null,
    stripe_customer_id: idOf(session.customer) ?? undefined,
  });
  const account = ctx.db.accountByEmail(email);
  if (!account && session.livemode !== true && !ctx.config.stripe.testNewAccounts) return heldTest(session, email, item);
  if (!account) return { action: 'created', account: ctx.db.createAccount(email, { source: 'stripe', ...grantFrom(now) }, now).id };
  const adopt = (grant: Grant, reason: string): StripeOutcome => ({ action: 'updated', account: ctx.db.updateAccount(account.id, grant, now).id, reason });
  if (!accountUsable(account, now)) return adopt(grantFrom(now), 'the account had no access; it now follows this license');
  if (WEB_ONLY_PLANS.has(account.plan)) return adopt(grantFrom(now), 'a web account bought a desktop license');
  const extended = grantFrom(account.expires_at != null && account.expires_at > now ? account.expires_at : now);
  if (followsSubscription(account)) {
    return hold(account, 'order', String(session.id), extended, `the account follows subscription ${account.stripe_subscription_id ?? account.ls_subscription_id}; held for the admin`, now);
  }
  const followsLicense = account.stripe_session_id != null && account.stripe_subscription_id == null && account.stripe_status === 'paid';
  if (followsLicense) return adopt(extended, 'license extended from the current end date');
  if (account.expires_at != null && (item.seats ?? 0) >= account.seats) return adopt(extended, 'the license gives at least the current seats; extended from the current end date');
  return hold(account, 'order', String(session.id), extended, 'the account already has access with no end date or more seats; held for the admin', now);
}

function grantCredits(ctx: CloudContext, session: StripeObject, item: CatalogItem, quantity: number, email: string, now: number): StripeOutcome {
  const usd = Math.round((item.creditsUsd ?? 0) * quantity * 100) / 100;
  const test = session.livemode !== true;
  let account = ctx.db.accountByEmail(email);
  if (!account && test && !ctx.config.stripe.testNewAccounts) return heldTest(session, email, item);
  if (account && test) {
    const problem = testLimitProblem(ctx, account.id, usd);
    if (problem) return { action: 'ignored', account: account.id, reason: `${problem}; held for the admin`, testHeld: { session: String(session.id), email, item: item.key, reason: problem } };
  }
  const created = !account;
  if (!account) account = ctx.db.createAccount(email, { plan: 'web', seats: 1, status: 'active', source: 'stripe', stripe_customer_id: idOf(session.customer) }, now);
  const applied = addCredits(ctx, account.id, usd, { kind: 'purchase', ref: `stripe-session:${String(session.id)}`, note: `Credit pack: ${item.key}`, test });
  if (!applied) return { action: 'ignored', account: account.id, reason: 'credit pack already applied' };
  return { action: created ? 'created' : 'updated', account: account.id, reason: `credit pack +$${usd.toFixed(2)}` };
}

/**
 * A Checkout Session read back from Stripe (line items, subscription and payment intent's latest
 * charge expanded) → the grant. Run inside a transaction. Applies a session once.
 */
export function applyPaidSession(ctx: CloudContext, session: StripeObject, by: 'webhook' | 'confirm', now: number): StripeOutcome {
  if (!isOurStripeObject(session)) return { action: 'ignored', reason: NOT_OURS };
  if (session.status !== 'complete' || session.payment_status !== 'paid') return { action: 'ignored', reason: `not paid (payment status: ${String(session.payment_status ?? 'unknown')})` };
  const existing = checkoutBy(ctx, 'session_id', String(session.id));
  if (existing) return { action: 'ignored', account: existing.account_id, reason: 'checkout already applied' };
  if (isTopupSession(session)) return applyTopup(ctx, session, by, now);
  const lines = items(session.line_items);
  if (lines.length !== 1) return { action: 'ignored', reason: `expected one line item, found ${lines.length}` };
  const price = idOf(lines[0].price);
  const item = itemByPrice(stripeCatalog(ctx).catalog, price);
  if (!item) return { action: 'ignored', reason: `price ${price ?? 'none'} is not in the Manasites catalog`, replayable: true };
  const mode = item.kind === 'subscription' ? 'subscription' : 'payment';
  if (session.mode !== mode) return { action: 'ignored', reason: `the catalog sells "${item.key}" as a ${item.kind}, but the checkout was in ${String(session.mode)} mode`, replayable: true };
  const email = normalizeEmail(session.customer_details?.email ?? session.customer_email);
  if (!email) return { action: 'ignored', reason: 'no customer email' };
  const charge = objectOr(objectOr(session.payment_intent)?.latest_charge);
  if (charge && (charge.refunded === true || charge.disputed === true)) return { action: 'ignored', reason: 'the payment was refunded or disputed before it was applied' };
  const quantity = Math.max(1, Math.floor(Number(lines[0].quantity) || 1));
  const outcome = item.kind === 'credits' ? grantCredits(ctx, session, item, quantity, email, now)
    : item.kind === 'license' ? grantLicense(ctx, session, item, email, now)
      : grantSubscription(ctx, session, item, email, now);
  if (outcome.account && (outcome.action !== 'ignored' || outcome.held)) {
    ctx.db.sql.prepare(`INSERT INTO stripe_checkouts (session_id, account_id, catalog_key, price_id, kind, outcome, livemode, customer_id, subscription_id, payment_intent_id, credits_micros, days, applied_at, applied_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      String(session.id), outcome.account, item.key, item.price, item.kind, outcome.held ? 'conflict' : outcome.action, session.livemode === true ? 1 : 0,
      idOf(session.customer), idOf(session.subscription), idOf(session.payment_intent),
      item.kind === 'credits' ? toMicros((item.creditsUsd ?? 0) * quantity) : null, item.kind === 'license' ? item.days ?? null : null, now, by,
    );
    // The money event (src/purchases.ts): what the buyer paid, from the session Stripe sent back.
    recordPurchase(ctx, {
      accountId: outcome.account, at: now, source: 'stripe', kind: item.kind === 'subscription' ? 'new' : item.kind, ref: `stripe-session:${String(session.id)}`,
      item: item.key, plan: item.plan ?? null, seats: item.seats ?? null, amountCents: cents(session.amount_total), currency: currencyOf(session.currency),
      method: 'card', status: 'paid', livemode: session.livemode === true,
      stripe: { sessionId: String(session.id), invoiceId: idOf(session.invoice), paymentIntentId: idOf(session.payment_intent), subscriptionId: idOf(session.subscription), customerId: idOf(session.customer) },
      note: outcome.held ? 'held for the admin (the account follows another purchase)' : null, by: 'stripe',
    });
  }
  return outcome;
}

/**
 * invoice.paid → a `renewal` purchase (amount_paid). The subscription's first invoice is the
 * checkout's own payment (recorded with the session), so it is skipped.
 */
function recordRenewal(ctx: CloudContext, invoice: StripeObject, sub: StripeObject, accountId: string | null, now: number) {
  const invoiceId = idOf(invoice);
  if (!invoiceId || invoice.billing_reason === 'subscription_create') return;
  if (ctx.db.sql.prepare('SELECT 1 FROM purchases WHERE stripe_invoice_id = ?').get(invoiceId)) return;
  const account = accountId ?? accountByStripe(ctx, 'stripe_subscription_id', String(sub.id))?.id ?? checkoutBy(ctx, 'subscription_id', String(sub.id))?.account_id ?? null;
  if (!account) return;
  const item = items(sub.items).map((entry) => itemByPrice(stripeCatalog(ctx).catalog, idOf(entry.price))).find((found) => found != null) ?? null;
  recordPurchase(ctx, {
    accountId: account, at: now, source: 'stripe', kind: 'renewal', ref: `stripe-invoice:${invoiceId}`,
    item: item?.key ?? null, plan: item?.plan ?? null, seats: item?.seats ?? null, amountCents: cents(invoice.amount_paid), currency: currencyOf(invoice.currency),
    method: 'card', status: 'paid', livemode: invoice.livemode === true,
    stripe: { invoiceId, paymentIntentId: idOf(invoice.payment_intent), subscriptionId: String(sub.id), customerId: idOf(invoice.customer) ?? idOf(sub.customer) },
    by: 'stripe',
  });
}

/**
 * A refund or a dispute → a negative purchase row, and the original row's status. Refunds are
 * recorded by what was newly given back (Stripe's amount_refunded is a running total), so several
 * partial refunds add up and a retried event adds nothing.
 */
function recordChargeProblem(ctx: CloudContext, charge: StripeObject, dispute: boolean, accountId: string | null, now: number) {
  const chargeId = idOf(charge);
  if (!chargeId) return;
  const invoiceId = idOf(charge.invoice);
  const original = originalPurchase(ctx, { paymentIntentId: idOf(charge.payment_intent), invoiceId });
  const account = original?.account_id ?? accountId;
  if (!account) return;
  const amount = cents(charge.amount) ?? 0;
  const base = {
    accountId: account, at: now, source: 'stripe' as const, item: original?.item ?? null, plan: original?.plan ?? null, seats: original?.seats ?? null,
    currency: currencyOf(charge.currency) ?? original?.currency ?? null, method: 'card' as const, livemode: original ? original.livemode : charge.livemode === true,
    stripe: {
      sessionId: original?.stripe_session_id ?? null, invoiceId: invoiceId ?? original?.stripe_invoice_id ?? null, paymentIntentId: idOf(charge.payment_intent) ?? original?.stripe_payment_intent_id ?? null,
      subscriptionId: original?.stripe_subscription_id ?? null, customerId: idOf(charge.customer) ?? original?.stripe_customer_id ?? null,
    },
    by: 'stripe',
  };
  if (dispute) {
    // A charge already refunded can't lose that money a second time.
    const open = amount - refundedCents(ctx, `stripe-refund:${chargeId}:`);
    if (open <= 0) return;
    const written = recordPurchase(ctx, { ...base, kind: 'dispute', status: 'disputed', ref: `stripe-dispute:${chargeId}`, amountCents: -open, note: `dispute on charge ${chargeId}` });
    if (written && original) setPurchaseStatus(ctx, original.id, 'disputed');
    return;
  }
  const total = cents(charge.amount_refunded) ?? (charge.refunded === true ? amount : 0);
  const newly = total - refundedCents(ctx, `stripe-refund:${chargeId}:`);
  if (newly <= 0) return;
  const full = charge.refunded === true || (amount > 0 && total >= amount);
  recordPurchase(ctx, { ...base, kind: 'refund', status: 'refunded', ref: `stripe-refund:${chargeId}:${total}`, amountCents: -newly, note: full ? 'full refund' : 'partial refund' });
  if (full && original) setPurchaseStatus(ctx, original.id, 'refunded');
}

// ---- subscription changes, renewals, refunds, disputes --------------------------------------------------

/** customer.subscription.* and invoice.paid: Stripe's current subscription → the account that follows it. */
function applySubscriptionState(ctx: CloudContext, sub: StripeObject, paidInvoiceEnd: number | null, now: number): StripeOutcome {
  const catalog = stripeCatalog(ctx).catalog;
  const own = accountByStripe(ctx, 'stripe_subscription_id', String(sub.id));
  if (own) {
    const { grant, item } = subscriptionGrant(sub, catalog, maxOf(own.stripe_period_end, paidInvoiceEnd), now);
    const note = item ? '' : `; price ${String(grant.stripe_price_id ?? 'none')} is not in the catalog, plan and seats unchanged`;
    if (grant.status === 'inactive' && WEB_ONLY_PLANS.has(own.plan) && own.status === 'active') {
      return { action: 'ignored', account: own.id, reason: `subscription ${String(sub.status)}; desktop access ended earlier and the web plan stays` };
    }
    if (grant.status === 'inactive') return endAccess(ctx, own, grant, now, `subscription ${String(sub.status)}${note}`);
    // After a full refund or a dispute, the subscription may still run in Stripe: access comes back
    // only with a newly paid period, never with a status change alone.
    const reversed = own.stripe_status === 'refunded' || own.stripe_status === 'disputed';
    if (reversed && !(paidInvoiceEnd != null && paidInvoiceEnd > (own.stripe_period_end ?? 0))) {
      return { action: 'ignored', account: own.id, reason: `the last payment was ${own.stripe_status}; access comes back with the next paid period` };
    }
    ctx.db.updateAccount(own.id, grant, now);
    return { action: 'updated', account: own.id, reason: `subscription ${String(sub.status)}${paidInvoiceEnd ? ', paid through the new period' : ''}${note}` };
  }
  const row = checkoutBy(ctx, 'subscription_id', String(sub.id));
  if (row?.outcome === 'conflict') {
    const account = ctx.db.accountById(row.account_id);
    if (!account) return { action: 'ignored', reason: 'the account is gone' };
    const { grant } = subscriptionGrant(sub, catalog, paidInvoiceEnd, now);
    return placeSubscription(ctx, account, String(sub.id), { ...grant, stripe_session_id: row.session_id }, now);
  }
  if (row) return { action: 'ignored', account: row.account_id, reason: 'the account no longer follows this subscription' };
  return { action: 'ignored', reason: isOurStripeObject(sub) ? NOT_LINKED : NOT_OURS };
}

/** A full refund or a dispute of a license: its days are taken back; nothing left ends it. */
function reverseLicense(ctx: CloudContext, row: CheckoutRow, what: string, now: number): StripeOutcome {
  const account = ctx.db.accountById(row.account_id);
  if (!account) return { action: 'ignored', reason: 'the account is gone' };
  if (row.outcome === 'conflict') {
    const reason = `held license ${what}`;
    return { action: 'ignored', account: account.id, reason, held: { source: `order:${row.session_id}`, kind: 'order', id: row.session_id, orderId: null, updatedAt: now, reason, candidate: { status: 'inactive', stripe_status: what } } };
  }
  if (followsSubscription(account) && account.stripe_session_id !== row.session_id) return { action: 'ignored', account: account.id, reason: `license ${what}, but the account follows a subscription now` };
  if (account.expires_at == null) return { action: 'ignored', account: account.id, reason: `license ${what}, but the account has no end date (set by the admin)` };
  const end = account.expires_at - (row.days ?? 0) * DAY;
  if (end > now) { ctx.db.updateAccount(account.id, { expires_at: end }, now); return { action: 'updated', account: account.id, reason: `license ${what}: ${row.days} days taken back` }; }
  return endAccess(ctx, account, { status: 'inactive', expires_at: now, stripe_status: what }, now, `license ${what}`);
}

/** charge.refunded / charge.dispute.created, with the charge read back from Stripe (invoice expanded). */
function applyChargeProblem(ctx: CloudContext, charge: StripeObject, dispute: boolean, now: number): StripeOutcome {
  const what = dispute ? 'disputed' : 'refunded';
  const amount = Number(charge.amount) || 0;
  const full = dispute || charge.refunded === true || (amount > 0 && Number(charge.amount_refunded) >= amount);
  const row = checkoutBy(ctx, 'payment_intent_id', idOf(charge.payment_intent));
  if (row) {
    if (row.kind === 'credits') return reverseCredits(ctx, row, charge, dispute, now);
    if (!full) return { action: 'ignored', account: row.account_id, reason: 'partial refund (nothing taken back)' };
    if (row.reversed_at != null) return { action: 'ignored', account: row.account_id, reason: `already taken back (${row.reversed_reason ?? 'refund'})` };
    ctx.db.sql.prepare('UPDATE stripe_checkouts SET reversed_at = ?, reversed_reason = ? WHERE session_id = ?').run(now, what, row.session_id);
    return reverseLicense(ctx, row, what, now);
  }
  const invoice = objectOr(charge.invoice);
  const subId = invoice ? invoiceSubscriptionId(invoice) : null;
  const account = accountByStripe(ctx, 'stripe_subscription_id', subId);
  if (!account) {
    const ours = ourSubscription(ctx, subId) || ourCustomer(ctx, idOf(charge.customer));
    return { action: 'ignored', reason: ours ? 'not a payment of the subscription an account follows' : NOT_OURS };
  }
  if (!full) return { action: 'ignored', account: account.id, reason: 'partial refund (nothing taken back)' };
  return endAccess(ctx, account, { status: 'inactive', expires_at: now, stripe_status: what }, now, `subscription payment ${what}`);
}

// ---- credits: in-app top-ups, refunds, disputes --------------------------------------------------

const CENT_MICROS = 10_000;

/** A Checkout Session the web app's "Add credits" made (billing/topups.ts). */
export const isTopupSession = (session: StripeObject | null | undefined) => isOurStripeObject(session) && session?.metadata?.kind === 'topup';

/**
 * A paid top-up → credits for the account in its metadata (also its client_reference_id), never the
 * Checkout email. The amount is the line item Stripe sent back (before tax) and must match what the
 * Cloud asked for. One paid dollar = one dollar of credits.
 */
function applyTopup(ctx: CloudContext, session: StripeObject, by: 'webhook' | 'confirm', now: number): StripeOutcome {
  const accountId = typeof session.metadata?.account_id === 'string' ? session.metadata.account_id : '';
  if (!accountId || session.client_reference_id !== accountId) return { action: 'ignored', reason: 'a top-up without its account' };
  const account = ctx.db.accountById(accountId);
  if (!account) return { action: 'ignored', reason: 'the account is gone' };
  if (session.mode !== 'payment') return { action: 'ignored', account: accountId, reason: `a top-up in ${String(session.mode)} mode` };
  const lines = items(session.line_items);
  if (lines.length !== 1) return { action: 'ignored', account: accountId, reason: `expected one line item, found ${lines.length}` };
  const line = lines[0];
  const currency = String(line.currency ?? session.currency ?? '').toLowerCase();
  if (currency !== 'usd') return { action: 'ignored', account: accountId, reason: `paid in ${currency || 'an unknown currency'}, not US dollars` };
  const paidCents = Number(line.amount_subtotal) - (Number(line.amount_discount) || 0);
  const askedCents = Math.round(Number(session.metadata?.credits_usd) * 100);
  if (!Number.isInteger(paidCents) || paidCents <= 0 || paidCents !== askedCents) return { action: 'ignored', account: accountId, reason: 'the paid amount does not match the top-up' };
  const charge = objectOr(objectOr(session.payment_intent)?.latest_charge);
  if (charge && (charge.refunded === true || charge.disputed === true)) return { action: 'ignored', account: accountId, reason: 'the payment was refunded or disputed before it was applied' };
  const usd = paidCents / 100;
  const test = session.livemode !== true;
  if (test) {
    const problem = testLimitProblem(ctx, accountId, usd);
    if (problem) return { action: 'ignored', account: accountId, reason: `${problem}; held for the admin`, testHeld: { session: String(session.id), email: account.email, item: 'topup', reason: problem } };
  }
  if (!addCredits(ctx, accountId, usd, { kind: 'purchase', ref: `stripe-session:${String(session.id)}`, note: 'Credits bought', test })) return { action: 'ignored', account: accountId, reason: 'top-up already applied' };
  ctx.db.sql.prepare(`INSERT INTO stripe_checkouts (session_id, account_id, catalog_key, price_id, kind, outcome, livemode, customer_id, subscription_id, payment_intent_id, credits_micros, days, applied_at, applied_by)
    VALUES (?, ?, 'topup', ?, 'credits', 'updated', ?, ?, NULL, ?, ?, NULL, ?, ?)`).run(
    String(session.id), accountId, idOf(line.price) ?? 'price_data', session.livemode === true ? 1 : 0, idOf(session.customer), idOf(session.payment_intent), toMicros(usd), now, by,
  );
  recordPurchase(ctx, {
    accountId, at: now, source: 'stripe', kind: 'credits', ref: `stripe-session:${String(session.id)}`, item: 'topup', plan: null, seats: null,
    amountCents: cents(session.amount_total), currency: currencyOf(session.currency), method: 'card', status: 'paid', livemode: session.livemode === true,
    stripe: { sessionId: String(session.id), invoiceId: idOf(session.invoice), paymentIntentId: idOf(session.payment_intent), subscriptionId: null, customerId: idOf(session.customer) },
    note: null, by: 'stripe',
  });
  // "Save this card for auto-recharge" was ticked: keep the card for off-session payments.
  const saved = saveCardFromSession(ctx, accountId, session, now);
  return { action: 'updated', account: accountId, reason: `top-up +$${usd.toFixed(2)}${saved ? '; card saved for auto-recharge' : ''}`, receipt: { to: account.email, creditsUsd: usd, ...(test ? { test: true } : {}) } };
}

/** The top-up confirmation email (mailer.ts topupReceiptEmail). Never throws: the credits are already added. */
export function sendTopupReceipt(ctx: CloudContext, outcome: StripeOutcome): void {
  const failed = (error: unknown) => ctx.log.error('billing email failed', { account: outcome.account ?? null, error: error instanceof Error ? error.message : String(error) });
  if (outcome.receipt) ctx.mailer.send(topupReceiptEmail(outcome.receipt.to, outcome.receipt.creditsUsd, outcome.receipt.test === true)).catch(failed);
  if (outcome.notice) ctx.mailer.send(outcome.notice).catch(failed);
}

/**
 * What the ledger already took back from one credit purchase: refunds, disputes and admin refunds
 * (refs `stripe-reversal:<session>` and `stripe-reversal:<session>:…`); undo entries count against it.
 */
export function reversalTakenMicros(ctx: CloudContext, sessionId: string): number {
  const prefix = `stripe-reversal:${sessionId}`;
  const row = ctx.db.sql.prepare('SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_ledger WHERE ref = ? OR substr(ref, 1, ?) = ?').get(prefix, prefix.length + 1, `${prefix}:`) as { n: number };
  return -Number(row.n);
}

/**
 * A refund or a dispute of a credit purchase. A refund takes back credits in proportion to the money
 * given back (Stripe's amount_refunded is a running total, so partial refunds add up and a retried
 * event takes nothing twice); a dispute takes back all that is left and pauses the account's top-ups
 * and new builds. What an admin refund already took (billing/topups.ts) counts. The balance may go
 * below zero: the customer spent credits whose money went back.
 */
function reverseCredits(ctx: CloudContext, row: CheckoutRow, charge: StripeObject, dispute: boolean, now: number): StripeOutcome {
  const credits = row.credits_micros ?? 0;
  const amount = cents(charge.amount) ?? 0;
  let target = credits;
  let ref = `stripe-reversal:${row.session_id}:dispute`;
  if (!dispute) {
    const refunded = cents(charge.amount_refunded) ?? (charge.refunded === true ? amount : 0);
    target = amount > 0 ? Math.round(credits * Math.min(1, refunded / amount)) : credits;
    ref = `stripe-reversal:${row.session_id}:refund:${refunded}`;
  }
  if (dispute) ctx.db.sql.prepare("UPDATE stripe_checkouts SET reversed_at = ?, reversed_reason = 'disputed' WHERE session_id = ?").run(now, row.session_id);
  else if (target >= credits) ctx.db.sql.prepare("UPDATE stripe_checkouts SET reversed_at = COALESCE(reversed_at, ?), reversed_reason = COALESCE(reversed_reason, 'refunded') WHERE session_id = ?").run(now, row.session_id);
  const take = target - reversalTakenMicros(ctx, row.session_id);
  const paused = dispute ? '; top-ups and new builds are paused' : '';
  if (take < CENT_MICROS) return { action: dispute ? 'updated' : 'ignored', account: row.account_id, reason: `nothing left to take back${paused}` };
  addCredits(ctx, row.account_id, -take / 1_000_000, { kind: 'refund', ref, note: dispute ? 'Credits taken back: payment disputed' : 'Credits taken back: payment refunded', test: row.livemode === 0 });
  return { action: 'updated', account: row.account_id, reason: `credits ${dispute ? 'disputed' : 'refunded'} −$${toUsd(take).toFixed(2)}${paused}` };
}

/** charge.dispute.closed: a won dispute (or a closed inquiry) gives the credits back and ends the pause. */
function applyDisputeClosed(ctx: CloudContext, dispute: StripeObject, charge: StripeObject, now: number): StripeOutcome {
  const status = String(dispute.status ?? '');
  const row = checkoutBy(ctx, 'payment_intent_id', idOf(charge.payment_intent));
  if (!row) return { action: 'ignored', reason: `dispute ${status}; not a credit purchase (desktop access is restored by hand)` };
  if (status !== 'won' && status !== 'warning_closed') return { action: 'ignored', account: row.account_id, reason: `dispute ${status}; the account stays paused until an admin clears it` };
  if (row.kind !== 'credits') return { action: 'ignored', account: row.account_id, reason: `dispute ${status} on a ${row.kind}; restore access by hand` };
  const taken = ctx.db.sql.prepare('SELECT amount_micros FROM credit_ledger WHERE ref = ?').get(`stripe-reversal:${row.session_id}:dispute`) as { amount_micros: number } | undefined;
  const back = taken ? -taken.amount_micros : 0;
  const restored = back > 0 && addCredits(ctx, row.account_id, back / 1_000_000, { kind: 'adjust', ref: `stripe-reinstate:${row.session_id}`, note: 'Dispute won: credits back', test: row.livemode === 0 });
  ctx.db.sql.prepare("UPDATE stripe_checkouts SET reversed_at = NULL, reversed_reason = 'dispute won' WHERE session_id = ? AND reversed_reason = 'disputed'").run(row.session_id);
  const chargeId = idOf(charge);
  const lost = chargeId ? ctx.db.sql.prepare('SELECT amount_cents FROM purchases WHERE ref = ?').get(`stripe-dispute:${chargeId}`) as { amount_cents: number } | undefined : undefined;
  if (chargeId && lost && lost.amount_cents < 0) {
    const original = originalPurchase(ctx, { paymentIntentId: idOf(charge.payment_intent) });
    const written = recordPurchase(ctx, {
      accountId: row.account_id, at: now, source: 'stripe', kind: 'dispute', status: 'paid', ref: `stripe-dispute-won:${chargeId}`, amountCents: -lost.amount_cents,
      item: original?.item ?? null, plan: null, seats: null, currency: currencyOf(charge.currency), method: 'card', livemode: charge.livemode === true,
      stripe: { sessionId: row.session_id, invoiceId: null, paymentIntentId: idOf(charge.payment_intent), subscriptionId: null, customerId: idOf(charge.customer) },
      note: `dispute ${status} on charge ${chargeId}`, by: 'stripe',
    });
    if (written && original) setPurchaseStatus(ctx, original.id, 'paid');
  }
  return { action: 'updated', account: row.account_id, reason: `dispute ${status}${restored ? `: +$${toUsd(back).toFixed(2)} of credits back` : ''}; the pause ends` };
}

/** refund.failed / charge.refund.updated: a failed admin refund (billing/topups.ts) gives its credits back, once. */
function refundFailed(ctx: CloudContext, refund: StripeObject): StripeOutcome {
  const ref = typeof refund.metadata?.ledger_ref === 'string' ? refund.metadata.ledger_ref : '';
  if (refund.status !== 'failed') return { action: 'ignored', reason: `refund ${String(refund.status ?? 'unknown')}` };
  if (!isOurStripeObject(refund) || !/^stripe-reversal:(cs|pi)_[A-Za-z0-9_]+:admin:[A-Za-z0-9_-]+$/.test(ref)) return { action: 'ignored', reason: NOT_OURS };
  const entry = ctx.db.sql.prepare('SELECT account_id, amount_micros, test FROM credit_ledger WHERE ref = ?').get(ref) as { account_id: string; amount_micros: number; test: number } | undefined;
  if (!entry) return { action: 'ignored', reason: 'no ledger entry for this refund' };
  const back = addCredits(ctx, entry.account_id, -entry.amount_micros / 1_000_000, { kind: 'adjust', ref: `${ref}:undo`, note: 'Refund failed: credits back', test: entry.test === 1 });
  return back ? { action: 'updated', account: entry.account_id, reason: `refund failed: +$${toUsd(-entry.amount_micros).toFixed(2)} of credits back` } : { action: 'ignored', account: entry.account_id, reason: 'credits already given back' };
}

// ---- events -----------------------------------------------------------------------------------------

/** Reads a Checkout Session back with what a grant needs. */
export const fetchSession = (client: StripeClient, id: string) =>
  client.get(`/v1/checkout/sessions/${id}`, { expand: ['line_items', 'subscription', 'payment_intent.latest_charge'] });

type Work = (now: number) => StripeOutcome;
const ignore = (reason: string, replayable = false): Work => () => ({ action: 'ignored', reason, replayable: replayable || undefined });

/**
 * Reads from Stripe what the event needs (outside any transaction: these are network calls) and
 * returns the step that applies it. Objects that are not ours are recognised from the event body and
 * local records, so nothing is read from Stripe for them (except a dispute, which carries no customer).
 */
export async function prepareStripeEvent(ctx: CloudContext, client: StripeClient, event: StripeObject): Promise<Work> {
  const type = String(event.type ?? '');
  const object = objectOr(event.data?.object) ?? {};
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (!isOurStripeObject(object)) return ignore(NOT_OURS);
      if (!isStripeId(object.id)) return ignore('no session id');
      const session = await fetchSession(client, object.id);
      return (now) => applyPaidSession(ctx, session, 'webhook', now);
    }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      return ignore(isOurStripeObject(object) ? `checkout ${type.slice('checkout.session.'.length)}: nothing granted` : NOT_OURS);
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      const subId = idOf(object);
      if (!isStripeId(subId) || !ourSubscription(ctx, subId)) return ignore(isOurStripeObject(object) ? NOT_LINKED : NOT_OURS);
      const sub = await client.get(`/v1/subscriptions/${subId}`);
      return (now) => applySubscriptionState(ctx, sub, null, now);
    }
    case 'invoice.paid': {
      const subId = invoiceSubscriptionId(object);
      if (!isStripeId(subId) || !isStripeId(object.id) || !ourSubscription(ctx, subId)) return ignore(isOurStripeObject({ metadata: invoiceMetadata(object) }) ? NOT_LINKED : NOT_OURS);
      const invoice = await client.get(`/v1/invoices/${object.id}`);
      const sub = await client.get(`/v1/subscriptions/${subId}`);
      return (now) => {
        if (invoice.status !== 'paid') return { action: 'ignored', reason: `the invoice is ${String(invoice.status)}, not paid` };
        const result = applySubscriptionState(ctx, sub, invoicePeriodEnd(invoice) ?? subscriptionPeriodEnd(sub), now);
        recordRenewal(ctx, invoice, sub, result.account ?? null, now);
        return result;
      };
    }
    case 'charge.refunded': {
      if (!isStripeId(object.id) || !ourCharge(ctx, object)) return ignore(NOT_OURS);
      const charge = await client.get(`/v1/charges/${object.id}`, { expand: ['invoice'] });
      return (now) => {
        const result = applyChargeProblem(ctx, charge, false, now);
        recordChargeProblem(ctx, charge, false, result.account ?? null, now);
        return result;
      };
    }
    case 'charge.dispute.created': {
      const chargeId = idOf(object.charge);
      if (!isStripeId(chargeId)) return ignore(NOT_OURS);
      const charge = await client.get(`/v1/charges/${chargeId}`, { expand: ['invoice'] });
      return (now) => {
        if (!ourCharge(ctx, charge)) return { action: 'ignored', reason: NOT_OURS };
        const result = applyChargeProblem(ctx, charge, true, now);
        recordChargeProblem(ctx, charge, true, result.account ?? null, now);
        return result;
      };
    }
    case 'charge.dispute.closed': {
      const chargeId = idOf(object.charge);
      if (!isStripeId(object.id) || !isStripeId(chargeId)) return ignore(NOT_OURS);
      const dispute = await client.get(`/v1/disputes/${object.id}`);
      const charge = await client.get(`/v1/charges/${chargeId}`, { expand: ['invoice'] });
      return (now) => (ourCharge(ctx, charge) ? applyDisputeClosed(ctx, dispute, charge, now) : { action: 'ignored', reason: NOT_OURS });
    }
    case 'payment_intent.succeeded':
    case 'payment_intent.payment_failed': {
      // Checkout payments fire these too: only auto-recharge payments (metadata.kind) count here.
      if (!isRechargeIntent(object) || !isStripeId(object.id)) return ignore(isOurStripeObject(object) ? 'a checkout payment (applied by checkout.session.completed)' : NOT_OURS);
      const intent = await client.get(`/v1/payment_intents/${object.id}`);
      return (now) => (type === 'payment_intent.succeeded' ? applyRechargeSucceeded(ctx, intent, 'webhook', now) : applyRechargeFailed(ctx, intent, null, now));
    }
    case 'payment_method.detached': {
      if (!isStripeId(object.id)) return ignore(NOT_OURS);
      const id = object.id;
      return (now) => forgetCard(ctx, id, 'the card was removed in Stripe', now);
    }
    case 'refund.failed':
    case 'charge.refund.updated': {
      if (!isOurStripeObject(object) || !isStripeId(object.id)) return ignore(NOT_OURS);
      const refund = await client.get(`/v1/refunds/${object.id}`);
      return () => refundFailed(ctx, refund);
    }
    default:
      return ignore(`event ${type || 'unnamed'} not handled`);
  }
}

/** Test mode and key mode: events the Cloud must not apply with its settings (replayable after a fix). */
function modeGate(ctx: CloudContext, event: StripeObject): StripeOutcome | null {
  if (testModeRefused(ctx, event.livemode)) return { action: 'ignored', reason: 'test mode (production accepts it only with STRIPE_ALLOW_TEST_MODE=1)', replayable: true };
  const mode = keyMode(ctx.config.stripe.secretKey);
  if (mode && (event.livemode === true) !== (mode === 'live')) {
    return { action: 'ignored', reason: `a ${event.livemode === true ? 'live' : 'test'}-mode event, but STRIPE_SECRET_KEY is a ${mode} key`, replayable: true };
  }
  return null;
}

const seen = (ctx: CloudContext, id: string) => Boolean(ctx.db.sql.prepare('SELECT 1 FROM webhook_events WHERE id = ?').get(id));

/** One verified event: applied once, audited always (duplicates and foreign objects too). */
export async function handleStripeEvent(ctx: CloudContext, client: StripeClient, event: StripeObject): Promise<StripeOutcome> {
  const id = String(event.id);
  const type = String(event.type ?? '') || 'unknown';
  const object = idOf(objectOr(event.data?.object));
  const audit = (now: number, result: StripeOutcome) => {
    ctx.db.audit(now, 'stripe', `billing.stripe.${type}`, result.account ?? null, { action: result.action, reason: result.reason ?? null, object, event: id, livemode: event.livemode === true, duplicate: result.duplicate ?? false });
    if (result.held) ctx.db.audit(now, 'stripe', 'billing.conflict', result.account ?? null, { ...result.held, event: `stripe:${type}` });
    if (result.testHeld) ctx.db.audit(now, 'stripe', 'billing.test_held', result.account ?? null, { ...result.testHeld, event: `stripe:${type}` });
  };
  const duplicate = (): StripeOutcome => ({ action: 'ignored', duplicate: true, reason: 'already applied' });
  if (seen(ctx, id)) { const result = duplicate(); audit(ctx.now(), result); return result; }
  const gate = modeGate(ctx, event);
  const work: Work = gate ? () => gate : await prepareStripeEvent(ctx, client, event);
  const outcome = ctx.db.transaction(() => {
    const now = ctx.now();
    const result = seen(ctx, id) ? duplicate() : work(now);
    if (!result.duplicate && !result.replayable) ctx.db.sql.prepare('INSERT INTO webhook_events (id, source, event, received_at) VALUES (?, ?, ?, ?)').run(id, 'stripe', type, now);
    audit(now, result);
    return result;
  });
  sendTopupReceipt(ctx, outcome);
  return outcome;
}
