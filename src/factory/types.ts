import { brand, isHosted } from '../hosted/mode';

export type JobStatus =
  | 'draft' | 'queued' | 'scaffolding' | 'cloning' | 'qa_running' | 'fixing'
  | 'converged' | 'exhausted' | 'blocked' | 'aborted' | 'failed' | 'paused' | 'canceled' | 'checked';

export const TERMINAL: JobStatus[] = ['converged', 'exhausted', 'aborted', 'failed', 'canceled'];

export interface Job {
  id: string; name: string; slug: string; workspace_path: string; react_url: string; store_url: string;
  prefix: string; dev_theme_name: string; autoswap: boolean; auto_qa: boolean; qa_mode: string;
  status: JobStatus; status_detail: string | null; iteration: number; max_iterations: number;
  score_threshold: number; last_score: number | null; score_history: Array<{ iter: number; score: number; at: string }>;
  error: string | null; created_at: string; updated_at: string; started_at: string | null; finished_at: string | null;
  running: boolean;
  /** The check saw only the store's password page (server: needsStorePassword): ask for the password. */
  needs_store_password?: boolean;
  /** The password stop came from a build step: saving the password resumes the build (not a check). */
  store_password_resume?: boolean;
  /** The password stop came from Rebuild: saving the password starts the rebuild. */
  store_password_rebuild?: boolean;
  /** Web: the cost estimate (server/hosted/estimate-flow.ts estimateView): credits only. */
  estimate?: JobEstimate;
  /** The time the build really ran: its sessions added up, pauses left out (server/factory/run-time.ts).
   *  Missing on older servers: then runDurationMs falls back to start → end. */
  run_ms?: number | null;
  /** Hosted mode: credits this build has used so far, against its budget. */
  cost?: { creditsUsd: number; budgetUsd: number; live: boolean };
  /** How the customer gets the theme. 'download' (web only): the build runs on a Manasites build store
   *  and the customer downloads the theme zip + setup pack; `store_url` is then that build store, which
   *  the customer must never be sent to. Missing on older servers = 'store'. */
  delivery?: 'store' | 'download';
  /** While a check runs: its stage and counts (server, when it sends them). */
  checkProgress?: import('./panelModel').CheckProgress | null;
  /** The AI engine's own spend on this build (GET /jobs/:id only). */
  ai?: import('./panelModel').JobAi | null;
  /** Set for builds without a live link (they compare against the uploaded files): show this, not react_url. */
  referenceLabel?: string | null;
}

/** A build the customer downloads as a theme zip (no store of theirs). */
export const isDownloadJob = (job: Pick<Job, 'delivery'> | null | undefined) => job?.delivery === 'download';

export interface Iteration {
  id: string; job_id: string; iteration: number; kind: 'clone' | 'qa' | 'fix'; status: string;
  score: number | null; breakdown: Record<string, unknown> | null; report_path: string | null; log_path: string | null;
  started_at: string; finished_at: string | null;
}

/** Per-iteration QA subscores — ride inside Iteration.breakdown.subscores since wave 3. */
export interface QaSubscores { presence: number | null; text: number | null; interaction: number | null }

/** One defect from the deterministic QA reports (sections-<iter>.json / interactions-<iter>.json). */
export interface QaIssue { id: string; kind: string; page: string; title: string; detail?: string }

/** Shape of qa/reports/factory/sections-<iter>.json (issues are all scoring). */
export interface SectionsReport { presence?: number; text?: number; issues?: QaIssue[]; pages?: unknown[] }
/** Shape of qa/reports/factory/interactions-<iter>.json (issues scoring, informational separate). */
export interface InteractionsReport { interaction?: number; issues?: QaIssue[]; informational?: QaIssue[]; pages?: unknown[] }

export interface QaSelftestResult { ok: boolean; score: number | null; subscores: QaSubscores | null; log: string; error?: string }

/** A saved store (006): secrets are encrypted server-side and never echoed — this is the
 *  public, safe-to-render shape returned by GET /api/factory/stores. */
export interface FactoryStore {
  id: string; label: string; shop_domain: string; client_id: string;
  has_storefront_password: boolean; created_at: string; updated_at: string;
}

export interface CredCheckResult {
  ok: boolean; detail?: string; shopName?: string | null;
  scopes?: { required: Array<{ scope: string; granted: boolean }>; recommended: Array<{ scope: string; granted: boolean }> };
  /** Old screens only (canary: true): the theme write permission, read from the granted scopes. Nothing is written. */
  push?: { ok: boolean; detail: string };
}

const ISSUE_KIND_META: Record<string, { label: string; tone: 'destructive' | 'warning' | 'secondary' | 'info' }> = {
  missing_page: { label: 'Missing page', tone: 'destructive' },
  missing_section: { label: 'Missing section', tone: 'destructive' },
  text_drift: { label: 'Text drift', tone: 'warning' },
  extra_section: { label: 'Extra section', tone: 'secondary' },
  missing_interaction: { label: 'Missing interaction', tone: 'destructive' },
  interaction_target: { label: 'Wrong target', tone: 'warning' },
  interaction_noop: { label: 'Dead control', tone: 'warning' },
  extra_interaction: { label: 'Extra interaction', tone: 'secondary' },
  coverage_gap: { label: 'Coverage gap', tone: 'secondary' },
  catalog_unseeded: { label: 'Catalog unseeded', tone: 'warning' },
};

/** Badge label/tone for a QA issue kind; unknown kinds degrade to a readable info badge. */
export function issueKindMeta(kind: string): { label: string; tone: 'destructive' | 'warning' | 'secondary' | 'info' } {
  return ISSUE_KIND_META[kind] ?? { label: kind.replace(/_/g, ' '), tone: 'info' };
}

export type BotModel = 'opus' | 'sonnet' | 'haiku';

/** How the wizard collects the Shopify app's Client ID + Secret. 'managed' drives Manasites'
 *  own built-in browser (easy mode); the others are the expert wizard's options. */
export type CollectionMethod = 'llm' | 'managed' | 'scripted' | 'bookmarklet' | 'partnerapi' | 'manual';

// ---------- Easy mode ("do it for me") ----------

/** Result of GET /api/factory/shopify-login — is the built-in browser signed in to Shopify? */
export interface LoginStatus { signedIn: boolean; checkedAt: number; url: string | null; detail: string; browserAvailable: boolean }

export type Framework = 'next' | 'vite' | 'cra' | 'remix' | 'gatsby' | 'astro' | 'html' | 'unknown';
/** kind 'static': plain HTML/CSS/JS (served as it is); 'node': a JS project. buildScript: "build" when it has one. */
export interface ProjectInfo { root: string; name: string | null; framework: Framework; devScript: string | null; pages: string[]; hasNodeModules: boolean; kind?: 'static' | 'node'; buildScript?: string | null; needsLink?: boolean }
export interface UploadResult { intakeId: string; reactFilesPath: string; info: ProjectInfo }

export type PreviewPhase = 'queued' | 'installing' | 'starting' | 'capturing' | 'done' | 'failed' | 'stopped';
export type ActivityKind = 'step' | 'cmd' | 'net' | 'out' | 'ok' | 'err' | 'info';
export interface ActivityEvent { at: number; kind: ActivityKind; text: string }
export type PreviewStageId = 'prepare' | 'install' | 'start' | 'check' | 'capture';
export interface PreviewStage { id: PreviewStageId; label: string; state: 'pending' | 'active' | 'done' | 'failed' | 'skipped'; startedAt: number | null; endedAt: number | null }
export interface PreviewRun { id: string; phase: PreviewPhase; source: { path?: string; url?: string }; keepAlive: boolean; url: string | null; log: string[]; events?: ActivityEvent[]; stages?: PreviewStage[]; error: string | null; elapsedSec: number; hasScreenshot: boolean }

export type EasyStepId = 'signin' | 'store' | 'app' | 'keys' | 'test' | 'site' | 'clone';
export type EasyStepState = 'pending' | 'active' | 'done' | 'failed' | 'skipped';
export interface EasyStep { id: EasyStepId; label: string; state: EasyStepState; detail: string | null }
export interface EasyRun {
  id: string; phase: 'running' | 'needs_login' | 'done' | 'failed' | 'canceled';
  storeName: string; siteUrl: string | null; reactFilesPath: string | null; intakeId: string | null;
  shop: string | null; jobId: string | null; error: string | null; liveSiteId: string | null;
  steps: EasyStep[]; startedAt: number; updatedAt: number;
  /** 'scripted' = Manasites' own browser window (default); 'llm' = the AI bot in your Chrome. */
  method?: 'scripted' | 'llm';
}
/** Read-only check: which Shopify login the Manasites window uses, and does it list this store? */
export interface StoreAccess { shop: string; access: 'yes' | 'no' | 'signed-out' | 'unknown'; account: string | null; storeName: string | null; reason?: 'window-open' | 'busy' | 'launch-failed' | 'timeout'; checkedAt: number }
export interface EasyStatus { run: EasyRun | null; collector: { running: boolean; log: Array<{ at: number; text: string; kind?: 'thought' | 'action' | 'system' }> } }

/** Friendly framework label for the confirmation screen. */
export const FRAMEWORK_LABEL: Record<Framework, string> = {
  next: 'Next.js', vite: 'Vite + React', cra: 'Create React App', remix: 'Remix', gatsby: 'Gatsby', astro: 'Astro', html: 'plain HTML and CSS', unknown: 'a JavaScript project',
};

/** What runs the builds: the Claude Code CLI, or Manasites Engine (our agent on the Claude API). Its id
 *  is "manasites" since 2026-12-06 (it was "themebot"; the server reads saved settings in either). */
export type BuildEngine = 'claude-code' | 'manasites';
/** Manasites Engine in either spelling (an app server from before 2026-12-06 sends "themebot"). */
export const isManasitesEngine = (value: string | null | undefined) => value === 'manasites' || value === 'themebot';

export interface FactorySettings {
  /** Which engine builds (hosted mode: always Manasites Engine). */
  buildEngine?: BuildEngine;
  /** Manasites Engine: the most one build may spend on the Claude API, in USD. */
  engineBudgetUsd?: number;
  cloneModel: BotModel; collectorModel: BotModel;
  /** Pages one build works on side by side (Manasites Cloud builds), 1–4. */
  pageConcurrency: number;
  concurrency: number; launchStaggerSec: number; inactivityTimeoutMin: number; cloneTimeoutMin: number;
  fixTimeoutMin: number; qaTimeoutMin: number; defaultMaxIterations: number; defaultScoreThreshold: number;
  scoreWeights: { presence: number; text: number; interaction: number };
  noProgressEpsilon: number; earlyStopOnNoProgress: boolean; pauseQueueOnUsageLimit: boolean;
  keepIterations: number; secretScrub: boolean; extraAllow: string[];
  /** One-time "check in my Chrome" setup (Chrome + Claude extension + sign-ins) confirmed by the user. */
  browserQaSetup: { done: boolean; doneAt: string | null };
}

/** How Manasites checks its work. */
export type QaEngine = 'playwright' | 'headed' | 'chrome';

export interface SchedulerStatus { running: string[]; queuePaused: boolean; queuePausedReason: string | null; }

export interface SettingsResponse {
  settings: FactorySettings;
  locked: Record<string, boolean>;
  scheduler?: SchedulerStatus;
  paths?: { workspaceRoot: string; claudePath: string; playwrightRoot: string };
}

export const STATUS_META: Record<JobStatus, { label: string; tone: 'info' | 'success' | 'warning' | 'destructive' | 'secondary' }> = {
  draft: { label: 'Draft', tone: 'secondary' },
  queued: { label: 'Waiting to start', tone: 'secondary' },
  scaffolding: { label: 'Preparing', tone: 'info' },
  cloning: { label: 'Building', tone: 'info' },
  qa_running: { label: 'Checking', tone: 'info' },
  fixing: { label: 'Fixing differences', tone: 'info' },
  converged: { label: 'Done', tone: 'success' },
  exhausted: { label: 'Needs a look', tone: 'warning' },
  blocked: { label: 'Paused, needs you', tone: 'warning' },
  aborted: { label: 'Stopped', tone: 'destructive' },
  failed: { label: 'Failed', tone: 'destructive' },
  paused: { label: 'Paused by you', tone: 'secondary' },
  // The action is "Stop" everywhere; "Stopped" alone is the build that refused to go on (aborted).
  canceled: { label: 'Stopped by you', tone: 'secondary' },
  checked: { label: 'Checked', tone: 'info' },
};

const ACTIVE: JobStatus[] = ['scaffolding', 'cloning', 'qa_running', 'fixing'];
/** The build is working right now (or its run is still winding down). */
export const isBuilding = (job: Pick<Job, 'status' | 'running'>) => Boolean(job.running) || ACTIVE.includes(job.status);

/** The stat tiles on Builds. Every status belongs to exactly one, so the numbers add up to the cards.
 *  A build the owner stopped is not "Finished": it has its own tile, Stopped. */
export type StatGroup = 'running' | 'queued' | 'converged' | 'stopped' | 'attention';
const STAT_GROUP: Record<JobStatus, StatGroup> = {
  scaffolding: 'running', cloning: 'running', qa_running: 'running', fixing: 'running',
  queued: 'queued', paused: 'queued',
  converged: 'converged', checked: 'converged',
  canceled: 'stopped',
  draft: 'attention', blocked: 'attention', exhausted: 'attention', failed: 'attention', aborted: 'attention',
};
export const statGroup = (status: JobStatus): StatGroup => STAT_GROUP[status] ?? 'attention';

/** Which actions a build offers — one set of rules for the card menu and the panel (the server checks the same). */
export function buildActions(job: Pick<Job, 'status' | 'running'>) {
  const idle = !job.running;
  return {
    start: job.status === 'draft',
    pause: Boolean(job.running) || job.status === 'queued',
    /** Paused (by you, or waiting for you): carries on from where it stopped. */
    resume: idle && ['paused', 'blocked'].includes(job.status),
    /** Ended without finishing: tries again from where it stopped. */
    retry: idle && ['exhausted', 'failed', 'aborted'].includes(job.status),
    /** Finished or stopped: starts over from the first step (Resume covers paused builds). */
    rebuild: idle && ['canceled', 'converged', 'exhausted', 'failed', 'aborted', 'checked'].includes(job.status),
    stop: !TERMINAL.includes(job.status),
    remove: TERMINAL.includes(job.status) || job.status === 'paused',
  };
}

/** Deep link: "#builds/<id>" names the build whose panel is open (the panel keeps it in step). */
export function buildIdFromHash(hash: string): string | null {
  const match = /^#builds\/([^/?#&]+)$/.exec(hash);
  if (!match) return null;
  try { return decodeURIComponent(match[1]); } catch { return null; }
}

/** The Rebuild confirmation — the same on the card menu and in the panel. */
// What Rebuild keeps and what starts again (owner 2026-12-14 saw a full file tree right after Rebuild
// and asked why): scheduler.ts rebuild() keeps the theme files and the draft theme on purpose.
export const rebuildText = (job?: Pick<Job, 'delivery'> | null) => (isDownloadJob(job)
  ? 'Manasites starts this build again from the first step. Kept: the theme files from the last run. The new run checks the pages already built and writes them again only where they need it. It can use what is left of its budget, and its earlier rounds are cleared from the timeline. When it finishes, you download the new theme zip.'
  : isHosted()
  ? 'Manasites starts this build again from the first step, in the same store. Kept: the theme files and the draft theme from the last run. The new run checks the pages already built and writes them again only where they need it. It can use what is left of its budget, and its earlier rounds are cleared from the timeline.'
  : 'Manasites starts this build again from the first step, on the same store with the same connection. Kept: the theme files and the draft theme from the last run. The new run checks the pages already built and writes them again only where they need it. The last run’s reports stay in the project folder; its rounds are cleared from this timeline.');

/** "under 1 min", "12 min", "1 h 5 min" — the one way build times are written. */
/** A build's speed (server/factory/build-speed.ts, desktop only): pages at the same time. */
export interface BuildSpeed {
  /** The build's chosen speed (its own, else the Settings default). */
  pages: number;
  /** true: chosen on the card or the review screen; false: the Settings default. */
  own: boolean;
  defaultPages: number;
  /** What it runs now: one fewer while the AI engine is busy (until slowedUntil). */
  effective: number;
  slowedUntil: number | null;
  max: number;
  /** Total memory of this computer and the speed it has the memory for. */
  memory: { totalGb: number; recommended: number; needsGb: Record<number, number> };
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(Math.max(0, ms) / 60_000);
  if (minutes < 1) return 'under 1 min';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** How long the latest run took (or has taken so far). A run that is not going stopped at its last change. */
export function runDurationMs(job: Pick<Job, 'status' | 'running' | 'started_at' | 'created_at' | 'finished_at' | 'updated_at' | 'run_ms'>, now = Date.now()): number {
  // The server's figure leaves out the days a build sat paused or stopped (owner 2026-12-09: "99 hours?!").
  if (typeof job.run_ms === 'number') return Math.max(0, job.run_ms);
  const start = new Date(job.started_at ?? job.created_at).getTime();
  const end = job.finished_at ? new Date(job.finished_at).getTime() : isBuilding(job) ? now : new Date(job.updated_at).getTime();
  return Math.max(0, end - start);
}

/** Turn scheduler/runner wording into a sentence a store owner understands. */
/** The step a build stopped at, from the AI's stop note ("# BLOCKED: Services page check (verify-services) | …"):
 *  "Services page check". Empty when the text is not a stop note. */
export function stoppedAtStep(detail: string | null | undefined): string {
  const match = /^\s*#+\s*BLOCKED\b:?\s*([^|\n]*)/i.exec(detail ?? '');
  return match ? match[1].replace(/\s*\([a-z0-9:_-]+\)\s*$/i, '').replace(/[*`#]/g, '').trim() : '';
}

/** The AI's stop note in one or two plain sentences: no markdown, no step ids, no URLs or file lists
 *  (owner 2026-12-15: the raw note told the customer nothing). */
function plainStopNote(detail: string): string {
  const step = stoppedAtStep(detail);
  const parts = detail.split(/\s*\|\s*/).slice(1).map((part) => part.trim()).filter((part) => part && !/^[-*]\s/.test(part) && !/https?:\/\//.test(part));
  let why = (parts.find((part) => /^\**\s*(?:Blocker|Reason|Why)\b/i.test(part)) ?? parts[0] ?? '')
    .replace(/^\**\s*(?:Blocker|Reason|Why)\s*:?\s*\**\s*:?\s*/i, '').replace(/[*`#]/g, '').trim();
  if (why) why = `${why.charAt(0).toUpperCase()}${why.slice(1)}${/[.!?]$/.test(why) ? '' : '.'}`;
  if (step && why) return `Stopped at “${step}”. ${why}`;
  return step ? `Stopped at “${step}”.` : why || 'The build stopped.';
}

export function plainDetail(detail: string | null | undefined): string {
  if (!detail) return '';
  if (/^\s*#+\s*BLOCKED\b/i.test(detail)) return plainStopNote(detail);
  const pct = (value: string) => `${value.replace(/\.0$/, '')}%`;
  const rounds = (count: string) => `${count} round${count === '1' ? '' : 's'}`;
  return detail
    // Desktop: the build goes on by itself a minute after the limit opens again (scheduler.ts resumeWhenOpen).
    .replace(/^AI plan limit reached — resets at (\S+)$/, (_all, at: string) => (Number.isNaN(Date.parse(at)) ? 'Paused: your AI plan’s usage limit is reached.' : `Paused: your AI plan’s usage limit is reached. It opens again at ${resetTime(Date.parse(at))} and the build goes on by itself.`))
    // "AI busy" (429 / 529): the AI service, not the plan (convergence.ts busyStopText).
    .replace(/^AI engine busy — tries again at (\S+)$/, (_all, at: string) => (Number.isNaN(Date.parse(at)) ? 'Paused: the AI engine is busy right now.' : `Paused: the AI engine is busy right now. The build tries again by itself at ${resetTime(Date.parse(at))}.`))
    .replace(/^AI engine busy — press Resume in a few minutes$/, 'Paused: the AI engine is busy right now. Press Resume in a few minutes.')
    .replace(/^Usage limit reached — retry later$/, 'Paused: your AI plan’s usage limit is reached.')
    .replace(/CLI stalled:\s*no CLI activity for (\d+)m/i, 'Paused: nothing happened for $1 minutes')
    .replace(/no CLI activity for (\d+)m/i, 'nothing happened for $1 minutes')
    .replace(/^(?:CLI|Fix session) stalled:\s*wall-clock cap (\d+)m exceeded/i, 'Paused: this step ran longer than $1 minutes')
    .replace(/Headless \/clone-theme run in progress/i, 'Building the theme…')
    .replace(/^Building with (?:ThemeBot|Manasites) Cloud/, 'Building the theme')
    // Waiting for a server slot or a build store (server: "Waiting for a free build slot (2nd in line).
    // It starts by itself.", server/hosted/build-slots.ts waitText) — the owner's words, kept.
    .replace(/^Waiting for a free build slot\b[.…]*\s*(.*)$/is, (_all, rest: string) => {
      // "It starts by itself" is already said on the "What to do" line.
      const extra = rest.replace(/\bIt starts by itself\b[.…]?/i, '').trim().replace(/^\((.*)\)$/s, '$1').replace(/[.…]+$/, '').replace(/^\((.*)\)$/s, '$1');
      return `Waiting for a free build slot${extra ? ` (${extra})` : ''}`;
    })
    .replace(/Waiting for a free slot/i, 'Waiting for its turn to start')
    .replace(/^Re-queued$/, 'Waiting for its turn to start')
    .replace(/^Canceled by user$/, 'Anything already built on the draft theme is kept.')
    // The button for a paused/interrupted build says Resume, not Retry.
    .replace(/Interrupted by server (restart|shutdown) — press Retry to resume/i, `Paused because ${brand()} restarted`)
    .replace(/Paused by user — press Retry to resume/i, 'Paused by you')
    // How a build ended, without the checker's vocabulary.
    .replace(/^Clone complete — QA skipped \(auto-QA off\)/, 'Theme built — automatic checking was off')
    // A check round of the build's own loop: "Iteration 1/5 — running QA comparison".
    .replace(/^Iteration (\d+)\/(\d+)\s*[—-]\s*running (?:QA|checking) comparison\.?$/i, 'Checking round $1 of $2')
    .replace(/^(?:Iteration (\d+)\/(\d+)|Fix round (\d+) of (\d+))\s*[—-]\s*fixing (\d+) issue\(s\)/i, (_all, a?: string, b?: string, c?: string, d?: string, count?: string) => `Fixing, round ${a ?? c} of ${b ?? d}: ${count} difference${count === '1' ? '' : 's'}`)
    .replace(/^Iteration (\d+)\/(\d+)\b/i, 'Round $1 of $2')
    .replace(/^Converged at ([\d.]+)% after (\d+) iteration\(s\)/, (_all, score: string, count: string) => `Done — ${pct(score)} match after ${rounds(count)}`)
    .replace(/^Iterations exhausted at ([\d.]+)% \(< (\d+)%\)\./, (_all, score: string, goal: string) => `Stopped at ${pct(score)} match (goal ${goal}%): no fix rounds left.`)
    .replace(/^Stopped: two consecutive score regressions \(now ([\d.]+)%\) — manual review needed\./, (_all, score: string) => `Stopped: the match got worse twice in a row (now ${pct(score)}). Have a look at the differences.`)
    .replace(/^Stopped: score stalled at ([\d.]+)% for two iterations\./, (_all, score: string) => `Stopped: the match stayed at ${pct(score)} for two rounds.`)
    .replace(/\s*Report: .*?(?= · |$)/, (all) => (isHosted() ? '' : all))
    .replace(/\biterations?\b/g, (word) => (word === 'iteration' ? 'round' : 'rounds'))
    .replace(/^QA failed:\s*QA capture failed\s*[—-]\s*/i, 'The check couldn’t run: ')
    .replace(/\bCLI\b/g, 'build session')
    .replace(/\bQA\b/g, 'checking')
    // Old builds keep their stored text, and the Cloud says ThemeBot until it is redeployed.
    .replace(/\b(?:ThemeBot|Vibeport)\b/g, 'Manasites');
}

/**
 * The second line under a paused ("blocked") build: what it means and what to do. A failed check
 * capture is about the website or the store not loading — not "everything is fine".
 */
export function blockedHint(detail: string | null | undefined): string {
  const text = detail ?? '';
  // The first line already says to raise the budget, then press Resume.
  if (/budget/i.test(text)) return 'Everything built so far is kept.';
  if (/QA capture failed/i.test(text)) {
    return `${brand()} couldn’t load your website or the store to compare them — one may be down, behind a password, or showing a blank page. Open both in your browser, then press Resume. Nothing built so far is lost.`;
  }
  if (/\b(Manasites|Manasites)\b|reach its servers|slow down/i.test(text)) {
    return 'Everything built so far is kept. Press Resume once this is sorted — the build carries on from the step where it stopped.';
  }
  if (/^QA failed:/i.test(text)) {
    return isHosted()
      ? 'The check couldn’t run. Press Resume to try again. Nothing built so far is lost.'
      : 'The check couldn’t run on this computer. Press Resume to try again — if it keeps happening, run the QA self-test in Settings. Nothing built so far is lost.';
  }
  return 'Everything built so far is kept. Press Resume to carry on from where it stopped.';
}

/** Status of one round, in plain words. */
export function plainRoundStatus(status: string): string {
  const map: Record<string, string> = {
    running: 'in progress', interrupted: `stopped part-way (paused or ${brand()} restarted)`, killed: 'stopped (paused)', succeeded: 'done', failed: 'failed', timed_out: 'stopped — nothing happened for too long',
    aborted: 'stopped', canceled: 'stopped by you', regressed: 'got worse than the round before', blocked: 'paused, needs you',
  };
  return map[status] ?? status.replace(/_/g, ' ');
}

/** Developer mode (Connections page) reveals terminal/browser/log tools. Never online (hosted mode). */
export const isDeveloperMode = () => { if (isHosted()) return false; try { return localStorage.getItem('manasites-developer-mode') === '1'; } catch { return false; } };

/** "Check in a real browser" needs the one-time Claude-in-Chrome setup only on Claude Code: Manasites
 *  Engine (and so every hosted build) brings its own headless browser. */
export const chromeSetupNeeded = (settings: FactorySettings | null | undefined) => (isHosted() || isManasitesEngine(settings?.buildEngine) ? false : !settings?.browserQaSetup?.done);
/** True when the "check in a browser" option runs on Manasites Engine's own browser. */
export const engineHasBrowser = (settings: FactorySettings | null | undefined) => isHosted() || isManasitesEngine(settings?.buildEngine);

/** Live code: theme files the build changed (see GET /jobs/:id/code). */
export interface LiveCodeFile { path: string; mtime: number; size: number; content: string; truncated: boolean }
export interface LiveCodeResponse { files: LiveCodeFile[]; recent: Array<{ path: string; mtime: number; size: number }>; total: number; now: number }

/** Build progress (GET /jobs/:id/progress): the plan against what exists on disk. */
export interface BuildProgress {
  step: { n: string; label: string } | null;
  planned: boolean;
  /** `sections`: the section files the page's template uses that exist, in order (newer servers). */
  pages: Array<{ route: string; name: string; planned: number; built: number; hasTemplate: boolean; sections?: string[] }>;
  totals: { pagesPlanned: number; pagesStarted: number; pagesDone: number; sectionsPlanned: number; sectionsBuilt: number; changedThisRun: number };
  files: Record<string, number>;
  startedAt: number; elapsedMs: number; etaMs: number | null;
  /** The time the build really ran, pauses left out (the timer and the pace). Missing on older servers. */
  activeMs?: number;
  /** What the build has cost: hosted — credits; desktop on Manasites Engine — Claude API dollars. */
  cost?: { kind: 'credits' | 'engine'; usd: number; budgetUsd: number | null; live: boolean } | null;
  /** Manasites Cloud builds: the real step list the Cloud planned (ids, titles, states — never prompts). */
  steps?: BuildStep[];
  /** Step builds after Rebuild: routes of pages already built in the last run (qa/state/already-built.json). */
  kept?: string[];
  /** What the build is doing or waiting on right now; null when no session runs. */
  live?: LiveStatus | null;
  stepTotals?: { done: number; total: number };
}

/** What a running build is doing or waiting on (server/factory/live-status.ts). */
export type LiveState = 'working' | 'running_command' | 'waiting_jobs' | 'waiting_ai_limit' | 'quiet';
export interface LiveTask { id: string; kind: 'helper' | 'command'; label: string; startedAt: number; lastLine: string | null; lastAt: number }
export interface LiveStatus {
  state: LiveState; since: number; lastActivityAt: number; sessions: number;
  tasks: LiveTask[];
  /** Helpers and jobs that finished in the sessions still running (newer servers). */
  tasksDone?: number;
  command: { label: string; since: number } | null;
  aiLimit: { status: string; window: string | null; utilization: number | null; resetsAt: number | null } | null;
  shopify: { since: number; lastAt: number; count: number } | null;
}

/** "6:00 AM" (today) or "Tue 6:00 AM": when an AI plan window opens again. */
export function resetTime(at: number, now = Date.now()): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return date.toDateString() === new Date(now).toDateString() ? time : `${date.toLocaleDateString([], { weekday: 'short' })} ${time}`;
}

/**
 * The build panel's one-line answer to "what is it doing right now?", and its tone: 'ok' (working,
 * or a normal wait — nothing to do), 'wait' (waiting on something outside the build), 'stuck'
 * (nothing has happened for a while — the panel offers what to do).
 */
export function liveSentence(live: LiveStatus, now = Date.now()): { text: string; tone: 'ok' | 'wait' | 'stuck' } {
  const forTime = (since: number) => formatDuration(now - since);
  const helpers = live.tasks.filter((task) => task.kind === 'helper').length;
  const commands = live.tasks.length - helpers;
  const what = [helpers ? `${helpers} helper${helpers === 1 ? '' : 's'}` : '', commands ? `${commands} background job${commands === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  switch (live.state) {
    case 'waiting_ai_limit':
      return { tone: 'wait', text: live.aiLimit?.resetsAt
        ? `Your AI plan’s usage limit is reached. It opens again at ${resetTime(live.aiLimit.resetsAt, now)}. Everything built is kept.`
        : 'Your AI plan’s usage limit is reached. Everything built is kept.' };
    case 'running_command':
      return { tone: 'ok', text: `Running: ${live.command?.label ?? 'a command'} · ${forTime(live.since)}` };
    case 'waiting_jobs':
      return { tone: 'ok', text: `Waiting for ${what || 'background work'} to finish · ${forTime(live.since)}. Nothing for you to do.` };
    case 'quiet':
      return { tone: 'stuck', text: `Nothing has happened for ${forTime(live.lastActivityAt)} and nothing is running. The build may be stuck.` };
    default:
      return { tone: 'ok', text: what ? `Working, with ${what} · ${forTime(live.since)}` : `Working · ${forTime(live.since)}` };
  }
}

export type BuildStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
/** `startedAt` / `endedAt`: the server's clock (ms) when the step last started and ended (newer servers). */
export interface BuildStep { id: string; kind: string; title: string; status: BuildStepStatus; page?: string; startedAt?: number; endedAt?: number }

/** GET /api/factory/jobs/:id/export — the theme zip for Shopify's "Upload zip file". */
export type ThemeExportState =
  | { state: 'idle' }
  | { state: 'running'; startedAt?: number; done?: number }
  | { state: 'done'; result: { bytes: number; files: number; themeName: string; warnings: string[]; exportedAt: number; fileName: string; setup: { bytes: number; pages: number; menus: number; products: number; posts: number; images: number; missingImages: string[] } | null; setupError?: string } }
  | { state: 'error'; error: string; at: number };

/** A web build's cost estimate (credits). `estimate`: after planning when there is one, else the one
 *  shown at the start. `live`: used / to go during the page steps. `question`: "bigger than we counted". */
export interface JobEstimate {
  estimate: { stage: 'upload' | 'typical' | 'plan'; pages: number; sure: boolean; aboutUsd: number; atMostUsd: number } | null;
  fixRound: { aboutUsd: number; atMostUsd: number } | null;
  live: { usedUsd: number; toGoUsd: number | null; pagesDone: number; pagesTotal: number; above: boolean } | null;
  question: { fromAtMostUsd: number; toAtMostUsd: number } | null;
  autoBudget: boolean; promise: boolean;
}
