// The build map (build panel, 2026-12-06): a quiet "console" view of a build, drawn from real data
// only. This file is the pure part: data in, view model out. BuildMapConsole.tsx draws it; the tests in
// tests/build-map.test.ts hold it to its rules:
//   - every number comes from the server (progress, live status, check reports, iterations);
//   - a value that is not known is left out (null), never guessed;
//   - the map's size is capped, so a 100-section site stays light.
//
// Sources: GET /jobs/:id/progress (steps with their times, pages, files, live helpers, cost), the job
// (status, check progress), its iterations (check and fix rounds), the check reports
// (factory/sections-N.json, factory/interactions-N.json) and Live code's recent files.
import { ISSUE_PRIORITY, sectionOf, type InteractionsFile, type SectionsFile, type SectionsPage } from './match';
import { issueKey, pageLabel, plainIssue } from './differences';
import { checkStageText, isNotFoundName, progressCounts, shortWorkText, type CheckProgress, type ProgressCounts } from './panelModel';
import type { BuildProgress, BuildStep, Iteration, Job, JobStatus, QaIssue } from './types';

// ---------------------------------------------------------------------------------------------
// Limits

/** Section rows on the whole map (wide screens). */
export const MAX_ROWS = 120;
/** Rows for one page: at most this many (more sections share a row). */
export const MAX_ROWS_PER_PAGE = 10;
/** Page blocks on wide screens; phones show fewer (NARROW_PAGES). */
export const MAX_PAGES = 24;
export const NARROW_PAGES = 6;
/** Glyphs in one section row: two lines of texture (CSS wraps them and cuts what does not fit). */
export const ROW_GLYPHS = 96;
/** Glyphs in one theme-files row (one line). */
export const FILE_GLYPHS = 40;
/** "At work" rows before "and N more". */
export const TASKS_SHOWN = 4;
/** Difference rows before "and N more". */
export const DIFFS_SHOWN = 6;
/** Check rounds the map reads (the newest ones). */
export const CHECK_ROUNDS_READ = 3;
/** A file counts as "just changed" (its row flashes) for this long. */
export const RECENT_MS = 9000;

// ---------------------------------------------------------------------------------------------
// Types

export type StageState = 'done' | 'active' | 'pending' | 'failed' | 'skipped';
export interface MapStage {
  id: string;
  label: string;
  /** What the stage is, in a few words (tooltip and screen readers). */
  hint: string;
  state: StageState;
  /** Time spent in the stage (ms), from real start and end times; null when not known. */
  ms: number | null;
  /** The time is still running (it ticks on the screen). */
  ticking: boolean;
  /** "3/6" for Pages, "round 2" for Check. */
  count: string | null;
}

export type RowState = 'planned' | 'built' | 'active' | 'diff' | 'passed';
export interface MapRow {
  key: string;
  state: RowState;
  /** Braille texture (decoration; its colour and density carry the state). */
  glyphs: string;
  /** A file of this row changed in the last few seconds (Live code): the row flashes once. */
  flash: number | null;
  /** "D2" when a difference sits on this row. */
  label: string | null;
  /** The work head moves along this row (the page being written now). */
  spark: boolean;
}

export interface PageRegion {
  kind: 'page';
  key: string;
  /** The page's name, cut from the left when long ("…ollection-page"). */
  label: string;
  title: string;
  route: string;
  /** "3/4": sections built of planned. */
  count: string;
  state: 'planned' | 'started' | 'done' | 'active' | 'diff' | 'passed';
  rows: MapRow[];
  /** Sections one row stands for (1 unless the page is big). */
  perRow: number;
  /** "D1 D3 +2" labels of the page's open differences. */
  diffs: string[];
  moreDiffs: number;
  /** "skipped for now" / "will try again", from its page step. */
  note: string | null;
  /** Hidden on phones (the map shows fewer blocks there). */
  narrowHidden: boolean;
}

export interface FilesRow { dir: string; count: number; glyphs: string; lit: number; flash: number | null }
export interface FilesRegion { kind: 'files'; key: 'files'; label: string; total: number; rows: FilesRow[] }

export interface MapCounter { id: string; value: string; label: string; title?: string }

export interface TaskRow { id: string; kind: 'helper' | 'command'; label: string; lastLine: string | null; ms: number }

export type DiffState = 'found' | 'fixing' | 'tried' | 'fixed';
export interface DiffRow { id: string; label: string; state: DiffState; page: string; text: string }

export interface BuildMapView {
  title: string;
  /** "store build" or "theme zip". */
  target: string;
  status: { word: string; tone: 'live' | 'rest' | 'warn' | 'done' };
  /** Elapsed time: of this run while it runs, of the last run when it rests. */
  timer: { ms: number; ticking: boolean; label: string } | null;
  /** One line under the header (the step it is on, or what to do next). */
  line: string;
  /** Pages (or steps) done, 0–1, for the thin bar. */
  share: number;
  stages: MapStage[];
  regions: PageRegion[];
  files: FilesRegion | null;
  /** Pages that did not fit the map (wide, narrow). */
  morePages: { wide: number; narrow: number };
  /** The whole map is being compared (a check runs): a slow sweep, no sparks. */
  scanning: boolean;
  /** Something moves (a build, a check or a fix runs). False: the calm, static final state. */
  live: boolean;
  counters: MapCounter[];
  /** After a check: found › fix rounds › fixed (null before the first check). */
  funnel: { found: number; fixRounds: number; fixed: number; open: number } | null;
  tasks: { rows: TaskRow[]; more: TaskRow[]; working: number; done: number | null } | null;
  /** `more`: rows not shown; `moreOpen`: how many of them are still open (the rest are fixed). */
  differences: { rows: DiffRow[]; more: number; moreOpen: number; open: number } | null;
  /** The map in one sentence (the map itself is a picture for screen readers). */
  summary: string;
}

export interface CheckRound { round: number; sections: SectionsFile | null; interactions: InteractionsFile | null }

export interface BuildMapInput {
  progress: BuildProgress;
  job: Pick<Job, 'name' | 'status' | 'last_score' | 'iteration'> & { delivery?: Job['delivery']; checkProgress?: CheckProgress | null };
  /** The build is working now (isBuilding). */
  running: boolean;
  iterations?: ReadonlyArray<Pick<Iteration, 'kind' | 'iteration' | 'status' | 'started_at' | 'finished_at'>>;
  /** Live code: theme files with their change time, and the server's clock when it listed them. */
  recent?: { files: ReadonlyArray<{ path: string; mtime: number }>; now: number } | null;
  /** The newest check rounds, oldest first. */
  checks?: CheckRound[] | null;
  /** Differences the owner marked "It's fine" (issueKey). */
  accepted?: ReadonlySet<string>;
  /** The card's steady "About 9 min left" text (panelModel.steadyEta), when it has one. */
  eta?: string | null;
}

// ---------------------------------------------------------------------------------------------
// Small helpers

/** "9:55", "1:02:03". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** A long name cut from the left, like a path: "…ollection-page". */
export function cutLeft(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `…${clean.slice(clean.length - (max - 1))}` : clean;
}

const cut = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

const DENSE = '⣿⣷⣾⣯⣟⡿⢿⣻⣽⣶⣧⣼⣮⣵';
const SPARSE = '⠶⠷⠾⠿⡶⢶⠦⠴⠖⠲⡤⢤⣤⣀⠤⠒';

/** A stable texture for a row: the same seed gives the same glyphs, so rows don't flicker. */
export function texture(seed: string, length: number, dense: boolean): string {
  const set = dense ? DENSE : SPARSE;
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) { hash ^= seed.charCodeAt(index); hash = Math.imul(hash, 16777619); }
  let out = '';
  for (let index = 0; index < length; index += 1) {
    hash ^= hash << 13; hash ^= hash >>> 17; hash ^= hash << 5;
    out += set[(hash >>> 0) % set.length];
  }
  return out;
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const money = (usd: number) => `$${usd.toFixed(2)}`;

/** A plan route ("/product/:slug", "/blog/*") matches a checked route ("/product/fig-leaf"). */
export function routeMatches(planRoute: string, checkedRoute: string): boolean {
  const norm = (route: string) => (route.replace(/\/+$/, '') || '/');
  const plan = norm(planRoute); const checked = norm(checkedRoute);
  if (plan === checked) return true;
  if (!/[:*]/.test(plan)) return false;
  const a = plan.split('/'); const b = checked.split('/');
  if (a[a.length - 1] === '*') return b.length >= a.length - 1 && a.slice(0, -1).every((part, index) => part === b[index] || part.startsWith(':'));
  return a.length === b.length && a.every((part, index) => part.startsWith(':') || part === b[index]);
}

/** "Missing section: "X" (band 2 of 5)" → 1 (0-based). */
const bandIndex = (title: string) => { const match = /\(band (\d+) of (\d+)\)/.exec(title); return match ? Number(match[1]) - 1 : null; };

// ---------------------------------------------------------------------------------------------
// Stages

interface StageDef { id: string; label: string; hint: string; kinds: string[] }
export const STAGES: StageDef[] = [
  { id: 'prepare', label: 'Prepare', hint: 'Getting ready: reads your website and checks the store', kinds: ['preflight'] },
  { id: 'plan', label: 'Plan', hint: 'Planning the pages and their sections', kinds: ['inventory'] },
  { id: 'theme', label: 'Theme', hint: 'Setting up the theme: layout, header and footer', kinds: ['bootstrap'] },
  { id: 'store', label: 'Store', hint: 'Setting up the store: pages, menus and products', kinds: ['store-setup'] },
  { id: 'pages', label: 'Pages', hint: 'Building each page', kinds: ['page', 'verify'] },
  { id: 'wrap', label: 'Wrap up', hint: 'Wrapping up: the final report', kinds: ['final'] },
  { id: 'check', label: 'Check', hint: 'Comparing the theme with your website, and fixing what is different', kinds: [] },
];
/** Single-session builds name their phase ("Phase 4"): phase → stage. */
const PHASE_STAGE: Record<string, string> = { 0: 'prepare', 1: 'plan', 2: 'theme', 3: 'store', 4: 'pages', 5: 'pages', 6: 'wrap' };
const CHECKING: JobStatus[] = ['qa_running', 'fixing'];
/** The build stage is behind it (it reached a check, or it ended). */
const PAST_BUILD: JobStatus[] = ['qa_running', 'fixing', 'converged', 'exhausted', 'checked'];

/** Merged length of time intervals (parallel page steps count once). */
function unionMs(intervals: Array<[number, number]>): number {
  const sorted = intervals.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b >= a).sort((x, y) => x[0] - y[0]);
  let total = 0; let start = -Infinity; let end = -Infinity;
  for (const [a, b] of sorted) {
    if (a > end) { if (end > start) total += end - start; start = a; end = b; } else end = Math.max(end, b);
  }
  if (end > start) total += end - start;
  return total;
}

/** A stage's time from its steps: null when any step that ran has no recorded start (or end). */
function stepStageTime(steps: BuildStep[], running: boolean, serverNow: number): { ms: number | null; ticking: boolean } {
  const ran = steps.filter((step) => step.status === 'done' || step.status === 'failed' || step.status === 'running' || typeof step.startedAt === 'number');
  if (!ran.length) return { ms: null, ticking: false };
  const intervals: Array<[number, number]> = [];
  let ticking = false;
  for (const step of ran) {
    if (typeof step.startedAt !== 'number') return { ms: null, ticking: false };
    if (typeof step.endedAt === 'number') intervals.push([step.startedAt, step.endedAt]);
    else if (step.status === 'running' && running) { intervals.push([step.startedAt, serverNow]); ticking = true; }
    else return { ms: null, ticking: false }; // started, end not known
  }
  return { ms: unionMs(intervals), ticking };
}

function stageState(steps: BuildStep[]): StageState | null {
  if (!steps.length) return null;
  if (steps.some((step) => step.status === 'running')) return 'active';
  if (steps.every((step) => step.status === 'skipped')) return 'skipped';
  if (steps.every((step) => step.status === 'done' || step.status === 'skipped')) return 'done';
  if (steps.some((step) => step.status === 'failed')) return 'failed';
  return 'pending';
}

export function mapStages(input: BuildMapInput, counts: ProgressCounts, serverNow: number): MapStage[] {
  const { progress, job, running } = input;
  const steps = progress.steps?.length ? progress.steps : null;
  const status = job.status;
  const checkingNow = CHECKING.includes(status);
  const stages: MapStage[] = [];

  // Steps of a kind no stage knows (a newer Cloud): their own stage, before "Wrap up".
  const known = new Set(STAGES.flatMap((stage) => stage.kinds));
  const extra = steps ? [...new Set(steps.filter((step) => !known.has(step.kind)).map((step) => step.kind))] : [];
  const defs: StageDef[] = [];
  for (const def of STAGES) {
    if (def.id === 'wrap') for (const kind of extra) {
      const first = steps!.find((step) => step.kind === kind)!;
      defs.push({ id: `other:${kind}`, label: cut(first.title.replace(/:.*$/, ''), 14), hint: first.title, kinds: [kind] });
    }
    defs.push(def);
  }

  const phaseStage = !steps && progress.step && PHASE_STAGE[progress.step.n] && status === 'cloning' ? PHASE_STAGE[progress.step.n] : null;
  const phaseIndex = phaseStage ? defs.findIndex((def) => def.id === phaseStage) : -1;

  for (const [index, def] of defs.entries()) {
    let state: StageState = 'pending';
    let ms: number | null = null;
    let ticking = false;
    let count: string | null = null;

    if (def.id === 'check') {
      const rounds = (input.iterations ?? []).filter((entry) => entry.kind === 'qa' || entry.kind === 'fix');
      const thisRun = rounds.filter((entry) => Date.parse(entry.started_at) >= progress.startedAt);
      if (checkingNow) state = 'active';
      else if (job.last_score != null || thisRun.some((entry) => entry.kind === 'qa' && entry.status !== 'running')) state = 'done';
      if (state !== 'pending' && thisRun.length) {
        // Time of this run's check and fix rounds, from their own start and end times.
        const intervals: Array<[number, number]> = [];
        let known = true;
        const newest = thisRun.reduce((latest, entry) => (Date.parse(entry.started_at) > Date.parse(latest.started_at) ? entry : latest), thisRun[0]);
        for (const entry of thisRun) {
          const start = Date.parse(entry.started_at);
          const end = entry.finished_at ? Date.parse(entry.finished_at) : null;
          if (end != null) intervals.push([start, end]);
          else if (entry === newest && checkingNow && running) { intervals.push([start, serverNow]); ticking = true; }
          else known = false;
        }
        ms = known ? unionMs(intervals) : null;
        if (!known) ticking = false;
      }
      if (state !== 'pending' && job.iteration > 0) count = `round ${job.iteration}`;
    } else if (steps) {
      const mine = steps.filter((step) => def.kinds.includes(step.kind));
      state = stageState(mine) ?? (PAST_BUILD.includes(status) ? 'done' : 'pending');
      // Between two steps of a running build: the first stage that isn't finished is the one at work.
      ({ ms, ticking } = stepStageTime(mine, running && status === 'cloning', serverNow));
    } else if (phaseIndex >= 0) {
      state = index < phaseIndex ? 'done' : index === phaseIndex ? 'active' : 'pending';
    } else if (PAST_BUILD.includes(status)) {
      state = 'done';
    } else if (running && (status === 'cloning' || status === 'scaffolding')) {
      // No step list and no phase: where the counters say it is.
      const at = status === 'scaffolding' ? 'prepare' : counts.pagesTotal == null ? 'plan' : 'pages';
      const atIndex = defs.findIndex((entry) => entry.id === at);
      state = index < atIndex ? 'done' : index === atIndex ? 'active' : 'pending';
    } else if (def.id === 'plan' && progress.planned) {
      state = 'done';
    }

    if (def.id === 'pages' && counts.pagesTotal) count = `${counts.pagesDone}/${counts.pagesTotal}`;
    stages.push({ id: def.id, label: def.label, hint: def.hint, state, ms, ticking, count });
  }

  // A running step build between two steps: no step says "running", so mark the first open stage.
  if (steps && running && status === 'cloning' && !stages.some((stage) => stage.state === 'active')) {
    const open = stages.find((stage) => stage.id !== 'check' && (stage.state === 'pending' || stage.state === 'failed'));
    if (open) open.state = 'active';
  }
  return stages;
}

// ---------------------------------------------------------------------------------------------
// Differences (after a check)

interface OpenDifference { issue: Pick<QaIssue, 'id' | 'kind' | 'page' | 'title'>; key: string; state: DiffState; label: string }

export interface DifferencesModel {
  open: OpenDifference[];
  fixed: Array<{ issue: Pick<QaIssue, 'id' | 'kind' | 'page' | 'title'>; key: string; label: string }>;
  fixRounds: number;
  latest: CheckRound | null;
}

const roundIssues = (round: CheckRound) => [...(round.sections?.issues ?? []), ...(round.interactions?.issues ?? [])]
  .filter((issue) => issue && typeof issue.kind === 'string' && typeof issue.page === 'string' && typeof issue.title === 'string');

const byPriority = <T extends { issue: Pick<QaIssue, 'kind'> }>(list: T[]) => list
  .map((entry, index) => ({ entry, index }))
  .sort((a, b) => (ISSUE_PRIORITY[a.entry.issue.kind] ?? 9) - (ISSUE_PRIORITY[b.entry.issue.kind] ?? 9) || a.index - b.index)
  .map(({ entry }) => entry);

/**
 * The latest check's open differences (D1…Dn, in fix order) and the ones an earlier round found that
 * the latest no longer finds ("fixed"). A difference is "tried" when a fix round ran after the round
 * that first found it and it is still there; "fixing" while a fix round runs. Accepted ones ("It's
 * fine") are left out.
 */
export function mapDifferences(checks: CheckRound[] | null | undefined, iterations: BuildMapInput['iterations'], accepted: ReadonlySet<string> = new Set(), fixingNow = false): DifferencesModel | null {
  const rounds = (checks ?? []).filter((round) => round.sections || round.interactions).sort((a, b) => a.round - b.round);
  if (!rounds.length) return null;
  const latest = rounds[rounds.length - 1];
  const fixRoundNumbers = (iterations ?? []).filter((entry) => entry.kind === 'fix').map((entry) => entry.iteration);
  const firstSeen = new Map<string, number>();
  for (const round of rounds) for (const issue of roundIssues(round)) { const key = issueKey(issue); if (!firstSeen.has(key)) firstSeen.set(key, round.round); }

  const latestKeys = new Set<string>();
  const open: Array<Omit<OpenDifference, 'label'>> = [];
  for (const issue of roundIssues(latest)) {
    const key = issueKey(issue);
    if (accepted.has(key) || latestKeys.has(key)) continue;
    latestKeys.add(key);
    const since = firstSeen.get(key) ?? latest.round;
    const tried = fixRoundNumbers.some((round) => round >= since && round < latest.round);
    open.push({ issue, key, state: fixingNow ? 'fixing' : tried ? 'tried' : 'found' });
  }
  const gone = new Map<string, Pick<QaIssue, 'id' | 'kind' | 'page' | 'title'>>();
  for (const round of rounds.slice(0, -1)) for (const issue of roundIssues(round)) {
    const key = issueKey(issue);
    if (!latestKeys.has(key) && !accepted.has(key) && !gone.has(key)) gone.set(key, issue);
  }
  const ordered = byPriority(open).map((entry, index) => ({ ...entry, label: `D${index + 1}` }));
  const fixed = byPriority([...gone.entries()].map(([key, issue]) => ({ key, issue }))).map((entry, index) => ({ ...entry, label: `D${ordered.length + index + 1}` }));
  return { open: ordered, fixed, fixRounds: fixRoundNumbers.length, latest };
}

// ---------------------------------------------------------------------------------------------
// The map

type ProgressPage = BuildProgress['pages'][number];

/** Per section of one plan page: passed (matched by the check) or different, from the check's pages. */
function sectionMarks(page: ProgressPage, latest: CheckRound | null, open: OpenDifference[]): { passed: Set<number>; diff: Map<number, string>; checked: boolean; diffLabels: string[] } {
  const passed = new Set<number>();
  const diff = new Map<number, string>();
  const checkedPages = (latest?.sections?.pages ?? []).filter((entry): entry is SectionsPage => Boolean(entry && typeof entry.route === 'string') && routeMatches(page.route, entry.route));
  const mine = open.filter((entry) => page.route !== '' && routeMatches(page.route, entry.issue.page));
  // Per-section marks only when the check saw the same number of sections as the plan (same bands).
  const aligned = checkedPages.filter((entry) => entry.status === 'ok' && entry.reactSections === page.planned);
  for (const entry of mine) {
    let index: number | null = null;
    if (entry.issue.kind === 'missing_section') index = bandIndex(entry.issue.title);
    else {
      const name = sectionOf(entry.issue);
      if (name) {
        const wanted = name.toLowerCase().slice(0, 40);
        for (const checked of aligned) {
          const hit = (checked.sections ?? []).find((section) => typeof section.react === 'string' && section.react.toLowerCase().slice(0, 40) === wanted);
          if (hit && Array.isArray(hit.order) && typeof hit.order[0] === 'number') { index = hit.order[0]; break; }
        }
      }
    }
    if (index != null && aligned.length && index >= 0 && index < page.planned && !diff.has(index)) diff.set(index, entry.label);
  }
  for (const checked of aligned) for (const section of checked.sections ?? []) {
    const index = Array.isArray(section.order) ? section.order[0] : null;
    if (typeof index === 'number' && index >= 0 && index < page.planned && !diff.has(index)) passed.add(index);
  }
  return { passed, diff, checked: checkedPages.length > 0, diffLabels: mine.map((entry) => entry.label) };
}

export function buildMapView(input: BuildMapInput): BuildMapView {
  const { progress, job, running } = input;
  const counts = progressCounts(progress);
  // The server's clock: its "now" is the run's start plus the time it has run.
  const serverNow = progress.startedAt + progress.elapsedMs;
  const status = job.status;
  const checkingNow = CHECKING.includes(status) && running;
  const live = running && ['scaffolding', 'cloning', 'qa_running', 'fixing'].includes(status);
  const stages = mapStages(input, counts, serverNow);
  const differences = mapDifferences(input.checks, input.iterations, input.accepted, status === 'fixing' && running);

  // --- pages on the map
  const pages = (progress.pages ?? []).filter((page) => !isNotFoundName(page.name) && !isNotFoundName(page.route));
  const shown = pages.slice(0, MAX_PAGES);
  const steps = progress.steps ?? [];
  const pageSteps = new Map<string, BuildStep[]>();
  for (const step of steps) if ((step.kind === 'page' || step.kind === 'verify') && step.page) pageSteps.set(step.page, [...(pageSteps.get(step.page) ?? []), step]);
  const activeRoutes = new Set(running && status === 'cloning' ? steps.filter((step) => step.status === 'running' && (step.kind === 'page' || step.kind === 'verify') && step.page).map((step) => step.page!) : []);

  // Live code: section files that changed a moment ago → the rows that use them.
  const recentFiles = input.recent ? input.recent.files.filter((file) => file.mtime > input.recent!.now - RECENT_MS) : [];
  const changedSections = new Map<string, number>();
  const changedDirs = new Map<string, number>();
  for (const file of recentFiles) {
    const parts = file.path.replace(/\\/g, '/').split('/');
    const dir = parts[0];
    changedDirs.set(dir, Math.max(changedDirs.get(dir) ?? 0, file.mtime));
    if (dir === 'sections' && parts.length === 2) { const name = parts[1].replace(/\.liquid$/, ''); changedSections.set(name, Math.max(changedSections.get(name) ?? 0, file.mtime)); }
  }
  // No step list (single-session builds): the page whose section just changed is the one at work.
  if (!steps.length && running && status === 'cloning') {
    let newest: { route: string; at: number } | null = null;
    for (const page of shown) for (const name of page.sections ?? []) {
      const at = changedSections.get(name);
      if (at && (!newest || at > newest.at)) newest = { route: page.route || page.name, at };
    }
    if (newest) activeRoutes.add(newest.route);
  }

  const perPageCap = Math.max(2, Math.min(MAX_ROWS_PER_PAGE, Math.floor(MAX_ROWS / Math.max(1, shown.length))));
  const regions: PageRegion[] = shown.map((page, pageIndex) => {
    const key = page.route || page.name || `page-${pageIndex}`;
    const planned = Math.max(1, page.planned);
    const built = Math.max(0, Math.min(page.built, planned));
    const rowsCount = Math.min(planned, perPageCap);
    const perRow = Math.ceil(planned / rowsCount);
    const active = activeRoutes.has(page.route) || activeRoutes.has(page.name);
    const marks = differences ? sectionMarks(page, differences.latest, differences.open) : { passed: new Set<number>(), diff: new Map<number, string>(), checked: false, diffLabels: [] };
    const sectionNames = page.sections ?? [];
    const rows: MapRow[] = [];
    let sparkPlaced = false;
    for (let row = 0; row < rowsCount; row += 1) {
      const from = row * perRow;
      const to = Math.min(planned, from + perRow);
      const covered = Array.from({ length: to - from }, (_, offset) => from + offset);
      const isBuilt = to <= built;
      const diffLabel = covered.map((index) => marks.diff.get(index)).find(Boolean) ?? null;
      const allPassed = covered.every((index) => marks.passed.has(index));
      let state: RowState = isBuilt ? 'built' : 'planned';
      let spark = false;
      if (!isBuilt && active && !sparkPlaced) { state = 'active'; spark = true; sparkPlaced = true; }
      if (diffLabel) state = 'diff';
      else if (isBuilt && allPassed && marks.checked) state = 'passed';
      const flashes = covered.map((index) => sectionNames[index]).filter(Boolean).map((name) => changedSections.get(name!) ?? 0);
      const flash = flashes.length ? Math.max(...flashes) || null : null;
      rows.push({ key: `${key}:${row}`, state, glyphs: texture(`${key}:${row}`, ROW_GLYPHS, state !== 'planned'), flash, label: diffLabel, spark });
    }
    // Every row built and the page still at work (its check step, or a last fix): the head sits on the last row.
    if (active && !sparkPlaced && rows.length) rows[rows.length - 1].spark = true;
    const stepsOfPage = pageSteps.get(page.route) ?? [];
    const note = stepsOfPage.some((step) => step.kind === 'page' && step.status === 'skipped') ? 'skipped for now'
      : stepsOfPage.some((step) => step.kind === 'page' && step.status === 'failed') ? 'will try again' : null;
    const done = built >= planned;
    const state: PageRegion['state'] = marks.diffLabels.length ? 'diff' : active ? 'active' : done && marks.checked ? 'passed' : done ? 'done' : page.hasTemplate || built > 0 ? 'started' : 'planned';
    const name = page.route === '/' ? 'home' : page.name.toLowerCase();
    return {
      kind: 'page', key, label: cutLeft(name, 18), title: page.route ? `${page.name} (${page.route})` : page.name, route: page.route,
      count: `${built}/${planned}`, state, rows, perRow,
      diffs: marks.diffLabels.slice(0, 3), moreDiffs: Math.max(0, marks.diffLabels.length - 3),
      note, narrowHidden: pageIndex >= NARROW_PAGES,
    };
  });

  // --- theme files by folder (one glyph per file, up to a row)
  const fileDirs = Object.entries(progress.files ?? {}).filter(([, count]) => Number.isFinite(count));
  const fileTotal = fileDirs.reduce((sum, [, count]) => sum + count, 0);
  const files: FilesRegion | null = fileDirs.length ? {
    kind: 'files', key: 'files', label: 'theme files', total: fileTotal,
    rows: fileDirs.map(([dir, count]) => ({ dir, count, lit: Math.min(count, FILE_GLYPHS), glyphs: texture(`files:${dir}`, FILE_GLYPHS, true), flash: changedDirs.get(dir) ?? null })),
  } : null;

  // --- header
  const download = job.delivery === 'download';
  const planning = status === 'cloning' && stages.find((stage) => stage.id === 'plan')?.state === 'active';
  const WORD: Record<JobStatus, string> = {
    draft: 'Not started', queued: 'Waiting', scaffolding: 'Preparing', cloning: planning ? 'Planning' : 'Building', qa_running: 'Checking', fixing: 'Fixing',
    converged: 'Done', exhausted: 'Needs a look', blocked: 'Paused', aborted: 'Stopped', failed: 'Failed', paused: 'Paused', canceled: 'Stopped', checked: 'Checked',
  };
  const tone: BuildMapView['status']['tone'] = live ? 'live' : status === 'converged' || status === 'checked' ? 'done' : ['exhausted', 'blocked', 'aborted', 'failed'].includes(status) ? 'warn' : 'rest';
  const neverRan = status === 'draft' && !progress.steps?.length && counts.files === 0;
  // The time it really ran (pauses left out), not start → now: elapsedMs only keeps the clock in step.
  const timer = neverRan ? null : { ms: progress.activeMs ?? progress.elapsedMs, ticking: running, label: running ? 'so far' : 'last run' };

  // The line under the header: the same words the progress card always used.
  const stepsList = progress.steps?.length ? progress.steps : null;
  const stepTotals = progress.stepTotals ?? (stepsList ? { done: stepsList.filter((entry) => entry.status === 'done' || entry.status === 'skipped').length, total: stepsList.length } : null);
  const stepNumber = stepsList && progress.step && /^\d+\/\d+$/.test(progress.step.n) ? progress.step.n.replace('/', ' of ') : null;
  const allPagesBuilt = counts.pagesTotal != null && counts.pagesTotal > 0 && counts.pagesDone >= counts.pagesTotal;
  const pagesLeft = counts.pagesTotal != null ? counts.pagesTotal - counts.pagesDone : null;
  const step = progress.step;
  let line = running
    ? (step ? (stepNumber ? `Step ${stepNumber}: ${shortWorkText(step.label)}` : `Step: ${shortWorkText(step.label)}`) : stepTotals && stepTotals.total ? `${stepTotals.done} of ${stepTotals.total} steps done` : counts.pagesTotal ? 'Building the pages' : counts.files > 0 ? 'Writing the theme' : 'Planning the pages first')
    : allPagesBuilt && job.last_score != null ? `Every planned page is built. The latest check: ${Math.round(job.last_score * 100)}% match.`
    : allPagesBuilt ? 'Every planned page is built. Run a check to see how well it matches.'
    : pagesLeft != null && pagesLeft > 0 ? `${pagesLeft} page${pagesLeft === 1 ? '' : 's'} still to build` : progress.planned ? 'Not finished' : 'Not planned yet';
  const checkLine = checkingNow && status === 'qa_running' ? checkStageText(job.checkProgress) : null;
  if (checkLine) line = `${line} · ${checkLine}`;
  const share = counts.pagesTotal ? counts.pagesDone / counts.pagesTotal : stepTotals?.total ? stepTotals.done / stepTotals.total : 0;

  // --- counters (real numbers only; unknown ones are left out)
  const counters: MapCounter[] = [];
  counters.push(counts.pagesTotal != null
    ? { id: 'pages', value: `${counts.pagesDone}/${counts.pagesTotal}`, label: 'pages', title: 'Pages built of the planned pages. This is not the match score.' }
    : { id: 'pages', value: String(counts.pagesDone), label: counts.pagesDone === 1 ? 'page started' : 'pages started' });
  if (counts.pagesKept) counters.push({ id: 'kept', value: String(counts.pagesKept), label: 'from the last run', title: 'Pages built in the last run. This run checks them and counts them once it has built them again.' });
  counters.push(counts.sectionsTotal != null
    ? { id: 'sections', value: `${counts.sectionsBuilt}/${counts.sectionsTotal}`, label: 'sections' }
    : { id: 'sections', value: String(counts.sectionsBuilt), label: 'sections written' });
  counters.push({ id: 'files', value: String(counts.files), label: counts.files === 1 ? 'theme file' : 'theme files' });
  const liveStatus = running ? progress.live ?? null : null;
  if (liveStatus) {
    const helpers = liveStatus.tasks.filter((task) => task.kind === 'helper').length;
    const jobs = liveStatus.tasks.length - helpers;
    if (helpers) counters.push({ id: 'helpers', value: String(helpers), label: helpers === 1 ? 'helper at work' : 'helpers at work', title: 'AI helpers working on parts of the build' });
    if (jobs) counters.push({ id: 'jobs', value: String(jobs), label: jobs === 1 ? 'background job' : 'background jobs', title: 'Background jobs: a check, an import, a script' });
  }
  if (checkingNow && status === 'qa_running' && job.checkProgress && job.checkProgress.stage !== 'scoring' && job.checkProgress.total > 0) {
    counters.push({ id: 'checked', value: `${Math.min(job.checkProgress.done, job.checkProgress.total)}/${job.checkProgress.total}`, label: 'pages compared' });
  }
  if (progress.cost) {
    const cost = progress.cost;
    counters.push(cost.kind === 'credits'
      ? { id: 'cost', value: money(cost.usd), label: cost.budgetUsd != null ? `of ${money(cost.budgetUsd)} credits` : 'credits', title: `Credits this build has used — you are charged what it actually used${cost.live && running ? ' · updating live' : ''}` }
      : { id: 'cost', value: money(cost.usd), label: cost.budgetUsd != null ? `AI cost of the ${money(cost.budgetUsd)} budget` : 'AI cost', title: `What the AI engine has spent on this build${cost.live && running ? ' · updating live' : ''}` });
  }
  if (running && input.eta) counters.push({ id: 'eta', value: input.eta, label: '', title: 'Time left, from the pace so far' });

  // --- funnel, at work, differences
  const funnel = differences ? { found: differences.open.length + differences.fixed.length, fixRounds: differences.fixRounds, fixed: differences.fixed.length, open: differences.open.length } : null;

  const taskRows: TaskRow[] = (liveStatus?.tasks ?? []).map((task) => ({ id: task.id, kind: task.kind, label: task.label, lastLine: task.lastLine ? cut(task.lastLine, 90) : null, ms: Math.max(0, serverNow - task.startedAt) }));
  const tasks = liveStatus && (taskRows.length || (liveStatus.tasksDone ?? 0) > 0)
    ? { rows: taskRows.slice(0, TASKS_SHOWN), more: taskRows.slice(TASKS_SHOWN), working: taskRows.length, done: typeof liveStatus.tasksDone === 'number' ? liveStatus.tasksDone : null }
    : null;

  const diffRows: DiffRow[] = differences ? [
    ...differences.open.map((entry) => ({ id: entry.key, label: entry.label, state: entry.state, page: pageLabel(entry.issue.page), text: plainIssue(entry.issue) })),
    ...differences.fixed.map((entry) => ({ id: entry.key, label: entry.label, state: 'fixed' as const, page: pageLabel(entry.issue.page), text: plainIssue(entry.issue) })),
  ] : [];
  // Open rows come first, so the hidden rows hold the open ones past DIFFS_SHOWN, then fixed ones.
  const differencesView = differences && diffRows.length
    ? { rows: diffRows.slice(0, DIFFS_SHOWN), more: Math.max(0, diffRows.length - DIFFS_SHOWN), moreOpen: Math.max(0, differences.open.length - DIFFS_SHOWN), open: differences.open.length }
    : null;

  // --- the map in words
  const at = regions.filter((region) => region.state === 'active').map((region) => region.label);
  const parts = [
    counts.pagesTotal != null ? `${counts.pagesDone} of ${counts.pagesTotal} pages built${counts.pagesKept ? ` (${counts.pagesKept} more from the last run)` : ''}` : `${plural(counts.pagesDone, 'page')} started`,
    counts.sectionsTotal != null ? `${counts.sectionsBuilt} of ${counts.sectionsTotal} sections` : `${plural(counts.sectionsBuilt, 'section')} written`,
    plural(counts.files, 'theme file'),
  ];
  if (at.length) parts.push(`working on ${at.join(', ')}`);
  if (checkingNow && status === 'qa_running') parts.push('comparing the theme with your website');
  if (differences) parts.push(`${plural(differences.open.length, 'difference')} still open`);
  const summary = `Build map: ${parts.join(', ')}.`;

  return {
    title: job.name, target: download ? 'theme zip' : 'store build',
    status: { word: WORD[status] ?? status, tone }, timer, line, share,
    stages, regions, files,
    morePages: { wide: Math.max(0, pages.length - shown.length), narrow: Math.max(0, pages.length - Math.min(shown.length, NARROW_PAGES)) },
    scanning: checkingNow && status === 'qa_running',
    live, counters, funnel, tasks, differences: differencesView, summary,
  };
}
