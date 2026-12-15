// The build panel's numbers and words, as pure functions (tested in tests/build-panel.test.ts):
// progress counters, time left, the check's stage line, the match meter, the cost meter, which tabs
// show, and plain words for raw server errors. The panel components only render what these return.
import { blockedHint, plainDetail, stoppedAtStep, type BuildProgress, type Job } from './types';

/** What a running check is doing (the server adds it to the job while a check runs). */
export interface CheckProgress {
  stage: 'sections' | 'clicks' | 'scoring';
  done: number;
  total: number;
  etaMin?: number | null;
  /** The round's match so far, 0–1, when the server sends it. */
  scoreSoFar?: number | null;
}

/** The AI engine's own spend on this build (GET /jobs/:id `ai`). */
export interface JobAi { usd: number; tier: 'light' | 'standard' | 'strongest' | null; lastAt: number | null; capUsd: number | null }

/** The page-not-found page is a theme template, not a page of the site: it never counts. */
export const isNotFoundName = (name: string | null | undefined) => /\bnot[\s_-]?found\b|\b404\b|^\*$/i.test(String(name ?? '').trim());

export interface ProgressCounts {
  pagesDone: number;
  /** After Rebuild: pages built in the last run that the new run has not built again yet (not in pagesDone). */
  pagesKept: number;
  /** null: no page plan yet, so there is no "of N". */
  pagesTotal: number | null;
  sectionsBuilt: number;
  sectionsTotal: number | null;
  files: number;
}

/**
 * Pages and sections done. Step builds count their page steps (factory/steps/progress.json); other
 * builds count the plan's pages against the templates on disk. With no plan, the counters still move:
 * section files written, pages started.
 */
export function progressCounts(progress: BuildProgress): ProgressCounts {
  const files = Object.values(progress.files ?? {}).reduce((sum, value) => sum + value, 0);
  const pages = (progress.pages ?? []).filter((page) => !isNotFoundName(page.name) && !isNotFoundName(page.route));
  const pageSteps = (progress.steps ?? []).filter((step) => step.kind === 'page' && !isNotFoundName(step.page) && !isNotFoundName(step.title.replace(/^Building page:\s*/i, '')));
  const planDone = pages.filter((page) => page.built >= page.planned).length;
  let pagesDone: number; let pagesTotal: number | null; let pagesKept = 0;
  if (pageSteps.length) {
    pagesTotal = pageSteps.length;
    // After Rebuild, the last run's pages are on disk but not this run's work yet (owner 2026-12-14:
    // "2/34 pages" next to "0 of 73 steps done"): they count once their step is done again.
    const kept = new Set(progress.kept ?? []);
    const stepDone = new Set(pageSteps.filter((step) => step.status === 'done' || step.status === 'skipped').map((step) => step.page));
    pagesKept = kept.size ? pages.filter((page) => kept.has(page.route) && page.built >= page.planned && !stepDone.has(page.route)).length : 0;
    pagesDone = Math.min(pagesTotal, Math.max(pageSteps.filter((step) => step.status === 'done' || step.status === 'skipped').length, progress.planned ? planDone - pagesKept : 0));
  } else if (progress.planned) {
    pagesTotal = pages.length;
    pagesDone = planDone;
  } else {
    pagesTotal = null;
    pagesDone = pages.filter((page) => page.hasTemplate).length;
  }
  const sectionsPlanned = progress.planned ? pages.reduce((sum, page) => sum + page.planned, 0) : 0;
  const sectionsBuilt = progress.planned ? pages.reduce((sum, page) => sum + page.built, 0) : 0;
  // No plan, or a plan without section counts: the section files on disk are the honest number.
  const sectionFiles = progress.files?.sections ?? 0;
  const useFiles = !progress.planned || (sectionsBuilt < sectionFiles && sectionsPlanned <= pages.length);
  return {
    pagesDone, pagesKept, pagesTotal,
    sectionsBuilt: useFiles ? sectionFiles : sectionsBuilt,
    sectionsTotal: useFiles ? null : sectionsPlanned || null,
    files,
  };
}

/** Time left from the work done so far, or null while there is nothing to measure the pace on. */
export function estimateLeftMs(progress: BuildProgress, counts = progressCounts(progress)): number | null {
  if (progress.etaMs != null) return progress.etaMs;
  // Pace from the time it really worked: days paused would make the estimate far too long.
  const elapsed = progress.activeMs ?? progress.elapsedMs;
  if (!(elapsed > 0)) return null;
  const steps = progress.stepTotals;
  if (steps && steps.total > 0 && steps.done >= 2 && steps.done < steps.total) return Math.round((elapsed / steps.done) * (steps.total - steps.done));
  if (counts.pagesTotal && counts.pagesDone >= 1 && counts.pagesDone < counts.pagesTotal) return Math.round((elapsed / counts.pagesDone) * (counts.pagesTotal - counts.pagesDone));
  return null;
}

/** What the time box showed last, so the next reading can't jump up without a reason. */
export interface EtaMemory { leftMs: number; at: number; plan: string; floorSince: number | null }
const FLOOR = 60_000;

/**
 * "About N min left" that only counts down. It may go up only when the plan changed (more pages or
 * steps than before), or when it has sat at "about 1 min" for 3 minutes while work is still left
 * (the first guess was too low: then it says so honestly instead of staying at 1 min).
 */
export function steadyEta(previous: EtaMemory | null, rawMs: number | null, now: number, plan: string): EtaMemory | null {
  if (rawMs == null) {
    if (!previous) return null;
    const decayed = Math.max(FLOOR, previous.leftMs - (now - previous.at));
    return { leftMs: decayed, at: now, plan: previous.plan, floorSince: decayed <= FLOOR ? previous.floorSince ?? now : null };
  }
  const raw = Math.max(0, rawMs);
  if (raw === 0) return { leftMs: 0, at: now, plan, floorSince: null };
  if (!previous || previous.plan !== plan) return { leftMs: Math.max(FLOOR, raw), at: now, plan, floorSince: null };
  const decayed = Math.max(FLOOR, previous.leftMs - (now - previous.at));
  if (raw <= decayed) return { leftMs: Math.max(FLOOR, raw), at: now, plan, floorSince: raw <= FLOOR ? previous.floorSince ?? now : null };
  const floorSince = decayed <= FLOOR ? previous.floorSince ?? now : null;
  if (floorSince != null && now - floorSince >= 3 * 60_000) return { leftMs: raw, at: now, plan, floorSince: null };
  return { leftMs: decayed, at: now, plan, floorSince };
}

/** The plan's size, as a key: when it changes, the estimate may start again. */
export const planKey = (counts: ProgressCounts, progress: Pick<BuildProgress, 'stepTotals'>) => `${counts.pagesTotal ?? '-'}/${counts.sectionsTotal ?? '-'}/${progress.stepTotals?.total ?? '-'}`;

// One time-left memory and one last progress reading per build, shared by the Builds card and the
// build page (owner 2026-12-13: the card said "about 7 h 17 min", the build page "About 5 h 30 min").
// Both screens read the same smoothed value, and the build page draws the last reading at once
// instead of popping in after its first request.
const etaByBuild = new Map<string, EtaMemory>();
const progressByBuild = new Map<string, BuildProgress>();

/** The smoothed time left (steadyEta) for one build, the same on every screen. Null: not running, or nothing to measure yet. */
export function buildEta(jobId: string, progress: BuildProgress | null, running: boolean, now = Date.now()): number | null {
  if (!running) { etaByBuild.delete(jobId); return null; }
  if (!progress) return etaByBuild.get(jobId)?.leftMs ?? null;
  const counts = progressCounts(progress);
  const next = steadyEta(etaByBuild.get(jobId) ?? null, estimateLeftMs(progress, counts), now, planKey(counts, progress));
  if (next) etaByBuild.set(jobId, next); else etaByBuild.delete(jobId);
  return next?.leftMs ?? null;
}

/** Keeps a build's newest progress reading (null passes the last one through). */
export function rememberProgress(jobId: string, progress: BuildProgress | null): BuildProgress | null {
  if (progress) progressByBuild.set(jobId, progress);
  return progress ?? progressByBuild.get(jobId) ?? null;
}

/**
 * What the build works on now, for the strip under the Builds hero (owner 2026-12-13: it showed only
 * the first of two pages). "Building page: Home · Building page: Services (4 of 73 steps done)" →
 * pages ["Home", "Services"]. `shown` is how many names fit in `budget` characters; the strip writes
 * "+N more" for the rest instead of a cut word.
 */
export interface WorkingOn { pages: string[]; shown: number; other: string[] }
export function workingOn(detail: string, budget = 40): WorkingOn {
  const text = detail.replace(/\s*\(\d+ of \d+ steps? done\)\s*$/i, '').trim();
  const parts = [...new Set(text.split(' · ').map((part) => part.trim()).filter(Boolean))];
  const pages = [...new Set(parts.map((part) => /^Building page:\s*(.+)$/i.exec(part)?.[1]?.trim()).filter((name): name is string => Boolean(name)))];
  const other = parts.filter((part) => !/^Building page:/i.test(part));
  let shown = 0; let length = 0;
  for (const name of pages) {
    const next = length + (shown ? 2 : 0) + name.length;
    if (shown && next > budget) break;
    shown += 1; length = next;
  }
  return { pages, shown, other };
}

/**
 * The status line, short (owner notes 2026-12-13: with 12 pages at work, the "Building now" bar and the
 * dark panel's "Step N of M: …" line listed "Building page: X" 12 times, over about 5 lines).
 * "Building page: Home · Building page: Services · Building page: About (4 of 73 steps done)" →
 * "Building 3 pages: Home, Services, About (4 of 73 steps done)"; past `budget` characters of names,
 * "+N more". One page, or text with no page in it, stays as it is.
 */
export function shortWorkText(text: string, budget = 40): string {
  if (!/Building page:/i.test(text)) return text;
  const done = /\s*\((\d+ of \d+ steps? done)\)\s*$/i.exec(text)?.[1];
  const work = workingOn(text, budget);
  if (work.pages.length <= 1) return text;
  const more = work.pages.length - work.shown;
  const list = `Building ${work.pages.length} pages: ${work.pages.slice(0, work.shown).join(', ')}${more ? ` +${more} more` : ''}`;
  return [list, ...work.other].join(' · ') + (done ? ` (${done})` : '');
}

/** The whole of it in words, for a tooltip: "Building pages: Home, Services". */
export function workingOnText(work: WorkingOn): string {
  const list = work.pages.length ? `${work.pages.length === 1 ? 'Building page' : 'Building pages'}: ${work.pages.join(', ')}` : '';
  return [list, ...work.other].filter(Boolean).join(' · ');
}

const stageWords: Record<CheckProgress['stage'], string> = {
  sections: 'Comparing sections',
  clicks: 'Testing links and buttons',
  scoring: 'Working out the match',
};

/** "Comparing sections: 9 of 16 pages · about 15 min left". Null without check progress. */
export function checkStageText(progress: CheckProgress | null | undefined): string | null {
  if (!progress || !stageWords[progress.stage]) return null;
  const counts = progress.stage !== 'scoring' && progress.total > 0 ? `: ${Math.min(progress.done, progress.total)} of ${progress.total} pages` : '';
  const eta = progress.etaMin != null && Number.isFinite(progress.etaMin) && progress.etaMin > 0 ? ` · about ${Math.max(1, Math.round(progress.etaMin))} min left` : '';
  return `${stageWords[progress.stage]}${counts}${eta}`;
}

/**
 * The match meter. Hidden until there is a score. While a round runs and the server sends a score so
 * far, it shows that, labelled "so far". The goal is a marker, never a second unlabelled number.
 */
export function matchMeter(job: Pick<Job, 'last_score' | 'score_threshold' | 'status' | 'iteration'> & { checkProgress?: CheckProgress | null }): { value: number; caption: string } | null {
  const progress = job.status === 'qa_running' ? job.checkProgress ?? null : null;
  const goal = `Goal ${Math.round(job.score_threshold * 100)}%`;
  if (progress && progress.scoreSoFar != null && Number.isFinite(progress.scoreSoFar)) {
    const pages = progress.total > 0 && progress.stage !== 'scoring' ? `${Math.min(progress.done, progress.total)} of ${progress.total} pages checked, ` : '';
    return { value: progress.scoreSoFar, caption: `Round ${Math.max(1, job.iteration)}: ${pages}${Math.round(progress.scoreSoFar * 100)}% so far · ${goal}` };
  }
  if (job.last_score == null) return null;
  return { value: job.last_score, caption: `${job.last_score >= job.score_threshold ? 'Goal reached' : goal}${job.iteration > 0 ? ` · after round ${job.iteration}` : ''}` };
}

const TIER_WORD: Record<NonNullable<JobAi['tier']>, string> = { light: 'light model', standard: 'standard model', strongest: 'strongest model' };

export interface CostView {
  spentUsd: number; budgetUsd: number; share: number; warn: boolean; over: boolean;
  ai: { usd: number; capUsd: number | null } | null;
  /** "At this rate about $Z for the whole build" — once a page is done and pages are left. */
  forecastUsd: number | null;
  /** "standard model", while the AI engine works on this build. */
  model: string | null;
}

/** The cost meter's numbers: credits against the budget (what the owner pays) and the AI engine's own cost. */
export function costView(job: Pick<Job, 'cost' | 'running'> & { ai?: JobAi | null }, counts?: Pick<ProgressCounts, 'pagesDone' | 'pagesTotal'> | null): CostView | null {
  if (!job.cost || !(job.cost.budgetUsd > 0)) return null;
  const spent = Math.max(0, job.cost.creditsUsd);
  const share = Math.min(1, spent / job.cost.budgetUsd);
  const forecast = counts && counts.pagesTotal && counts.pagesDone >= 1 && counts.pagesDone < counts.pagesTotal && spent > 0
    ? Math.round((spent / counts.pagesDone) * counts.pagesTotal * 100) / 100
    : null;
  const recent = job.ai?.lastAt != null && Date.now() - job.ai.lastAt < 3 * 60_000;
  return {
    spentUsd: spent, budgetUsd: job.cost.budgetUsd, share, warn: share >= 0.8, over: spent >= job.cost.budgetUsd - 0.005,
    ai: job.ai ? { usd: job.ai.usd, capUsd: job.ai.capUsd } : null,
    forecastUsd: forecast,
    model: job.running && recent && job.ai?.tier ? TIER_WORD[job.ai.tier] : null,
  };
}

/** A build the budget stopped (not the owner, not an error). */
export const isBudgetStop = (job: Pick<Job, 'status' | 'status_detail'>) => ['blocked', 'aborted', 'failed', 'paused'].includes(job.status) && /budget/i.test(job.status_detail ?? '');

/** What can fix a refused start. */
export type StartFix = 'credits' | 'budget' | 'wait' | 'support';

/**
 * A start the server refused when the build was about to run (server/hosted/build-slots.ts
 * holdAtLaunch): the build went back to Draft (or kept its result, for fix rounds). The reason and
 * what fixes it, or null. Refusals saved before the "Could not start: " mark are still found.
 */
export function startRefusal(job: Pick<Job, 'status' | 'status_detail'>): { reason: string; fix: StartFix } | null {
  const detail = (job.status_detail ?? '').trim();
  let reason: string | null = null;
  if (job.status === 'draft' && detail.startsWith('Could not start: ')) reason = detail.slice('Could not start: '.length);
  else if (job.status === 'checked' && detail.startsWith('Fix rounds not started — ')) reason = detail.slice('Fix rounds not started — '.length);
  else if (job.status === 'draft' && /credit|budget|AI limit|paused/i.test(detail)) reason = detail;
  if (!reason) return null;
  const fix: StartFix = /disputed|support/i.test(reason) && !/credit/i.test(reason) ? 'support'
    : /AI limit|AI engine limit|tomorrow/i.test(reason) ? 'wait'
    : /used its whole budget|of its budget left/i.test(reason) ? 'budget'
    : 'credits';
  return { reason, fix };
}

export type PanelTab = 'timeline' | 'compare' | 'issues' | 'code' | 'log' | 'reports';

/** The build chat can take requests: the theme is built (not running) and has been checked once. */
export function chatReady(input: { lastScore: number | null; reports: string[]; running: boolean }): boolean {
  return !input.running && (input.lastScore != null || input.reports.some((name) => /^factory\/(sections|interactions)-\d+\.json$/.test(name)));
}

/**
 * Tabs show only when they have something: while it copies, the main view and Live code; Compare once
 * a check has taken its first pictures; What's still different after the first check result. The build
 * chat has no tab of its own since 2026-12-16: it is the left half of the Live code workspace, on the
 * web and on the desktop (chatReady says when it can take requests).
 */
export function visibleTabs(input: { status: Job['status']; lastScore: number | null; reports: string[]; developer: boolean }): PanelTab[] {
  const checked = input.reports.some((name) => /^factory\/(sections|interactions)-\d+\.json$/.test(name));
  const checking = input.status === 'qa_running' || input.status === 'fixing';
  const tabs: PanelTab[] = ['timeline'];
  if (checked || checking || input.lastScore != null) tabs.push('compare');
  if (checked) tabs.push('issues');
  tabs.push('code');
  if (input.developer) tabs.push('log', 'reports');
  return tabs;
}

/** A running build that waits for its store because another computer builds it with the same account
 *  (D2, 2026-12-15: convergence.ts storeWaitText, "Waiting — another computer (NAME) is building this
 *  store with your account. …"): the short line for the card, else null. */
export function storeWaitLine(detail: string | null | undefined): string | null {
  const match = /^Waiting\s+—\s+(.*?)(?:\.\s|\.?$)/s.exec((detail ?? '').replace(/\s*\([^)]*\)/g, ''));
  if (!match) return null;
  return `Waiting: ${match[1].replace(/\s+with your account$/i, '').trim()}`;
}

/** The newest timeline row of a build that stopped: the status word, why it stopped and what the customer
 *  does now (owner 2026-12-15: "just saying first build failed doesn't do much to the user"). Null while
 *  it runs, and for a build the customer stopped. action "password": the row shows an Enter store
 *  password button that jumps to the box with the field. */
export interface StopRow { label: string; tone: 'warning' | 'destructive'; why: string; todo: string; action: 'password' | null }
export function stopRow(job: Pick<Job, 'status' | 'status_detail' | 'error' | 'needs_store_password' | 'store_password_resume' | 'store_password_rebuild'>, running: boolean): StopRow | null {
  if (running || !['blocked', 'failed'].includes(job.status)) return null;
  const label = job.status === 'blocked' ? 'Paused, needs you' : 'Stopped by an error';
  const tone = job.status === 'blocked' ? 'warning' : 'destructive';
  if (job.needs_store_password) {
    const step = stoppedAtStep(job.status_detail);
    return {
      label, tone, action: 'password',
      why: `${step ? `Stopped at “${step}”. ` : ''}Your store asks visitors for a password, so the build can’t open its pages to check them.`,
      todo: job.store_password_rebuild
        ? 'Enter the store password, then press Save and rebuild. The rebuild starts again from the first step.'
        : job.store_password_resume
        ? 'Enter the store password, then press Save and resume. Everything built so far is kept.'
        : 'Enter the store password, then press Save and run check. Everything built so far is kept.',
    };
  }
  const why = friendlyError(plainDetail(job.status === 'failed' ? job.error || job.status_detail : job.status_detail)) || (job.status === 'blocked' ? 'The build paused.' : 'The build stopped because of an error.');
  const todo = job.status === 'blocked' ? blockedHint(job.status_detail) : 'Press Retry to try again. Everything built so far is kept.';
  return { label, tone, action: null, why, todo };
}

/** Raw server errors ("ENOENT: no such file … theme.zip") in plain words. Plain text passes through. */
export function friendlyError(text: string | null | undefined, context: 'zip' | 'sync' | 'general' = 'general'): string {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  if (/ENOENT|no such file or directory/i.test(raw)) {
    if (/theme\.zip|\.zip\b/i.test(raw) || context === 'zip') return 'The theme zip is made when the build finishes.';
    return context === 'sync' ? 'The draft theme can’t be compared yet: the build hasn’t written these files.' : 'This isn’t ready yet. It appears when the build gets to it.';
  }
  if (/EACCES|EPERM|EBUSY/i.test(raw)) return 'A file was busy. Try again in a minute.';
  if (/ECONNREFUSED|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up/i.test(raw)) return 'The store didn’t answer. Try again in a minute.';
  if (/^HTTP 5\d\d$/.test(raw)) return 'Something went wrong on our side. Try again in a minute.';
  // Never a server path: "/var/lib/…/x.json" or "C:\builds\…".
  return raw.replace(/(?:[A-Za-z]:\\|\/(?:var|opt|home|root|tmp|usr|srv)\/)[^\s'"`)]+/g, 'a build file');
}
