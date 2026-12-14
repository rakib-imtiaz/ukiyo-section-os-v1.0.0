// Limits for the whole computer, over all builds (2026-12-15, build speed report G4 + G5; owner:
// "all accepted"). Desktop only: the web server has its own limits.
//
// - G4: at most PC_MAX_SESSIONS AI sessions at the same time on one computer, all builds together
//   (two builds on Turbo would otherwise start 8), and a new session starts at least START_GAP_MS
//   after the last one, so speed 4 does not start 4 sessions in the same second.
// - G5: a new session starts only when MIN_FREE_BYTES of memory are free. The memory is the limit
//   on an ordinary PC, not the CPU: each session takes 120–220 MB, and a PC that runs out of memory
//   slows every program down. The first session on the computer always starts, so a small PC still
//   builds (one page at a time).
import os from 'node:os';

export const PC_MAX_SESSIONS = 4;
export const START_GAP_MS = 20_000;
export const MIN_FREE_BYTES = 0.6 * 1024 ** 3;

export interface PcWait {
  reason: 'pc-full' | 'memory' | 'gap';
  /** How long to wait before asking again (a session that ends wakes the wait sooner). */
  waitMs: number;
  /** For the build's card when the build itself has nothing running; empty for the short gap. */
  text: string;
}

const DEFAULT_LIMITS = { startGapMs: START_GAP_MS, minFreeBytes: MIN_FREE_BYTES };
// Tests run many fake builds fast, on whatever memory the test machine has: there the gap and the
// memory guard are off, unless a test turns them on (pcLimitsForTest()).
let limits = process.env.VITEST ? { startGapMs: 0, minFreeBytes: 0 } : { ...DEFAULT_LIMITS };

const held = new Map<string, Set<string>>();
let lastStart = 0;
const waiters = new Set<() => void>();

const gb = (bytes: number) => (Math.floor((bytes / 1024 ** 3) * 10) / 10).toFixed(1);

/** AI sessions running now on this computer (all builds). */
export function pcSessions(): number {
  let count = 0;
  for (const steps of held.values()) count += steps.size;
  return count;
}

/** null: a new session may start now. Otherwise why not, and how long to wait. */
export function pcGate(now = Date.now(), freeBytes = os.freemem()): PcWait | null {
  const total = pcSessions();
  if (total === 0) return null;
  if (total >= PC_MAX_SESSIONS) {
    return { reason: 'pc-full', waitMs: 60_000, text: `Waiting: ${total} pages are being built on this computer, the most at the same time. The next one starts when one of them ends.` };
  }
  if (freeBytes < limits.minFreeBytes) {
    return { reason: 'memory', waitMs: 30_000, text: `Waiting for memory: this computer has ${gb(freeBytes)} GB free. The next page starts when ${gb(limits.minFreeBytes)} GB are free.` };
  }
  const gap = lastStart + limits.startGapMs - now;
  if (gap > 0) return { reason: 'gap', waitMs: gap, text: '' };
  return null;
}

/** A session of `jobId` started (`stepId`: its step). */
export function holdPcSlot(jobId: string, stepId: string, now = Date.now()) {
  const steps = held.get(jobId) ?? new Set<string>();
  steps.add(stepId);
  held.set(jobId, steps);
  lastStart = now;
}

/** A session ended (no `stepId`: every session of the build). Wakes the builds that wait. */
export function releasePcSlot(jobId: string, stepId?: string) {
  const steps = held.get(jobId);
  if (!steps) return;
  if (stepId) steps.delete(stepId);
  if (!stepId || !steps.size) held.delete(jobId);
  for (const wake of [...waiters]) wake();
}

/** Resolves when a session ends anywhere on the computer, or after `ms`. */
export function pcWake(ms: number): { promise: Promise<void>; cancel: () => void } {
  let done: (() => void) | null = null;
  let timer: NodeJS.Timeout | null = null;
  const promise = new Promise<void>((resolve) => {
    done = () => { cancel(); resolve(); };
    waiters.add(done);
    timer = setTimeout(done, Math.max(250, ms));
    timer.unref?.();
  });
  function cancel() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (done) waiters.delete(done);
  }
  return { promise, cancel };
}

/** Tests only: the gap and the memory guard (no argument: the real values). */
export function pcLimitsForTest(next: { startGapMs: number; minFreeBytes: number } = DEFAULT_LIMITS) {
  limits = { ...next };
}

/** Tests only. */
export function resetPcSlots() {
  held.clear();
  waiters.clear();
  lastStart = 0;
}
