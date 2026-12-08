// In-app credit top-ups (phase 1 of `_deliverables/reports/Manasites credit top up plan.md`).
//
//   web app "Add credits" → POST /v1/web/topups { amountUsd }  (web.ts; the signed-in session names the account)
//     → startTopup: a Stripe Checkout Session for that account → the browser goes to Stripe
//   Stripe → the web app's Settings page (?topup=<session id>) → POST /v1/web/topups/confirm
//     and/or the checkout.session.completed webhook → applyPaidSession (stripe.ts) → applyTopup, once
//
// - The account comes from the web session, never from the Checkout email: client_reference_id and
//   metadata.account_id carry it, and the grant goes only there.
// - The amount is set here, in whole dollars: a preset or any amount from minUsd to maxUsd
//   (config.stripe.topups). One paid dollar = one dollar of credits; tax (STRIPE_AUTOMATIC_TAX=1) is
//   added on top. No promotion codes on top-ups.
// - Each account gets one Stripe Customer (accounts.stripe_customer_id), made once per account
//   (idempotency key), so a saved card can follow later (phase 3).
// - A disputed payment pauses top-ups and new builds (credits.ts disputedPayment).
// - Test mode (a test key, pilot plan D1/D2): the options say testMode, so "Add credits" shows the test
//   banner; startTopup refuses an amount that takes the account over its test credit limit (409
//   TEST_LIMIT); applyTopup checks it again when the payment comes in.
// - "Save this card for auto-recharge" (unticked by default): the session asks Stripe to keep the card
//   for off-session payments (setup_future_usage) and records the consent version (billing/auto-recharge.ts).
// - "Manage billing" (billingPortal): a Stripe customer portal session for the account's own Stripe
//   customer, back to the web app's Settings.
// - Refund of unused credits (admin, refundTopup): the ledger entry first, inside a transaction, never
//   more than is free and not yet taken back; then the Stripe refund with that entry's ref as its
//   idempotency key. A refund Stripe refuses gives the credits back. The charge.refunded webhook later
//   counts what this took (stripe.ts reverseCredits), so nothing is taken twice.
import { iso, CloudError, type CloudContext } from '../context';
import { addCredits, creditSummary, disputedPayment, freeMicros, pausedError, testCreditsBoughtMicros, toMicros, toUsd } from '../credits';
import { newId } from '../crypto';
import type { AccountRow } from '../db';
import { originalPurchase } from '../purchases';
import { AUTO_RECHARGE_CONSENT_VERSION } from './auto-recharge';
import { applyPaidSession, checkoutBy, fetchSession, isTopupSession, reversalTakenMicros, sendTopupReceipt, STRIPE_PRODUCT_TAG, stripeTestMode, testLimitProblem, testModeRefused } from './stripe';
import { StripeApiError, isStripeId, type StripeClient, type StripeObject } from './stripe-api';

const CENT_MICROS = 10_000;

/** Shown above the pay button in Checkout. Draft for the lawyer: docs/launch-setup/09-credit-terms-draft.md. */
export const TOPUP_TERMS = 'Credits pay for AI engine work on your Manasites builds. They have no cash value, can’t be transferred and don’t expire. You can ask for a refund of unused credits within 14 days of buying them.';

/**
 * What "Add credits" offers. testMode: Stripe takes test cards only (the web app shows the test
 * banner); with an account, also its test credit limit and what it has bought of it (D1). billing:
 * the account has a Stripe customer, so "Manage billing" can open the Stripe customer portal.
 */
export interface TopupOptions {
  enabled: boolean; presetsUsd: number[]; minUsd: number; maxUsd: number; currency: 'usd'; testMode: boolean;
  testLimitUsd?: number; testBoughtUsd?: number; billing?: boolean;
}

export function topupOptions(ctx: CloudContext, account: AccountRow | null = null): TopupOptions {
  const settings = ctx.config.stripe.topups;
  const testMode = stripeTestMode(ctx);
  return {
    enabled: Boolean(ctx.config.stripe.secretKey), presetsUsd: settings.presetsUsd, minUsd: settings.minUsd, maxUsd: settings.maxUsd, currency: 'usd', testMode,
    ...(testMode ? { testLimitUsd: settings.testCreditLimitUsd, ...(account ? { testBoughtUsd: toUsd(testCreditsBoughtMicros(ctx, account.id)) } : {}) } : {}),
    ...(account ? { billing: Boolean(ctx.config.stripe.secretKey && account.stripe_customer_id && isStripeId(account.stripe_customer_id)) } : {}),
  };
}

/** The asked amount: a whole number of dollars in [minUsd, maxUsd], or 400 BAD_AMOUNT. */
export function topupAmount(ctx: CloudContext, raw: unknown): number {
  const { minUsd, maxUsd } = ctx.config.stripe.topups;
  const amount = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < minUsd || amount > maxUsd) {
    throw new CloudError(400, 'BAD_AMOUNT', `Choose a whole number of dollars from $${minUsd} to $${maxUsd.toLocaleString('en-US')}.`, { minUsd, maxUsd });
  }
  return amount;
}

/**
 * A Stripe page address the browser may be sent to: https only. Outside production, the local demo's
 * stand-in pages on 127.0.0.1 too (scripts/hosted/cloud-fake-stripe.ts).
 */
function stripePageUrl(ctx: CloudContext, url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return url.startsWith('https://') || (!ctx.config.production && url.startsWith('http://127.0.0.1:'));
}

/** Stripe answered with an error → a 502 the web app can show; Stripe's own text goes to the log only. */
export function stripeFailed(ctx: CloudContext, error: unknown, what: string): never {
  if (error instanceof StripeApiError) {
    ctx.log.warn(`stripe: ${what} failed`, { status: error.status, code: error.stripeCode, message: error.message });
    throw new CloudError(502, 'STRIPE_ERROR', `The payment provider couldn't ${what}. Try again in a moment.`);
  }
  throw error;
}

/** The account's Stripe Customer: the stored one, or a new one (one per account; `renew` replaces a stored one Stripe no longer knows). */
async function customerFor(ctx: CloudContext, stripe: StripeClient, account: AccountRow, renew = false): Promise<string> {
  if (!renew && account.stripe_customer_id && isStripeId(account.stripe_customer_id)) return account.stripe_customer_id;
  let customer: StripeObject = {};
  const key = renew ? `manasites-customer:${account.id}:${ctx.now()}` : `manasites-customer:${account.id}`;
  try {
    customer = await stripe.post('/v1/customers', { email: account.email, metadata: { product: STRIPE_PRODUCT_TAG, account_id: account.id } }, { idempotencyKey: key });
  } catch (error) { stripeFailed(ctx, error, 'start the checkout'); }
  if (!isStripeId(customer.id)) throw new CloudError(502, 'STRIPE_ERROR', "The payment provider couldn't start the checkout. Try again in a moment.");
  ctx.db.updateAccount(account.id, { stripe_customer_id: customer.id }, ctx.now());
  return customer.id;
}

function sessionParams(ctx: CloudContext, account: AccountRow, customer: string, amountUsd: number, saveCard: boolean) {
  const { automaticTax, taxCode } = ctx.config.stripe.topups;
  // start_now: the buyer ticked "make these credits usable now" in the app (decision 11; startTopup refuses without it).
  // save_card: the buyer ticked "Save this card for auto-recharge" (its consent text version rides along).
  const metadata = {
    product: STRIPE_PRODUCT_TAG, kind: 'topup', account_id: account.id, credits_usd: String(amountUsd), start_now: 'yes',
    ...(saveCard ? { save_card: 'yes', consent_version: AUTO_RECHARGE_CONSENT_VERSION } : {}),
  };
  const app = ctx.config.appUrl;
  return {
    mode: 'payment',
    customer,
    client_reference_id: account.id,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: amountUsd * 100,
        product_data: { name: 'Manasites credits', description: `$${amountUsd.toLocaleString('en-US')} of credits for Manasites builds`, ...(taxCode ? { tax_code: taxCode } : {}) },
        ...(automaticTax ? { tax_behavior: 'exclusive' } : {}),
      },
    }],
    metadata,
    payment_intent_data: { metadata, description: `Manasites credits ($${amountUsd})`, ...(saveCard ? { setup_future_usage: 'off_session' } : {}) },
    success_url: `${app}/?topup={CHECKOUT_SESSION_ID}#settings`,
    cancel_url: `${app}/?topup=cancelled#settings`,
    custom_text: { submit: { message: TOPUP_TERMS } },
    // With tax on, a business can enter its tax id (EU/UK reverse charge).
    ...(automaticTax ? { automatic_tax: { enabled: true }, customer_update: { address: 'auto', name: 'auto' }, tax_id_collection: { enabled: true } } : {}),
  };
}

/**
 * Opens a Checkout Session for `amountUsd` (already checked) of credits for this account → its Stripe
 * URL. `saveCard`: the buyer ticked "Save this card for auto-recharge" (true only).
 */
export async function startTopup(ctx: CloudContext, stripe: StripeClient, account: AccountRow, amountUsd: number, startNow: unknown = false, saveCardRaw: unknown = false): Promise<{ url: string; sessionId: string }> {
  if (startNow !== true) throw new CloudError(400, 'START_NOW_NEEDED', 'Tick the box that asks us to make the credits usable now, then press Pay.');
  if (disputedPayment(ctx, account.id)) throw pausedError();
  const saveCard = saveCardRaw === true;
  if (stripeTestMode(ctx)) {
    const problem = testLimitProblem(ctx, account.id, amountUsd);
    if (problem) {
      const limit = ctx.config.stripe.topups.testCreditLimitUsd;
      const left = Math.max(0, Math.floor(limit - toUsd(testCreditsBoughtMicros(ctx, account.id))));
      throw new CloudError(409, 'TEST_LIMIT', left >= ctx.config.stripe.topups.minUsd
        ? `Test mode: each account can buy up to $${limit} of test credits. You can buy $${left} more.`
        : `Test mode: each account can buy up to $${limit} of test credits, and this account has bought them all.`, { limitUsd: limit, leftUsd: left });
    }
  }
  ctx.limiter.enforce(`account:topup:${account.id}`, 10, 10 * 60_000);
  let customer = await customerFor(ctx, stripe, account);
  let session: StripeObject = {};
  try {
    session = await stripe.post('/v1/checkout/sessions', sessionParams(ctx, account, customer, amountUsd, saveCard));
  } catch (error) {
    // A stored customer Stripe doesn't know (deleted, or made with the other mode's key): make a new one, once.
    if (!(error instanceof StripeApiError && error.stripeCode === 'resource_missing' && /customer/i.test(error.message))) stripeFailed(ctx, error, 'start the checkout');
    customer = await customerFor(ctx, stripe, account, true);
    try { session = await stripe.post('/v1/checkout/sessions', sessionParams(ctx, account, customer, amountUsd, saveCard)); } catch (again) { stripeFailed(ctx, again, 'start the checkout'); }
  }
  if (!stripePageUrl(ctx, session.url) || !isStripeId(session.id)) throw new CloudError(502, 'STRIPE_ERROR', "The payment provider couldn't start the checkout. Try again in a moment.");
  ctx.db.audit(ctx.now(), 'user', 'billing.topup_started', account.id, { session: session.id, amountUsd, startNow: true, ...(saveCard ? { saveCard: true, consentVersion: AUTO_RECHARGE_CONSENT_VERSION } : {}), ...(stripeTestMode(ctx) ? { test: true } : {}) });
  return { url: session.url, sessionId: session.id };
}

/**
 * "Manage billing": a Stripe customer portal session for the account's own Stripe customer (cancel a
 * plan, change the card, invoices), back to the web app's Settings. Accounts without a Stripe
 * customer get 409 NO_BILLING. The portal's features are set in the Stripe Dashboard (owner).
 */
export async function billingPortal(ctx: CloudContext, stripe: StripeClient, account: AccountRow): Promise<{ url: string }> {
  const customer = account.stripe_customer_id;
  if (!customer || !isStripeId(customer)) throw new CloudError(409, 'NO_BILLING', 'This account has no card payments yet, so there is nothing to manage.');
  ctx.limiter.enforce(`account:portal:${account.id}`, 20, 10 * 60_000);
  let portal: StripeObject = {};
  try { portal = await stripe.post('/v1/billing_portal/sessions', { customer, return_url: `${ctx.config.appUrl}/#settings` }); }
  catch (error) { stripeFailed(ctx, error, 'open the billing page'); }
  if (!stripePageUrl(ctx, portal.url)) throw new CloudError(502, 'STRIPE_ERROR', "The payment provider couldn't open the billing page. Try again in a moment.");
  ctx.db.audit(ctx.now(), 'user', 'billing.portal_opened', account.id, { customer });
  return { url: portal.url };
}

export interface TopupConfirmation { status: 'paid' | 'pending' | 'expired'; applied: boolean; creditsUsd: number | null }

/**
 * The buyer is back from Stripe: reads the session back and applies it like the webhook (once per
 * session). Only the account that started the top-up may confirm it (else 404).
 */
export async function confirmTopup(ctx: CloudContext, stripe: StripeClient, account: AccountRow, rawId: unknown): Promise<TopupConfirmation> {
  if (!isStripeId(rawId) || !/^cs_(test|live)_/.test(rawId)) throw new CloudError(400, 'BAD_REQUEST', 'sessionId must be a Stripe Checkout Session id (cs_…).');
  const notFound = () => new CloudError(404, 'NOT_FOUND', 'No top-up of this account with that id.');
  let session: StripeObject = {};
  try { session = await fetchSession(stripe, rawId); } catch (error) {
    if (error instanceof StripeApiError && error.status === 404) throw notFound();
    stripeFailed(ctx, error, 'look up the payment');
  }
  if (!isTopupSession(session) || session.metadata?.account_id !== account.id) throw notFound();
  if (testModeRefused(ctx, session.livemode)) throw new CloudError(409, 'TEST_MODE', 'This was a test payment. This server does not accept test payments.');
  if (session.status === 'expired') return { status: 'expired', applied: false, creditsUsd: null };
  if (session.status !== 'complete' || session.payment_status !== 'paid') return { status: 'pending', applied: false, creditsUsd: null };
  const outcome = ctx.db.transaction(() => {
    const now = ctx.now();
    const result = applyPaidSession(ctx, session, 'confirm', now);
    ctx.db.audit(now, 'stripe', 'billing.stripe.confirm', result.account ?? account.id, { action: result.action, reason: result.reason ?? null, object: rawId, livemode: session.livemode === true });
    if (result.testHeld) ctx.db.audit(now, 'stripe', 'billing.test_held', result.account ?? account.id, { ...result.testHeld, event: 'stripe:confirm' });
    return result;
  });
  sendTopupReceipt(ctx, outcome);
  const row = checkoutBy(ctx, 'session_id', rawId);
  return { status: 'paid', applied: Boolean(row), creditsUsd: row?.credits_micros == null ? null : toUsd(row.credits_micros) };
}

/** The account's credit purchases, newest first, with what can still be refunded (admin view). test: a Stripe test-mode payment. */
export function topupPurchases(ctx: CloudContext, accountId: string) {
  const rows = ctx.db.sql.prepare("SELECT * FROM stripe_checkouts WHERE account_id = ? AND kind = 'credits' ORDER BY applied_at DESC, rowid DESC LIMIT 50").all(accountId) as Array<{ session_id: string; catalog_key: string; credits_micros: number | null; applied_at: number; reversed_reason: string | null; payment_intent_id: string | null; livemode: number | null }>;
  const free = Math.max(0, freeMicros(ctx, accountId));
  return rows.map((row) => {
    const left = Math.max(0, (row.credits_micros ?? 0) - reversalTakenMicros(ctx, row.session_id));
    return {
      sessionId: row.session_id, item: row.catalog_key, creditsUsd: toUsd(row.credits_micros ?? 0), at: iso(row.applied_at),
      takenBackUsd: toUsd((row.credits_micros ?? 0) - left), refundableUsd: row.reversed_reason === 'disputed' || !row.payment_intent_id ? 0 : toUsd(Math.min(left, free)),
      status: row.reversed_reason ?? 'paid', test: row.livemode === 0,
    };
  });
}

/**
 * Admin: refunds unused credits of one purchase (all that is refundable, or `requestedUsd` of it).
 * The money back is in proportion to what the purchase cost (tax included); Stripe keeps its fee.
 */
export async function refundTopup(ctx: CloudContext, stripe: StripeClient, accountId: string, sessionId: string, requestedUsd: number | null, actor: string | null) {
  const row = isStripeId(sessionId) ? checkoutBy(ctx, 'session_id', sessionId) : null;
  if (!row || row.account_id !== accountId || row.kind !== 'credits') throw new CloudError(404, 'NOT_FOUND', 'No credit purchase of this account with that id.');
  if (row.reversed_reason === 'disputed') throw new CloudError(409, 'DISPUTED', 'This payment is disputed: the money is with the card company now, so it can’t be refunded here.');
  const intent = row.payment_intent_id;
  const paidCents = intent ? originalPurchase(ctx, { paymentIntentId: intent })?.amount_cents ?? null : null;
  if (!intent || !paidCents || paidCents <= 0) throw new CloudError(409, 'NOT_REFUNDABLE', 'This purchase has no card payment on record to refund.');
  if (requestedUsd != null && !(Number.isFinite(requestedUsd) && requestedUsd > 0)) throw new CloudError(400, 'BAD_REQUEST', 'amountUsd must be more than 0.');
  const ref = `stripe-reversal:${row.session_id}:admin:${newId('rf')}`;
  const credits = row.credits_micros ?? 0;
  const plan = ctx.db.transaction(() => {
    const left = credits - reversalTakenMicros(ctx, row.session_id);
    let take = Math.min(left, Math.max(0, freeMicros(ctx, accountId)));
    if (requestedUsd != null) take = Math.min(take, toMicros(requestedUsd));
    if (take < CENT_MICROS) throw new CloudError(409, 'NOTHING_TO_REFUND', 'No unused credits are left from this purchase (or they are held by a running build).');
    const refundCents = Math.max(1, Math.round((paidCents * take) / credits));
    addCredits(ctx, accountId, -take / 1_000_000, { kind: 'refund', ref, note: 'Unused credits refunded', test: row.livemode === 0 });
    return { take, refundCents };
  });
  let refund: StripeObject = {};
  try {
    refund = await stripe.post('/v1/refunds', { payment_intent: intent, amount: plan.refundCents, metadata: { product: STRIPE_PRODUCT_TAG, account_id: accountId, session: row.session_id, ledger_ref: ref } }, { idempotencyKey: ref });
  } catch (error) {
    addCredits(ctx, accountId, plan.take / 1_000_000, { kind: 'adjust', ref: `${ref}:undo`, note: 'Refund failed: credits back', test: row.livemode === 0 });
    stripeFailed(ctx, error, 'refund the payment');
  }
  ctx.db.audit(ctx.now(), 'admin', 'credits.refunded', accountId, { session: row.session_id, refund: refund.id ?? null, creditsUsd: toUsd(plan.take), refundUsd: plan.refundCents / 100, by: actor });
  return { refundedCreditsUsd: toUsd(plan.take), refundUsd: plan.refundCents / 100, refundId: typeof refund.id === 'string' ? refund.id : null, credits: creditSummary(ctx, accountId) };
}
