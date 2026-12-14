// A build's speed: how many pages it builds at the same time (owner 2026-12-15: "this build speed
// setting should be on the build card … where the user can see it during the build and change it").
//
// - Saved in the build's own folder (factory/speed.json), so no database change. A build without the
//   file uses the "Pages at the same time" default from Settings.
// - The step loop (convergence.ts) reads it before it fills free slots, so a change applies at the
//   next free slot: running agents are never stopped. A faster speed wakes the loop at once.
// - "AI busy" (the AI engine answered 429 / 529 and Claude Code retried): the build runs one page
//   fewer for 10 minutes, then goes back to its speed by itself.
// - Memory: each extra agent needs about 0.4–0.6 GB (an AI session plus its check browser). The
//   card shows which speeds this computer has the memory for (research report 2026-12-15).
import os from 'node:os';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

export const SPEED_MIN = 1;
export const SPEED_MAX = 4;
export const BUSY_SLOWDOWN_MS = 10 * 60_000;

export const clampSpeed = (value: unknown, fallback = 2) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number > 0 ? Math.min(SPEED_MAX, Math.max(SPEED_MIN, number)) : fallback;
};

const speedFile = (workspace: string) => path.join(workspace, 'factory', 'speed.json');

/** The build's own speed, or null when it uses the Settings default. */
export async function readBuildSpeed(workspace: string): Promise<number | null> {
  try {
    const saved = JSON.parse(await readFile(speedFile(workspace), 'utf8')) as { pages?: unknown };
    return saved.pages == null ? null : clampSpeed(saved.pages);
  } catch { return null; }
}

export async function writeBuildSpeed(workspace: string, jobId: string, pages: number): Promise<number> {
  const value = clampSpeed(pages);
  await mkdir(path.dirname(speedFile(workspace)), { recursive: true });
  await writeFile(speedFile(workspace), JSON.stringify({ pages: value, at: new Date().toISOString() }));
  wake(jobId);
  return value;
}

/**
 * How many pages at once this computer has the memory for. Total memory, not free memory: free
 * memory changes every minute with the person's own apps. 16 GB computers report about 15.7 GB.
 */
export function memoryAdvice(totalBytes = os.totalmem()) {
  const totalGb = totalBytes / 2 ** 30;
  const recommended = totalGb >= 15 ? 4 : totalGb >= 11 ? 3 : 2;
  return { totalGb: Math.round(totalGb * 10) / 10, recommended, needsGb: { 3: 12, 4: 16 } as Record<number, number> };
}

// --- "AI busy": one page fewer for a while ------------------------------------------------------
const slowed = new Map<string, number>();

/** The AI engine said it is busy during this build: one page fewer for BUSY_SLOWDOWN_MS. */
export function noteBusy(jobId: string, now = Date.now()) {
  const already = (slowed.get(jobId) ?? 0) > now;
  slowed.set(jobId, now + BUSY_SLOWDOWN_MS);
  return !already;
}

/** When the busy slow-down ends (epoch ms), or null when the build runs at its own speed. */
export function slowedUntil(jobId: string, now = Date.now()): number | null {
  const until = slowed.get(jobId);
  if (!until) return null;
  if (until <= now) { slowed.delete(jobId); return null; }
  return until;
}

/** The number of pages the loop may run now: the chosen speed, one less while the AI engine is busy. */
export function effectiveSpeed(chosen: number, jobId: string, now = Date.now()) {
  return slowedUntil(jobId, now) ? Math.max(SPEED_MIN, chosen - 1) : chosen;
}

// --- Wake the step loop when the speed goes up --------------------------------------------------
const waiters = new Map<string, Set<() => void>>();

function wake(jobId: string) {
  const set = waiters.get(jobId);
  if (!set) return;
  waiters.delete(jobId);
  for (const resolve of set) resolve();
}

/** Resolves when the build's speed changes, or when its busy slow-down ends. cancel() drops it. */
export function speedWake(jobId: string, now = Date.now()): { promise: Promise<void>; cancel: () => void } {
  let resolveIt: () => void = () => {};
  const promise = new Promise<void>((resolve) => { resolveIt = resolve; });
  const set = waiters.get(jobId) ?? new Set<() => void>();
  set.add(resolveIt);
  waiters.set(jobId, set);
  const until = slowedUntil(jobId, now);
  const timer = until ? setTimeout(resolveIt, Math.max(1_000, until - now + 500)) : null;
  timer?.unref?.();
  return { promise, cancel: () => { if (timer) clearTimeout(timer); waiters.get(jobId)?.delete(resolveIt); } };
}

/** Tests only. */
export function resetBuildSpeedState() { slowed.clear(); waiters.clear(); }
