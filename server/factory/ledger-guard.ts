// SEC-04 (first step, 2026-12-06): the highest spend the server has seen for each build.
//
// A build's AI spend lives in its ledger file (runner.ts engineLedgerPath). The engine writes that file,
// and a build's commands could change it: cut it, or empty it. Then the build would pay less and get
// more budget. So the server keeps the highest total it has read for each build in the database, and
// uses the higher of the two numbers. The ledger can still go up; it can no longer go down.
//
// The full fix (the runner writes the ledger in a folder that builds cannot reach) is a later step.
import { db } from '../db';
import { ledgerTotal } from '../../engine/src/cost';

const KEY = 'factory_ledger_highs';

// Read-modify-write of one settings row: one at a time in this process.
let chain: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = chain.then(work, work);
  chain = next.catch(() => {});
  return next;
}

/** All highs. Throws when the database read fails or the row is not a map: a write after a failed
 *  read would lose the other builds' highs. */
async function readHighs(): Promise<Record<string, number>> {
  const raw = await db.getSetting(KEY);
  if (raw == null) return {};
  const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('The stored ledger highs are not a map.');
  return parsed as Record<string, number>;
}

const usd = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/** The highest total recorded for this build (0 when none). */
export async function ledgerHigh(jobId: string): Promise<number> {
  return usd((await readHighs())[jobId]);
}

/** Records `total` when it is higher than the stored high. Returns the high after the write. */
export function recordLedgerHigh(jobId: string, total: number): Promise<number> {
  return serial(async () => {
    const highs = await readHighs();
    const current = usd(highs[jobId]);
    const next = usd(total);
    if (next <= current) return current;
    highs[jobId] = Math.round(next * 1_000_000) / 1_000_000;
    await db.setSetting(KEY, highs);
    return highs[jobId];
  });
}

/**
 * What the build has spent: the ledger file's total or the stored high, whichever is higher. It also
 * stores the file's total when that is a new high. `file` is the build's ledger (engineLedgerPath).
 */
export async function guardedLedgerTotal(jobId: string, file: string): Promise<{ total: number; fileTotal: number }> {
  const fileTotal = await ledgerTotal(file);
  const high = await recordLedgerHigh(jobId, fileTotal);
  return { total: Math.max(fileTotal, high), fileTotal };
}

/** Removes a deleted build's high. */
export function forgetLedgerHigh(jobId: string): Promise<void> {
  return serial(async () => {
    const highs = await readHighs();
    if (!(jobId in highs)) return;
    delete highs[jobId];
    await db.setSetting(KEY, highs);
  });
}
