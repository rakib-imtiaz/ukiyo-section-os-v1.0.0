// Fix rounds of web builds, in short steps (planner version 2, 2026-12-01).
//
// Why: a fix round used to be ONE long session that read the whole check report and re-read its own
// growing history on every AI call. On 2026-11-29 "3d furniture" round 2 was one Opus session with
// 285 findings: 157 calls, about 75k tokens re-read per call, $10.05.
//
// Version 1 split a round per page. A free replay on saved checks showed it paid for false findings
// and split pages that share one template into steps that change the same files at the same time.
// Version 2 (cost plan C3, `_deliverables/2026-12-01_fix-round-data/Manasites-Cost-Cut-Plan-2026-12-01.md`):
//   - "extra section" findings make no step (they have no score weight): they are notes;
//   - a round with 25 findings or fewer runs as ONE session ("all");
//   - otherwise: a "pattern" step first (the same finding on 3 or more page types: one cause, fixed
//     once), then one step per page type (pages that share a template are one step; small ones
//     together, up to 24 findings), then the shared parts (header/footer, missing pages, and what the
//     page steps asked for in shared files), last and alone;
//   - turn limit by findings: min(45, 12 + 1.5 × findings), +15 for pattern / shared / all steps;
//     each step also stops at $1.00 (Sonnet) or $1.50 (Opus) and at 100k tokens of context;
//   - Sonnet first; Opus for a part Sonnet did not improve (80% or more of its findings left);
//     after Opus also leaves 80% or more, those findings are "cannot fix here" and not paid again.
//
// Every round, step and round result goes to fix-rounds.jsonl (in the build's factory/ folder and
// server-wide next to ai-usage.jsonl), so the cost per fixed finding can be compared between rounds
// and setups (scripts/hosted/fix-data-export.mjs collects it for analysis).
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { envAny } from '../../engine/src/env-names';
import type { FactoryJobRecord } from '../db';
import { checkIssues, ISSUE_PRIORITY, type QaIssue } from './qa';
import { readStepState } from './step-service';
import type { Recipe } from '../../cloud/src/steps/recipe';
import { DEFAULT_SCORE_WEIGHTS, type BotModel, type SessionUsage } from './types';

/** Turn limit of a step: min(45, 12 + 1.5 × findings); pattern, shared and one-session steps get 15 more. */
export function stepTurns(findings: number, kind: FixStepKind): number {
  return Math.min(45, Math.round(12 + 1.5 * findings)) + (kind === 'pages' ? 0 : 15);
}
/** Spend cap of one step (its session, all agents). Reached: the step ends; the build goes on. */
export const STEP_CAP_USD: Record<BotModel, number> = { haiku: 0.5, sonnet: 1.0, opus: 1.5 };
/** Context cap of one step: it ends before compaction would start (Sonnet/Opus compact at 150k). */
export const STEP_MAX_CONTEXT = 100_000;
/** Findings listed per step; the rest are counted, not listed (they often share a listed cause). */
export const MAX_FINDINGS_PER_STEP = 40;
/** A round with this many fixable findings or fewer runs as one session. */
export const ONE_SESSION_MAX = 25;
/** A page type with more findings than this gets its own step… (T1 replay: 8 gave 5 steps for a 7-page site) */
const OWN_STEP_ABOVE = 15;
/** …smaller ones share a step, up to this many findings. */
const MERGED_MAX = 24;
/** The same finding on this many page types or more is a "pattern": one cause, fixed once. */
const PATTERN_MIN_TYPES = 3;
/** Fewer pattern lines than this go to the shared step (one session less) instead of their own step. */
const SMALL_PATTERN = 8;
/** Characters of a finding's detail text in the prompt. */
const DETAIL_CHARS = 450;
/** A part "did not improve" when it still has this share (or more) of its findings. */
const NO_PROGRESS = 0.8;

const RANK: Record<BotModel, number> = { haiku: 0, sonnet: 1, opus: 2 };
const capModel = (model: BotModel, cap: BotModel): BotModel => (RANK[model] <= RANK[cap] ? model : cap);

export type FixStepKind = 'pattern' | 'pages' | 'shared' | 'all';

export interface FixPage { route: string; slug: string; name: string; template: string | null; file: string | null }

export interface PlannedFixStep {
  id: string;
  kind: FixStepKind;
  /** Shown in the build panel and the activity lines ("Tables", "Product pages (10)", "Shared parts"). */
  label: string;
  pages: FixPage[];
  issues: QaIssue[];
  /** Findings of this step that were not listed (over MAX_FINDINGS_PER_STEP). */
  omitted: number;
  /** "Extra section" findings of this step's pages: shown as notes, never as work. */
  notes: QaIssue[];
  /** Findings per escalation key (routes; "(pattern)", "(shared)", "(all)"): the record's issuesByPage. */
  keyCounts: Record<string, number>;
  model: BotModel;
  /** True when the model was raised because Sonnet did not improve this part last round. */
  escalated: boolean;
  maxTurns: number;
  capUsd: number;
  maxContext: number;
  /** Workspace-relative signal file (factory/steps/<id>.done). */
  signal: string;
}

export interface FixRoundPlan {
  steps: PlannedFixStep[];
  /** Parts Opus did not improve last round either: not paid for again. */
  skipped: Array<{ key: string; findings: number; reason: string }>;
  /** "Extra section" findings (no score weight, never fixed by a step). */
  notes: number;
  /** Findings the steps will work on. */
  fixable: number;
}

// ---- Records (fix-rounds.jsonl) ------------------------------------------------------------------

export interface FixRoundRecord {
  v: 1; type: 'round'; at: string; jobId: string; jobName: string; iteration: number;
  mode: 'steps' | 'single'; issues: number; recipeVersion?: string; planner?: number;
  fixable?: number; notes?: number; skipped?: FixRoundPlan['skipped'];
  /** Round cost estimate and the budget left when it started (stop rule C4). */
  estimateUsd?: number | null; budgetLeftUsd?: number | null;
  steps?: Array<{ id: string; kind: string; pages: string[]; model: BotModel; escalated: boolean; issues: number; omitted: number; maxTurns: number; capUsd?: number }>;
}
export interface FixStepRecord {
  v: 1; type: 'step'; at: string; jobId: string; jobName: string; iteration: number;
  stepId: string; kind: FixStepKind | 'single'; label: string; pages: string[];
  model: string; escalated: boolean; maxTurns: number | null; capUsd?: number | null; maxContext?: number | null;
  issues: number; omitted: number; issuesByPage: Record<string, number>; issueKinds: Record<string, number>;
  promptChars: number | null; outcome: string; detail: string | null;
  startedAt: string; durationMs: number; session: string | null; usage: SessionUsage | null;
  /** The first part of the step's signal file (what it says it fixed and skipped). */
  summary: string | null;
}
export interface FixRoundResultRecord {
  v: 1; type: 'round-result'; at: string; jobId: string; jobName: string;
  fixIteration: number; checkIteration: number; mode: 'steps' | 'single' | 'unknown';
  scoreBefore: number | null; scoreAfter: number; issuesBefore: number; issuesAfter: number;
  /** Findings of the check before the round that are gone, and new ones that appeared. */
  fixed: number; added: number;
  /** route → [findings before, findings after] */
  byPage: Record<string, [number, number]>;
  /** byKind: kind → [before, after] */
  byKind: Record<string, [number, number]>;
  /** The round's AI cost from its step records (null when none had usage). */
  costUsd: number | null;
  /**
   * Keep-or-undo verdict per fix step (plan I6 stage 2, LOG ONLY since 2026-12-02: nothing is undone
   * yet). From the checks before and after the round, page by page, on the pages each step worked on.
   */
  stepVerdicts?: StepVerdict[];
  /** costUsd / fixed: what one fixed finding cost (null when nothing was fixed). */
  usdPerFixed: number | null;
  /** costUsd per score point gained (null when the score did not go up). */
  usdPerPoint?: number | null;
}
export type FixRecord = FixRoundRecord | FixStepRecord | FixRoundResultRecord;

export const fixRecordsPath = (workspace: string) => path.join(workspace, 'factory', 'fix-rounds.jsonl');
/** Server-wide copy (all builds), next to the AI usage log. MANASITES_FIX_ROUNDS_LOG moves it. */
export const fixRecordsServerPath = () => envAny('MANASITES_FIX_ROUNDS_LOG')?.trim() || path.join(config.factory.workspaceRoot, '.factory', 'fix-rounds.jsonl');

/** Appends one record to the build's file and the server-wide file. Never fails the build. */
export async function appendFixRecord(job: Pick<FactoryJobRecord, 'workspace_path'>, record: FixRecord): Promise<void> {
  const line = `${JSON.stringify(record)}\n`;
  for (const file of [fixRecordsPath(job.workspace_path), fixRecordsServerPath()]) {
    await mkdir(path.dirname(file), { recursive: true }).catch(() => {});
    await appendFile(file, line).catch(() => {});
  }
}

export async function readFixRecords(workspace: string): Promise<FixRecord[]> {
  try {
    return (await readFile(fixRecordsPath(workspace), 'utf8')).split('\n').filter(Boolean).flatMap((line) => {
      try { const record = JSON.parse(line) as FixRecord; return record && record.v === 1 ? [record] : []; } catch { return []; }
    });
  } catch { return []; }
}

// ---- Planning ------------------------------------------------------------------------------------

/** Findings that belong to no single page's files: header/footer ("on every page") and pages the store lacks. */
export function isSharedIssue(issue: QaIssue): boolean {
  return /— on every page$/.test(issue.title) || issue.kind === 'missing_page' || issue.kind === 'catalog_unseeded';
}

/** Findings with no score weight: never a fix step's work (a step once deleted correct sections for them). */
export const isNoteOnly = (issue: QaIssue) => issue.kind === 'extra_section';

export function slugForRoute(route: string): string {
  if (route === '/') return 'home';
  return route.replace(/^\/+/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';
}

const byPriority = (a: QaIssue, b: QaIssue) => (ISSUE_PRIORITY[a.kind] ?? 9) - (ISSUE_PRIORITY[b.kind] ?? 9);
export const countBy = <T>(items: T[], key: (item: T) => string) => items.reduce<Record<string, number>>((out, item) => { const k = key(item); out[k] = (out[k] ?? 0) + 1; return out; }, {});
const templatePath = (template: string | null) => (template ? (template.startsWith('templates/') ? template : `templates/${template}`) : null);

/**
 * The build's pages: every route of the handle map (with its template), and the step build's page
 * names, slugs and React files where it has them.
 */
export async function fixPagesOf(workspace: string): Promise<FixPage[]> {
  const byRoute = new Map<string, FixPage>();
  try {
    const handles = JSON.parse(await readFile(path.join(workspace, 'qa', 'state', 'handles.json'), 'utf8')) as Array<{ route?: string; template?: string }>;
    for (const entry of handles) {
      if (typeof entry.route !== 'string') continue;
      byRoute.set(entry.route, { route: entry.route, slug: slugForRoute(entry.route), name: entry.route === '/' ? 'Home' : entry.route, template: templatePath(entry.template ?? null), file: null });
    }
  } catch { /* no handle map */ }
  const state = await readStepState(workspace).catch(() => null);
  for (const page of state?.pages ?? []) {
    const known = byRoute.get(page.route);
    byRoute.set(page.route, { route: page.route, slug: page.slug, name: page.name, template: templatePath(page.template) ?? known?.template ?? null, file: page.file });
  }
  return [...byRoute.values()];
}

export interface PlanOptions { iteration: number; fixCap: BotModel; previous: FixRecord[] }

/**
 * The model for a part: always Sonnet in the automatic loop (plan B1, 2026-12-02). When the last try
 * left 80% or more of a part's findings, the next one is a second try (`escalated`), on Sonnet, told
 * what the first try did. When a second try left 80% too, the part is skipped ("cannot fix here").
 * Until 2026-12-02 the second try ran on Opus: in T7 it cost $1.36, hit its context limit and pushed
 * nothing. A step record from that time (model "opus") counts as a second try.
 */
function modelFor(keys: string[], counts: Record<string, number>, options: PlanOptions): { model: BotModel; escalated: boolean; cannotFix: boolean } {
  let secondTry = false; let cannotFix = keys.length > 0;
  for (const key of keys) {
    const last = options.previous.filter((record): record is FixStepRecord => record.type === 'step' && record.iteration < options.iteration && record.issuesByPage[key] != null).at(-1);
    const before = last?.issuesByPage[key] ?? 0;
    const stuck = Boolean(last) && before > 0 && (counts[key] ?? 0) >= before * NO_PROGRESS;
    const lastWasSecondTry = Boolean(last && (last.escalated || last.model === 'opus'));
    if (!stuck || !lastWasSecondTry) cannotFix = false;
    if (stuck && !lastWasSecondTry) secondTry = true;
  }
  return { model: capModel('sonnet', options.fixCap), escalated: secondTry, cannotFix };
}

export const SHARED_KEY = '(shared)';
export const PATTERN_KEY = '(pattern)';
export const ALL_KEY = '(all)';

/** A finding's title without the parts that change from one check to the next. */
export function stableTitle(title: string): string {
  return String(title || '').replace(/\s*\(\d+(?:\.\d+)?% match\)/g, '').replace(/\s*\(band \d+ of \d+\)/g, '').replace(/\s+/g, ' ').trim();
}
// Page left out: the same finding on many pages of one template has one key.
const findingKey = (issue: QaIssue) => `${issue.kind}|${stableTitle(issue.title)}`;

function makeStep(kind: FixStepKind, id: string, label: string, pages: FixPage[], issues: QaIssue[], notes: QaIssue[], keyCounts: Record<string, number>, options: PlanOptions): PlannedFixStep & { cannotFix: boolean } {
  const sorted = [...issues].sort(byPriority);
  const { model, escalated, cannotFix } = modelFor(Object.keys(keyCounts), keyCounts, options);
  const listed = sorted.slice(0, MAX_FINDINGS_PER_STEP);
  return {
    id, kind, label, pages, issues: listed, omitted: Math.max(0, sorted.length - MAX_FINDINGS_PER_STEP), notes, keyCounts,
    model, escalated, maxTurns: stepTurns(listed.length, kind), capUsd: STEP_CAP_USD[model], maxContext: STEP_MAX_CONTEXT,
    signal: `factory/steps/${id}.done`, cannotFix,
  };
}

/** The shared step alone (also used when only the page steps' requests need it). */
export function sharedFixStep(issues: QaIssue[], options: PlanOptions): PlannedFixStep {
  const { cannotFix: _unused, ...step } = makeStep('shared', `fix-${options.iteration}-shared`, 'Shared parts', [], issues, [], { [SHARED_KEY]: issues.length }, options);
  return step;
}

/** A short name for pages that share one template ("Product pages (10)"). */
function typeLabel(template: string | null, pages: FixPage[]): string {
  if (pages.length === 1) return pages[0].name;
  const base = (template ?? '').replace(/^templates\//, '').replace(/\.json$/, '').split('.')[0];
  const noun = base ? `${base.charAt(0).toUpperCase()}${base.slice(1)} pages` : 'Pages';
  return `${noun} (${pages.length})`;
}

/**
 * The steps of one fix round (see the file comment). Pure: the same findings and records give the
 * same plan (the free replay test T1 uses it on saved checks).
 */
export function planFixRound(allIssues: QaIssue[], pages: FixPage[], options: PlanOptions): FixRoundPlan {
  const known = new Map(pages.map((page) => [page.route, page]));
  const pageOf = (route: string): FixPage => known.get(route) ?? { route, slug: slugForRoute(route), name: route === '/' ? 'Home' : route, template: null, file: null };
  // Page type = its template when other routes share it, else the route itself.
  const templateUse = countBy(pages.filter((page) => page.template), (page) => page.template!);
  const typeOf = (route: string) => { const template = pageOf(route).template; return template && templateUse[template] > 1 ? template : route; };

  const notes = allIssues.filter(isNoteOnly);
  const work = allIssues.filter((issue) => !isNoteOnly(issue));
  const shared = work.filter(isSharedIssue);
  const pageWork = work.filter((issue) => !isSharedIssue(issue));
  const iter = options.iteration;
  const steps: Array<PlannedFixStep & { cannotFix: boolean }> = [];
  const skipped: FixRoundPlan['skipped'] = [];
  const usedIds = new Set<string>();
  const uniqueId = (base: string) => { let id = base; for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`; usedIds.add(id); return id; };
  const notesFor = (routes: Set<string>) => notes.filter((note) => routes.has(note.page));
  const keep = (step: PlannedFixStep & { cannotFix: boolean }) => {
    if (step.cannotFix) { skipped.push({ key: Object.keys(step.keyCounts).join(', '), findings: step.issues.length + step.omitted, reason: 'A second try did not improve these findings last round: not paid for again' }); return; }
    steps.push(step);
  };

  // Small round: one session for everything.
  if (work.length && work.length <= ONE_SESSION_MAX) {
    const routes = [...new Set(work.map((issue) => issue.page))];
    keep(makeStep('all', uniqueId(`fix-${iter}-all`), 'All differences', routes.map(pageOf), work, notesFor(new Set(routes)), { [ALL_KEY]: work.length }, options));
    return finish();
  }

  // Pattern step: the same finding on PATTERN_MIN_TYPES page types or more (a few go to the shared step).
  let smallPattern: QaIssue[] = []; let smallPatternPages: FixPage[] = []; let smallPatternCount = 0;
  const typesByKey = new Map<string, Set<string>>();
  for (const issue of pageWork) {
    const set = typesByKey.get(findingKey(issue)) ?? new Set<string>();
    for (const route of issue.pages?.length ? issue.pages : [issue.page]) set.add(typeOf(route));
    typesByKey.set(findingKey(issue), set);
  }
  const patternKeys = new Set([...typesByKey].filter(([, types]) => types.size >= PATTERN_MIN_TYPES).map(([key]) => key));
  const patternIssues = pageWork.filter((issue) => patternKeys.has(findingKey(issue)));
  if (patternIssues.length) {
    // One line per finding, with every page it is on (the step fixes the cause once).
    const byKey = new Map<string, QaIssue>();
    for (const issue of patternIssues) {
      const first = byKey.get(findingKey(issue));
      const routes = issue.pages?.length ? issue.pages : [issue.page];
      if (!first) byKey.set(findingKey(issue), { ...issue, pages: [...routes] });
      else first.pages = [...new Set([...(first.pages ?? [first.page]), ...routes])];
    }
    const routes = new Set(patternIssues.flatMap((issue) => (issue.pages?.length ? issue.pages : [issue.page])));
    if (byKey.size >= SMALL_PATTERN) keep(makeStep('pattern', uniqueId(`fix-${iter}-pattern`), 'Repeated differences', [...routes].map(pageOf), [...byKey.values()], [], { [PATTERN_KEY]: patternIssues.length }, options));
    else { smallPattern = [...byKey.values()]; smallPatternPages = [...routes].map(pageOf); smallPatternCount = patternIssues.length; }
  }

  // Page types: one step each above OWN_STEP_ABOVE findings, smaller ones together.
  const byType = new Map<string, QaIssue[]>();
  for (const issue of pageWork) {
    if (patternKeys.has(findingKey(issue))) continue;
    const type = typeOf(issue.page);
    const list = byType.get(type) ?? [];
    list.push(issue);
    byType.set(type, list);
  }
  const typePages = (type: string, list: QaIssue[]) => (type.startsWith('templates/') ? pages.filter((page) => page.template === type) : [pageOf(type)]).concat(list.map((issue) => pageOf(issue.page))).filter((page, index, all) => all.findIndex((other) => other.route === page.route) === index);
  const ordered = [...byType].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const stepFor = (entries: Array<[string, QaIssue[]]>) => {
    const stepPages = entries.flatMap(([type, list]) => typePages(type, list)).filter((page, index, all) => all.findIndex((other) => other.route === page.route) === index);
    const list = entries.flatMap(([, issues]) => issues);
    const label = entries.length === 1 ? typeLabel(entries[0][0].startsWith('templates/') ? entries[0][0] : null, typePages(entries[0][0], entries[0][1])) : entries.map(([type, issues]) => typeLabel(type.startsWith('templates/') ? type : null, typePages(type, issues))).join(' + ').slice(0, 80);
    const slug = entries.length === 1 ? (entries[0][0].startsWith('templates/') ? slugForRoute(entries[0][0].replace(/^templates\//, '').replace(/\.json$/, '')) : pageOf(entries[0][0]).slug) : `pages-${steps.filter((step) => step.kind === 'pages').length + 1}`;
    keep(makeStep('pages', uniqueId(`fix-${iter}-${slug}`), label, stepPages, list, notesFor(new Set(stepPages.map((page) => page.route))), countBy(list, (issue) => issue.page), options));
  };
  for (const entry of ordered.filter(([, list]) => list.length > OWN_STEP_ABOVE)) stepFor([entry]);
  let bucket: Array<[string, QaIssue[]]> = []; let merged = 0;
  for (const entry of ordered.filter(([, list]) => list.length <= OWN_STEP_ABOVE)) {
    if (bucket.length && merged + entry[1].length > MERGED_MAX) { stepFor(bucket); bucket = []; merged = 0; }
    bucket.push(entry); merged += entry[1].length;
  }
  if (bucket.length) stepFor(bucket);

  if (shared.length || smallPattern.length) {
    const keys: Record<string, number> = { ...(shared.length ? { [SHARED_KEY]: shared.length } : {}), ...(smallPatternCount ? { [PATTERN_KEY]: smallPatternCount } : {}) };
    keep(makeStep('shared', uniqueId(`fix-${iter}-shared`), smallPattern.length ? 'Shared parts and repeated differences' : 'Shared parts', smallPatternPages, [...shared, ...smallPattern], [], keys, options));
  }
  return finish();

  function finish(): FixRoundPlan {
    const order: Record<FixStepKind, number> = { all: 0, pattern: 1, pages: 2, shared: 3 };
    const clean = steps.map(({ cannotFix: _unused, ...step }) => step).sort((a, b) => order[a.kind] - order[b.kind]);
    return { steps: clean, skipped, notes: notes.length, fixable: clean.reduce((sum, step) => sum + step.issues.length + step.omitted, 0) };
  }
}

/** The steps only (tests and older callers). */
export function planFixSteps(issues: QaIssue[], pages: FixPage[], options: PlanOptions): PlannedFixStep[] {
  return planFixRound(issues, pages, options).steps;
}

// ---- Prompts -------------------------------------------------------------------------------------

/** Placeholder values that come from the job (the same names the build steps use). */
export function jobValues(job: FactoryJobRecord, recipe: Recipe): Record<string, string> {
  let storeHost = '';
  try { storeHost = new URL(job.store_url).host.toLowerCase(); } catch { /* left empty */ }
  return {
    NAME: job.name, PREFIX: job.prefix, ROOT: job.workspace_path, REACT_URL: job.react_url.replace(/\/+$/, ''),
    STORE_URL: storeHost ? `https://${storeHost}` : job.store_url, STORE_HOST: storeHost, DEV_THEME_NAME: job.dev_theme_name || `${job.name} (Manasites draft)`,
    RECIPE_VERSION: recipe.version,
  };
}

function renderIssues(step: PlannedFixStep, allIssues: QaIssue[]): string {
  // The same finding on other pages: the cause may be shared (a page step then asks the shared step).
  const pagesOf = new Map<string, Set<string>>();
  for (const issue of allIssues) {
    const set = pagesOf.get(findingKey(issue)) ?? new Set<string>();
    set.add(issue.page);
    pagesOf.set(findingKey(issue), set);
  }
  const lines = step.issues.map((issue, index) => {
    const others = step.kind === 'pattern' ? [] : [...(pagesOf.get(findingKey(issue)) ?? [])].filter((route) => route !== issue.page);
    const detail = issue.detail ? `\n   ${issue.detail.slice(0, DETAIL_CHARS).replace(/\n/g, '\n   ')}${issue.detail.length > DETAIL_CHARS ? ' …' : ''}` : '';
    const elsewhere = others.length ? `\n   (Same finding on ${others.length} other page(s): ${others.slice(0, 6).join(', ')}${others.length > 6 ? ', …' : ''}.)` : '';
    const listed = issue.pages && issue.pages.length > 1 ? `\n   (Pages: ${issue.pages.slice(0, 12).join(', ')}${issue.pages.length > 12 ? ', …' : ''}.)` : '';
    return `${index + 1}. **[${issue.kind}]** \`${issue.page}\` — ${issue.title}${detail}${listed}${elsewhere}`;
  });
  if (step.escalated) lines.unshift('**Second try.** The last fix round changed little for these findings. Before you edit, read the newest `factory/logs/fix-complete-*.md` (what the first try did and why). Do not repeat that approach: find the real cause first, for example by comparing the React component with the Liquid section side by side.', '');
  if (step.omitted) lines.push('', `${step.omitted} more finding(s) of lower priority are not listed. Fix them only when a cause you fix covers them too.`);
  if (!lines.length) lines.push('No findings of their own: this step handles the requests below.');
  if (step.notes.length) {
    lines.push('', `**Notes, not work** (no score weight; never delete or rewrite a section because of them): the check found ${step.notes.length} band(s) on Shopify that it could not pair with the React page:`);
    step.notes.slice(0, 8).forEach((note) => lines.push(`- \`${note.page}\` — ${note.title}`));
  }
  return lines.join('\n');
}

function pageTable(pages: FixPage[], values: Record<string, string>): string[] {
  const rows = pages.slice(0, 20).map((page) => {
    const url = `${values.REACT_URL}${page.route === '/' ? '/' : page.route}`;
    return `| \`${page.route}\` | ${url} | ${page.file ? `\`react_files/${page.file}\`` : 'find the component for this route'} | ${page.template ? `\`${page.template}\`` : 'see `qa/state/handles.json`'} |`;
  });
  if (pages.length > 20) rows.push(`| … ${pages.length - 20} more | | | |`);
  return ['| Route | React page | React file | Template |', '|---|---|---|---|', ...rows];
}

function renderScope(step: PlannedFixStep, values: Record<string, string>, sectionFiles: string | null): string {
  const files = sectionFiles ? ['', '**Theme files of these pages** (from their templates; line counts, so you read only what you need):', '', sectionFiles] : [];
  if (step.kind === 'shared') {
    const repeated = step.pages.length ? ['', 'It also fixes the differences that repeat on several pages (each lists its pages): usually one cause, fixed once in every place.', '', ...pageTable(step.pages, values)] : [];
    return ['**Your scope: the shared parts of the theme.** Header and footer, layout, shared snippets, `assets/`, `config/`, and pages or blogs the store is missing.', `React site: ${values.REACT_URL}`, ...repeated, ...files].join('\n');
  }
  if (step.kind === 'pattern') {
    return ['**Your scope: differences that repeat on 3 or more page types.** Each finding lists its pages. Usually one cause (a shared snippet, or the same section copied into each page) explains all of them: find it and fix it once, in every place it lives.', '', ...pageTable(step.pages, values), ...files].join('\n');
  }
  if (step.kind === 'all') {
    // Plan B3: in T7 a one-session step fixed the first findings and stopped; the rest waited a round.
    return ['**Your scope: every difference of this round** (it is small, so one session does it all): the pages below and the shared parts (header, footer, layout).', '', `**Work through the whole list.** Try every one of the ${step.issues.length} findings before you write the signal file: fix it, or list it as skipped with the reason. Do the most important first, but do not stop after the first few.`, '', ...pageTable(step.pages, values), ...files].join('\n');
  }
  return ['**Your scope:**', '', ...pageTable(step.pages, values), ...files].join('\n');
}

function renderFilesRule(step: PlannedFixStep, values: Record<string, string>, iteration: number, requests: string | null): string {
  if (step.kind === 'shared') {
    const parts = [step.pages.length
      ? '9. **Files you may change:** shared files (layout, header, footer, shared snippets, `assets/`, `config/`), the store pages or blogs a missing page needs, and, for a difference that repeats on several pages, the sections of those pages. This step runs alone, after the page steps.'
      : '9. **Files you may change:** shared files only (layout, header, footer, shared snippets, `assets/`, `config/`), and the store pages or blogs a missing page needs. This step runs alone, after the page steps. Do not rewrite page sections.'];
    if (requests) parts.push('', '**Requests from this round\'s page steps** (they found a cause in a shared file; fix the ones that are real):', '', requests.slice(0, 6000));
    return parts.join('\n');
  }
  if (step.kind === 'all') return '9. **Files you may change:** any theme file this round needs. No other session runs at the same time.';
  if (step.kind === 'pattern') return '9. **Files you may change:** the sections and templates of the listed pages, and the snippets they share. This step runs alone, before the page steps.';
  return `9. **Files you may change:** the template and the sections of the page(s) in your scope, and snippets that only these pages use (\`snippets/${values.PREFIX}-<page slug>-*.liquid\`). Shared files (layout, header, footer, shared snippets, \`assets/\`, \`config/\`) belong to the shared step, which runs after the page steps. If a finding needs a change in a shared file, do not edit it: append the file, the problem and the change it needs to \`qa/reports/fix-${iteration}-shared-requests.md\`, and list the finding as skipped.`;
}

export interface FixPromptContext { iteration: number; regressed: boolean; allIssues: QaIssue[]; requests: string | null; sectionFiles?: string | null }

/** The prompt of one step (null when the recipe has no fixStep part). */
export function renderFixStepPrompt(recipe: Recipe, base: Record<string, string>, step: PlannedFixStep, context: FixPromptContext): string | null {
  const values: Record<string, string> = { ...base, ITER: String(context.iteration), SIGNAL: step.signal, ISSUE_COUNT: String(step.issues.length), FIX_SCOPE_TITLE: step.label };
  values.FIX_SCOPE = renderScope(step, values, context.sectionFiles ?? null);
  values.FIX_ISSUES = renderIssues(step, context.allIssues);
  values.FIX_FILES_RULE = renderFilesRule(step, values, context.iteration, context.requests);
  values.REGRESSION_BANNER = context.regressed ? recipe.note('REGRESSION_BANNER', values) : '';
  return recipe.fixStep(values)?.prompt ?? null;
}

/**
 * The section files of the step's pages, read from their templates (and the header/footer groups for
 * shared and one-session steps), with line counts: "- `sections/ab-home-hero.liquid` (71 lines)".
 */
export async function sectionFilesFor(workspace: string, step: PlannedFixStep): Promise<string | null> {
  const templates = new Set(step.pages.map((page) => page.template).filter((template): template is string => Boolean(template)));
  const groups = step.kind === 'shared' || step.kind === 'all' ? ['sections/header-group.json', 'sections/footer-group.json'] : [];
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const file of [...templates, ...groups].slice(0, 12)) {
    let json: { sections?: Record<string, { type?: string }>; order?: string[] };
    try { json = JSON.parse((await readFile(path.join(workspace, file), 'utf8')).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '')); } catch { continue; }
    const types = (json.order ?? Object.keys(json.sections ?? {})).map((key) => json.sections?.[key]?.type).filter((type): type is string => Boolean(type));
    const entries: string[] = [];
    for (const type of types) {
      const section = `sections/${type}.liquid`;
      if (seen.has(section)) continue;
      seen.add(section);
      const count = await readFile(path.join(workspace, section), 'utf8').then((text) => text.split('\n').length, () => null);
      entries.push(`\`${section}\`${count != null ? ` (${count} lines)` : ' (missing)'}`);
    }
    if (entries.length) lines.push(`- \`${file}\`: ${entries.join(', ')}`);
  }
  return lines.length ? lines.join('\n') : null;
}

/** Keeps a copy of each step's prompt with the build's logs (web builds: our server, our prompts). */
export async function savePromptCopy(workspace: string, stepId: string, prompt: string): Promise<void> {
  const dir = path.join(workspace, 'factory', 'logs', 'fix-prompts');
  await mkdir(dir, { recursive: true }).catch(() => {});
  await writeFile(path.join(dir, `${stepId}.md`), prompt).catch(() => {});
}

// ---- Cost estimate (stop rule C4) ------------------------------------------------------------------

/** What one fix step costs on average: this build's earlier steps, else 0.60 (the plan's first guess). */
export function meanStepCost(records: FixRecord[]): number {
  const costs = records.filter((record): record is FixStepRecord => record.type === 'step' && record.kind !== 'single').map((record) => record.usage?.costUsd).filter((usd): usd is number => typeof usd === 'number' && usd > 0);
  return costs.length ? costs.reduce((sum, usd) => sum + usd, 0) / costs.length : 0.6;
}

// ---- Stop rules before an automatic round (cost plan C4) ------------------------------------------

export interface ScoreParts { presence: number | null; text: number | null; interaction: number | null }

/**
 * Why the next automatic fix round should not run (null = run it):
 *   1. reach: fixing every listed difference cannot lift the score to the goal;
 *   2. the last round, with Opus in it, gained under 1 point;
 *   3. the last round cost more than $3 per point and the goal is more than 4 points away.
 * The customer can still press "Fix differences": these rules guard only the automatic loop.
 */
export async function roundStopReason(job: Pick<FactoryJobRecord, 'workspace_path'>, iteration: number, score: number, parts: ScoreParts, goal: number, issues: QaIssue[], weights = { presence: 0.5, text: 0.3, interaction: 0.2 }): Promise<string | null> {
  const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
  const work = issues.filter((issue) => !isNoteOnly(issue));
  const gap = (value: number | null, has: boolean) => (value != null && has ? 1 - value : 0);
  const reach = score
    + weights.presence * gap(parts.presence, work.some((issue) => /missing_(section|page)|structure/.test(issue.kind)))
    + weights.text * gap(parts.text, work.some((issue) => issue.kind === 'text_drift'))
    + weights.interaction * gap(parts.interaction, work.some((issue) => /interaction/.test(issue.kind)));
  if (reach < goal - 0.0005) return `Stopped at ${pct(score)} match: fixing every difference the check lists reaches about ${pct(Math.min(1, reach))}, under the ${Math.round(goal * 100)}% goal. Have a look at the differences, or mark the right ones "It's fine".`;
  const records = await readFixRecords(job.workspace_path);
  const last = records.filter((record): record is FixRoundResultRecord => record.type === 'round-result' && record.checkIteration === iteration).at(-1);
  if (!last || last.scoreBefore == null) return null;
  const gained = (last.scoreAfter - last.scoreBefore) * 100;
  const steps = records.filter((record): record is FixStepRecord => record.type === 'step' && record.iteration === last.fixIteration);
  if (gained < 1 && steps.some((step) => step.model === 'opus' || step.escalated)) return `Stopped at ${pct(score)} match: the last fix round was a second try and gained under 1 point. Have a look at the differences.`;
  if (last.costUsd != null && gained > 0 && last.costUsd / gained > 3 && (goal - score) * 100 > 4) return `Stopped at ${pct(score)} match: the last fix round cost $${(last.costUsd / gained).toFixed(2)} of AI per point, and the goal is ${((goal - score) * 100).toFixed(1)} points away. Press Fix differences to go on anyway.`;
  return null;
}

// ---- Round results -------------------------------------------------------------------------------

// The same finding keeps its key from one check to the next (plan A6): "(56% match)" becoming
// "(70% match)" is the same text finding, not one fixed and one added. Only the parts that change
// between checks go; other numbers stay ("Missing control 1" and "… 2" are two findings).
const fullKey = (issue: QaIssue) => `${issue.kind}|${issue.page}|${stableTitle(issue.title)}`;

/**
 * After the check that follows a fix round: what the round changed (findings fixed and added, per
 * page and per kind) and what it cost. Written only when that round has a record.
 */
export async function recordRoundResult(job: FactoryJobRecord, fixIteration: number, checkIteration: number, scoreBefore: number | null, scoreAfter: number): Promise<FixRoundResultRecord | null> {
  const records = await readFixRecords(job.workspace_path);
  const round = records.filter((record): record is FixRoundRecord => record.type === 'round' && record.iteration === fixIteration).at(-1);
  if (!round) return null;
  if (records.some((record) => record.type === 'round-result' && record.fixIteration === fixIteration && record.checkIteration === checkIteration)) return null;
  const before = await checkIssues(job, fixIteration);
  const after = await checkIssues(job, checkIteration);
  if (!before || !after) return null;
  const beforeKeys = new Set(before.map(fullKey));
  const afterKeys = new Set(after.map(fullKey));
  const fixed = [...beforeKeys].filter((key) => !afterKeys.has(key)).length;
  const added = [...afterKeys].filter((key) => !beforeKeys.has(key)).length;
  const pair = (a: Record<string, number>, b: Record<string, number>) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((key) => [key, [a[key] ?? 0, b[key] ?? 0] as [number, number]]));
  const steps = records.filter((record): record is FixStepRecord => record.type === 'step' && record.iteration === fixIteration);
  const costs = steps.map((step) => step.usage?.costUsd).filter((usd): usd is number => typeof usd === 'number');
  const costUsd = costs.length ? Math.round(costs.reduce((sum, usd) => sum + usd, 0) * 10_000) / 10_000 : null;
  const gained = scoreBefore != null ? (scoreAfter - scoreBefore) * 100 : null;
  const result: FixRoundResultRecord = {
    v: 1, type: 'round-result', at: new Date().toISOString(), jobId: job.id, jobName: job.name,
    fixIteration, checkIteration, mode: round.mode ?? 'unknown', scoreBefore, scoreAfter,
    issuesBefore: before.length, issuesAfter: after.length, fixed, added,
    byPage: pair(countBy(before, (issue) => issue.page), countBy(after, (issue) => issue.page)),
    byKind: pair(countBy(before, (issue) => issue.kind), countBy(after, (issue) => issue.kind)),
    costUsd, usdPerFixed: costUsd != null && fixed > 0 ? Math.round((costUsd / fixed) * 10_000) / 10_000 : null,
    usdPerPoint: costUsd != null && gained != null && gained > 0 ? Math.round((costUsd / gained) * 10_000) / 10_000 : null,
  };
  const verdicts = await judgeSteps(job, fixIteration, checkIteration, steps, before, after).catch(() => null);
  if (verdicts?.length) result.stepVerdicts = verdicts;
  await appendFixRecord(job, result);
  return result;
}

// ---- Keep or undo a fix step (plan I6 stage 2, log only) ------------------------------------------

export interface StepVerdict {
  stepId: string; kind: string; pages: string[];
  /** Mean page score of the judged pages before and after the round (0–1; null when not scored). */
  before: number | null; after: number | null;
  /** New "missing section" or "missing page" findings on the judged pages. */
  newBlocking: number;
  verdict: 'keep' | 'would_undo' | 'unclear';
  reason: string;
}

interface PageRow { route: string; status?: string; reactSections?: number; matched?: number; textScore?: number | null; tested?: number; same?: number }

async function reportPages(job: Pick<FactoryJobRecord, 'workspace_path'>, name: string): Promise<PageRow[]> {
  try { return (JSON.parse(await readFile(path.join(job.workspace_path, 'qa', 'reports', 'factory', name), 'utf8')) as { pages?: PageRow[] }).pages ?? []; } catch { return []; }
}

/** One page's score from a check, with the build score's weights, over the parts the page has. */
export function pageScore(sections: PageRow | undefined, clicks: PageRow | undefined, weights = DEFAULT_SCORE_WEIGHTS): number | null {
  const parts: Array<[number, number]> = [];
  if (sections && (sections.status === 'ok' || sections.status === 'missing_page') && (sections.reactSections ?? 0) > 0) {
    parts.push([(sections.matched ?? 0) / (sections.reactSections ?? 1), weights.presence]);
    if (sections.textScore != null) parts.push([sections.textScore, weights.text]);
  }
  if (clicks && (clicks.tested ?? 0) > 0) parts.push([(clicks.same ?? 0) / (clicks.tested ?? 1), weights.interaction]);
  const weight = parts.reduce((sum, [, w]) => sum + w, 0);
  return weight ? parts.reduce((sum, [score, w]) => sum + score * w, 0) / weight : null;
}

/**
 * The verdict for each step of a round: "would_undo" when the pages it worked on lost more than one
 * point on average, or got a new missing section or page; "unclear" when they were not scored both
 * times. Page steps are judged on their own pages; the shared, pattern and one-session steps on the
 * pages no page step worked on. Log only: the build loop changes nothing because of it.
 */
export async function judgeSteps(job: Pick<FactoryJobRecord, 'workspace_path'>, fixIteration: number, checkIteration: number, steps: FixStepRecord[], before: QaIssue[], after: QaIssue[]): Promise<StepVerdict[]> {
  const [sectionsBefore, sectionsAfter, clicksBefore, clicksAfter] = await Promise.all([
    reportPages(job, `sections-${fixIteration}.json`), reportPages(job, `sections-${checkIteration}.json`),
    reportPages(job, `interactions-${fixIteration}.json`), reportPages(job, `interactions-${checkIteration}.json`),
  ]);
  const index = (rows: PageRow[]) => new Map(rows.map((row) => [row.route, row]));
  const sB = index(sectionsBefore); const sA = index(sectionsAfter); const cB = index(clicksBefore); const cA = index(clicksAfter);
  const allRoutes = [...new Set([...sB.keys(), ...sA.keys()])];
  const pageStepRoutes = new Set(steps.filter((step) => step.kind === 'pages').flatMap((step) => step.pages));
  const blockingKeys = (issues: QaIssue[]) => new Set(issues.filter((issue) => issue.kind === 'missing_section' || issue.kind === 'missing_page').map((issue) => `${issue.kind}|${issue.page}|${stableTitle(issue.title)}`));
  const blockingBefore = blockingKeys(before);
  const newBlockingAfter = [...blockingKeys(after)].filter((key) => !blockingBefore.has(key));
  const mean = (values: Array<number | null>) => { const known = values.filter((value): value is number => value != null); return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null; };
  return steps.map((step) => {
    const routes = step.kind === 'pages' ? step.pages : allRoutes.filter((route) => !pageStepRoutes.has(route));
    const judged = routes.length ? routes : allRoutes;
    const scoreBefore = mean(judged.map((route) => pageScore(sB.get(route), cB.get(route))));
    const scoreAfter = mean(judged.map((route) => pageScore(sA.get(route), cA.get(route))));
    const newBlocking = newBlockingAfter.filter((key) => judged.includes(key.split('|')[1])).length;
    const round3 = (value: number | null) => (value == null ? null : Math.round(value * 1000) / 1000);
    let verdict: StepVerdict['verdict'] = 'keep';
    let reason = 'its pages did not get worse';
    if (scoreBefore == null || scoreAfter == null) { verdict = 'unclear'; reason = 'its pages were not scored in both checks'; }
    else if (newBlocking > 0) { verdict = 'would_undo'; reason = `${newBlocking} new missing section(s) or page(s) on its pages`; }
    else if (scoreAfter - scoreBefore < -0.01) { verdict = 'would_undo'; reason = `its pages lost ${((scoreBefore - scoreAfter) * 100).toFixed(1)} points`; }
    return { stepId: step.stepId, kind: step.kind, pages: judged, before: round3(scoreBefore), after: round3(scoreAfter), newBlocking, verdict, reason };
  });
}
