// SEC-04 (full, 2026-12-06): the runner writes each build's AI bill, not the engine.
//
// Before, the engine process appended one line per priced AI response to the build's ledger file, and
// the build's own commands ran in that same process tree with write access to it. Now the engine only
// reports token counts on its event stream (`manasites_cost` lines, engine/src/events.ts). The runner
// reads them, prices them again with the same price table, and appends the ledger lines here. A
// negative or broken report is ignored, so a report can only raise the bill.
//
// Where the ledgers live: hosted mode keeps them in the server's data folder (dataRoot/ledgers), next
// to the database files and away from the builds folder. The build sandbox (SEC-02, part 2) must not
// mount this folder. The desktop app keeps the old place (<builds>/.factory/engine-ledger): there the
// person who runs the build is also the person who pays. MANASITES_LEDGER_DIR moves it in both modes.
//
// A hosted build that already has a ledger in the old place: its total is carried over as the first
// line of the new ledger, the first time the runner writes one. Until then, the old file is read.
import { existsSync } from 'node:fs';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { dataRoot } from '../runtime-paths';
import { envAny } from '../../engine/src/env-names';
import { ledgerTotal, pricePart, type LedgerLine, type UsagePart } from '../../engine/src/cost';

const safeId = (jobId: string) => jobId.replace(/[^\w-]/g, '_');

/** The folder that holds the build ledgers. */
export function ledgerDir(): string {
  const fromEnv = envAny('MANASITES_LEDGER_DIR')?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return config.hosted ? path.join(dataRoot, 'ledgers') : legacyLedgerDir();
}

/** The old place, inside the builds folder (still the desktop app's place). */
export function legacyLedgerDir(): string {
  return path.join(config.factory.workspaceRoot, '.factory', 'engine-ledger');
}

/** One build's ledger file. */
export function buildLedgerPath(jobId: string): string {
  return path.join(ledgerDir(), `${safeId(jobId)}.jsonl`);
}

function legacyLedgerPath(jobId: string): string {
  return path.join(legacyLedgerDir(), `${safeId(jobId)}.jsonl`);
}

/** The file to read for this build: its ledger, or the old one while no new ledger exists. */
export function readableLedgerPath(jobId: string): string {
  const current = buildLedgerPath(jobId);
  if (existsSync(current)) return current;
  const legacy = legacyLedgerPath(jobId);
  return legacy !== current && existsSync(legacy) ? legacy : current;
}

const KINDS = new Set<UsagePart['kind']>(['message', 'declined', 'compaction', 'advisor', 'cut_off']);
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/**
 * The billed parts of one `manasites_cost` line, checked: known kinds only, token counts as whole
 * numbers of 0 or more, a short model id. Anything else is dropped.
 */
export function costParts(message: Record<string, unknown>): UsagePart[] {
  const raw = Array.isArray(message.parts) ? message.parts.slice(0, 20) : [];
  const parts: UsagePart[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const value = entry as Record<string, unknown>;
    const kind = KINDS.has(value.kind as UsagePart['kind']) ? value.kind as UsagePart['kind'] : 'message';
    const model = typeof value.model === 'string' && value.model.trim() ? value.model.trim().slice(0, 120) : 'unknown';
    const part: UsagePart = { kind, model, input: count(value.input), output: count(value.output), cacheRead: count(value.cacheRead), cacheWrite5m: count(value.cacheWrite5m), cacheWrite1h: count(value.cacheWrite1h) };
    if (part.input || part.output || part.cacheRead || part.cacheWrite5m || part.cacheWrite1h) parts.push(part);
  }
  return parts;
}

/** Prices checked parts into ledger lines (the runner's own price table, not the engine's number). */
export function ledgerLines(parts: UsagePart[], session: string, at = Date.now()): { usd: number; lines: LedgerLine[] } {
  let usd = 0;
  const lines: LedgerLine[] = [];
  for (const entry of parts) {
    const price = pricePart(entry).usd;
    const amount = Number.isFinite(price) && price > 0 ? price : 0;
    usd += amount;
    lines.push({ v: 1, at, session: session.slice(0, 80), model: entry.model, kind: entry.kind, usd: amount, input: entry.input, output: entry.output, cacheRead: entry.cacheRead, cacheWrite: entry.cacheWrite5m + entry.cacheWrite1h });
  }
  return { usd, lines };
}

// Appends are one at a time per build, so the carry line is written once and lines never interleave.
const chains = new Map<string, Promise<void>>();

/** Appends ledger lines for a build (and, first, the old ledger's total when this is a new file). */
export function appendLedgerLines(jobId: string, lines: LedgerLine[]): Promise<void> {
  if (!lines.length) return chains.get(jobId) ?? Promise.resolve();
  const work = async () => {
    const file = buildLedgerPath(jobId);
    await mkdir(path.dirname(file), { recursive: true });
    let text = lines.map((line) => JSON.stringify(line)).join('\n') + '\n';
    const legacy = legacyLedgerPath(jobId);
    if (!existsSync(file) && legacy !== file && existsSync(legacy)) {
      const carried = await ledgerTotal(legacy);
      if (carried > 0) text = JSON.stringify({ v: 1, at: Date.now(), session: 'carried', model: 'carried', kind: 'message', usd: carried, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, carried: true }) + '\n' + text;
    }
    await appendFile(file, text);
  };
  const next = (chains.get(jobId) ?? Promise.resolve()).then(work, work);
  const settled = next.catch(() => {});
  chains.set(jobId, settled);
  void settled.then(() => { if (chains.get(jobId) === settled) chains.delete(jobId); });
  return next;
}

/** Appends lines to the server-wide AI usage log (best effort: reporting only). */
let usageChain: Promise<void> = Promise.resolve();
export function appendUsageLines(file: string, lines: LedgerLine[], tags: Record<string, string>): Promise<void> {
  if (!lines.length) return usageChain;
  const text = lines.map((line) => JSON.stringify({ ...line, ...tags })).join('\n') + '\n';
  const work = async () => { await mkdir(path.dirname(file), { recursive: true }); await appendFile(file, text); };
  usageChain = usageChain.then(work, work).catch(() => {});
  return usageChain;
}

// ---- the build cap while sessions run -----------------------------------------------------------
// The engine now knows only what the build had spent when its session started, plus its own spend.
// Two sessions of one build side by side do not see each other's spend any more. So the runner keeps
// the build's running total here and stops every session of the build once the total reaches the cap.

interface Watcher { capUsd: number; stop: (totalUsd: number) => void }
const running = new Map<string, { totalUsd: number; watchers: Set<Watcher> }>();

/** Starts watching a session of `jobId`. `spentUsd`: the build's total at the start. Returns `add`
 *  (record new spend) and `release` (the session ended). */
export function watchBuildSpend(jobId: string, spentUsd: number, capUsd: number, stop: (totalUsd: number) => void) {
  const entry = running.get(jobId) ?? { totalUsd: 0, watchers: new Set<Watcher>() };
  entry.totalUsd = Math.max(entry.totalUsd, spentUsd);
  const watcher: Watcher = { capUsd, stop };
  entry.watchers.add(watcher);
  running.set(jobId, entry);
  return {
    add(usd: number) {
      if (!(usd > 0)) return;
      entry.totalUsd += usd;
      for (const each of [...entry.watchers]) if (entry.totalUsd >= each.capUsd) { entry.watchers.delete(each); each.stop(entry.totalUsd); }
    },
    total: () => entry.totalUsd,
    release() {
      entry.watchers.delete(watcher);
      if (!entry.watchers.size && running.get(jobId) === entry) running.delete(jobId);
    },
  };
}
