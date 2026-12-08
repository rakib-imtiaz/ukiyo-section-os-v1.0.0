// Go-live clean-up of the Stripe test pilot (decision D3, docs/launch-setup/11-stripe-test-pilot.md),
// and the admin list of test payments held for review (D1, D4).
//
//   POST /v1/admin/billing/test-cleanup { dryRun: true }    → what would change, with a draft email per pilot
//   POST /v1/admin/billing/test-cleanup { dryRun: false, confirm: "remove test data"[, sendEmails: true] }
//
// For each account with test data:
// - Test credits left: the test rows of the ledger since the last clean-up (test purchases, minus
//   their refunds and disputes) are removed, but never more than the free credits (credits a build
//   already used are gone). One `adjust` row, ref test-cleanup:<account>:<newest test row id>, so a
//   second run removes nothing twice and only test credits bought after the first run.
// - A plan the account follows from a test purchase (a stripe_checkouts row with livemode 0) ends:
//   the account goes to the web plan (active, no end date, its credits stay) and forgets the test
//   subscription; a Stripe customer used only in test mode is forgotten too (a live key can't use it).
// - A card saved in test mode is forgotten and auto-recharge turns off.
// - Accounts with a build running (an open hold) are skipped: run the clean-up again later.
// Emails are drafts (`draft` per account) unless sendEmails is set (with dryRun false).
import { CloudError, iso, type CloudContext } from '../context';
import { addCredits, freeMicros, toUsd } from '../credits';
import { newId } from '../crypto';
import { pilotCleanupEmail, type MailMessage } from '../mailer';

export const CLEANUP_CONFIRM = 'remove test data';

export interface CleanupAccount {
  accountId: string; email: string;
  testCreditsUsd: number; freeUsd: number; removeUsd: number;
  plan: { before: { plan: string; seats: number; status: string; expiresAt: string | null }; after: { plan: string; seats: number; status: string; expiresAt: null } } | null;
  forgetCustomer: boolean; autoRechargeOff: boolean;
  skipped: string | null;
  /** The draft note to the pilot (sent only with sendEmails). */
  draft: MailMessage | null;
}

interface TestRows { open: number; newestId: number | null }

function testCreditsOpen(ctx: CloudContext, accountId: string): TestRows {
  const last = ctx.db.sql.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM credit_ledger WHERE account_id = ? AND ref LIKE 'test-cleanup:%'").get(accountId) as { id: number };
  const row = ctx.db.sql.prepare("SELECT COALESCE(SUM(amount_micros), 0) AS n, MAX(id) AS newest FROM credit_ledger WHERE account_id = ? AND test = 1 AND id > ? AND (ref IS NULL OR ref NOT LIKE 'test-cleanup:%')").get(accountId, last.id) as { n: number; newest: number | null };
  return { open: Number(row.n), newestId: row.newest };
}

/** Accounts that have any test data: test ledger rows, test checkouts, or a card saved in test mode. */
function accountsWithTestData(ctx: CloudContext): string[] {
  const rows = ctx.db.sql.prepare(`
    SELECT account_id FROM credit_ledger WHERE test = 1
    UNION SELECT account_id FROM stripe_checkouts WHERE livemode = 0
    UNION SELECT account_id FROM auto_recharge WHERE livemode = 0 AND payment_method_id IS NOT NULL`).all() as Array<{ account_id: string }>;
  return rows.map((row) => row.account_id);
}

function planFor(ctx: CloudContext, accountId: string): CleanupAccount | null {
  const account = ctx.db.accountById(accountId);
  if (!account) return null;
  const now = ctx.now();
  const { open } = testCreditsOpen(ctx, accountId);
  const free = freeMicros(ctx, accountId);
  const held = ctx.db.sql.prepare("SELECT 1 FROM credit_holds WHERE account_id = ? AND status = 'open' AND created_at > ?").get(accountId, now - 48 * 60 * 60 * 1000);
  const remove = Math.max(0, Math.min(free, open));
  const followsTest = (account.stripe_subscription_id && ctx.db.sql.prepare("SELECT 1 FROM stripe_checkouts WHERE subscription_id = ? AND livemode = 0 AND outcome != 'conflict'").get(account.stripe_subscription_id))
    || (account.stripe_session_id && ctx.db.sql.prepare("SELECT 1 FROM stripe_checkouts WHERE session_id = ? AND livemode = 0 AND kind IN ('subscription', 'license') AND outcome != 'conflict'").get(account.stripe_session_id));
  const liveRows = Number((ctx.db.sql.prepare('SELECT COUNT(*) AS n FROM stripe_checkouts WHERE account_id = ? AND livemode = 1').get(accountId) as { n: number }).n);
  const testRows = Number((ctx.db.sql.prepare('SELECT COUNT(*) AS n FROM stripe_checkouts WHERE account_id = ? AND livemode = 0').get(accountId) as { n: number }).n);
  const forgetCustomer = Boolean(account.stripe_customer_id) && testRows > 0 && liveRows === 0;
  const card = ctx.db.sql.prepare('SELECT 1 FROM auto_recharge WHERE account_id = ? AND livemode = 0 AND payment_method_id IS NOT NULL').get(accountId);
  const plan = followsTest ? {
    before: { plan: account.plan, seats: account.seats, status: account.status, expiresAt: iso(account.expires_at) },
    after: { plan: 'web', seats: 1, status: 'active', expiresAt: null },
  } : null;
  const changes = remove > 0 || plan != null || Boolean(card);
  const entry: CleanupAccount = {
    accountId, email: account.email, testCreditsUsd: toUsd(Math.max(0, open)), freeUsd: toUsd(free), removeUsd: toUsd(remove),
    plan, forgetCustomer, autoRechargeOff: Boolean(card),
    skipped: held ? 'a build is running (credits are held): run the clean-up again later' : null,
    draft: null,
  };
  if (changes && !entry.skipped) entry.draft = pilotCleanupEmail(account.email, { creditsRemovedUsd: entry.removeUsd, planEnded: plan ? plan.before.plan : null, autoRechargeOff: entry.autoRechargeOff });
  return changes || forgetCustomer ? entry : null;
}

/** Dry run (default) or the clean-up itself. Never touches live-mode payments, plans or credits. */
export async function testCleanup(ctx: CloudContext, input: { dryRun?: unknown; confirm?: unknown; sendEmails?: unknown }, actor: string) {
  const dryRun = input.dryRun !== false;
  if (!dryRun && input.confirm !== CLEANUP_CONFIRM) throw new CloudError(400, 'CONFIRM_NEEDED', `To change data, send confirm: "${CLEANUP_CONFIRM}". Run it with dryRun: true first.`);
  const sendEmails = !dryRun && input.sendEmails === true;
  const run = newId('tc');
  const accounts: CleanupAccount[] = [];
  for (const accountId of accountsWithTestData(ctx)) {
    if (dryRun) { const entry = planFor(ctx, accountId); if (entry) accounts.push(entry); continue; }
    const entry = ctx.db.transaction(() => {
      const plan = planFor(ctx, accountId);
      if (!plan || plan.skipped) return plan;
      const now = ctx.now();
      const { newestId } = testCreditsOpen(ctx, accountId);
      if (plan.removeUsd > 0 && newestId != null) {
        addCredits(ctx, accountId, -plan.removeUsd, { kind: 'adjust', ref: `test-cleanup:${accountId}:${newestId}`, note: 'Test credits removed: the payment test is over', test: true });
      }
      if (plan.plan) {
        ctx.db.updateAccount(accountId, { plan: 'web', seats: 1, status: 'active', expires_at: null, stripe_subscription_id: null, stripe_session_id: null, stripe_price_id: null, stripe_status: 'test ended', stripe_period_end: null }, now);
      }
      if (plan.forgetCustomer) ctx.db.updateAccount(accountId, { stripe_customer_id: null }, now);
      if (plan.autoRechargeOff) {
        ctx.db.sql.prepare("UPDATE auto_recharge SET enabled = 0, off_reason = 'the payment test is over', payment_method_id = NULL, card_brand = NULL, card_last4 = NULL, card_country = NULL, updated_at = ? WHERE account_id = ? AND livemode = 0").run(now, accountId);
      }
      ctx.db.audit(now, 'admin', 'billing.test_cleanup', accountId, { run, removedUsd: plan.removeUsd, planEnded: plan.plan?.before.plan ?? null, forgetCustomer: plan.forgetCustomer, autoRechargeOff: plan.autoRechargeOff, by: actor });
      return plan;
    });
    if (entry) accounts.push(entry);
  }
  let sent = 0;
  if (sendEmails) {
    for (const entry of accounts) {
      if (!entry.draft || entry.skipped) continue;
      try { await ctx.mailer.send(entry.draft); sent += 1; }
      catch (error) { ctx.log.error('pilot email failed', { account: entry.accountId, error: error instanceof Error ? error.message : String(error) }); }
    }
  }
  const done = accounts.filter((entry) => !entry.skipped);
  return {
    dryRun, run: dryRun ? null : run,
    totals: {
      accounts: accounts.length, creditsRemovedUsd: Math.round(done.reduce((sum, entry) => sum + entry.removeUsd, 0) * 100) / 100,
      plansEnded: done.filter((entry) => entry.plan).length, cardsForgotten: done.filter((entry) => entry.autoRechargeOff).length,
      skipped: accounts.length - done.length, emailsSent: sent,
    },
    accounts,
  };
}

/** Test payments held for the admin (`billing.test_held`): newest first, one per payment, with whether it was applied since. */
export function heldTestPayments(ctx: CloudContext, limit = 100) {
  const rows = ctx.db.sql.prepare("SELECT id, at, account_id, detail FROM audit WHERE action = 'billing.test_held' ORDER BY id DESC LIMIT 500").all() as Array<{ id: number; at: number; account_id: string | null; detail: string | null }>;
  const seen = new Set<string>();
  const out: Array<{ session: string; email: string | null; item: string; reason: string; at: string | null; accountId: string | null; applied: boolean }> = [];
  for (const row of rows) {
    let detail: Record<string, unknown> = {};
    try { detail = JSON.parse(row.detail ?? '{}') as Record<string, unknown>; } catch { detail = {}; }
    const session = typeof detail.session === 'string' ? detail.session : '';
    if (!session || seen.has(session)) continue;
    seen.add(session);
    const applied = Boolean(ctx.db.sql.prepare('SELECT 1 FROM stripe_checkouts WHERE session_id = ? OR payment_intent_id = ?').get(session, session));
    out.push({ session, email: typeof detail.email === 'string' ? detail.email : null, item: String(detail.item ?? ''), reason: String(detail.reason ?? ''), at: iso(row.at), accountId: row.account_id, applied });
    if (out.length >= limit) break;
  }
  return out;
}
