// Phase 5 of the cost estimate (PLAN.md 5.4-5.5): keep the ranges honest from real builds.
//
// From the estimate log (.factory/estimates.jsonl): each build's estimate at the start and after
// planning, and what its runs really cost (run-end lines: the build's AI total, × its markup = the
// credits it would cost). For each build: r = real ÷ estimate. One site counts once (the mean of its
// builds; site = siteKey of the zip scan, else the build itself).
//
//   "about"   × the middle r, once there are enough sites (MIN_SITES_ABOUT).
//   "at most" × the conformal factor: with n sites, the ceil((n + 1) × 0.9)-th smallest r (90%).
//             Needs 9 sites for 90%. Until then the fixed factors of estimate.ts stay.
//   drift     the middle r of the last 10 builds outside 0.85-1.15: the owner sees an alarm
//             (a recipe, model or price change moved the cost).
//
// Read at most once a minute (the log only grows).
import { readFile, stat } from 'node:fs/promises';
import { estimateLogPath, RATES } from './estimate';

export const MIN_SITES_ABOUT = 5;
export const MIN_SITES_AT_MOST = 9;

interface BuildRow {
  job: string;
  site: string;
  at: string;
  start?: { aboutUsd: number; atMostUsd: number; markup: number; buildAi: number };
  plan?: { aboutUsd: number; atMostUsd: number; buildAi: number };
  aiTotal: number;
  status?: string;
  atLimit: boolean;
}

export interface CalibrationRow { job: string; site: string; at: string; status: string | null; aboutUsd: number | null; atMostUsd: number | null; planAboutUsd: number | null; realUsd: number; ratio: number | null; planRatio: number | null; above: boolean; atLimit: boolean }

export interface Calibration {
  builds: number;
  sites: number;
  /** Middle real ÷ estimate (start), and after planning. */
  middleRatio: number | null;
  middlePlanRatio: number | null;
  /** Mean |real − estimate| ÷ real, at the start and after planning. */
  meanError: number | null;
  meanPlanError: number | null;
  /** Share of finished builds that cost more than their "at most". */
  aboveShare: number | null;
  /** Factors the estimate uses now (null: the fixed ones of estimate.ts). */
  factors: { about: number; atMost: number } | null;
  /** The last 10 builds drifted away from the estimate. */
  drift: { middleRatio: number; builds: number } | null;
  rows: CalibrationRow[];
  alerts: Array<{ at: string; job: string; alert: string; detail: string }>;
}

const median = (values: number[]) => { if (!values.length) return null; const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; };
const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const r3 = (value: number | null) => (value == null ? null : Math.round(value * 1000) / 1000);

/** The conformal "at most" factor: the ceil((n + 1) × level)-th smallest ratio (null when n is too small). */
export function conformalFactor(ratios: number[], level = 0.9): number | null {
  const sorted = [...ratios].sort((a, b) => a - b);
  const rank = Math.ceil((sorted.length + 1) * level);
  return rank <= sorted.length ? sorted[rank - 1] : null;
}

/** Builds the summary from the log's lines (pure, for the tests). */
export function calibrate(lines: Array<Record<string, unknown>>): Calibration {
  const builds = new Map<string, BuildRow>();
  const alerts: Calibration['alerts'] = [];
  const row = (job: string, at: string) => { let entry = builds.get(job); if (!entry) { entry = { job, site: job, at, aiTotal: 0, atLimit: false }; builds.set(job, entry); } return entry; };
  for (const line of lines) {
    const job = typeof line.job === 'string' ? line.job : null;
    const at = typeof line.at === 'string' ? line.at : '';
    const estimate = line.estimate as { aboutUsd?: number; atMostUsd?: number; markup?: number; ai?: { build?: number } } | undefined;
    if (line.kind === 'alert' && job) { alerts.push({ at, job, alert: String(line.alert ?? ''), detail: String(line.detail ?? '') }); continue; }
    if (!job) continue;
    const entry = row(job, at);
    if (line.kind === 'start' && estimate?.aboutUsd != null) {
      entry.start = { aboutUsd: estimate.aboutUsd, atMostUsd: estimate.atMostUsd ?? estimate.aboutUsd, markup: estimate.markup ?? 2, buildAi: estimate.ai?.build ?? 0 };
      if (typeof line.site === 'string') entry.site = line.site;
      entry.at = at;
    } else if (line.kind === 'plan' && estimate?.aboutUsd != null) {
      entry.plan = { aboutUsd: estimate.aboutUsd, atMostUsd: estimate.atMostUsd ?? estimate.aboutUsd, buildAi: estimate.ai?.build ?? 0 };
    } else if (line.kind === 'run-end') {
      // aiTotal is the build's running total: the latest line counts.
      if (typeof line.aiTotal === 'number') entry.aiTotal = Math.max(entry.aiTotal, line.aiTotal);
      if (typeof line.status === 'string') entry.status = line.status;
      if (line.atLimit === true) entry.atLimit = true;
    }
  }
  const rows: CalibrationRow[] = [...builds.values()].filter((entry) => entry.start).map((entry) => {
    const markup = entry.start!.markup || 2;
    const realUsd = Math.round(entry.aiTotal * markup * 100) / 100;
    const finished = entry.aiTotal > 0 && entry.status != null && ['converged', 'checked', 'exhausted'].includes(entry.status);
    return {
      job: entry.job, site: entry.site, at: entry.at, status: entry.status ?? null,
      aboutUsd: entry.start!.aboutUsd, atMostUsd: entry.start!.atMostUsd, planAboutUsd: entry.plan?.aboutUsd ?? null, realUsd,
      ratio: finished && entry.start!.aboutUsd > 0 ? realUsd / entry.start!.aboutUsd : null,
      planRatio: finished && entry.plan && entry.plan.aboutUsd > 0 ? realUsd / entry.plan.aboutUsd : null,
      above: realUsd > entry.start!.atMostUsd, atLimit: entry.atLimit,
    };
  }).sort((a, b) => b.at.localeCompare(a.at));
  const finished = rows.filter((entry) => entry.ratio != null);
  // One site, one vote: the mean ratio of its builds.
  const bySite = new Map<string, number[]>();
  for (const entry of finished) bySite.set(entry.site, [...(bySite.get(entry.site) ?? []), entry.ratio!]);
  const siteRatios = [...bySite.values()].map((values) => mean(values)!);
  const planFinished = finished.filter((entry) => entry.planRatio != null);
  const middleRatio = median(siteRatios);
  const atMost = siteRatios.length >= MIN_SITES_AT_MOST ? conformalFactor(siteRatios) : null;
  const factors = siteRatios.length >= MIN_SITES_ABOUT && middleRatio != null
    ? { about: middleRatio, atMost: Math.max(atMost ?? middleRatio * RATES.atMostUpload, middleRatio * 1.15) }
    : null;
  const recent = finished.slice(0, 10).map((entry) => entry.ratio!);
  const recentMiddle = recent.length >= 5 ? median(recent) : null;
  return {
    builds: finished.length, sites: bySite.size,
    middleRatio: r3(middleRatio), middlePlanRatio: r3(median(planFinished.map((entry) => entry.planRatio!))),
    meanError: r3(mean(finished.map((entry) => Math.abs(entry.realUsd - entry.aboutUsd!) / Math.max(0.01, entry.realUsd)))),
    meanPlanError: r3(mean(planFinished.map((entry) => Math.abs(entry.realUsd - entry.planAboutUsd!) / Math.max(0.01, entry.realUsd)))),
    aboveShare: finished.length ? r3(finished.filter((entry) => entry.above).length / finished.length) : null,
    factors: factors ? { about: r3(factors.about)!, atMost: r3(factors.atMost)! } : null,
    drift: recentMiddle != null && (recentMiddle < 0.85 || recentMiddle > 1.15) ? { middleRatio: r3(recentMiddle)!, builds: recent.length } : null,
    rows: rows.slice(0, 50), alerts: alerts.slice(-20).reverse(),
  };
}

let cached: { at: number; size: number; value: Calibration } | null = null;

/** The calibration now (the log read at most once a minute, or when it grew). */
export async function calibration(): Promise<Calibration> {
  const file = estimateLogPath();
  const size = await stat(file).then((info) => info.size, () => 0);
  if (cached && cached.size === size && Date.now() - cached.at < 60_000) return cached.value;
  const lines = size ? (await readFile(file, 'utf8')).split('\n').flatMap((line) => { if (!line.trim()) return []; try { return [JSON.parse(line) as Record<string, unknown>]; } catch { return []; } }) : [];
  const value = calibrate(lines);
  cached = { at: Date.now(), size, value };
  return value;
}

/** The factors for a new estimate (null: the fixed ones). Never throws. */
export async function estimateFactors(): Promise<{ about: number; atMost: number } | null> {
  try { return (await calibration()).factors; } catch { return null; }
}
