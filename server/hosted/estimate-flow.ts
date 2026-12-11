// The cost estimate around a web build (estimate.ts has the numbers; PLAN.md the reasons).
//
//   upload        intake.json keeps the zip scan (site-features.ts); /quote turns it into credits.
//   build start   recordStartEstimate: the estimate the customer saw is saved with the build
//                 (factory/estimate.json) and logged. With "budget from the estimate" on (phase 3),
//                 the build's budget is its "at most": the customer picks no budget.
//   planning done afterPlanning: a new estimate from the plan. Phase 3: when its "at most" is above
//                 the first one, the build stops once with one question ("bigger than we counted").
//   page steps    noteStepCost keeps each step's AI cost (factory/steps/costs.jsonl); estimateView
//                 turns it into "$3.20 used · about $4.60 to go".
//   run end       noteRunEnd logs what the run really cost; an owner alert when a build went above
//                 its "at most" or stopped at a limit.
//
// Two switches (Admin → Settings, both off until the owner and Patrick say yes):
//   autoBudget    phase 3: no budget question; the build holds its "at most"; a limit per page step.
//   promise       phase 4: "at most" is a promise: the customer never pays more; the AI engine may
//                 go on to 0.9 × "at most" (in AI dollars) before the build pauses for the owner.
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { db, type FactoryJobRecord } from '../db';
import { meanStepCost, readFixRecords, type FixRecord, type FixStepRecord } from '../factory/fix-steps';
import { scanSite, type SiteFeatures } from '../factory/site-features';
import { estimateFactors } from './calibration';
import { MAX_BUDGET_USD } from './config';
import {
  featureSummary, fixRoundEstimate, liveForecast, logEstimate, pageAiAtPlan, planEstimate, publicEstimate, readBuildEstimate, readPlan, siteKey, uploadEstimate,
  writeBuildEstimate, type Estimate, type LiveForecast, type PublicEstimate,
} from './estimate';

// ---- the switches ----------------------------------------------------------------------------------

export interface EstimateSettings { autoBudget: boolean; promise: boolean }
const SETTINGS_KEY = 'hosted_estimate_settings';

export async function estimateSettings(): Promise<EstimateSettings> {
  const saved = (await db.getSetting(SETTINGS_KEY).catch(() => null)) as Partial<EstimateSettings> | null;
  const autoBudget = saved?.autoBudget === true;
  // The promise needs the budget from the estimate: the hold is the promised amount.
  return { autoBudget, promise: autoBudget && saved?.promise === true };
}

export async function saveEstimateSettings(next: Partial<EstimateSettings>): Promise<EstimateSettings> {
  const current = await estimateSettings();
  const merged = { autoBudget: next.autoBudget ?? current.autoBudget, promise: next.promise ?? current.promise };
  await db.setSetting(SETTINGS_KEY, { autoBudget: merged.autoBudget, promise: merged.autoBudget && merged.promise });
  return estimateSettings();
}

// ---- the scan of a build's source ------------------------------------------------------------------

/** The scan saved with an upload (intake.json next to its react_files), else a new scan. */
export async function featuresOf(reactFilesPath: string | null | undefined): Promise<SiteFeatures | null> {
  if (!reactFilesPath) return null;
  try {
    const intake = JSON.parse(await readFile(path.join(path.dirname(reactFilesPath), 'intake.json'), 'utf8')) as { features?: SiteFeatures; info?: { root?: string } };
    if (intake.features?.v) return intake.features;
    if (intake.info?.root) return await scanSite(intake.info.root);
  } catch { /* no intake.json: scan the folder */ }
  return scanSite(reactFilesPath);
}

// ---- build start -----------------------------------------------------------------------------------

/**
 * Saves the estimate shown before the build started, and logs it. Phase 3: the build's budget becomes
 * its "at most" (returned, so the caller can write it before the first credit check).
 */
export async function recordStartEstimate(job: FactoryJobRecord, input: { accountId: string; markup: number; reactFilesPath?: string | null; features?: SiteFeatures | null }): Promise<{ estimate: Estimate; budgetUsd: number | null }> {
  const features = input.features !== undefined ? input.features : await featuresOf(input.reactFilesPath).catch(() => null);
  const estimate = uploadEstimate(features, input.markup, await estimateFactors());
  const record = await readBuildEstimate(job.workspace_path);
  await writeBuildEstimate(job.workspace_path, { ...record, upload: estimate });
  const site = siteKey(features);
  await logEstimate({ kind: 'start', account: input.accountId, job: job.id, ...(site ? { site } : {}), estimate });
  if (features) await logEstimate({ kind: 'upload', account: input.accountId, ...(site ? { site } : {}), features: featureSummary(features), estimate });
  const settings = await estimateSettings();
  return { estimate, budgetUsd: settings.autoBudget ? Math.min(MAX_BUDGET_USD, Math.max(1, estimate.atMostUsd)) : null };
}

// ---- after the planning step -----------------------------------------------------------------------

export const BIGGER_THAN_COUNTED = 'Your website is bigger than we counted';

/** The stop text of "bigger than we counted" (customer-text.ts shows it as it is). */
export function biggerText(pages: number, firstPages: number, estimate: Estimate): string {
  const counted = firstPages > 0 && firstPages !== pages ? `: ${pages} pages, not ${firstPages}` : '';
  return `${BIGGER_THAN_COUNTED}${counted}. New estimate: about $${estimate.aboutUsd}, at most $${estimate.atMostUsd} of credits. Press Continue to build it, or Stop. If you stop, you pay only the planning step.`;
}

/**
 * Called when the planning step has finished. Saves the new estimate. Returns the stop text when the
 * build must ask first (phase 3, plan above the first "at most", not answered yet), else null.
 */
export async function afterPlanning(job: FactoryJobRecord, markup: number): Promise<string | null> {
  const plan = await readPlan(job.workspace_path);
  if (!plan) return null;
  const record = await readBuildEstimate(job.workspace_path);
  const estimate = planEstimate(plan, markup || record.upload?.markup || 2);
  const first = record.upload;
  await writeBuildEstimate(job.workspace_path, { ...record, plan: estimate });
  await logEstimate({ kind: 'plan', job: job.id, pages: plan.length, bands: plan.reduce((sum, page) => sum + page.bands, 0), estimate, ...(first ? { firstAtMostUsd: first.atMostUsd } : {}) });
  const settings = await estimateSettings();
  if (!settings.autoBudget || !first || record.question?.answered) return null;
  if (estimate.atMostUsd <= first.atMostUsd) return null;
  await writeBuildEstimate(job.workspace_path, { ...record, plan: estimate, question: { at: new Date().toISOString(), fromAtMostUsd: first.atMostUsd, toAtMostUsd: estimate.atMostUsd } });
  return biggerText(plan.length, first.pages, estimate);
}

/** "Continue" on the question: the build's budget becomes the new "at most" (returned). */
export async function answerBigger(job: FactoryJobRecord): Promise<number | null> {
  const record = await readBuildEstimate(job.workspace_path);
  if (!record.question || !record.plan) return null;
  await writeBuildEstimate(job.workspace_path, { ...record, question: { ...record.question, answered: 'continue' } });
  return Math.min(MAX_BUDGET_USD, record.plan.atMostUsd);
}

/** The build waits for the answer to "bigger than we counted". */
export const waitsForAnswer = (job: Pick<FactoryJobRecord, 'status' | 'status_detail'>) =>
  job.status === 'blocked' && (job.status_detail ?? '').startsWith(BIGGER_THAN_COUNTED);

// ---- page steps --------------------------------------------------------------------------------------

const costsPath = (workspace: string) => path.join(workspace, 'factory', 'steps', 'costs.jsonl');

/** One finished step's AI cost (from its session usage). Never throws. */
export async function noteStepCost(workspace: string, step: { id: string; kind: string }, usd: number | null | undefined): Promise<void> {
  if (typeof usd !== 'number' || !Number.isFinite(usd) || usd < 0) return;
  try {
    await mkdir(path.dirname(costsPath(workspace)), { recursive: true });
    await appendFile(costsPath(workspace), `${JSON.stringify({ id: step.id, kind: step.kind, usd: Math.round(usd * 1e6) / 1e6, at: Date.now() })}\n`);
  } catch { /* display only */ }
}

async function stepCosts(workspace: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    for (const line of (await readFile(costsPath(workspace), 'utf8')).split('\n')) {
      if (!line.trim()) continue;
      try { const entry = JSON.parse(line) as { id: string; usd: number }; out.set(entry.id, (out.get(entry.id) ?? 0) + entry.usd); } catch { /* skip a broken line */ }
    }
  } catch { /* none yet */ }
  return out;
}

/** The per-page limit of phase 3: the larger of $1 and 3 × the page's own estimate (AI dollars). */
export async function pageStepCap(job: FactoryJobRecord, step: { id: string; kind: string }): Promise<number | null> {
  if (step.kind !== 'page' || !(await estimateSettings()).autoBudget) return null;
  const plan = await readPlan(job.workspace_path);
  const handle = step.id.replace(/^page:/, '');
  const page = plan?.find((entry) => entry.handle === handle);
  return Math.round(Math.max(1, 3 * (page ? pageAiAtPlan(page) : 0.4)) * 100) / 100;
}

// ---- what the build panel shows -------------------------------------------------------------------

export interface EstimateView {
  /** The estimate now: after planning when there is one, else the one shown at the start. */
  estimate: PublicEstimate | null;
  /** One fix round: from this build's own fix steps once it had a round, else from its size. */
  fixRound: { aboutUsd: number; atMostUsd: number } | null;
  /** During the build: used / to go. */
  live: LiveForecast | null;
  /** The one question of phase 3 is open. */
  question: { fromAtMostUsd: number; toAtMostUsd: number } | null;
  /** Phase 3/4 switches, so the panel uses the right words. */
  autoBudget: boolean; promise: boolean;
}

/** `usedUsd`: credits this build has cost so far (billing.ts jobCosts). */
export async function estimateView(job: FactoryJobRecord, usedUsd: number): Promise<EstimateView | null> {
  const record = await readBuildEstimate(job.workspace_path);
  const estimate = record.plan ?? record.upload;
  if (!estimate) return null;
  const settings = await estimateSettings();
  let live: LiveForecast | null = null;
  const plan = record.plan ? await readPlan(job.workspace_path) : null;
  if (plan && record.plan) {
    const costs = await stepCosts(job.workspace_path);
    const done = plan.flatMap((page) => { const ai = costs.get(`page:${page.handle}`); return ai != null ? [{ ...page, ai }] : []; });
    const left = plan.filter((page) => !costs.has(`page:${page.handle}`));
    live = liveForecast({ estimate: record.plan, usedUsd, done, left });
  }
  const question = record.question && !record.question.answered ? { fromAtMostUsd: record.question.fromAtMostUsd, toAtMostUsd: record.question.toAtMostUsd } : null;
  // The fix-round line: the steps of the last round × this build's usual fix-step cost.
  const records: FixRecord[] = await readFixRecords(job.workspace_path).catch(() => []);
  const steps = records.filter((entry): entry is FixStepRecord => entry.type === 'step');
  const lastRound = steps.reduce((max, entry) => Math.max(max, entry.iteration), 0);
  const lastSteps = steps.filter((entry) => entry.iteration === lastRound).length;
  const fixRound = lastSteps > 0 ? fixRoundEstimate(lastSteps, meanStepCost(records), estimate.markup) : estimate.fixRound;
  return { estimate: publicEstimate(estimate), fixRound, live, question, autoBudget: settings.autoBudget, promise: settings.promise };
}

/** "At most" as a promise (phase 4): the build paused at the owner's hard limit, not at a budget. */
export const hardLimitText = (atMostUsd: number) => `We paused this build to check it. Everything built is kept. You pay no more than $${atMostUsd} of credits.`;

// ---- run end ---------------------------------------------------------------------------------------

/**
 * After a run is settled: log what it cost, and alert the owner (the log + Admin → Estimates) when the
 * build went above its "at most" or stopped at a limit. Never throws.
 */
export async function noteRunEnd(jobId: string, input: { aiTotal: number; chargedUsd: number; totalChargedUsd: number; atLimit: boolean }): Promise<void> {
  try {
    const job = await db.getFactoryJob(jobId);
    if (!job) return;
    const record = await readBuildEstimate(job.workspace_path);
    const estimate = record.plan ?? record.upload;
    await logEstimate({ kind: 'run-end', job: jobId, status: job.status, aiTotal: Math.round(input.aiTotal * 1e4) / 1e4, chargedUsd: input.chargedUsd, atLimit: input.atLimit });
    if (!estimate) return;
    const alerts = { ...(record.alerts ?? {}) };
    const add = async (kind: string, detail: string) => {
      if (alerts[kind]) return;
      alerts[kind] = new Date().toISOString();
      await logEstimate({ kind: 'alert', job: jobId, alert: kind, detail });
    };
    if (input.totalChargedUsd > estimate.atMostUsd) await add('above-at-most', `Used $${input.totalChargedUsd.toFixed(2)} of credits; the estimate said at most $${estimate.atMostUsd}.`);
    if (input.atLimit) await add('at-limit', `Stopped at its limit after $${input.totalChargedUsd.toFixed(2)} of credits (estimate: about $${estimate.aboutUsd}, at most $${estimate.atMostUsd}).`);
    if (Object.keys(alerts).length !== Object.keys(record.alerts ?? {}).length) await writeBuildEstimate(job.workspace_path, { ...record, alerts });
  } catch { /* the log never stops billing */ }
}
