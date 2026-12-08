// Run keys for the token mint (SEC-01, 2026-12-06).
//
// A build's workspace scripts (push.mjs, snapshot.mjs …) get a short-lived Shopify token from
// POST /api/factory/jobs/:id/mint-token. They prove that they belong to a run of that build with a
// random key. The scheduler makes the key when a run starts and drops it when the run ends. The key
// reaches the run's processes in the FACTORY_MINT_KEY environment variable. It is never written into
// the workspace (before this, job.json held a permanent key that never ended).
//
// The check compares hashes. The key itself stays in this process's memory only, because the server
// must hand it to each process it starts for the run. A server restart ends every key; the run that
// carries on after the restart gets a new one.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** The environment variable that carries the run key to the run's processes (qa/lib.mjs reads it). */
export const MINT_KEY_ENV = 'FACTORY_MINT_KEY';
/** A key ends at the latest after this time, even when its run is still going. */
export const MINT_KEY_TTL_MS = 24 * 60 * 60 * 1000;

interface RunKey { key: string; hash: Buffer; endsAt: number }
const keys = new Map<string, RunKey>();
const hashOf = (value: string) => createHash('sha256').update(value, 'utf8').digest();

/** Makes the key for a new run of this build (it replaces the key of an earlier run). */
export function startMintRun(jobId: string, now = Date.now(), ttlMs = MINT_KEY_TTL_MS): string {
  const key = randomBytes(32).toString('base64url');
  keys.set(jobId, { key, hash: hashOf(key), endsAt: now + ttlMs });
  return key;
}

/** Drops the run's key. With `key`, only that key goes (a newer run of the build keeps its own). */
export function endMintRun(jobId: string, key?: string): void {
  const current = keys.get(jobId);
  if (current && (key === undefined || current.key === key)) keys.delete(jobId);
}

/** The key of the build's active run, or null when no run has one (or it has ended). */
export function runMintKey(jobId: string, now = Date.now()): string | null {
  const current = keys.get(jobId);
  if (!current) return null;
  if (current.endsAt <= now) { keys.delete(jobId); return null; }
  return current.key;
}

/** The environment entry for a process of this build's run (empty when no run is active). */
export function mintKeyEnv(jobId: string | null | undefined): Record<string, string> {
  const key = jobId ? runMintKey(jobId) : null;
  return key ? { [MINT_KEY_ENV]: key } : {};
}

/** 'no-run': no active run has a key (or it ended). 'bad-key': a run is active, the key is wrong. */
export type MintKeyCheck = 'ok' | 'no-run' | 'bad-key';
export function checkMintKey(jobId: string, provided: string, now = Date.now()): MintKeyCheck {
  const current = keys.get(jobId);
  if (!current || current.endsAt <= now) return 'no-run';
  if (!provided || !timingSafeEqual(hashOf(provided), current.hash)) return 'bad-key';
  return 'ok';
}

/** Test hook: forget every key. */
export function clearMintKeys(): void { keys.clear(); }
