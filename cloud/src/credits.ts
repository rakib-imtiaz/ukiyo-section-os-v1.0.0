// Credits for hosted mode: a per-account balance in USD, kept as an append-only ledger of signed
// micro-dollar amounts (balance = SUM), plus holds that reserve a build run's budget while it runs.
//
//   grant      admin top-ups, sign-up credits, Lemon Squeezy credit packs (idempotent by `ref`)
//   hold       before a build run starts: refused (402 INSUFFICIENT_CREDITS) unless
//              balance − open holds ≥ the run's budget
//   settle     after the run: engine cost × markup is charged (never more than the hold), the rest
//              of the hold is released
//   release    the run never started: nothing is charged
//
// Holds left open (an app server that died mid-build) stop counting after HOLD_TTL_MS and are marked
// expired by the hourly prune (db.ts) — the customer is then not charged for that run.
import { CloudError, iso, type CloudContext } from './context';
import { claimSignupGrant } from './signup';
import { csvCell } from './purchases';

export const HOLD_TTL_MS = 48 * 60 * 60 * 1000;
const MICROS = 1_000_000;

export const toMicros = (usd: number) => Math.round(usd * MICROS);
export const toUsd = (micros: number) => Math.round(micros / 10_000) / 100; // cents, for display and JSON

export type CreditKind = 'grant' | 'adjust' | 'signup' | 'purchase' | 'refund' | 'charge';

export interface HoldRow { account_id: string; ref: string; amount_micros: number; status: 'open' | 'settled' | 'released' | 'expired'; charged_micros: number | null; engine_micros: number | null; note: string | null; created_at: number; settled_at: number | null }

/** Engine cost × markup is what a build charges. The admin `creditMarkup` setting wins over the env. */
export function creditMarkup(ctx: CloudContext): number {
  const stored = Number(ctx.db.getSetting('creditMarkup'));
  return Number.isFinite(stored) && stored >= 1 && stored <= 20 ? stored : ctx.config.hosted.markup;
}

function balanceMicros(ctx: CloudContext, accountId: string): number {
  return Number((ctx.db.sql.prepare('SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_ledger WHERE account_id = ?').get(accountId) as { n: number }).n);
}

function heldMicros(ctx: CloudContext, accountId: string, now: number): number {
  return Number((ctx.db.sql.prepare("SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_holds WHERE account_id = ? AND status = 'open' AND created_at > ?").get(accountId, now - HOLD_TTL_MS) as { n: number }).n);
}

/** Balance minus open holds: what a new build or a refund may use. */
export function freeMicros(ctx: CloudContext, accountId: string): number {
  return balanceMicros(ctx, accountId) - heldMicros(ctx, accountId, ctx.now());
}

/**
 * A card payment of this account is disputed and not won (stripe_checkouts.reversed_reason): new
 * builds and top-ups wait until the dispute is won or an admin clears it (owner decision 12,
 * 2026-12-05). Returns the Checkout Session id, or null.
 */
export function disputedPayment(ctx: CloudContext, accountId: string): string | null {
  const row = ctx.db.sql.prepare("SELECT session_id FROM stripe_checkouts WHERE account_id = ? AND reversed_reason = 'disputed' LIMIT 1").get(accountId) as { session_id: string } | undefined;
  return row?.session_id ?? null;
}

export const pausedError = () => new CloudError(403, 'ACCOUNT_PAUSED', 'A card payment on this account is disputed. New builds and top-ups are paused until it is settled. Contact Manasites support.');

/** What the account has: balance, what running builds hold, and what is free to start a build. */
export function creditSummary(ctx: CloudContext, accountId: string) {
  const balance = balanceMicros(ctx, accountId);
  const held = heldMicros(ctx, accountId, ctx.now());
  return { balanceUsd: toUsd(balance), heldUsd: toUsd(held), availableUsd: toUsd(balance - held), markup: creditMarkup(ctx) };
}

/** Newest first: grants, purchases, charges. `test`: credits from a Stripe test-mode payment (or their reversal). */
export function creditLedger(ctx: CloudContext, accountId: string, limit = 50) {
  const rows = ctx.db.sql.prepare('SELECT id, amount_micros, kind, ref, note, created_at, test FROM credit_ledger WHERE account_id = ? ORDER BY id DESC LIMIT ?').all(accountId, Math.min(500, Math.max(1, limit))) as Array<{ id: number; amount_micros: number; kind: string; ref: string | null; note: string | null; created_at: number; test: number }>;
  return rows.map((row) => ({ id: row.id, amountUsd: toUsd(row.amount_micros), kind: row.kind, note: row.note, at: iso(row.created_at), test: row.test === 1 }));
}

/** Test credits this account bought in all (test-mode top-ups, packs and auto-recharges), before any reversal: the D1 limit counts these. */
export function testCreditsBoughtMicros(ctx: CloudContext, accountId: string): number {
  return Number((ctx.db.sql.prepare("SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_ledger WHERE account_id = ? AND test = 1 AND kind = 'purchase'").get(accountId) as { n: number }).n);
}

/** Test credits still on the account: every test row (purchases, reversals, reinstatements, earlier clean-ups) added up. */
export function testCreditsNetMicros(ctx: CloudContext, accountId: string): number {
  return Number((ctx.db.sql.prepare('SELECT COALESCE(SUM(amount_micros), 0) AS n FROM credit_ledger WHERE account_id = ? AND test = 1').get(accountId) as { n: number }).n);
}

/**
 * Adds (or, negative, removes) credits. With a `ref` the entry is applied once: a repeat with the
 * same ref changes nothing and returns false. A `signup` entry (welcome credits) is also applied only
 * once per email key (src/signup.ts claimSignupGrant). Plain SQL — safe inside a caller's transaction.
 */
export function addCredits(ctx: CloudContext, accountId: string, usd: number, entry: { kind: CreditKind; ref?: string | null; note?: string | null; test?: boolean }): boolean {
  const micros = toMicros(usd);
  if (!Number.isFinite(micros) || micros === 0) return false;
  // Welcome credits: once per person (email key), whatever path created the account.
  if (entry.kind === 'signup' && (creditRefExists(ctx, entry.ref ?? '') || !claimSignupGrant(ctx, accountId))) return false;
  const result = ctx.db.sql.prepare('INSERT INTO credit_ledger (account_id, amount_micros, kind, ref, note, created_at, test) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING')
    .run(accountId, micros, entry.kind, entry.ref ?? null, entry.note?.slice(0, 200) ?? null, ctx.now(), entry.test ? 1 : 0);
  return Number(result.changes) > 0;
}

export function creditRefExists(ctx: CloudContext, ref: string): boolean {
  return Boolean(ctx.db.sql.prepare('SELECT 1 FROM credit_ledger WHERE ref = ?').get(ref));
}

const holdRow = (ctx: CloudContext, accountId: string, ref: string) =>
  (ctx.db.sql.prepare('SELECT * FROM credit_holds WHERE account_id = ? AND ref = ?').get(accountId, ref) as HoldRow | undefined) ?? null;

export const holdView = (row: HoldRow) => ({ ref: row.ref, amountUsd: toUsd(row.amount_micros), status: row.status, chargedUsd: row.charged_micros == null ? null : toUsd(row.charged_micros), createdAt: iso(row.created_at), settledAt: iso(row.settled_at) });

/**
 * Reserves `usd` for one build run. Idempotent per (account, ref): asking again for an open hold
 * returns it. Refused with 402 INSUFFICIENT_CREDITS when the free balance is smaller.
 */
export function placeHold(ctx: CloudContext, accountId: string, ref: string, usd: number, note: string | null = null): HoldRow {
  const amount = toMicros(usd);
  if (!Number.isFinite(amount) || amount <= 0) throw new CloudError(400, 'BAD_REQUEST', 'amountUsd must be more than 0.');
  return ctx.db.transaction(() => {
    const now = ctx.now();
    const existing = holdRow(ctx, accountId, ref);
    if (existing && existing.status === 'open' && existing.created_at > now - HOLD_TTL_MS) return existing;
    if (existing) throw new CloudError(409, 'HOLD_CLOSED', 'That build run was already settled — start a new run.');
    if (disputedPayment(ctx, accountId)) throw pausedError();
    const available = balanceMicros(ctx, accountId) - heldMicros(ctx, accountId, now);
    if (available < amount) {
      throw new CloudError(402, 'INSUFFICIENT_CREDITS', `This build needs $${toUsd(amount).toFixed(2)} of credits and $${toUsd(Math.max(0, available)).toFixed(2)} is free. Add credits in Settings → Credits, or lower "Budget per build".`, { neededUsd: toUsd(amount), availableUsd: toUsd(available) });
    }
    ctx.db.sql.prepare("INSERT INTO credit_holds (account_id, ref, amount_micros, status, note, created_at) VALUES (?, ?, ?, 'open', ?, ?)").run(accountId, ref, amount, note?.slice(0, 200) ?? null, now);
    ctx.db.audit(now, 'service', 'credits.hold', accountId, { ref, amountUsd: toUsd(amount) });
    return holdRow(ctx, accountId, ref)!;
  });
}

/** Why a run is not charged (phase 2): the build failed on Manasites' side (decision 8). */
export const WAIVE_REASONS = ['platform_failure'] as const;
export type WaiveReason = typeof WAIVE_REASONS[number];

/**
 * Ends a run: charges engineUsd × markup (capped at the hold) and frees the rest. Idempotent: a
 * settled hold answers with what it charged. An expired hold charges nothing. `waive`: the build
 * failed on Manasites' side, so nothing is charged; the AI cost is still recorded (cost tracking)
 * and the audit says why (`credits.waived`).
 */
export function settleHold(ctx: CloudContext, accountId: string, ref: string, engineUsd: number, waive: WaiveReason | null = null): HoldRow {
  if (!Number.isFinite(engineUsd) || engineUsd < 0) throw new CloudError(400, 'BAD_REQUEST', 'engineUsd must be 0 or more.');
  return ctx.db.transaction(() => {
    const now = ctx.now();
    const hold = holdRow(ctx, accountId, ref);
    if (!hold) throw new CloudError(404, 'NOT_FOUND', 'No such hold.');
    if (hold.status !== 'open') return hold;
    const charge = waive ? 0 : Math.min(hold.amount_micros, toMicros(engineUsd * creditMarkup(ctx)));
    ctx.db.sql.prepare("UPDATE credit_holds SET status = 'settled', charged_micros = ?, engine_micros = ?, settled_at = ? WHERE account_id = ? AND ref = ?").run(charge, toMicros(engineUsd), now, accountId, ref);
    if (charge > 0) {
      ctx.db.sql.prepare('INSERT INTO credit_ledger (account_id, amount_micros, kind, ref, note, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING')
        .run(accountId, -charge, 'charge', `hold:${accountId}:${ref}`, (hold.note ?? 'Build').slice(0, 200), now);
    }
    ctx.db.audit(now, 'service', waive ? 'credits.waived' : 'credits.charge', accountId, { ref, engineUsd: Math.round(engineUsd * 10_000) / 10_000, chargedUsd: toUsd(charge), ...(waive ? { reason: waive } : {}) });
    return holdRow(ctx, accountId, ref)!;
  });
}

/** The run never started (or failed before spending): nothing is charged. Idempotent. */
export function releaseHold(ctx: CloudContext, accountId: string, ref: string): HoldRow | null {
  return ctx.db.transaction(() => {
    const hold = holdRow(ctx, accountId, ref);
    if (!hold || hold.status !== 'open') return hold;
    ctx.db.sql.prepare("UPDATE credit_holds SET status = 'released', charged_micros = 0, settled_at = ? WHERE account_id = ? AND ref = ?").run(ctx.now(), accountId, ref);
    return holdRow(ctx, accountId, ref)!;
  });
}

/** Lemon Squeezy credit packs: variant id → USD, from LEMONSQUEEZY_VARIANT_CREDITS and the admin `variantCredits` setting. */
export function variantCredits(ctx: CloudContext): Record<string, number> {
  let stored: Record<string, number> = {};
  try {
    const parsed = JSON.parse(ctx.db.getSetting('variantCredits') ?? '{}') as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) stored = parsed as Record<string, number>;
  } catch { stored = {}; }
  return { ...(ctx.config.lemonSqueezy.variantCredits ?? {}), ...stored };
}

export function creditsForVariant(ctx: CloudContext, variantId: string | null): number | null {
  if (!variantId) return null;
  const usd = Number(variantCredits(ctx)[variantId]);
  return Number.isFinite(usd) && usd > 0 ? usd : null;
}

// ---- cost tracking ------------------------------------------------------------------------------
// One row per build run (hold) in a time window, with what the AI really cost and what the customer
// was charged, plus totals by day and by account and the credits that came in. Read by the admin
// usage report (GET /v1/admin/usage) and the server's daily usage email.

export interface UsageRun {
  at: string; accountId: string; email: string | null; ref: string; build: string | null;
  status: HoldRow['status']; heldUsd: number; aiCostUsd: number | null; chargedUsd: number; marginUsd: number | null;
}
/** untrackedRuns: settled before cost tracking existed (no AI cost recorded) — left out of the margin. */
export interface UsageTotals { runs: number; aiCostUsd: number; chargedUsd: number; marginUsd: number; openHoldsUsd: number; untrackedRuns: number }
export interface UsageReport {
  from: string; to: string; markup: number;
  totals: UsageTotals;
  creditsIn: Record<string, number>;
  byDay: Array<{ day: string } & UsageTotals>;
  byAccount: Array<{ accountId: string; email: string | null } & UsageTotals>;
  runs: UsageRun[];
}

export const DAY_LENGTH_MS = 24 * 60 * 60 * 1000;
/** Micro-dollars → dollars with 4 decimals (AI costs are often fractions of a cent). */
const usd4 = (micros: number) => Math.round(micros / 100) / 10_000;
const round4 = (usd: number) => Math.round(usd * 10_000) / 10_000;

/** Build runs and money in for [fromMs, toMs). A run counts when it settled (an open one: when it started). */
export function usageReport(ctx: CloudContext, fromMs: number, toMs: number): UsageReport {
  const rows = ctx.db.sql.prepare(`
    SELECT h.*, a.email AS email FROM credit_holds h LEFT JOIN accounts a ON a.id = h.account_id
    WHERE COALESCE(h.settled_at, h.created_at) >= ? AND COALESCE(h.settled_at, h.created_at) < ?
    ORDER BY COALESCE(h.settled_at, h.created_at)`).all(fromMs, toMs) as unknown as Array<HoldRow & { email: string | null }>;
  const empty = (): UsageTotals => ({ runs: 0, aiCostUsd: 0, chargedUsd: 0, marginUsd: 0, openHoldsUsd: 0, untrackedRuns: 0 });
  const chargedOf = (row: HoldRow) => (row.status === 'settled' ? (row.charged_micros ?? 0) : 0);
  const add = (totals: UsageTotals, row: HoldRow) => {
    const engine = row.engine_micros ?? 0;
    totals.runs += 1;
    totals.aiCostUsd += usd4(engine);
    totals.chargedUsd += usd4(chargedOf(row));
    if (row.engine_micros != null) totals.marginUsd += usd4(chargedOf(row) - engine);
    else if (row.status === 'settled') totals.untrackedRuns += 1;
    if (row.status === 'open') totals.openHoldsUsd += usd4(row.amount_micros);
  };
  const tidy = <T extends UsageTotals>(t: T): T => ({ ...t, aiCostUsd: round4(t.aiCostUsd), chargedUsd: round4(t.chargedUsd), marginUsd: round4(t.marginUsd), openHoldsUsd: Math.round(t.openHoldsUsd * 100) / 100 });
  const totals = empty();
  const days = new Map<string, UsageTotals>();
  const accounts = new Map<string, { accountId: string; email: string | null } & UsageTotals>();
  const runs: UsageRun[] = [];
  for (const row of rows) {
    const at = row.settled_at ?? row.created_at;
    const day = new Date(at).toISOString().slice(0, 10);
    if (!days.has(day)) days.set(day, empty());
    if (!accounts.has(row.account_id)) accounts.set(row.account_id, { accountId: row.account_id, email: row.email, ...empty() });
    add(totals, row); add(days.get(day)!, row); add(accounts.get(row.account_id)!, row);
    runs.push({
      at: iso(at) ?? '', accountId: row.account_id, email: row.email, ref: row.ref, build: row.note, status: row.status,
      heldUsd: toUsd(row.amount_micros), aiCostUsd: row.engine_micros == null ? null : usd4(row.engine_micros),
      chargedUsd: usd4(chargedOf(row)), marginUsd: row.engine_micros == null ? null : usd4(chargedOf(row) - row.engine_micros),
    });
  }
  const creditsIn: Record<string, number> = {};
  // Test-mode credits (Stripe test payments) are no money: they are counted apart, under "test".
  const ledger = ctx.db.sql.prepare("SELECT CASE WHEN test = 1 THEN 'test' ELSE kind END AS kind, SUM(amount_micros) AS n FROM credit_ledger WHERE kind != 'charge' AND created_at >= ? AND created_at < ? GROUP BY 1").all(fromMs, toMs) as Array<{ kind: string; n: number }>;
  for (const row of ledger) creditsIn[row.kind] = toUsd(Number(row.n));
  return {
    from: iso(fromMs) ?? '', to: iso(toMs) ?? '', markup: creditMarkup(ctx),
    totals: tidy(totals), creditsIn,
    byDay: [...days.entries()].map(([day, t]) => ({ day, ...tidy(t) })),
    byAccount: [...accounts.values()].map((t) => tidy(t)).sort((a, b) => b.aiCostUsd - a.aiCostUsd),
    runs,
  };
}

/** "2026-10-20" → the start of that UTC day in ms; null for anything else. */
export function utcDay(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (UTC days, `to` inclusive) → [fromMs, toMs). Default: this month so far. */
export function usageWindow(query: Record<string, unknown>, now: number): { from: number; to: number } {
  const today = new Date(now);
  const from = query.from === undefined ? Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1) : utcDay(query.from);
  const toDay = query.to === undefined ? null : utcDay(query.to);
  if (from == null || (query.to !== undefined && toDay == null)) throw new CloudError(400, 'BAD_REQUEST', 'from and to must be dates like 2026-10-20.');
  const to = toDay == null ? now + 1 : toDay + DAY_LENGTH_MS;
  if (to <= from || to - from > 400 * DAY_LENGTH_MS) throw new CloudError(400, 'BAD_REQUEST', 'The window must run forward and cover at most 400 days.');
  return { from, to };
}

/** One CSV row per build run. */
export function usageCsv(report: UsageReport): string {
  // csvCell: build names and emails come from customers; a cell that starts with "=" must not run as a formula (SEC-19).
  const lines = report.runs.map((run) => [run.at, run.email, run.build, run.ref, run.status, run.heldUsd, run.aiCostUsd, run.chargedUsd, run.marginUsd].map(csvCell).join(','));
  return ['when,account,build,run,status,held_usd,ai_cost_usd,charged_usd,margin_usd', ...lines].join('\n');
}
