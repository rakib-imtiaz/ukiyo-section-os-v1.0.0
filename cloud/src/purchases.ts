// Purchases: one row per money event (migration 7), for the admin console (docs/ADMIN-CONSOLE.md).
//
// Written by: Stripe checkout apply (amount_total of the session), invoice.paid renewals
// (amount_paid), Stripe refunds and disputes (negative rows; the original row's status changes),
// Lemon Squeezy orders, renewals and refunds (src/webhooks.ts), invite redemptions (a `comp` row
// of 0, src/invites.ts) and the admin "Record a payment" form.
//
// Every row has a unique `ref` (stripe-session:<id>, stripe-invoice:<id>, stripe-refund:<charge>:<total
// refunded>, stripe-dispute:<charge>, ls-order:<id>, ls-invoice:<id>, ls-refund:<id>:<total refunded>,
// invite:<code id>:<account>, manual:<id>). A webhook retry or a second event for the same payment
// hits the same ref and writes nothing. `amount_cents` is NULL when the amount is unknown (rows
// backfilled from before amounts were recorded).
import { iso, type CloudContext } from './context';
import { newId } from './crypto';

export type PurchaseSource = 'stripe' | 'lemonsqueezy' | 'manual';
export type PurchaseKind = 'new' | 'renewal' | 'license' | 'credits' | 'refund' | 'dispute' | 'manual' | 'comp';
export type PurchaseMethod = 'card' | 'invoice' | 'bank' | 'cash' | 'free' | 'other';
export type PurchaseStatus = 'paid' | 'refunded' | 'disputed' | 'pending' | 'failed';

export const PURCHASE_METHODS: readonly PurchaseMethod[] = ['card', 'invoice', 'bank', 'cash', 'free', 'other'];

export interface PurchaseRow {
  id: string; account_id: string; at: number; source: PurchaseSource; kind: PurchaseKind; item: string | null; plan: string | null; seats: number | null;
  amount_cents: number | null; currency: string | null; method: PurchaseMethod; status: PurchaseStatus; livemode: number;
  stripe_session_id: string | null; stripe_invoice_id: string | null; stripe_payment_intent_id: string | null; stripe_subscription_id: string | null; stripe_customer_id: string | null;
  ref: string; note: string | null; by: string | null;
}

export interface NewPurchase {
  accountId: string; at: number; source: PurchaseSource; kind: PurchaseKind; ref: string;
  item?: string | null; plan?: string | null; seats?: number | null; amountCents: number | null; currency?: string | null;
  method?: PurchaseMethod; status?: PurchaseStatus; livemode?: boolean | number;
  stripe?: { sessionId?: string | null; invoiceId?: string | null; paymentIntentId?: string | null; subscriptionId?: string | null; customerId?: string | null };
  note?: string | null; by?: string | null;
}

/** An integer number of cents from a provider's amount field, or null when it isn't one. */
export function cents(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** Lower-case ISO currency ("usd"), or null. */
export function currencyOf(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z]{3}$/.test(value) ? value.toLowerCase() : null;
}

/**
 * Writes one money event once: a repeat with the same ref changes nothing and returns false.
 * Plain SQL, safe inside a caller's transaction.
 */
export function recordPurchase(ctx: CloudContext, p: NewPurchase): boolean {
  const s = p.stripe ?? {};
  const result = ctx.db.sql.prepare(`INSERT INTO purchases (id, account_id, at, source, kind, item, plan, seats, amount_cents, currency, method, status, livemode,
      stripe_session_id, stripe_invoice_id, stripe_payment_intent_id, stripe_subscription_id, stripe_customer_id, ref, note, by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING`).run(
    newId('pur'), p.accountId, p.at, p.source, p.kind, p.item?.slice(0, 120) ?? null, p.plan ?? null, p.seats ?? null, p.amountCents, p.currency ?? 'usd',
    p.method ?? 'card', p.status ?? 'paid', p.livemode === undefined ? 1 : Number(Boolean(p.livemode)),
    s.sessionId ?? null, s.invoiceId ?? null, s.paymentIntentId ?? null, s.subscriptionId ?? null, s.customerId ?? null,
    p.ref, p.note?.slice(0, 500) ?? null, p.by ?? null,
  );
  return Number(result.changes) > 0;
}

export const purchaseByRef = (ctx: CloudContext, ref: string) =>
  (ctx.db.sql.prepare('SELECT * FROM purchases WHERE ref = ?').get(ref) as PurchaseRow | undefined) ?? null;

/** The original (positive) purchase a refund or dispute belongs to. */
export function originalPurchase(ctx: CloudContext, by: { paymentIntentId?: string | null; invoiceId?: string | null }): PurchaseRow | null {
  const find = (column: string, id: string | null | undefined) => (id
    ? (ctx.db.sql.prepare(`SELECT * FROM purchases WHERE ${column} = ? AND kind NOT IN ('refund', 'dispute') ORDER BY at LIMIT 1`).get(id) as PurchaseRow | undefined) ?? null
    : null);
  return find('stripe_payment_intent_id', by.paymentIntentId) ?? find('stripe_invoice_id', by.invoiceId);
}

/** Money already given back for one payment: the sum (positive cents) of the refund rows whose ref starts with `prefix`. */
export function refundedCents(ctx: CloudContext, prefix: string): number {
  const like = `${prefix.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return -Number((ctx.db.sql.prepare("SELECT COALESCE(SUM(amount_cents), 0) AS n FROM purchases WHERE ref LIKE ? ESCAPE '\\'").get(like) as { n: number }).n);
}

export function setPurchaseStatus(ctx: CloudContext, id: string, status: PurchaseStatus) {
  ctx.db.sql.prepare('UPDATE purchases SET status = ? WHERE id = ?').run(status, id);
}

/** A link to the payment in the Stripe dashboard, when the row has a Stripe id. */
function stripeUrl(row: PurchaseRow): string | null {
  const base = `https://dashboard.stripe.com/${row.livemode ? '' : 'test/'}`;
  if (row.stripe_payment_intent_id) return `${base}payments/${row.stripe_payment_intent_id}`;
  if (row.stripe_invoice_id) return `${base}invoices/${row.stripe_invoice_id}`;
  if (row.stripe_subscription_id) return `${base}subscriptions/${row.stripe_subscription_id}`;
  if (row.stripe_session_id) return `${base}checkout/sessions/${row.stripe_session_id}`;
  return null;
}

/** The admin view of a purchase (amounts in cents, negative for money given back). */
export function purchaseView(row: PurchaseRow & { email?: string | null }) {
  return {
    id: row.id, at: iso(row.at), accountId: row.account_id, email: row.email ?? null, source: row.source, kind: row.kind,
    item: row.item, plan: row.plan, seats: row.seats, amountCents: row.amount_cents, currency: row.currency, method: row.method, status: row.status,
    livemode: row.livemode === 1, ref: row.ref, note: row.note, by: row.by,
    stripe: { sessionId: row.stripe_session_id, invoiceId: row.stripe_invoice_id, paymentIntentId: row.stripe_payment_intent_id, subscriptionId: row.stripe_subscription_id, customerId: row.stripe_customer_id },
    stripeUrl: stripeUrl(row),
  };
}

/**
 * A CSV cell: quoted when it holds a comma, quote or line break; a text cell that a spreadsheet
 * would run as a formula (= + - @ tab CR at the start) gets a leading apostrophe. Numbers pass as is.
 */
export function csvCell(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function purchasesCsv(rows: Array<PurchaseRow & { email?: string | null }>): string {
  const header = 'when,email,source,kind,item,plan,seats,amount,currency,method,status,livemode,ref,stripe_payment_intent,stripe_invoice,note,by';
  const lines = rows.map((row) => [
    iso(row.at), row.email ?? '', row.source, row.kind, row.item, row.plan, row.seats,
    row.amount_cents == null ? null : row.amount_cents / 100, row.currency, row.method, row.status, row.livemode ? 'live' : 'test',
    row.ref, row.stripe_payment_intent_id, row.stripe_invoice_id, row.note, row.by,
  ].map(csvCell).join(','));
  return [header, ...lines].join('\r\n');
}
