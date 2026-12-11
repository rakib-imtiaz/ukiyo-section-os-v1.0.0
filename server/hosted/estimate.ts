// The cost estimate of a web build (_deliverables/2026-12-11_cost-estimate-plan/PLAN.md, phases 1-5).
//
//   1. upload          the zip scan (site-features.ts): fixed part + a rate per page by its size
//                      (×1.3 with three.js). "About $X · at most $Y".
//   2. plan            after the planning step: fixed part + a rate per section ("band") of the plan
//                      (qa/state/inventory.json), each page at its model.
//   3. pages           during the page steps: what this site really costs per page so far, applied to
//                      the pages still to go ("$3.20 used · about $4.60 to go").
//   fix rounds         on their own line: the steps of the round × the usual cost of a fix step.
//
// The numbers come from the phase 0 backtest of 2026-12-11 (9 builds on 5 sites, leave one site out:
// upload 22% mean error, after planning 16%; _deliverables/2026-12-11_cost-estimate-plan/phase0-backtest.md).
// They are AI dollars: credits = AI × the credit markup, rounded up. Only credit amounts leave the
// server: the browser never sees AI prices or the markup.
//
// Every estimate shown and every finished run is logged (.factory/estimates.jsonl: counts, not code),
// so the numbers can be checked and refitted (calibration.ts).
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import type { SiteFeatures } from '../factory/site-features';

export const ESTIMATE_VERSION = 'e1-2026-12-11';

/** AI dollars (see the file comment). */
export const RATES = {
  /** Upload: getting ready + planning + theme setup + store setup + wrap-up. */
  fixedAi: 0.9,
  /** Upload: a page with under 15 KB of page code (or built from a data list), and any other page. */
  smallPageAi: 0.2,
  pageAi: 0.4,
  smallPageKb: 15,
  /** Upload: three.js and other 3D libraries make each page about 30% dearer (one site so far). */
  threeFactor: 1.3,
  /** After planning: fixed part + each band of the plan. */
  planFixedAi: 1.25,
  bandAi: 0.042,
  /** A page the plan gives to Haiku costs about a fifth of a Sonnet page (one site). */
  haikuFactor: 0.2,
  /** "About" includes typical fix work; "at most" is the build part's limit. */
  aboutFactor: 1.15,
  atMostUpload: 1.6,
  atMostPlan: 1.4,
  /** During the pages: the weight (in average pages) that keeps one odd page from swinging the forecast. */
  liveWeightPages: 3,
  /** A fix step's usual AI cost when the build has none of its own yet (fix-steps.ts meanStepCost). */
  fixStepAi: 0.6,
  /** The fix allowance shown at the start: up to this share of the build. */
  fixShare: 0.4,
};

/** A build of a site the scan could not read: 5 to 8 pages (quote.ts TYPICAL_PAGES). */
const TYPICAL_PAGES: [number, number] = [5, 8];

export type EstimateStage = 'upload' | 'typical' | 'plan';

/** What the browser sees: credits only. */
export interface PublicEstimate {
  stage: EstimateStage;
  pages: number;
  /** false: the pages could not be counted (a typical site's range). */
  sure: boolean;
  aboutUsd: number;
  atMostUsd: number;
  /** One fix round, after the check. */
  fixRound: { aboutUsd: number; atMostUsd: number };
  /** Plain facts the scan found, for "We read your files: 12 pages, 9 different designs, 3D effects." */
  facts?: { templates?: number; three?: boolean; dataPages?: number; sections?: number };
}

/** The server's own record: the public part plus the AI dollars behind it. */
export interface Estimate extends PublicEstimate {
  v: string;
  at: string;
  markup: number;
  ai: { build: number; about: number; atMost: number };
}

export const publicEstimate = (estimate: Estimate | null | undefined): PublicEstimate | null => {
  if (!estimate) return null;
  const { v: _v, at: _at, markup: _markup, ai: _ai, ...rest } = estimate;
  return rest;
};

const markupOf = (markup: number) => (Number.isFinite(markup) && markup > 0 ? markup : 2);

/** Credits, rounded up: half dollars under $5, else whole dollars. */
export function roundCredits(usd: number): number {
  if (!Number.isFinite(usd) || usd <= 0) return 0;
  return usd < 5 ? Math.ceil(usd * 2) / 2 : Math.ceil(usd);
}

function fixRound(buildAi: number, markup: number, stepAi = RATES.fixStepAi, steps?: number) {
  // Unknown steps (before the check): about a sixth of the build, at least one step's worth.
  const aboutAi = steps != null ? Math.max(1, steps) * stepAi : Math.max(stepAi, buildAi * (RATES.fixShare / 3));
  return { aboutUsd: roundCredits(aboutAi * markup), atMostUsd: roundCredits(aboutAi * 2 * markup) };
}

function finish(stage: EstimateStage, buildAi: number, atMostFactor: number, markup: number, pages: number, sure: boolean, facts?: PublicEstimate['facts']): Estimate {
  const m = markupOf(markup);
  const about = buildAi * RATES.aboutFactor;
  const atMost = Math.max(buildAi * atMostFactor, about * 1.15); // never narrower than the repeat noise
  return {
    v: ESTIMATE_VERSION, at: new Date().toISOString(), markup: m, stage, pages, sure,
    aboutUsd: roundCredits(about * m), atMostUsd: Math.max(roundCredits(about * m), roundCredits(atMost * m)),
    fixRound: fixRound(buildAi, m),
    ...(facts ? { facts } : {}),
    ai: { build: round4(buildAi), about: round4(about), atMost: round4(atMost) },
  };
}

const round4 = (value: number) => Math.round(value * 1e4) / 1e4;

/** AI cost of one page at upload. */
export const pageAiAtUpload = (page: { codeKb: number; file: string | null }) => (page.file == null || page.codeKb < RATES.smallPageKb ? RATES.smallPageAi : RATES.pageAi);

/** Calibration factors (calibration.ts): real ÷ "about" in the middle, and at the 90% level. */
export interface Factors { about: number; atMost: number }

/** Stage 1: at upload, from the zip scan. No scan, or no pages found: a typical site, widened.
 *  `factors`: once enough sites finished, "about" = estimate × the middle ratio and "at most" =
 *  estimate × the 90% ratio (calibration.ts); until then the fixed factors above. */
export function uploadEstimate(features: SiteFeatures | null | undefined, markup: number, factors?: Factors | null): Estimate {
  if (!features || !features.sure || features.pages < 1) {
    const low = RATES.fixedAi + TYPICAL_PAGES[0] * RATES.smallPageAi;
    const high = RATES.fixedAi + TYPICAL_PAGES[1] * RATES.pageAi;
    const estimate = finish('typical', (low + high) / 2, (high * RATES.atMostUpload) / ((low + high) / 2), markup, 0, false);
    return estimate;
  }
  const pagesAi = features.perPage.reduce((sum, page) => sum + pageAiAtUpload(page), 0);
  const buildAi = (RATES.fixedAi + pagesAi) * (features.three ? RATES.threeFactor : 1);
  const calibrated = factors && factors.about > 0 && factors.atMost >= factors.about;
  const estimate = finish('upload', buildAi * (calibrated ? factors.about : 1), calibrated ? (RATES.aboutFactor * factors.atMost) / factors.about : RATES.atMostUpload, markup, features.pages, true, {
    templates: features.templates, three: features.three || undefined, sections: features.sections,
    dataPages: features.perPage.filter((page) => page.file == null).length || undefined,
  });
  return estimate;
}

/** Upload with a page count only (no scan: an older upload, or a page count typed in): each page at
 *  the middle rate, and a wider "at most". */
export function pagesEstimate(pages: number, markup: number): Estimate {
  const count = Math.max(1, Math.round(pages));
  return finish('upload', RATES.fixedAi + count * ((RATES.smallPageAi + RATES.pageAi) / 2), 1.8, markup, count, true);
}

/** A page of the plan (qa/state/inventory.json). */
export interface PlanPage { route?: string; handle?: string; bands: number; model?: string | null }

/** AI cost of one planned page. */
export const pageAiAtPlan = (page: PlanPage) => Math.max(1, page.bands) * RATES.bandAi * (/haiku/i.test(page.model ?? '') ? RATES.haikuFactor : 1);

/** Stage 2: after the planning step, from the plan's pages and bands. */
export function planEstimate(pages: PlanPage[], markup: number): Estimate {
  // The band rule was measured with the 3D site in it: no extra factor for three.js here.
  const pagesAi = pages.reduce((sum, page) => sum + pageAiAtPlan(page), 0);
  return finish('plan', RATES.planFixedAi + pagesAi, RATES.atMostPlan, markup, pages.length, true, { sections: pages.reduce((sum, page) => sum + Math.max(0, page.bands), 0) });
}

/** Reads the plan's pages from a build's workspace (null until the planning step wrote it). */
export async function readPlan(workspace: string): Promise<PlanPage[] | null> {
  try {
    const data = JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'inventory.json'), 'utf8')) as { pages?: Array<{ route?: string; shopify_handle?: string; band_count?: number; model?: string }> };
    if (!Array.isArray(data.pages) || !data.pages.length) return null;
    return data.pages.map((page) => ({ route: page.route, handle: page.shopify_handle, bands: Number.isFinite(page.band_count) ? Math.max(0, Number(page.band_count)) : 6, model: page.model ?? null }));
  } catch { return null; }
}

export interface LiveForecast {
  /** Credits used by the whole build so far (charged runs + the running one). */
  usedUsd: number;
  /** Credits the pages still to build are likely to use (null before the plan). */
  toGoUsd: number | null;
  /** Pages done / planned. */
  pagesDone: number; pagesTotal: number;
  /** The forecast is above the estimate's "at most". */
  above: boolean;
}

/**
 * Stage 3: during the page steps. `done`: each finished page with its real AI cost; `left`: the
 * planned pages still to build. The site's own rate so far (weighted, between 0.5 and 2.5 × the plan)
 * prices the pages left.
 */
export function liveForecast(input: { estimate: Estimate; usedUsd: number; done: Array<PlanPage & { ai: number }>; left: PlanPage[] }): LiveForecast {
  const { estimate, usedUsd, done, left } = input;
  const predictedDone = done.reduce((sum, page) => sum + pageAiAtPlan(page), 0);
  const realDone = done.reduce((sum, page) => sum + page.ai, 0);
  const allPages = [...done, ...left];
  const averagePage = allPages.length ? allPages.reduce((sum, page) => sum + pageAiAtPlan(page), 0) / allPages.length : RATES.pageAi;
  const weight = RATES.liveWeightPages * averagePage;
  const ratio = Math.min(2.5, Math.max(0.5, (weight + realDone) / (weight + predictedDone)));
  const leftAi = left.reduce((sum, page) => sum + pageAiAtPlan(page), 0) * ratio;
  // The wrap-up step after the pages: a small share of the fixed part.
  const wrapUpAi = left.length ? 0.05 : 0;
  const toGoUsd = roundCredits((leftAi + wrapUpAi) * estimate.markup);
  return { usedUsd, toGoUsd, pagesDone: done.length, pagesTotal: allPages.length, above: usedUsd + toGoUsd > estimate.atMostUsd };
}

/** The fix-round line once the round's steps are known (fix-steps.ts planFixRound / meanStepCost). */
export function fixRoundEstimate(steps: number, stepAi: number, markup: number): { aboutUsd: number; atMostUsd: number } {
  return fixRound(0, markupOf(markup), stepAi > 0 ? stepAi : RATES.fixStepAi, steps);
}

// ---- the build's own record (factory/estimate.json in its workspace) -----------------------------

export interface BuildEstimateRecord {
  /** The estimate shown before the build started. */
  upload?: Estimate;
  /** The estimate after the planning step. */
  plan?: Estimate;
  /** The plan is bigger than the first "at most": the one question was asked (phase 3). */
  question?: { at: string; fromAtMostUsd: number; toAtMostUsd: number; answered?: 'continue' };
  /** Owner alerts already sent for this build (alert kind → time). */
  alerts?: Record<string, string>;
}

const recordPath = (workspace: string) => path.join(workspace, 'factory', 'estimate.json');

export async function readBuildEstimate(workspace: string): Promise<BuildEstimateRecord> {
  try { return JSON.parse(await readFile(recordPath(workspace), 'utf8')) as BuildEstimateRecord; } catch { return {}; }
}

export async function writeBuildEstimate(workspace: string, record: BuildEstimateRecord): Promise<void> {
  const file = recordPath(workspace);
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(record, null, 2));
  await rename(temp, file);
}

// ---- the log (.factory/estimates.jsonl) ----------------------------------------------------------

export const estimateLogPath = () => path.join(config.factory.workspaceRoot, '.factory', 'estimates.jsonl');

export type EstimateLogLine =
  | { kind: 'upload'; account?: string; intake?: string; site?: string; features: Omit<SiteFeatures, 'perPage'>; estimate: Estimate }
  | { kind: 'start'; account?: string; job: string; site?: string; estimate: Estimate }
  | { kind: 'plan'; job: string; site?: string; pages: number; bands: number; estimate: Estimate; firstAtMostUsd?: number }
  | { kind: 'run-end'; job: string; site?: string; status: string; aiTotal: number; chargedUsd: number; pagesDone?: number; atLimit?: boolean }
  | { kind: 'alert'; job: string; alert: string; detail: string };

/** One line of the estimate log. Never throws: a log problem never stops a build. */
export async function logEstimate(line: EstimateLogLine): Promise<void> {
  try {
    const file = estimateLogPath();
    await mkdir(path.dirname(file), { recursive: true });
    await appendFile(file, `${JSON.stringify({ v: 1, at: new Date().toISOString(), formula: ESTIMATE_VERSION, ...line })}\n`);
  } catch { /* the log is for checking the numbers, never for the build */ }
}

/** The scan without its per-page list (the log keeps counts only). */
export const featureSummary = (features: SiteFeatures): Omit<SiteFeatures, 'perPage'> => { const { perPage: _perPage, ...rest } = features; return rest; };

/** The same website uploaded again gets the same key (its routes and page sizes), so the calibration
 *  counts one site once. A short hash: no route names in the log. */
export function siteKey(features: SiteFeatures | null | undefined): string | undefined {
  if (!features?.sure) return undefined;
  const fingerprint = features.perPage.map((page) => `${page.route}:${page.sections}:${Math.round(page.codeKb)}`).sort().join('|');
  return createHash('sha256').update(fingerprint).digest('hex').slice(0, 12);
}
