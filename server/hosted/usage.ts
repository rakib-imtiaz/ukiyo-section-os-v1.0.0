// The owner's view of AI spending in hosted mode, and the server-wide spend limits.
//
// Source of truth for what the AI cost: the usage log (runner.ts aiUsageLogPath), one JSON line per
// priced AI response of every Manasites Engine session, written by the engine's cost meter and tagged
// with the build it belonged to (job, jobName, purpose = build / fix / store setup / …). A session
// that belongs to no build is tagged purpose "internal". What customers were charged comes from the
// Cloud (one row per build run, with its AI cost, charge and margin).
//
//   Spend limits (owner's Usage page, else MANASITES_AI_DAILY_CAP_USD / MANASITES_AI_MONTHLY_CAP_USD):
//   once today's (or this month's) AI cost reaches a limit, no new build run starts until the next
//   UTC day (month). Runs already going finish within their own per-build cap.
import { readFile } from 'node:fs/promises';
import { db } from '../db';
import { aiUsageLogPath } from '../factory/runner';
import { hostedConfig } from './config';
import { hostedCloud, type CloudUsageReport } from './cloud';
import { ownerBuilds } from './owners';
import { envAny } from '../../engine/src/env-names';

export interface UsageLine {
  at: number; session: string; model: string; kind: string; usd: number;
  input: number; output: number; cacheRead: number; cacheWrite: number;
  job?: string; jobName?: string; purpose?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const round4 = (usd: number) => Math.round(usd * 10_000) / 10_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
const dayStart = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

/** Every line of the usage log (torn or foreign lines are skipped). Cached for a few seconds. */
let cache: { at: number; lines: UsageLine[] } | null = null;
export async function readUsageLog(force = false): Promise<UsageLine[]> {
  if (!force && cache && Date.now() - cache.at < 5_000) return cache.lines;
  let text = '';
  try { text = await readFile(aiUsageLogPath(), 'utf8'); } catch { /* no AI used yet */ }
  const lines: UsageLine[] = [];
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    try {
      const line = JSON.parse(raw) as Partial<UsageLine>;
      if (typeof line.at === 'number' && typeof line.usd === 'number' && Number.isFinite(line.usd)) {
        lines.push({ at: line.at, session: String(line.session ?? ''), model: String(line.model ?? 'unknown'), kind: String(line.kind ?? 'message'), usd: line.usd,
          input: Number(line.input ?? 0), output: Number(line.output ?? 0), cacheRead: Number(line.cacheRead ?? 0), cacheWrite: Number(line.cacheWrite ?? 0),
          job: line.job ? String(line.job) : undefined, jobName: line.jobName ? String(line.jobName) : undefined, purpose: line.purpose ? String(line.purpose) : undefined });
      }
    } catch { /* torn line */ }
  }
  cache = { at: Date.now(), lines };
  return lines;
}

// ---- spend limits ---------------------------------------------------------------------------------

export interface SpendLimits { dailyUsd: number | null; monthlyUsd: number | null }
const LIMITS_KEY = 'hosted_spend_limits';
const envLimit = (name: string) => { const value = Number(envAny(name)); return Number.isFinite(value) && value > 0 ? value : null; };
const cleanLimit = (value: unknown): number | null => {
  if (value === null || value === '' || value === undefined) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? Math.min(100_000, Math.round(amount * 100) / 100) : null;
};

export async function spendLimits(): Promise<SpendLimits> {
  const stored = await db.getSetting(LIMITS_KEY).catch(() => null) as Partial<SpendLimits> | null;
  return {
    dailyUsd: stored && 'dailyUsd' in stored ? cleanLimit(stored.dailyUsd) : envLimit('MANASITES_AI_DAILY_CAP_USD'),
    monthlyUsd: stored && 'monthlyUsd' in stored ? cleanLimit(stored.monthlyUsd) : envLimit('MANASITES_AI_MONTHLY_CAP_USD'),
  };
}

/** The limits in force, where they come from (the owner's setting or the env), and the env values. */
export async function spendLimitsView(): Promise<SpendLimits & { source: 'env' | 'admin'; env: SpendLimits }> {
  const stored = await db.getSetting(LIMITS_KEY).catch(() => null);
  return { ...(await spendLimits()), source: stored ? 'admin' : 'env', env: { dailyUsd: envLimit('MANASITES_AI_DAILY_CAP_USD'), monthlyUsd: envLimit('MANASITES_AI_MONTHLY_CAP_USD') } };
}

export async function saveSpendLimits(input: { dailyUsd?: unknown; monthlyUsd?: unknown }): Promise<SpendLimits> {
  const limits = { dailyUsd: cleanLimit(input.dailyUsd), monthlyUsd: cleanLimit(input.monthlyUsd) };
  await db.setSetting(LIMITS_KEY, limits);
  return limits;
}

/** AI dollars spent today and this month (UTC), across everything. */
export async function spentNow(now = Date.now()): Promise<{ todayUsd: number; monthUsd: number }> {
  const lines = await readUsageLog();
  const today = dayStart(now); const month = monthStart(now);
  let todayUsd = 0; let monthUsd = 0;
  for (const line of lines) {
    if (line.at >= month) monthUsd += line.usd;
    if (line.at >= today) todayUsd += line.usd;
  }
  return { todayUsd: round4(todayUsd), monthUsd: round4(monthUsd) };
}

export class SpendLimitReached extends Error {
  readonly status = 429;
  readonly code = 'SPEND_LIMIT';
  constructor(readonly period: 'day' | 'month') {
    super(period === 'day'
      ? 'New builds are paused for today: the service has reached its daily AI limit. Please try again tomorrow.'
      : 'New builds are paused for the rest of this month: the service has reached its monthly AI limit.');
  }
}

/** Throws SpendLimitReached when today's or this month's AI cost has reached its limit. */
export async function assertSpendAllowed(): Promise<void> {
  const [limits, spent] = await Promise.all([spendLimits(), spentNow()]);
  if (limits.dailyUsd != null && spent.todayUsd >= limits.dailyUsd) throw new SpendLimitReached('day');
  if (limits.monthlyUsd != null && spent.monthUsd >= limits.monthlyUsd) throw new SpendLimitReached('month');
}

// ---- the owner's dashboard -----------------------------------------------------------------------

export const isAdminEmail = (email: string | null | undefined) =>
  Boolean(email) && hostedConfig.adminEmails.includes(String(email).trim().toLowerCase());

interface Money { aiUsd: number; calls: number }
const money = (): Money => ({ aiUsd: 0, calls: 0 });
const addMoney = (m: Money, usd: number) => { m.aiUsd += usd; m.calls += 1; };
const tidy = (m: Money): Money => ({ aiUsd: round4(m.aiUsd), calls: m.calls });

export interface UsageDashboard {
  generatedAt: string; from: string; to: string;
  limits: SpendLimits & { todayUsd: number; monthUsd: number };
  totals: { today: Money; month: Money; window: Money; allTime: Money; builds: Money; internal: Money };
  charged: CloudUsageReport['totals'] | null; creditsIn: Record<string, number>; markup: number | null; cloudError: string | null;
  byDay: Array<{ day: string; buildsUsd: number; internalUsd: number; calls: number }>;
  builds: Array<{ jobId: string; name: string; account: string | null; status: string | null; first: string; last: string; aiUsd: number; calls: number; runs: number; chargedUsd: number | null; marginUsd: number | null; byModel: Record<string, number>; byPurpose: Record<string, number>; ownerBuild: boolean }>;
  internal: Array<{ at: string; purpose: string; model: string; usd: number; tokens: number; session: string }>;
  byModel: Array<{ model: string; aiUsd: number; calls: number; input: number; output: number; cacheRead: number; cacheWrite: number }>;
  byAccount: CloudUsageReport['byAccount'];
}

/** Everything the Usage page shows, for [fromMs, toMs). */
export async function usageDashboard(fromMs: number, toMs: number, now = Date.now()): Promise<UsageDashboard> {
  const lines = await readUsageLog(true);
  const inWindow = lines.filter((line) => line.at >= fromMs && line.at < toMs);
  const today = dayStart(now); const month = monthStart(now);
  const totals = { today: money(), month: money(), window: money(), allTime: money(), builds: money(), internal: money() };
  for (const line of lines) {
    addMoney(totals.allTime, line.usd);
    if (line.at >= month) addMoney(totals.month, line.usd);
    if (line.at >= today) addMoney(totals.today, line.usd);
  }

  const days = new Map<string, { buildsUsd: number; internalUsd: number; calls: number }>();
  for (let day = dayStart(fromMs); day < Math.min(toMs, now + 1); day += DAY_MS) days.set(dayOf(day), { buildsUsd: 0, internalUsd: 0, calls: 0 });
  const builds = new Map<string, { jobId: string; name: string; first: number; last: number; money: Money; byModel: Record<string, number>; byPurpose: Record<string, number> }>();
  const models = new Map<string, { aiUsd: number; calls: number; input: number; output: number; cacheRead: number; cacheWrite: number }>();
  const internal: UsageDashboard['internal'] = [];
  for (const line of inWindow) {
    addMoney(totals.window, line.usd);
    const day = days.get(dayOf(line.at)) ?? { buildsUsd: 0, internalUsd: 0, calls: 0 };
    days.set(dayOf(line.at), day);
    day.calls += 1;
    const model = models.get(line.model) ?? { aiUsd: 0, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
    models.set(line.model, model);
    model.aiUsd += line.usd; model.calls += 1; model.input += line.input; model.output += line.output; model.cacheRead += line.cacheRead; model.cacheWrite += line.cacheWrite;
    if (line.job) {
      addMoney(totals.builds, line.usd);
      day.buildsUsd += line.usd;
      const build = builds.get(line.job) ?? { jobId: line.job, name: line.jobName ?? line.job, first: line.at, last: line.at, money: money(), byModel: {}, byPurpose: {} };
      builds.set(line.job, build);
      addMoney(build.money, line.usd);
      build.first = Math.min(build.first, line.at); build.last = Math.max(build.last, line.at);
      build.byModel[line.model] = (build.byModel[line.model] ?? 0) + line.usd;
      const purpose = line.purpose ?? 'build';
      build.byPurpose[purpose] = (build.byPurpose[purpose] ?? 0) + line.usd;
    } else {
      addMoney(totals.internal, line.usd);
      day.internalUsd += line.usd;
      internal.push({ at: new Date(line.at).toISOString(), purpose: line.purpose ?? 'internal', model: line.model, usd: round4(line.usd), tokens: line.input + line.output + line.cacheRead + line.cacheWrite, session: line.session });
    }
  }

  // What customers were charged, per build run (Cloud) — joined to builds by the run's ref.
  let report: CloudUsageReport | null = null; let cloudError: string | null = null;
  try { report = await hostedCloud.usage(dayOf(fromMs), dayOf(Math.max(fromMs, toMs - 1))); }
  catch (error) { cloudError = error instanceof Error ? error.message : 'The account service did not answer.'; }
  const charges = new Map<string, { runs: number; chargedUsd: number; aiUsd: number; email: string | null }>();
  for (const run of report?.runs ?? []) {
    const jobId = /^job-(.+)-run-\d+$/.exec(run.ref)?.[1];
    if (!jobId) continue;
    const entry = charges.get(jobId) ?? { runs: 0, chargedUsd: 0, aiUsd: 0, email: run.email };
    entry.runs += 1; entry.chargedUsd += run.chargedUsd; entry.aiUsd += run.aiCostUsd ?? 0;
    charges.set(jobId, entry);
  }
  const jobs = new Map((await db.listFactoryJobs().catch(() => [])).map((job) => [job.id, job]));
  const owned = await ownerBuilds().catch(() => new Set<string>());

  const limits = await spendLimits();
  const spent = { todayUsd: round4(totals.today.aiUsd), monthUsd: round4(totals.month.aiUsd) };
  const round = (record: Record<string, number>) => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, round4(value)]));
  return {
    generatedAt: new Date(now).toISOString(), from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString(),
    limits: { ...limits, ...spent },
    totals: { today: tidy(totals.today), month: tidy(totals.month), window: tidy(totals.window), allTime: tidy(totals.allTime), builds: tidy(totals.builds), internal: tidy(totals.internal) },
    charged: report?.totals ?? null, creditsIn: report?.creditsIn ?? {}, markup: report?.markup ?? null, cloudError,
    byDay: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, value]) => ({ day, buildsUsd: round4(value.buildsUsd), internalUsd: round4(value.internalUsd), calls: value.calls })),
    builds: [...builds.values()].sort((a, b) => b.last - a.last).map((build) => {
      const charge = charges.get(build.jobId);
      const job = jobs.get(build.jobId);
      return {
        jobId: build.jobId, name: job?.name ?? build.name, account: charge?.email ?? null, status: job?.status ?? null,
        first: new Date(build.first).toISOString(), last: new Date(build.last).toISOString(),
        aiUsd: round4(build.money.aiUsd), calls: build.money.calls, runs: charge?.runs ?? 0,
        chargedUsd: charge ? round4(charge.chargedUsd) : null, marginUsd: charge ? round4(charge.chargedUsd - build.money.aiUsd) : null,
        byModel: round(build.byModel), byPurpose: round(build.byPurpose), ownerBuild: owned.has(build.jobId),
      };
    }),
    internal: internal.reverse().slice(0, 300),
    byModel: [...models.entries()].map(([model, value]) => ({ model, ...value, aiUsd: round4(value.aiUsd) })).sort((a, b) => b.aiUsd - a.aiUsd),
    byAccount: report?.byAccount ?? [],
  };
}

/** Every AI call in the window as CSV (one row per priced response). */
export async function usageCsv(fromMs: number, toMs: number): Promise<string> {
  const esc = (value: unknown) => { const text = value == null ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  const rows = (await readUsageLog(true)).filter((line) => line.at >= fromMs && line.at < toMs).map((line) => [
    new Date(line.at).toISOString(), line.jobName ?? '', line.job ?? '', line.purpose ?? (line.job ? 'build' : 'internal'), line.model, line.kind,
    line.input, line.output, line.cacheRead, line.cacheWrite, line.usd.toFixed(6), line.session,
  ].map(esc).join(','));
  return ['when,build,build_id,purpose,model,part,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,cost_usd,session', ...rows].join('\n');
}

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (UTC, `to` inclusive) → [fromMs, toMs); default the last 30 days. */
export function usageWindow(query: Record<string, unknown>, now = Date.now()): { from: number; to: number } | null {
  const parse = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN);
  const from = query.from === undefined ? dayStart(now) - 29 * DAY_MS : parse(query.from);
  const to = query.to === undefined ? dayStart(now) + DAY_MS : parse(query.to) + DAY_MS;
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 400 * DAY_MS) return null;
  return { from, to };
}
