// The credit hold of each build run in hosted mode, and what each build has been charged, kept in
// the app database (two settings rows). The Cloud holds the money; this remembers which hold
// belongs to which build run and what the engine had spent when the run started.
//
// The runner reads hostedEngineCap() to give Manasites Engine its budget for the build: everything
// spent before this run plus what this run's hold covers (hold ÷ markup). No hold → nothing more
// may be spent.
import { db } from '../db';

export interface RunHold {
  ref: string;
  accountId: string;
  jobName: string;
  /** The account's "Budget per build" (credits) when the run started. */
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

// One writer at a time (read-modify-write of a settings row).
let chain: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}

async function readMap<T>(key: string): Promise<Record<string, T>> {
  const raw = await db.getSetting(key).catch(() => null);
  if (!raw) return {};
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, T> : {};
  } catch { return {}; }
}

export const readHolds = () => readMap<RunHold>(HOLDS_KEY);
export const readCharges = () => readMap<JobCharges>(CHARGES_KEY);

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
  });
}

/** Manasites Engine's cap for this build, in engine dollars (see the file comment). */
export async function hostedEngineCap(jobId: string | undefined): Promise<number> {
  const hold = jobId ? await holdFor(jobId) : null;
  if (!hold || !(hold.markup > 0)) return 0;
  return Math.round((hold.ledgerBefore + hold.amountUsd / hold.markup) * 1e6) / 1e6;
}
