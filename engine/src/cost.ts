// The cost meter: what every API response cost in USD, and the build's budget cap.
//
// Pricing reads `usage` the way the API bills it:
//   - top-level usage is the attempt that produced the returned message;
//   - `usage.iterations` adds what the top level leaves out: `compaction` entries (the server-side
//     summarizing request), `advisor_message` entries, and — when a safety classifier declined and a
//     fallback model answered — the declined attempts (`message` entries + earlier `fallback_message`s).
// Each part is priced at the rates of the model that ran it (models.ts). Cache writes are split by TTL.
// A request cut off after the API started answering (network drop, in-stream error, a stop, a tool
// input the SDK could not parse) is billed too: it is recorded as kind `cut_off` from the usage the
// stream had reported (cutOffParts). On a stop signal the CLI records in-flight requests synchronously.
//
// The budget is per BUILD, shared by every session of that build (and the sub-agents inside each):
// each settled cost is appended to the build's ledger file, and before a request is sent the engine
// reserves its worst case (input at the cache-write rate + max_tokens of output, at the highest rate
// the request could be billed at). A request that does not fit is never sent.
import { appendFileSync, mkdirSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { ratesFor, type Rates } from './models';

export interface UsagePart {
  /** `cut_off` = a request that ended before its final message (usage as reported so far). */
  kind: 'message' | 'declined' | 'compaction' | 'advisor' | 'cut_off';
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
}

type IterationLike = { type?: string; model?: string | null; input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null };
/** A response's `usage` (BetaUsage fits; so does a hand-written one in tests). */
export type UsageLike = IterationLike & { iterations?: IterationLike[] | null };

const n = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

function part(kind: UsagePart['kind'], model: string, usage: IterationLike): UsagePart {
  const write = n(usage.cache_creation_input_tokens);
  const split = usage.cache_creation;
  const write1h = split ? n(split.ephemeral_1h_input_tokens) : 0;
  // No breakdown → all writes at the 5-minute rate (the only TTL the engine asks for).
  const write5m = split ? Math.max(n(split.ephemeral_5m_input_tokens), write - write1h) : write;
  return { kind, model, input: n(usage.input_tokens), output: n(usage.output_tokens), cacheRead: n(usage.cache_read_input_tokens), cacheWrite5m: write5m, cacheWrite1h: write1h };
}

/** Every billed part of one response. `responseModel` = the response's top-level `model`. */
export function billableParts(usage: UsageLike | null | undefined, responseModel: string, requestedModel = responseModel): UsagePart[] {
  if (!usage) return [];
  const parts: UsagePart[] = [part('message', responseModel, usage)];
  const iterations = usage.iterations ?? [];
  const fallbacks = iterations.filter((entry) => entry.type === 'fallback_message');
  for (const entry of iterations) {
    if (entry.type === 'compaction') parts.push(part('compaction', responseModel, entry));
    else if (entry.type === 'advisor_message') parts.push(part('advisor', entry.model || responseModel, entry));
    else if (fallbacks.length && entry.type === 'message') parts.push(part('declined', entry.model || requestedModel, entry));
    else if (fallbacks.length && entry.type === 'fallback_message' && entry !== fallbacks[fallbacks.length - 1]) parts.push(part('declined', entry.model || responseModel, entry));
  }
  return parts.filter((entry) => entry.input || entry.output || entry.cacheRead || entry.cacheWrite5m || entry.cacheWrite1h);
}

export function priceWith(rates: Rates, tokens: Omit<UsagePart, 'kind' | 'model'>): number {
  return (tokens.input * rates.input + tokens.output * rates.output + tokens.cacheRead * rates.cacheRead
    + tokens.cacheWrite5m * rates.cacheWrite5m + tokens.cacheWrite1h * rates.cacheWrite1h) / 1e6;
}

export function pricePart(entry: UsagePart): { usd: number; known: boolean } {
  // Each part is one request, so its prompt length picks the rate card (Haiku 5.5 has two).
  const { rates, known } = ratesFor(entry.model, entry.input + entry.cacheRead + entry.cacheWrite5m + entry.cacheWrite1h);
  return { usd: priceWith(entry.kind === 'compaction' ? compactionRates(rates) : rates, entry), known };
}

/**
 * The compaction pass's cache-creation tokens are priced at the cache-READ rate, not the write rate.
 * The docs (compaction "Understanding usage") only say to sum `usage.iterations`; the Console shows
 * the rest. T4 (2026-12-01, key manasites-server): on 2026-11-29 the compaction parts reported 395,242
 * Opus cache-write tokens and on 11-28 133,508 Sonnet ones, yet the Console's cache-write totals were
 * only 19k / 16k above the message parts alone, while input and output matched to a few tokens. At the
 * full write rate the meter was $1.88 (Opus) and $0.29 (Sonnet) high; at the read rate it is within ~1%.
 * Token counts stay as reported in the ledger; only the price changes.
 */
function compactionRates(rates: Rates): Rates {
  return { ...rates, cacheWrite5m: rates.cacheRead, cacheWrite1h: rates.cacheRead };
}

/**
 * The billed parts of a request that ended before its final message: the usage the stream reported
 * (message_start, then the cumulative message_delta counts), with the main part marked `cut_off`.
 * Output counts arrive only at the end, so a mid-answer cut counts at least the streamed characters
 * (about 4 per token; thinking that was not streamed cannot be seen).
 */
export function cutOffParts(usage: UsageLike, responseModel: string, requestedModel = responseModel, streamedChars = 0): UsagePart[] {
  const streamedTokens = Math.ceil(Math.max(0, streamedChars) / 4);
  // billableParts puts the main attempt first (kind `message`); iterations keep their own kinds.
  return billableParts(usage, responseModel, requestedModel).map((entry, index) => (index === 0 && entry.kind === 'message'
    ? { ...entry, kind: 'cut_off' as const, output: Math.max(entry.output, streamedTokens) }
    : entry));
}

export function priceParts(parts: UsagePart[]): number {
  return parts.reduce((total, entry) => total + pricePart(entry).usd, 0);
}

// ---- the build ledger -----------------------------------------------------------------------------
// One JSON line per priced response: {"v":1,"at":…,"session":"…","model":"…","usd":…,…}. Shared by the
// sessions of one build, including ones running at the same time (each append is one small write).

export interface LedgerLine { v: 1; at: number; session: string; model: string; kind: UsagePart['kind']; usd: number; input: number; output: number; cacheRead: number; cacheWrite: number }

/**
 * Total USD recorded in a ledger file (0 when it does not exist yet). Only positive amounts count
 * (SEC-04, 2026-12-06): a priced response never costs less than nothing, so a negative line can only
 * be an attempt to lower the bill or raise the budget.
 */
export async function ledgerTotal(file: string | null | undefined): Promise<number> {
  if (!file) return 0;
  let text: string;
  try { text = await readFile(file, 'utf8'); } catch { return 0; }
  let total = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { const entry = JSON.parse(line) as Partial<LedgerLine>; if (typeof entry.usd === 'number' && Number.isFinite(entry.usd) && entry.usd > 0) total += entry.usd; } catch { /* torn line */ }
  }
  return total;
}

export class BudgetExceeded extends Error {
  constructor(readonly spentUsd: number, readonly capUsd: number, readonly neededUsd: number) {
    super(`Build budget reached: $${spentUsd.toFixed(2)} spent of the $${capUsd.toFixed(2)} cap (the next request could cost up to $${neededUsd.toFixed(2)}).`);
    this.name = 'BudgetExceeded';
  }
}

export interface ModelTotals { input: number; output: number; cacheRead: number; cacheWrite: number; usd: number }
export interface Reservation { id: number; usd: number }

export interface MeterOptions {
  /** Whole-build cap in USD; null = no cap (only for standalone/dev runs). */
  capUsd: number | null;
  /** The build's shared ledger; null = this session only. */
  ledgerPath?: string | null;
  sessionId: string;
  /**
   * The server-wide AI usage log (every priced response of every session, build or not), read by the
   * owner's usage dashboard and the spend limits. Lines carry `tags` (build id/name, kind of session).
   */
  usageLogPath?: string | null;
  tags?: Record<string, string>;
  /** What the build had spent before this session (SEC-04: the runner's ledger, given as --spent-usd).
   *  Used when there is no ledger file: build spend = this + the session's own spend. */
  spentBeforeUsd?: number | null;
  /** Called at once (synchronously) for every priced response, with its billed parts: the CLI prints
   *  them as a `manasites_cost` line for the runner's ledger. */
  onCost?: (parts: UsagePart[], usd: number) => void;
}

export class CostMeter {
  readonly capUsd: number | null;
  readonly ledgerPath: string | null;
  readonly sessionId: string;
  readonly usageLogPath: string | null;
  readonly tags: Record<string, string>;
  readonly spentBeforeUsd: number;
  private readonly onCost: ((parts: UsagePart[], usd: number) => void) | null;
  /** What THIS session (all its agents) has spent. */
  sessionUsd = 0;
  readonly byModel = new Map<string, ModelTotals>();
  /** Model ids this table had no price for (billed at the highest rates; reported in the result). */
  readonly unpriced = new Set<string>();
  private readonly reserved = new Map<number, number>();
  private nextId = 1;
  private ledgerChain: Promise<void> = Promise.resolve();
  private usageChain: Promise<void> = Promise.resolve();
  /** Spend whose ledger append failed (still counted). */
  private unrecordedUsd = 0;
  /** reserveFor calls waiting for an in-flight request to settle. */
  private readonly waiters: Array<() => void> = [];

  constructor(options: MeterOptions) {
    this.capUsd = options.capUsd != null && Number.isFinite(options.capUsd) ? Math.max(0, options.capUsd) : null;
    this.ledgerPath = options.ledgerPath ?? null;
    this.sessionId = options.sessionId;
    this.usageLogPath = options.usageLogPath ?? null;
    this.tags = options.tags ?? {};
    this.spentBeforeUsd = typeof options.spentBeforeUsd === 'number' && Number.isFinite(options.spentBeforeUsd) && options.spentBeforeUsd > 0 ? options.spentBeforeUsd : 0;
    this.onCost = options.onCost ?? null;
  }

  /** The highest build total this session has read (SEC-04: an emptied or cut ledger cannot lower it). */
  private highestBuildUsd = 0;

  /** Spent by the whole build so far (all sessions in the ledger; without one, what the build had
   *  spent before this session plus this session's own spend). Never less than an earlier answer of
   *  this session, nor less than this session's own spend. */
  async buildSpentUsd(): Promise<number> {
    if (!this.ledgerPath) return this.spentBeforeUsd + this.sessionUsd;
    await this.ledgerChain;   // our own pending appends first
    const total = Math.max((await ledgerTotal(this.ledgerPath)) + this.unrecordedUsd, this.sessionUsd, this.highestBuildUsd);
    this.highestBuildUsd = total;
    return total;
  }

  private reservedUsd() { let total = 0; for (const usd of this.reserved.values()) total += usd; return total; }

  /** USD still available to new requests (Infinity without a cap). */
  async roomUsd(): Promise<number> {
    if (this.capUsd == null) return Number.POSITIVE_INFINITY;
    return this.capUsd - (await this.buildSpentUsd()) - this.reservedUsd();
  }

  /** Holds `usd` for an in-flight request, or throws BudgetExceeded when it does not fit. */
  async reserve(usd: number): Promise<Reservation> {
    const amount = Math.max(0, usd);
    if (this.capUsd != null) {
      const spent = await this.buildSpentUsd();
      // No await between this check and the set below: concurrent reservations in this process see each other.
      if (spent + this.reservedUsd() + amount > this.capUsd) throw new BudgetExceeded(spent, this.capUsd, amount);
    }
    const reservation = { id: this.nextId++, usd: amount };
    this.reserved.set(reservation.id, amount);
    return reservation;
  }

  /**
   * Reserves for a request sized to the room left: `size(roomUsd)` returns the request's worst-case
   * `usd` (and whatever else the caller needs), or null when even a minimal request does not fit.
   * Requests still in flight hold worst-case reservations they mostly give back, so a shortfall
   * caused by them is waited out; only a shortfall in real spend throws BudgetExceeded.
   */
  async reserveFor<T extends { usd: number }>(size: (roomUsd: number) => T | null, minimalUsd: number): Promise<{ reservation: Reservation; plan: T }> {
    while (true) {
      const spent = this.capUsd == null ? 0 : await this.buildSpentUsd();
      // From here to the set below there is no await: concurrent reservations in this process see each other.
      const room = this.capUsd == null ? Number.POSITIVE_INFINITY : this.capUsd - spent - this.reservedUsd();
      const plan = size(room);
      // 1e-9 of slack: a request sized to fill the room exactly can come out a hair over it by float
      // error, which stopped runs with "cost limit" while under the cap (2026-12-16).
      if (plan && plan.usd <= room + 1e-9) {
        const reservation = { id: this.nextId++, usd: Math.max(0, plan.usd) };
        this.reserved.set(reservation.id, reservation.usd);
        return { reservation, plan };
      }
      if (this.reserved.size) { await new Promise<void>((resolve) => this.waiters.push(resolve)); continue; }
      throw new BudgetExceeded(spent, this.capUsd ?? 0, plan?.usd ?? minimalUsd);
    }
  }

  release(reservation: Reservation | null | undefined) {
    if (!reservation || !this.reserved.delete(reservation.id)) return;
    for (const wake of this.waiters.splice(0)) wake();
  }

  /** Prices parts into this session's totals; returns the USD and the ledger lines to write. */
  private record(parts: UsagePart[]): { usd: number; lines: LedgerLine[] } {
    let usd = 0;
    const lines: LedgerLine[] = [];
    for (const entry of parts) {
      const priced = pricePart(entry);
      if (!priced.known) this.unpriced.add(entry.model);
      usd += priced.usd;
      const totals = this.byModel.get(entry.model) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0 };
      totals.input += entry.input; totals.output += entry.output; totals.cacheRead += entry.cacheRead;
      totals.cacheWrite += entry.cacheWrite5m + entry.cacheWrite1h; totals.usd += priced.usd;
      this.byModel.set(entry.model, totals);
      lines.push({ v: 1, at: Date.now(), session: this.sessionId, model: entry.model, kind: entry.kind, usd: priced.usd, input: entry.input, output: entry.output, cacheRead: entry.cacheRead, cacheWrite: entry.cacheWrite5m + entry.cacheWrite1h });
    }
    this.sessionUsd += usd;
    if (this.onCost && parts.length) { try { this.onCost(parts, usd); } catch { /* reporting must never stop the build */ } }
    return { usd, lines };
  }

  // ---- requests in flight (cut-off pricing) -----------------------------------------------------
  private readonly inFlight = new Map<number, { reservation: Reservation | null; parts: () => UsagePart[] }>();
  private nextFlight = 1;

  /** Registers a request while it streams; `parts` returns its billed parts as reported so far. */
  begin(reservation: Reservation | null, parts: () => UsagePart[]): number {
    const flight = this.nextFlight++;
    this.inFlight.set(flight, { reservation, parts });
    return flight;
  }

  /** The request returned its final message. False when a stop signal already recorded it (flushInFlightSync). */
  end(flight: number): boolean {
    return this.inFlight.delete(flight);
  }

  /**
   * The request failed or was stopped after it was sent: records what the API had reported (kind
   * `cut_off`), or only frees the reservation when nothing was reported. A no-op after flushInFlightSync.
   */
  async settleCutOff(flight: number): Promise<number> {
    const entry = this.inFlight.get(flight);
    if (!entry) return 0;
    this.inFlight.delete(flight);
    const parts = reportedParts(entry.parts);
    if (!parts.length) { this.release(entry.reservation); return 0; }
    return this.settle(entry.reservation, parts);
  }

  /**
   * On a stop signal (the process may exit or be killed next): records every in-flight request's
   * reported usage with synchronous appends. Returns the USD recorded.
   */
  flushInFlightSync(): number {
    let total = 0;
    for (const [flight, entry] of [...this.inFlight]) {
      this.inFlight.delete(flight);
      const parts = reportedParts(entry.parts);
      if (parts.length) {
        const { usd, lines } = this.record(parts);
        total += usd;
        this.appendSync(lines, usd);
      }
      this.release(entry.reservation);
    }
    return total;
  }

  private appendSync(lines: LedgerLine[], usd: number) {
    if (this.ledgerPath) {
      try {
        mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
        appendFileSync(this.ledgerPath, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
      } catch { this.unrecordedUsd += usd; }
    }
    if (this.usageLogPath) {
      try {
        mkdirSync(path.dirname(this.usageLogPath), { recursive: true });
        appendFileSync(this.usageLogPath, lines.map((line) => JSON.stringify({ ...line, ...this.tags })).join('\n') + '\n');
      } catch { /* best effort, like settle */ }
    }
  }

  /** Records a response's cost (and frees its reservation). Returns the USD it cost. */
  async settle(reservation: Reservation | null, parts: UsagePart[]): Promise<number> {
    const { usd, lines } = this.record(parts);
    if (this.ledgerPath && lines.length) {
      const file = this.ledgerPath;
      const text = lines.map((line) => JSON.stringify(line)).join('\n') + '\n';
      this.ledgerChain = this.ledgerChain.then(async () => {
        await mkdir(path.dirname(file), { recursive: true });
        await appendFile(file, text);
      }).catch(() => {
        // A ledger write must never crash the build — but the spend still counts against the cap.
        this.unrecordedUsd += usd;
      });
      await this.ledgerChain;
    }
    if (this.usageLogPath && lines.length) {
      // Best effort: the usage log is for reporting; the build ledger above is what enforces the cap.
      const file = this.usageLogPath;
      const text = lines.map((line) => JSON.stringify({ ...line, ...this.tags })).join('\n') + '\n';
      this.usageChain = this.usageChain.then(async () => {
        await mkdir(path.dirname(file), { recursive: true });
        await appendFile(file, text);
      }).catch(() => {});
      await this.usageChain;
    }
    this.release(reservation);
    return usd;
  }

  /** Token totals in the shape Claude Code's result message uses (modelUsage). */
  modelUsage(): Record<string, { inputTokens: number; outputTokens: number; cacheReadInputTokens: number; cacheCreationInputTokens: number; costUSD: number }> {
    const out: Record<string, { inputTokens: number; outputTokens: number; cacheReadInputTokens: number; cacheCreationInputTokens: number; costUSD: number }> = {};
    for (const [model, totals] of this.byModel) out[model] = { inputTokens: totals.input, outputTokens: totals.output, cacheReadInputTokens: totals.cacheRead, cacheCreationInputTokens: totals.cacheWrite, costUSD: totals.usd };
    return out;
  }
}

/** A request's reported parts; a reporter that throws (bad usage shape) counts as nothing reported. */
function reportedParts(parts: () => UsagePart[]): UsagePart[] {
  try { return parts(); } catch { return []; }
}
