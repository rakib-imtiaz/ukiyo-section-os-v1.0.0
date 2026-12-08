// Auto-recharge (top-ups phase 3, `_deliverables/reports/Manasites credit top up plan.md`): a saved
// card pays for more credits when a build leaves the account's free credits below its low mark.
//
//   save the card   "Add credits" with "Save this card for auto-recharge" ticked → the Checkout
//                   session keeps the card for off-session payments (setup_future_usage) → applyTopup
//                   (stripe.ts) → saveCardFromSession: card, consent version and time, off by default
//   turn it on      Settings → Credits (POST /v1/web/auto-recharge): low mark, refill target and the
//                   consent box; needs a saved card that is not issued in India (no e-mandates there)
//   trigger         after a build run settles (web.ts settle) → maybeAutoRecharge: free credits below
//                   the low mark → one attempt row, then POST /v1/payment_intents (off_session,
//                   confirm, Idempotency-Key recharge:<attempt id>) for the refill amount
//   succeeded       applyRechargeSucceeded (the answer, or payment_intent.succeeded): credits once
//                   (ledger ref stripe-pi:<id>), a stripe_checkouts row (so refunds and disputes work
//                   like a top-up's), a purchases row and a receipt email
//   failed          applyRechargeFailed (a decline, a bank that asks the customer to confirm, or
//                   payment_intent.payment_failed): auto-recharge turns off, the customer gets an email
//
// Limits (each blocks an attempt): one attempt in flight (a pending one blocks for 24 hours), at most
// STRIPE_AUTO_RECHARGE_PER_DAY attempts per account per UTC day, STRIPE_AUTO_RECHARGE_MONTHLY_USD per
// calendar month, never during a dispute, the per-top-up maximum, and in test mode the D1 test credit
// limit. The refill amount = target − free credits, in whole dollars, at least the top-up minimum.
import { CloudError, iso, type CloudContext } from '../context';
import { addCredits, disputedPayment, freeMicros, pausedError, testCreditsBoughtMicros, toMicros, toUsd } from '../credits';
import { newId } from '../crypto';
import type { AccountRow } from '../db';
import { autoRechargeFailedEmail, autoRechargeReceiptEmail } from '../mailer';
import { cents, currencyOf, recordPurchase } from '../purchases';
import { checkoutBy, isOurStripeObject, keyMode, STRIPE_PRODUCT_TAG, stripeTestMode, testLimitProblem, type StripeOutcome } from './stripe';
import { StripeApiError, isStripeId, type StripeClient, type StripeObject } from './stripe-api';

/** The consent text version stored with a saved card and with each "turn on" (docs/launch-setup/10-credit-terms-draft.md). */
export const AUTO_RECHARGE_CONSENT_VERSION = 'auto-recharge-2026-12-06';
export const AUTO_RECHARGE_DEFAULTS = { lowUsd: 10, targetUsd: 50 } as const;
const PENDING_BLOCK_MS = 24 * 60 * 60 * 1000;

interface AutoRechargeRow {
  account_id: string; enabled: number; low_usd: number; target_usd: number;
  payment_method_id: string | null; card_brand: string | null; card_last4: string | null; card_country: string | null; livemode: number;
  consent_version: string | null; consent_at: number | null; off_reason: string | null; updated_at: number;
}
interface AttemptRow { id: string; account_id: string; amount_cents: number; status: 'pending' | 'succeeded' | 'failed'; payment_intent_id: string | null; error: string | null; livemode: number; created_at: number; finished_at: number | null }

const rowOf = (ctx: CloudContext, accountId: string) =>
  (ctx.db.sql.prepare('SELECT * FROM auto_recharge WHERE account_id = ?').get(accountId) as AutoRechargeRow | undefined) ?? null;
const attemptOf = (ctx: CloudContext, id: string) =>
  (ctx.db.sql.prepare('SELECT * FROM auto_recharge_attempts WHERE id = ?').get(id) as AttemptRow | undefined) ?? null;

/** The saved card works with the key in use (a card saved in test mode can't be charged with a live key, and the other way round). */
const cardUsable = (ctx: CloudContext, row: AutoRechargeRow | null): row is AutoRechargeRow & { payment_method_id: string } =>
  Boolean(row?.payment_method_id) && (row!.livemode === 1) === (keyMode(ctx.config.stripe.secretKey) === 'live');

const dayStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const monthStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };

/** What Settings → Credits shows about auto-recharge. */
export function autoRechargeView(ctx: CloudContext, accountId: string) {
  const row = rowOf(ctx, accountId);
  const usable = cardUsable(ctx, row);
  const last = ctx.db.sql.prepare('SELECT * FROM auto_recharge_attempts WHERE account_id = ? ORDER BY created_at DESC LIMIT 1').get(accountId) as AttemptRow | undefined;
  const limits = ctx.config.stripe.topups.autoRecharge;
  return {
    available: Boolean(ctx.config.stripe.secretKey),
    enabled: Boolean(row?.enabled) && usable,
    lowUsd: row?.low_usd ?? AUTO_RECHARGE_DEFAULTS.lowUsd,
    targetUsd: row?.target_usd ?? AUTO_RECHARGE_DEFAULTS.targetUsd,
    card: usable ? { brand: row.card_brand, last4: row.card_last4, country: row.card_country } : null,
    /** India-issued cards can't be charged off-session (no e-mandate): auto-recharge stays off for them. */
    cardSupported: usable ? row.card_country !== 'IN' : null,
    offReason: row?.off_reason ?? null,
    consentVersion: row?.consent_version ?? null,
    limits: { perDay: limits.perDay, monthlyUsd: limits.monthlyUsd, maxPerPaymentUsd: ctx.config.stripe.topups.maxUsd },
    testMode: stripeTestMode(ctx),
    lastAttempt: last ? { status: last.status, amountUsd: last.amount_cents / 100, at: iso(last.created_at), error: last.error } : null,
  };
}

/**
 * A paid top-up whose buyer ticked "Save this card for auto-recharge": keeps the card (Checkout made it
 * reusable off-session) with the consent version and time. Auto-recharge stays off until the customer
 * turns it on. Runs inside the top-up's transaction. Returns true when a card was saved.
 */
export function saveCardFromSession(ctx: CloudContext, accountId: string, session: StripeObject, now: number): boolean {
  if (session.metadata?.save_card !== 'yes') return false;
  const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent as StripeObject : null;
  if (!intent || intent.setup_future_usage !== 'off_session') return false;
  const method = typeof intent.payment_method === 'string' ? intent.payment_method : typeof intent.payment_method?.id === 'string' ? intent.payment_method.id : null;
  if (!isStripeId(method)) return false;
  const card = intent.latest_charge?.payment_method_details?.card ?? intent.payment_method?.card ?? {};
  const consent = typeof session.metadata?.consent_version === 'string' ? session.metadata.consent_version.slice(0, 60) : AUTO_RECHARGE_CONSENT_VERSION;
  ctx.db.sql.prepare(`INSERT INTO auto_recharge (account_id, enabled, low_usd, target_usd, payment_method_id, card_brand, card_last4, card_country, livemode, consent_version, consent_at, off_reason, updated_at)
    VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    ON CONFLICT (account_id) DO UPDATE SET payment_method_id = excluded.payment_method_id, card_brand = excluded.card_brand, card_last4 = excluded.card_last4,
      card_country = excluded.card_country, livemode = excluded.livemode, consent_version = excluded.consent_version, consent_at = excluded.consent_at, off_reason = NULL, updated_at = excluded.updated_at`).run(
    accountId, AUTO_RECHARGE_DEFAULTS.lowUsd, AUTO_RECHARGE_DEFAULTS.targetUsd, method,
    typeof card.brand === 'string' ? card.brand.slice(0, 30) : null, typeof card.last4 === 'string' ? card.last4.slice(0, 4) : null,
    typeof card.country === 'string' ? card.country.slice(0, 2).toUpperCase() : null, session.livemode === true ? 1 : 0, consent, now, now,
  );
  ctx.db.audit(now, 'user', 'billing.card_saved', accountId, { session: String(session.id), consentVersion: consent, livemode: session.livemode === true });
  return true;
}

/** Turns auto-recharge off (and, with `forget`, drops the saved card). Plain SQL: safe inside a transaction. */
function turnOff(ctx: CloudContext, accountId: string, reason: string, now: number, forget = false) {
  ctx.db.sql.prepare(`UPDATE auto_recharge SET enabled = 0, off_reason = ?, updated_at = ?${forget ? ', payment_method_id = NULL, card_brand = NULL, card_last4 = NULL, card_country = NULL' : ''} WHERE account_id = ?`).run(reason.slice(0, 200), now, accountId);
}

/** payment_method.detached (the card was removed in the Stripe portal): forget it and turn auto-recharge off. */
export function forgetCard(ctx: CloudContext, paymentMethodId: string, reason: string, now: number): StripeOutcome {
  const row = ctx.db.sql.prepare('SELECT account_id FROM auto_recharge WHERE payment_method_id = ?').get(paymentMethodId) as { account_id: string } | undefined;
  if (!row) return { action: 'ignored', reason: 'not a saved Manasites card' };
  turnOff(ctx, row.account_id, reason, now, true);
  return { action: 'updated', account: row.account_id, reason: 'saved card removed; auto-recharge is off' };
}

const whole = (value: unknown, name: string, min: number, max: number): number => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new CloudError(400, 'BAD_REQUEST', `${name} must be a whole number of dollars from $${min} to $${max}.`);
  return n;
};

/**
 * Settings → Credits: on/off, the low mark and the refill target. Turning it on needs a saved card
 * (not issued in India), the consent box (its version and time are stored, `billing.auto_recharge_on`)
 * and no open dispute. "Remove card" (`removeCard`) forgets the card and turns it off.
 */
export function saveAutoRecharge(ctx: CloudContext, account: AccountRow, body: Record<string, unknown>) {
  const now = ctx.now();
  if (!ctx.config.stripe.secretKey) throw new CloudError(409, 'NOT_CONFIGURED', 'Card payments are off on this server.');
  const row = rowOf(ctx, account.id);
  if (body.removeCard === true) {
    if (row) { turnOff(ctx, account.id, 'you removed the card', now, true); ctx.db.audit(now, 'user', 'billing.card_removed', account.id, {}); }
    return autoRechargeView(ctx, account.id);
  }
  const lowUsd = whole(body.lowUsd ?? row?.low_usd ?? AUTO_RECHARGE_DEFAULTS.lowUsd, 'The low mark', 5, 1000);
  const targetUsd = whole(body.targetUsd ?? row?.target_usd ?? AUTO_RECHARGE_DEFAULTS.targetUsd, 'The refill amount', lowUsd + 10, 2000);
  const enable = body.enabled === true;
  if (enable) {
    if (!cardUsable(ctx, row)) throw new CloudError(409, 'NO_CARD', 'Save a card first: add credits once with “Save this card for auto-recharge” ticked.');
    if (row.card_country === 'IN') throw new CloudError(409, 'CARD_NOT_SUPPORTED', 'Cards issued in India can’t be charged automatically. Add credits by hand instead.');
    if (body.consent !== true) throw new CloudError(400, 'CONSENT_NEEDED', 'Tick the box that lets Manasites charge your saved card, then save.');
    if (disputedPayment(ctx, account.id)) throw pausedError();
  }
  ctx.db.sql.prepare(`INSERT INTO auto_recharge (account_id, enabled, low_usd, target_usd, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (account_id) DO UPDATE SET enabled = excluded.enabled, low_usd = excluded.low_usd, target_usd = excluded.target_usd, updated_at = excluded.updated_at,
      off_reason = CASE WHEN excluded.enabled = 1 THEN NULL ELSE auto_recharge.off_reason END${enable ? ', consent_version = ?, consent_at = ?' : ''}`)
    .run(...[account.id, enable ? 1 : 0, lowUsd, targetUsd, now, ...(enable ? [AUTO_RECHARGE_CONSENT_VERSION, now] : [])]);
  if (enable !== Boolean(row?.enabled)) ctx.db.audit(now, 'user', enable ? 'billing.auto_recharge_on' : 'billing.auto_recharge_off', account.id, { lowUsd, targetUsd, ...(enable ? { consentVersion: AUTO_RECHARGE_CONSENT_VERSION } : {}) });
  return autoRechargeView(ctx, account.id);
}

/** Why no payment starts now (null = go), and the amount in whole dollars when it may. */
function rechargePlan(ctx: CloudContext, account: AccountRow, row: AutoRechargeRow, now: number): { amountUsd: number } | { skip: string; off?: string } {
  if (!row.enabled) return { skip: 'off' };
  if (!cardUsable(ctx, row)) return { skip: 'no usable card', off: 'the saved card can’t be used any more; save a card again with your next top-up' };
  if (row.card_country === 'IN') return { skip: 'card issued in India', off: 'cards issued in India can’t be charged automatically' };
  if (account.status !== 'active' || account.revoked_at) return { skip: 'the account is not active' };
  if (disputedPayment(ctx, account.id)) return { skip: 'a payment is disputed' };
  const free = freeMicros(ctx, account.id);
  if (free >= toMicros(row.low_usd)) return { skip: 'free credits are at or above the low mark' };
  const pending = ctx.db.sql.prepare("SELECT 1 FROM auto_recharge_attempts WHERE account_id = ? AND status = 'pending' AND created_at > ?").get(account.id, now - PENDING_BLOCK_MS);
  if (pending) return { skip: 'a payment is still in progress' };
  const limits = ctx.config.stripe.topups.autoRecharge;
  const today = Number((ctx.db.sql.prepare('SELECT COUNT(*) AS n FROM auto_recharge_attempts WHERE account_id = ? AND created_at >= ?').get(account.id, dayStart(now)) as { n: number }).n);
  if (today >= limits.perDay) return { skip: `daily limit (${limits.perDay} a day)` };
  const { minUsd, maxUsd } = ctx.config.stripe.topups;
  let amountUsd = Math.min(maxUsd, Math.max(minUsd, Math.ceil(toUsd(toMicros(row.target_usd) - free))));
  const month = Number((ctx.db.sql.prepare("SELECT COALESCE(SUM(amount_cents), 0) AS n FROM auto_recharge_attempts WHERE account_id = ? AND status != 'failed' AND created_at >= ?").get(account.id, monthStart(now)) as { n: number }).n) / 100;
  amountUsd = Math.min(amountUsd, Math.floor(limits.monthlyUsd - month));
  if (amountUsd < minUsd) return { skip: `monthly limit ($${limits.monthlyUsd} a month)` };
  if (row.livemode === 0) {
    // D1: test credits stop at the per-account test limit.
    const left = Math.floor(ctx.config.stripe.topups.testCreditLimitUsd - toUsd(testCreditsBoughtMicros(ctx, account.id)));
    amountUsd = Math.min(amountUsd, left);
    if (amountUsd < minUsd) return { skip: 'test credit limit reached', off: `test mode: the $${ctx.config.stripe.topups.testCreditLimitUsd} test credit limit is reached` };
  }
  return { amountUsd };
}

export interface RechargeResult { attempted: boolean; status?: AttemptRow['status']; amountUsd?: number; reason?: string }

/**
 * After a build run settles: free credits below the low mark → one off-session payment for the
 * refill amount. Never throws (the settle already happened); a Stripe error ends as a failed attempt.
 */
export async function maybeAutoRecharge(ctx: CloudContext, stripe: StripeClient | null, accountId: string): Promise<RechargeResult> {
  try {
    if (!stripe || !ctx.config.stripe.secretKey) return { attempted: false, reason: 'card payments are off' };
    // Plan and write the attempt row in one transaction, so two settles can't both start a payment.
    const started = ctx.db.transaction(() => {
      const now = ctx.now();
      const account = ctx.db.accountById(accountId);
      const row = rowOf(ctx, accountId);
      if (!account || !row) return { skip: 'off' } as const;
      const plan = rechargePlan(ctx, account, row, now);
      if ('skip' in plan) {
        if (plan.off) { turnOff(ctx, accountId, plan.off, now); ctx.db.audit(now, 'service', 'billing.auto_recharge_off', accountId, { reason: plan.off }); }
        return plan;
      }
      const id = newId('ar');
      ctx.db.sql.prepare("INSERT INTO auto_recharge_attempts (id, account_id, amount_cents, status, livemode, created_at) VALUES (?, ?, ?, 'pending', ?, ?)").run(id, accountId, plan.amountUsd * 100, row.livemode, now);
      ctx.db.audit(now, 'service', 'billing.auto_recharge_started', accountId, { attempt: id, amountUsd: plan.amountUsd });
      return { id, amountUsd: plan.amountUsd, customer: account.stripe_customer_id, method: row.payment_method_id! };
    });
    if ('skip' in started) return { attempted: false, reason: started.skip };
    let intent: StripeObject;
    try {
      if (!started.customer || !isStripeId(started.customer)) throw new StripeApiError(400, 'no_customer', 'the account has no Stripe customer');
      const metadata = { product: STRIPE_PRODUCT_TAG, kind: 'auto_recharge', account_id: accountId, attempt_id: started.id, credits_usd: String(started.amountUsd) };
      intent = await stripe.post('/v1/payment_intents', {
        amount: started.amountUsd * 100, currency: 'usd', customer: started.customer, payment_method: started.method,
        off_session: true, confirm: true, description: `Manasites credits, auto-recharge ($${started.amountUsd})`, metadata,
      }, { idempotencyKey: `recharge:${started.id}` });
    } catch (error) {
      if (!(error instanceof StripeApiError)) {
        // Stripe not reached: the payment may or may not exist. The attempt stays pending (it blocks a
        // new one), and the payment_intent webhook ends it.
        ctx.log.warn('auto-recharge: Stripe not reached', { account: accountId, attempt: started.id, error: error instanceof Error ? error.message : String(error) });
        return { attempted: true, status: 'pending', amountUsd: started.amountUsd };
      }
      const outcome = ctx.db.transaction(() => applyRechargeFailed(ctx, null, { attemptId: started.id, code: error.stripeCode ?? `http_${error.status}` }, ctx.now()));
      sendNotice(ctx, outcome);
      return { attempted: true, status: 'failed', amountUsd: started.amountUsd, reason: error.stripeCode ?? undefined };
    }
    const outcome = ctx.db.transaction(() => {
      const now = ctx.now();
      if (intent.status === 'succeeded') return applyRechargeSucceeded(ctx, intent, 'answer', now);
      if (intent.status === 'processing') {
        ctx.db.sql.prepare('UPDATE auto_recharge_attempts SET payment_intent_id = ? WHERE id = ?').run(String(intent.id), started.id);
        return { action: 'ignored', account: accountId, reason: 'payment processing' } as StripeOutcome;
      }
      // requires_action (the bank asks the customer to confirm) or requires_payment_method: no off-session payment.
      return applyRechargeFailed(ctx, intent, { attemptId: started.id, code: String(intent.status ?? 'unknown') }, now);
    });
    sendNotice(ctx, outcome);
    return { attempted: true, status: attemptOf(ctx, started.id)?.status ?? 'pending', amountUsd: started.amountUsd };
  } catch (error) {
    ctx.log.error('auto-recharge failed', { account: accountId, error: error instanceof Error ? error.message : String(error) });
    return { attempted: false, reason: 'error' };
  }
}

function sendNotice(ctx: CloudContext, outcome: StripeOutcome) {
  if (outcome.notice) ctx.mailer.send(outcome.notice).catch((error: unknown) => ctx.log.error('auto-recharge email failed', { account: outcome.account ?? null, error: error instanceof Error ? error.message : String(error) }));
}

/** An auto-recharge PaymentIntent (our mark and metadata.kind). */
export const isRechargeIntent = (intent: StripeObject | null | undefined) => isOurStripeObject(intent) && intent?.metadata?.kind === 'auto_recharge';

/**
 * A succeeded auto-recharge payment → credits, once (the answer and payment_intent.succeeded share
 * the stripe_checkouts row keyed by the PaymentIntent id). Runs inside a transaction.
 */
export function applyRechargeSucceeded(ctx: CloudContext, intent: StripeObject, by: 'answer' | 'webhook', now: number): StripeOutcome {
  if (!isRechargeIntent(intent) || !isStripeId(intent.id)) return { action: 'ignored', reason: 'not a Manasites auto-recharge' };
  if (intent.status !== 'succeeded') return { action: 'ignored', reason: `payment ${String(intent.status ?? 'unknown')}` };
  const accountId = String(intent.metadata.account_id ?? '');
  const account = ctx.db.accountById(accountId);
  if (!account) return { action: 'ignored', reason: 'the account is gone' };
  const attemptId = typeof intent.metadata.attempt_id === 'string' ? intent.metadata.attempt_id : null;
  const finish = (status: AttemptRow['status'], error: string | null) => {
    if (attemptId) ctx.db.sql.prepare("UPDATE auto_recharge_attempts SET status = ?, payment_intent_id = ?, error = ?, finished_at = ? WHERE id = ? AND status = 'pending'").run(status, intent.id, error, now, attemptId);
  };
  if (checkoutBy(ctx, 'payment_intent_id', intent.id)) { finish('succeeded', null); return { action: 'ignored', account: accountId, reason: 'auto-recharge already applied' }; }
  if (String(intent.currency ?? '').toLowerCase() !== 'usd') return { action: 'ignored', account: accountId, reason: 'not paid in US dollars' };
  const paid = cents(intent.amount_received) ?? cents(intent.amount) ?? 0;
  if (paid <= 0 || paid !== Math.round(Number(intent.metadata.credits_usd) * 100)) return { action: 'ignored', account: accountId, reason: 'the paid amount does not match the auto-recharge' };
  const usd = paid / 100;
  const test = intent.livemode !== true;
  if (test) {
    const problem = testLimitProblem(ctx, accountId, usd);
    if (problem) { finish('succeeded', 'held: test credit limit'); return { action: 'ignored', account: accountId, reason: `${problem}; held for the admin`, testHeld: { session: intent.id, email: account.email, item: 'auto_recharge', reason: problem } }; }
  }
  addCredits(ctx, accountId, usd, { kind: 'purchase', ref: `stripe-pi:${intent.id}`, note: 'Auto-recharge', test });
  const customer = typeof intent.customer === 'string' ? intent.customer : null;
  // The same row a Checkout top-up writes, keyed by the PaymentIntent: refunds, disputes and the admin
  // refund (billing/topups.ts) then work for auto-recharges too.
  ctx.db.sql.prepare(`INSERT INTO stripe_checkouts (session_id, account_id, catalog_key, price_id, kind, outcome, livemode, customer_id, subscription_id, payment_intent_id, credits_micros, days, applied_at, applied_by)
    VALUES (?, ?, 'auto_recharge', 'payment_intent', 'credits', 'updated', ?, ?, NULL, ?, ?, NULL, ?, ?)`).run(intent.id, accountId, test ? 0 : 1, customer, intent.id, toMicros(usd), now, by === 'answer' ? 'confirm' : 'webhook');
  recordPurchase(ctx, {
    accountId, at: now, source: 'stripe', kind: 'credits', ref: `stripe-pi:${intent.id}`, item: 'auto_recharge', plan: null, seats: null,
    amountCents: paid, currency: currencyOf(intent.currency), method: 'card', status: 'paid', livemode: !test,
    stripe: { sessionId: null, invoiceId: null, paymentIntentId: intent.id, subscriptionId: null, customerId: customer }, note: 'auto-recharge', by: 'stripe',
  });
  finish('succeeded', null);
  return { action: 'updated', account: accountId, reason: `auto-recharge +$${usd.toFixed(2)}`, notice: autoRechargeReceiptEmail(account.email, usd, test) };
}

/**
 * A failed auto-recharge (a decline, a bank that wants the customer to confirm, or
 * payment_intent.payment_failed) → the attempt is failed, auto-recharge turns off and the customer
 * gets one email. Idempotent per attempt. Runs inside a transaction.
 */
export function applyRechargeFailed(ctx: CloudContext, intent: StripeObject | null, known: { attemptId: string; code: string } | null, now: number): StripeOutcome {
  if (intent && !isRechargeIntent(intent)) return { action: 'ignored', reason: 'not a Manasites auto-recharge' };
  const attemptId = known?.attemptId ?? (typeof intent?.metadata?.attempt_id === 'string' ? intent.metadata.attempt_id : '');
  const attempt = attemptOf(ctx, attemptId);
  if (!attempt) return { action: 'ignored', reason: 'no such auto-recharge attempt' };
  if (attempt.status !== 'pending') return { action: 'ignored', account: attempt.account_id, reason: `auto-recharge attempt already ${attempt.status}` };
  const code = known?.code ?? String(intent?.last_payment_error?.code ?? intent?.last_payment_error?.decline_code ?? intent?.status ?? 'payment_failed');
  ctx.db.sql.prepare("UPDATE auto_recharge_attempts SET status = 'failed', error = ?, payment_intent_id = COALESCE(?, payment_intent_id), finished_at = ? WHERE id = ?").run(code.slice(0, 80), intent && isStripeId(intent.id) ? intent.id : null, now, attempt.id);
  const action = /authentication|requires_action/.test(code) ? 'your bank asked you to confirm the payment' : 'the card payment did not go through';
  // The customer sees off_reason in Settings: plain words only (the Stripe code is in the attempt and the audit).
  turnOff(ctx, attempt.account_id, action, now);
  ctx.db.audit(now, 'service', 'billing.auto_recharge_failed', attempt.account_id, { attempt: attempt.id, code, amountUsd: attempt.amount_cents / 100 });
  const account = ctx.db.accountById(attempt.account_id);
  return {
    action: 'updated', account: attempt.account_id, reason: `auto-recharge failed (${code}); auto-recharge is off`,
    ...(account ? { notice: autoRechargeFailedEmail(account.email, attempt.amount_cents / 100, /authentication|requires_action/.test(code)) } : {}),
  };
}
