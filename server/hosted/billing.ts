// Credits around builds in hosted mode.
//
//   queue a run   (new build, Start, Resume/Retry, Rebuild, Fix)  → checkRunAllowed: the same
//                 refusals as below, but nothing is held: a queued build holds no credits.
//   start a run   (the scheduler launches it: build-slots.ts holdAtLaunch) → placeRunHold: the Cloud holds
//                 the build's budget (its own since 2026-12-08, set in the "Cost and budget" pop-up; else the
//                 account's starting budget) minus what this build was already charged, but never more than
//                 the account's free credits (a $10 budget with $5 free holds $5); refused (402) only
//                 when less than $1 is free. The engine may spend hold ÷ markup.
//   run ends      (the scheduler goes idle for the job: done, blocked, paused, cancelled, failed)
//                 → settleRun: the Cloud charges the run's engine cost × markup (never more than
//                 the hold) and frees the rest. A run that ends in "failed" (our side: the engine
//                 could not start, an unexpected error, scaffolding or the reference step failed)
//                 is not charged: settle asks the Cloud to waive it (waive: 'platform_failure').
//                 After a settle the Cloud may start an auto-recharge (cloud/src/billing/auto-recharge.ts).
//   safety net    a sweep every minute settles holds whose build is no longer running.
//
// "Check" runs use no AI and hold nothing.
//
// Owner builds (accounts in MANASITES_ADMIN_EMAILS, owners.ts) skip the credit check: the run gets a
// local hold only (no Cloud hold, nothing charged), so the engine still stops at "Budget per build".
// The server-wide AI caps still apply. The Usage page labels them "owner build — no credits used".
import { db, type FactoryJobRecord } from '../db';
import { guardedLedgerTotal } from '../factory/ledger-guard';
import { engineLedgerPath } from '../factory/runner';
import { factoryScheduler } from '../factory/scheduler';
import { ACTIVE_STATUSES } from '../factory/types';
import { MIN_RUN_USD, effectiveBudget, hostedSettings } from './accounts';
import { HostedCloudError, hostedCloud } from './cloud';
import { addCharge, budgetFor, holdFor, readBudgets, readCharges, readHolds, writeHold, type RunHold } from './holds';
import { estimateSettings, noteRunEnd } from './estimate-flow';
import { isOwnerAccount, markOwnerBuild } from './owners';
import { rememberCredits } from './session';
import { SpendLimitReached, assertSpendAllowed } from './usage';

export class BillingError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: Record<string, unknown> = {}) { super(message); }
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Engine dollars this build has spent, all runs (Manasites Engine's ledger for the job). SEC-04: never
 *  less than the highest total the server has seen for the build (ledger-guard.ts), so a cut or
 *  emptied ledger cannot lower a charge or raise a budget. */
export const engineSpent = async (jobId: string) => (await guardedLedgerTotal(jobId, engineLedgerPath(jobId))).total;

/** BillingError / HostedCloudError → an HTTP answer for the routes. */
export function billingAnswer(error: unknown): { status: number; payload: Record<string, unknown> } {
  if (error instanceof SpendLimitReached) return { status: error.status, payload: { error: error.message, code: error.code } };
  if (error instanceof BillingError || error instanceof HostedCloudError) {
    return { status: error.status === 401 ? 503 : error.status, payload: { error: error.message, code: error.code, ...error.details } };
  }
  return { status: 500, payload: { error: error instanceof Error ? error.message : 'Credits could not be checked.' } };
}

/** Credits too low to start any run: the message names what to do (the credits button: Add credits, or Request credits while card payments are off). */
const tooLittleCredit = (availableUsd: number, neededUsd: number) => new BillingError(402, 'INSUFFICIENT_CREDITS',
  `A build needs at least $${MIN_RUN_USD.toFixed(2)} of free credit and $${Math.max(0, availableUsd).toFixed(2)} is free. Press the credits button at the top to add credits.`,
  { neededUsd, availableUsd });

/**
 * Before a new build is created: is there enough free credit to start one? A "Budget per build"
 * above the free credits is not a refusal: the build gets what is free (effectiveBudget).
 */
export async function precheckCredits(accountId: string, budgetUsd?: number): Promise<void> {
  await assertSpendAllowed({ accountId });
  if (await isOwnerAccount(accountId)) return;
  const [{ credits }, settings] = await Promise.all([hostedCloud.credits(accountId, 1), hostedSettings(accountId)]);
  const budget = budgetUsd ?? settings.budgetUsd;
  if (effectiveBudget(budget, credits.availableUsd).usd < MIN_RUN_USD) throw tooLittleCredit(credits.availableUsd, Math.min(budget, MIN_RUN_USD));
}

/** What a build's budget is now: its own, else the account's starting budget. */
export async function jobBudget(job: Pick<FactoryJobRecord, 'id' | 'account_id'>): Promise<number> {
  const fallback = job.account_id ? (await hostedSettings(job.account_id)).budgetUsd : 0;
  return budgetFor(job.id, fallback);
}

/** What one run of this customer build may hold now, or the refusal (BillingError 402). */
async function customerRun(job: FactoryJobRecord & { account_id: string }) {
  const [{ credits }, budget, spent, charges] = await Promise.all([hostedCloud.credits(job.account_id, 1), jobBudget(job), engineSpent(job.id), readCharges()]);
  const charged = charges[job.id]?.totalUsd ?? 0;
  const left = round2(budget - charged);
  if (left < 0.01) throw new BillingError(402, 'BUDGET_USED', `This build has used its whole budget ($${budget.toFixed(2)} of credits). Raise this build's budget, then press Resume.`, { budgetUsd: budget, chargedUsd: charged });
  // Never hold more than is free: the run gets what the account has (the server side of the build
  // form's "limited to your free credit").
  const { usd: amount, clamped } = effectiveBudget(left, credits.availableUsd);
  if (clamped && amount < MIN_RUN_USD) throw tooLittleCredit(credits.availableUsd, Math.min(left, MIN_RUN_USD));
  // Budget from the estimate (phase 3): the build holds its whole "at most" or does not start.
  if (clamped && (await estimateSettings()).autoBudget) {
    throw new BillingError(402, 'INSUFFICIENT_CREDITS', `This build can use up to $${left.toFixed(2)} of credits. You have $${Math.max(0, credits.availableUsd).toFixed(2)} free. Add credits to start.`, { neededUsd: left, availableUsd: credits.availableUsd });
  }
  // A few cents can't pay for one AI step: the run would start and stop again at once.
  if (amount < MIN_RUN_USD) throw new BillingError(402, 'BUDGET_USED', `This build has only $${amount.toFixed(2)} of its budget left, not enough for its next step. Raise this build's budget, then press Resume.`, { budgetUsd: budget, chargedUsd: charged });
  return { credits, budget, spent, charges, charged, amount, clamped };
}

/** What one run of an owner build may spend (no credits are held). */
async function ownerRun(job: FactoryJobRecord & { account_id: string }) {
  const [answer, budget, spent] = await Promise.all([hostedCloud.credits(job.account_id, 1).catch(() => null), jobBudget(job), engineSpent(job.id)]);
  const markup = answer?.credits.markup && answer.credits.markup > 0 ? answer.credits.markup : 2;
  const left = round2(budget - spent * markup);
  if (left < MIN_RUN_USD) throw new BillingError(402, 'BUDGET_USED', `This build has used its whole budget ($${budget.toFixed(2)} of credits). Raise this build's budget, then press Resume.`, { budgetUsd: budget });
  return { budget, spent, markup, left };
}

const withAccount = (job: FactoryJobRecord): FactoryJobRecord & { account_id: string } => {
  if (!job.account_id) throw new BillingError(500, 'NO_ACCOUNT', 'This build does not belong to an account.');
  return job as FactoryJobRecord & { account_id: string };
};

/**
 * Before a run is queued (Start, Resume/Retry, Rebuild, Fix): would it be allowed now? The same
 * refusals as placeRunHold, but nothing is held, so a queued build holds no credits. The hold is
 * placed when the run starts (server/hosted/build-slots.ts holdAtLaunch).
 */
export async function checkRunAllowed(job: FactoryJobRecord): Promise<void> {
  const owned = withAccount(job);
  await assertSpendAllowed({ carryingOn: (await engineSpent(job.id)) > 0, accountId: owned.account_id });
  if (await isOwnerAccount(owned.account_id)) await ownerRun(owned); else await customerRun(owned);
}

/** SEC-13: the hold size to record. The Cloud's answer when it gave one, but never more than asked for. */
export function heldAmount(askedUsd: number, cloudUsd: unknown): number {
  return typeof cloudUsd === 'number' && Number.isFinite(cloudUsd) && cloudUsd >= 0 ? Math.min(askedUsd, cloudUsd) : askedUsd;
}

/** Holds the credits for one run of this build, as it starts (see the file comment). Throws BillingError / HostedCloudError (402 when short). */
export async function placeRunHold(job: FactoryJobRecord): Promise<RunHold> {
  const owned = withAccount(job);
  await settleRun(job.id, { force: true }); // an earlier run of this build that wasn't settled yet
  await assertSpendAllowed({ carryingOn: (await engineSpent(job.id)) > 0, accountId: owned.account_id });
  if (await isOwnerAccount(owned.account_id)) return placeOwnerHold(owned);
  const { credits, budget, spent, charges, charged, amount, clamped } = await customerRun(owned);
  const run = (charges[job.id]?.runs ?? 0) + 1;
  const ref = `job-${job.id}-run-${run}`;
  await addCharge(job.id, 0, run); // the run number is used even if the hold is refused (refs are never reused)
  const answer = await hostedCloud.hold(owned.account_id, ref, amount, job.name.slice(0, 120));
  rememberCredits(owned.account_id, answer.credits);
  // SEC-13: the engine's budget comes from what the Cloud really holds, never more than was asked for.
  const amountUsd = heldAmount(amount, answer.hold?.amountUsd);
  const hold: RunHold = { ref, accountId: owned.account_id, jobName: job.name, budgetUsd: clamped ? round2(charged + amount) : budget, markup: credits.markup, amountUsd, ledgerBefore: spent, at: new Date().toISOString() };
  await writeHold(job.id, hold);
  return hold;
}

/**
 * An owner build's run: no Cloud hold. The engine gets "Budget per build" minus what this build
 * already used (at the credit markup), like a customer build, but nothing is held or charged.
 */
async function placeOwnerHold(job: FactoryJobRecord & { account_id: string }): Promise<RunHold> {
  const { budget, spent, markup, left } = await ownerRun(job);
  const run = ((await readCharges())[job.id]?.runs ?? 0) + 1;
  await addCharge(job.id, 0, run);
  await markOwnerBuild(job.id);
  const hold: RunHold = { ref: `job-${job.id}-run-${run}`, accountId: job.account_id, jobName: job.name, budgetUsd: budget, markup, amountUsd: left, ledgerBefore: spent, at: new Date().toISOString(), owner: true };
  await writeHold(job.id, hold);
  return hold;
}

const settling = new Map<string, Promise<void>>();

/**
 * Charges what the run cost and frees the rest of its hold — once the build no longer runs (or
 * at once with `force`). Failures (Cloud unreachable) keep the hold for the next sweep.
 */
export function settleRun(jobId: string, options: { force?: boolean } = {}): Promise<void> {
  const previous = settling.get(jobId) ?? Promise.resolve();
  const next = previous.then(() => settleNow(jobId, options)).catch(() => { /* kept for the sweep */ });
  settling.set(jobId, next);
  void next.finally(() => { if (settling.get(jobId) === next) settling.delete(jobId); });
  return next;
}

/**
 * A build that stops as "failed" failed on our side (spawn error, unexpected error, scaffolding,
 * the local reference step): its run is not charged. Stops the customer can act on (blocked, out of
 * credits, paused, cancelled) are charged as usual.
 */
export const waiveFor = (job: Pick<FactoryJobRecord, 'status'> | null | undefined): 'platform_failure' | null =>
  job?.status === 'failed' ? 'platform_failure' : null;

async function settleNow(jobId: string, options: { force?: boolean }) {
  const hold = await holdFor(jobId);
  if (!hold) return;
  const job = await db.getFactoryJob(jobId);
  if (!options.force) {
    if (factoryScheduler.isRunning(jobId)) return;
    // A queued build holds nothing (its hold is placed when it starts): a hold left by a run that a
    // restart cut off is settled now, and the build holds again when it starts.
    if (job && (ACTIVE_STATUSES as string[]).includes(job.status)) return;
  }
  const atLimit = /^Build budget reached/i.test(job?.status_detail ?? '');
  // An owner build: nothing was held in the Cloud and nothing is charged (the estimate log still
  // records what it would have cost).
  if (hold.owner) {
    await addCharge(jobId, 0); await writeHold(jobId, null);
    const total = await engineSpent(jobId).catch(() => 0);
    await noteRunEnd(jobId, { aiTotal: total, chargedUsd: 0, totalChargedUsd: round2(total * hold.markup), atLimit });
    return;
  }
  const engineUsd = Math.max(0, (await engineSpent(jobId)) - hold.ledgerBefore);
  let charged = 0;
  try {
    const answer = await hostedCloud.settle(hold.accountId, hold.ref, Math.round(engineUsd * 1e6) / 1e6, waiveFor(job));
    rememberCredits(hold.accountId, answer.credits);
    charged = answer.hold.chargedUsd ?? 0;
  } catch (error) {
    // The Cloud no longer knows this hold (or the account): nothing to charge, forget it.
    if (!(error instanceof HostedCloudError && error.status === 404)) throw error;
  }
  await addCharge(jobId, charged);
  await writeHold(jobId, null);
  // The estimate log: what the run really cost, and an owner alert above "at most" (estimate-flow.ts).
  const totalCharged = (await readCharges().catch(() => ({} as Awaited<ReturnType<typeof readCharges>>)))[jobId]?.totalUsd ?? charged;
  await noteRunEnd(jobId, { aiTotal: await engineSpent(jobId).catch(() => 0), chargedUsd: charged, totalChargedUsd: totalCharged, atLimit });
}

/** The run never started (the scheduler refused it): give the whole hold back. */
export async function releaseRun(jobId: string): Promise<void> {
  const hold = await holdFor(jobId);
  if (!hold) return;
  if (hold.owner) { await writeHold(jobId, null); return; }
  try { const answer = await hostedCloud.release(hold.accountId, hold.ref); rememberCredits(hold.accountId, answer.credits); }
  catch (error) { if (!(error instanceof HostedCloudError && error.status === 404)) throw error; }
  await writeHold(jobId, null);
}

export interface JobCost {
  /** Credits this build has cost so far (charged runs + the running run's cost at the markup). */
  creditsUsd: number;
  /** The budget the current (or next) run works within. */
  budgetUsd: number;
  /** A run holds credits right now. */
  live: boolean;
  /** An owner build: no credits are held or charged (creditsUsd is what it would have cost). */
  owner?: boolean;
}

/** Credits a running run has used so far (engine spend since the run started, at its markup,
 *  never more than its hold). Display only: an unreadable ledger counts as nothing spent. */
export async function runSpentUsd(jobId: string, hold: RunHold): Promise<number> {
  const spent = await engineSpent(jobId).catch(() => hold.ledgerBefore);
  return Math.min(hold.amountUsd, Math.max(0, spent - hold.ledgerBefore) * hold.markup);
}

/** Live cost of each build, for the build list and the progress card. */
export async function jobCosts(jobs: FactoryJobRecord[], budgetUsd: number): Promise<Map<string, JobCost>> {
  // Display only: a record that cannot be read shows no cost (the writers stop on that error: holds.ts).
  const [holds, charges, budgets] = await Promise.all([readHolds().catch(() => ({} as Awaited<ReturnType<typeof readHolds>>)), readCharges().catch(() => ({} as Awaited<ReturnType<typeof readCharges>>)), readBudgets().catch(() => ({} as Record<string, number>))]);
  const out = new Map<string, JobCost>();
  await Promise.all(jobs.map(async (job) => {
    const hold = holds[job.id];
    const charged = charges[job.id]?.totalUsd ?? 0;
    const live = hold ? await runSpentUsd(job.id, hold) : 0;
    out.set(job.id, { creditsUsd: round2(charged + live), budgetUsd: hold?.budgetUsd ?? budgets[job.id] ?? budgetUsd, live: Boolean(hold), ...(hold?.owner ? { owner: true } : {}) });
  }));
  return out;
}

let sweepTimer: NodeJS.Timeout | null = null;
let unsubscribe: (() => void) | null = null;

/** Settle every run as its build goes idle, plus a sweep every minute for anything missed. */
export function startBilling(): () => void {
  if (!unsubscribe) unsubscribe = factoryScheduler.onIdle((jobId) => { void settleRun(jobId); });
  if (!sweepTimer) {
    const sweep = async () => { for (const jobId of Object.keys(await readHolds().catch(() => ({})))) await settleRun(jobId); };
    void sweep();
    sweepTimer = setInterval(() => { void sweep(); }, 60_000);
    sweepTimer.unref?.();
  }
  return () => { unsubscribe?.(); unsubscribe = null; if (sweepTimer) clearInterval(sweepTimer); sweepTimer = null; };
}
