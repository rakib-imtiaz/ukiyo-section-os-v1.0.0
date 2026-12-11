// The credit hold of each build run in hosted mode, what each build has been charged, and each
// build's own budget (since 2026-12-08: set in the "Cost and budget" pop-up when it starts), kept in
// the app database (three settings rows). The Cloud holds the money; this remembers which hold
// belongs to which build run and what the engine had spent when the run started.
//
// The runner reads hostedEngineCap() to give Manasites Engine its budget for the build: everything
// spent before this run plus what this run's hold covers (hold ÷ markup). No hold → nothing more
// may be spent.
import { db } from '../db';
import { estimateSettings } from './estimate-flow';

export interface RunHold {
  ref: string;
  accountId: string;
  jobName: string;
  /** The build's budget (credits) when the run started: its own, or the account's starting budget. */
  budgetUsd: number;
  /** Credits charged per engine dollar for this run. */
  markup: number;
  /** Credits held for this run (budget − what the build was already charged). */
  amountUsd: number;
  /** Engine dollars the build had spent before this run (its ledger total). */
  ledgerBefore: number;
  at: string;
  /** An owner build (MANASITES_ADMIN_EMAILS): no credits were held in the Cloud and none are charged. */
  owner?: boolean;
}
export interface JobCharges { totalUsd: number; runs: number }

const HOLDS_KEY = 'hosted_holds';
const CHARGES_KEY = 'hosted_charges';
const BUDGETS_KEY = 'hosted_budgets';

// One writer at a time (read-modify-write of a settings row).
let chain: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}

/**
 * One settings row as a map. SEC-13 (2026-12-06): a failed database read, or a row that is not a map,
 * THROWS. Before, it gave an empty map, and the next write then saved that empty map: every other
 * build's hold record was gone. Callers that only read (hostedEngineCap) catch the error and spend
 * nothing; writers stop and change nothing.
 */
async function readMap<T>(key: string): Promise<Record<string, T>> {
  const raw = await db.getSetting(key);
  if (raw == null) return {};
  let parsed: unknown;
  try { parsed = typeof raw === 'string' ? JSON.parse(raw) : raw; }
  catch { throw new Error(`The stored ${key} record is not valid JSON.`); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`The stored ${key} record is not a map.`);
  return parsed as Record<string, T>;
}

export const readHolds = () => readMap<RunHold>(HOLDS_KEY);
export const readCharges = () => readMap<JobCharges>(CHARGES_KEY);
/** Each build's own budget in credits (builds made before 2026-12-08 have none: they use the account's). */
export const readBudgets = () => readMap<number>(BUDGETS_KEY);

/** This build's budget, or `fallback` (the account's starting budget) when it has none of its own. */
export async function budgetFor(jobId: string, fallback: number): Promise<number> {
  const own = (await readBudgets())[jobId];
  return typeof own === 'number' && Number.isFinite(own) && own > 0 ? own : fallback;
}

export function writeBudget(jobId: string, usd: number | null): Promise<void> {
  return serialized(async () => {
    const budgets = await readBudgets();
    if (usd == null) delete budgets[jobId]; else budgets[jobId] = Math.round(usd * 100) / 100;
    await db.setSetting(BUDGETS_KEY, budgets);
  });
}

export async function holdFor(jobId: string): Promise<RunHold | null> {
  return (await readHolds())[jobId] ?? null;
}

export function writeHold(jobId: string, hold: RunHold | null): Promise<void> {
  return serialized(async () => {
    const holds = await readHolds();
    if (hold) holds[jobId] = hold; else delete holds[jobId];
    await db.setSetting(HOLDS_KEY, holds);
  });
}

/** Adds a settled charge to the build's total; `run` records that a new run was started. */
export function addCharge(jobId: string, usd: number, run?: number): Promise<JobCharges> {
  return serialized(async () => {
    const charges = await readCharges();
    const current = charges[jobId] ?? { totalUsd: 0, runs: 0 };
    const next = { totalUsd: Math.round((current.totalUsd + Math.max(0, usd)) * 100) / 100, runs: Math.max(current.runs, run ?? 0) };
    charges[jobId] = next;
    await db.setSetting(CHARGES_KEY, charges);
    return next;
  });
}

/** Forget a deleted build's records. */
export function forgetJob(jobId: string): Promise<void> {
  return serialized(async () => {
    const charges = await readCharges();
    if (charges[jobId]) { delete charges[jobId]; await db.setSetting(CHARGES_KEY, charges); }
    const budgets = await readBudgets();
    if (budgets[jobId] != null) { delete budgets[jobId]; await db.setSetting(BUDGETS_KEY, budgets); }
  });
}

/** Manasites Engine's cap for this build, in engine dollars (see the file comment). With "at most" as a
 *  promise (estimate-flow.ts, phase 4) a customer build may go on to 0.9 × its hold in engine dollars:
 *  the customer still pays at most the hold (the Cloud never charges more), and the build pauses for
 *  the owner before it costs us more than it brings in. */
export async function hostedEngineCap(jobId: string | undefined): Promise<number> {
  const hold = jobId ? await holdFor(jobId) : null;
  if (!hold || !(hold.markup > 0)) return 0;
  const promised = !hold.owner && (await estimateSettings().catch(() => null))?.promise === true;
  const allowed = promised ? Math.max(hold.amountUsd / hold.markup, 0.9 * hold.amountUsd) : hold.amountUsd / hold.markup;
  return Math.round((hold.ledgerBefore + allowed) * 1e6) / 1e6;
}
