// The step protocol without HTTP and without a database: create / next / result as plain functions.
//
// Two callers use it:
//   - the Cloud's routes (routes.ts), with the build's steps in SQLite (store.ts);
//   - the web app's in-process step service (server/factory/step-service.ts), with the steps in a
//     JSON file in the build's workspace. Hosted builds need no Cloud and no network for their steps.
//
// A `StepLedger` is the only storage the functions see. Requests arrive as untrusted JSON objects
// and are checked here; a bad request throws StepInputError (the Cloud answers it with HTTP 400).
import { decideNext, issueCap, missingOutputs, normalizePages, pageModel, planSteps, planView, signalFor, slugForRoute, MAX_PAGES, REQUIRED_OUTPUTS, type BuildPage, type PlannedStep, type StepRecord } from './plan';
import type { Recipe, RecipeModel } from './recipe';

export type BuildStatus = 'running' | 'blocked' | 'aborted' | 'done';

/** Job details the app sends when a build starts; they fill the recipe's placeholders. */
export interface BuildMeta {
  name: string;
  prefix: string;
  storeHost: string;
  reactUrl: string;
  root: string;
  devThemeName: string;
  qaEngine: string;
  /** Routes a Rebuild found already built (their page steps verify instead of rewriting). */
  rebuiltRoutes: string[];
  appVersion: string | null;
  /** false: no AI check step after each page (web builds). Missing = true (older builds, desktop). */
  verifySteps?: boolean;
}

/** Outcomes the app reports for a step. 'done' = its signal file appeared. */
export const STEP_OUTCOMES = ['done', 'failed', 'blocked', 'aborted', 'timeout', 'inactivity', 'usage_limit', 'spawn_error', 'killed'] as const;
export type StepOutcome = typeof STEP_OUTCOMES[number];

/** Late results accepted per /next call. */
export const MAX_LATE_RESULTS = 200;
export const SESSION = /^[A-Za-z0-9_-]{8,64}$/;
export const STEP_ID = /^(preflight|inventory|bootstrap|store-setup|final|(page|verify):[a-z0-9-]{1,60}|fix:\d{1,3})$/;

/** A request that is not valid. The Cloud turns it into HTTP 400. */
export class StepInputError extends Error {}

export const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const bad = (message: string) => new StepInputError(message);

export function parseMeta(body: Record<string, unknown>): BuildMeta {
  const name = text(body.name, 120).replace(/[\r\n]+/g, ' ');
  if (!name) throw bad('name is required.');
  const prefix = text(body.prefix, 10).toLowerCase();
  if (!/^[a-z][a-z0-9]{1,2}$/.test(prefix)) throw bad('prefix must be 2-3 characters (letters/digits, starting with a letter).');
  const storeHost = (text(body.storeHost, 200) || text(body.storeUrl, 200).replace(/^https?:\/\//i, '').replace(/\/.*$/, '')).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(storeHost)) throw bad('storeHost must be a *.myshopify.com domain.');
  const reactUrl = text(body.reactUrl, 500).replace(/\/+$/, '');
  try { if (!/^https?:$/.test(new URL(reactUrl).protocol)) throw new Error(); } catch { throw bad('reactUrl must be an http(s) URL.'); }
  const root = text(body.root, 500);
  if (!root || /[\r\n`]/.test(root)) throw bad('root (the project folder) is required.');
  const rebuiltRoutes = Array.isArray(body.rebuiltRoutes) ? body.rebuiltRoutes.map((route) => text(route, 200)).filter((route) => route.startsWith('/')).slice(0, MAX_PAGES) : [];
  return {
    name, prefix, storeHost, reactUrl, root,
    devThemeName: text(body.devThemeName, 120).replace(/[\r\n]+/g, ' ') || `${name} (Manasites draft)`,
    qaEngine: ['playwright', 'headed', 'chrome'].includes(text(body.qaEngine, 20)) ? text(body.qaEngine, 20) : 'playwright',
    rebuiltRoutes,
    appVersion: text(body.appVersion, 40) || null,
    ...(body.verifySteps === false ? { verifySteps: false } : {}),
  };
}

export function buildValues(meta: BuildMeta, recipe: Recipe): Record<string, string> {
  return {
    NAME: meta.name, PREFIX: meta.prefix, ROOT: meta.root, REACT_URL: meta.reactUrl,
    STORE_URL: `https://${meta.storeHost}`, STORE_HOST: meta.storeHost, DEV_THEME_NAME: meta.devThemeName,
    RECIPE_VERSION: recipe.version,
  };
}

export function pageValues(meta: BuildMeta, page: BuildPage): Record<string, string> {
  const home = page.route === '/';
  const handle = page.handle ?? (home ? '' : slugForRoute(page.route));
  return {
    PAGE_ROUTE: page.route,
    PAGE_NAME: page.name,
    PAGE_SLUG: page.slug,
    PAGE_HANDLE: handle,
    PAGE_TEMPLATE: (page.template ?? (home ? 'index.json' : `page.${meta.prefix}_${handle.replace(/-/g, '_')}.json`)).replace(/^templates\//, ''),
    PAGE_REACT_FILE: page.file ?? 'src/pages/ (find the component for this route)',
    PAGE_BANDS: page.bands != null ? String(page.bands) : 'not counted — count them yourself',
    REACT_PAGE_URL: `${meta.reactUrl}${home ? '/' : page.route}`,
  };
}

/** Joins the project root and a workspace-relative path in the root's own separator style. */
export function underRoot(root: string, relative: string) {
  const windows = /^[A-Za-z]:[\\/]/.test(root) || root.includes('\\');
  const sep = windows ? '\\' : '/';
  return `${root.replace(/[\\/]+$/, '')}${sep}${relative.split('/').join(sep)}`;
}

/** One stored step attempt (a row of build_steps, or an entry of the local JSON file). */
export interface StepRow { step_id: string; attempt: number; session: string | null; status: string; detail: string | null }

/** Per step id: done?, failures in this session, attempts, last status/detail. Rows in the order they were written. */
export function recordsFromRows(rows: Iterable<StepRow>, session: string | null): Map<string, StepRecord> {
  const records = new Map<string, StepRecord>();
  for (const row of rows) {
    const record = records.get(row.step_id) ?? { done: false, failuresThisSession: 0, attempts: 0, lastStatus: null, lastDetail: null };
    if (row.status === 'done') record.done = true;
    if (row.status === 'failed' && session && row.session === session) record.failuresThisSession += 1;
    record.attempts = Math.max(record.attempts, row.attempt);
    record.lastStatus = row.status;
    record.lastDetail = row.detail;
    records.set(row.step_id, record);
  }
  return records;
}

/** Where one build keeps its step history. */
export interface StepLedger {
  records(session: string | null): Map<string, StepRecord>;
  /** Records that a step was handed out; returns its attempt number. Counts toward the build's cap. */
  issue(stepId: string, kind: string, session: string): number;
  /** Records how a step ended (see store.ts recordResult for the rules). */
  result(stepId: string, kind: string, outcome: StepOutcome, detail: string | null, session: string | null): void;
  /** Turns a step's "done" into a failed attempt (its required outputs are missing). */
  rejectDone(stepId: string, detail: string): void;
  setStatus(status: BuildStatus, detail: string | null): void;
  /** The build's status when the request started. */
  status(): BuildStatus;
  /** Steps handed out so far, when the request started. */
  stepsIssued(): number;
}

/** A build as the protocol sees it. */
export interface StepBuild { meta: BuildMeta; pages: BuildPage[] }

/** What a prompt decorator learns about a step (the Cloud adds the account, device and build). */
export interface StepPromptInfo { stepId: string; kind: string; attempt: number }

export interface StepHooks {
  /** Gets every prompt before it leaves. Default: unchanged. */
  decorate?: (prompt: string, info: StepPromptInfo) => string;
  /** The AI tokens a step used, as the app reported them (the Cloud keeps them for its admin pages). */
  onUsage?: (stepId: string, usage: unknown) => void;
}

/** The step answer the app runs (runner.ts CloudStep). */
export interface IssuedStep {
  id: string; kind: string; title: string; prompt: string; model: RecipeModel; signal: string; attempt: number;
  parallelGroup?: string;
  page?: { route: string; slug: string; name: string };
}

export const stepTitles = (recipe: Recipe, meta: BuildMeta) => (step: PlannedStep) =>
  recipe.stepTitle(step.kind, step.page ? { ...buildValues(meta, recipe), ...pageValues(meta, step.page) } : buildValues(meta, recipe));

/** The plan as the app shows it (ids, titles, states — never prompts). */
export function planOf(recipe: Recipe, build: StepBuild, ledger: StepLedger, session: string | null, running = new Set<string>()) {
  const plan = planSteps(build.pages, { verify: build.meta.verifySteps !== false });
  const records = ledger.records(session);
  const titles = stepTitles(recipe, build.meta);
  const { skipped } = decideNext(plan, records, running, titles);
  return planView(plan, records, running, skipped, titles);
}

/** Records the hand-out, renders the prompt and returns the step for the app to run. */
export function issueStep(recipe: Recipe, build: StepBuild, ledger: StepLedger, step: PlannedStep, session: string, decorate: StepHooks['decorate']): IssuedStep {
  const attempt = ledger.issue(step.id, step.kind, session);
  const meta = build.meta;
  const rebuilt = Boolean(step.page && step.kind === 'page' && meta.rebuiltRoutes.includes(step.page.route));
  const values: Record<string, string> = { ...buildValues(meta, recipe), ...(step.page ? pageValues(meta, step.page) : {}), STEP_ID: step.id, SIGNAL: signalFor(step.id) };
  values.REBUILD_NOTE = rebuilt ? recipe.note('REBUILD_NOTE', values) : '';
  const composed = recipe.step(step.kind, values);
  const model: RecipeModel = composed.model === 'page' ? pageModel(step.page!) : composed.model;
  const prompt = decorate ? decorate(composed.prompt, { stepId: step.id, kind: step.kind, attempt }) : composed.prompt;
  return {
    id: step.id, kind: step.kind, title: composed.title, prompt, model, signal: signalFor(step.id), attempt,
    ...(composed.parallelGroup ? { parallelGroup: composed.parallelGroup } : {}),
    ...(step.page ? { page: { route: step.page.route, slug: step.page.slug, name: step.page.name } } : {}),
  };
}

/** POST /pages: the new page list (replace, or add to the current one with `replace: false`). */
export function pagesFromRequest(current: BuildPage[], body: Record<string, unknown>): BuildPage[] {
  if (!Array.isArray(body.pages)) throw bad('pages must be an array.');
  const incoming = body.pages as unknown[];
  return normalizePages(body.replace === false ? [...current.map((page) => ({ ...page })), ...incoming] : incoming);
}

/**
 * POST /next: takes the late results and the workspace facts, then decides what runs next.
 * Returns the JSON answer: { step } | { wait } | { done } | { blocked, code }, each with plan and recipeVersion.
 */
export function answerNext(recipe: Recipe, build: StepBuild, ledger: StepLedger, body: Record<string, unknown>, hooks: StepHooks = {}): Record<string, unknown> {
  const session = text(body.session, 64);
  if (!SESSION.test(session)) throw bad('session must be 8-64 letters, digits, _ or -.');
  const running = new Set((Array.isArray(body.running) ? body.running : []).map((id) => text(id, 80)).filter((id) => STEP_ID.test(id)).slice(0, 20));
  const plan = planSteps(build.pages, { verify: build.meta.verifySteps !== false });
  const known = new Set(plan.map((step) => step.id));

  // Results the app couldn't deliver earlier (offline for a moment) arrive here. The app sends at
  // most 150 per call (server/factory/convergence.ts unackedBatch).
  for (const entry of (Array.isArray(body.finished) ? body.finished : []).slice(0, MAX_LATE_RESULTS)) {
    const item = entry && typeof entry === 'object' ? entry as Record<string, unknown> : {};
    const stepId = text(item.id, 80);
    const outcome = text(item.outcome, 20) as StepOutcome;
    if (!known.has(stepId) || !STEP_OUTCOMES.includes(outcome)) continue;
    const step = plan.find((candidate) => candidate.id === stepId)!;
    ledger.result(stepId, step.kind, outcome, text(item.detail, 300) || 'reported later by the app', session);
    hooks.onUsage?.(stepId, item.usage);
  }

  const facts = body.facts && typeof body.facts === 'object' ? body.facts as Record<string, unknown> : {};
  // A core step that said "done" without leaving its required files behind did not finish: its
  // done becomes a failed attempt, so it is handed out again (and blocks after MAX_TRIES).
  const files = facts.files && typeof facts.files === 'object' && !Array.isArray(facts.files) ? facts.files as Record<string, unknown> : null;
  if (files) {
    for (const stepId of Object.keys(REQUIRED_OUTPUTS)) {
      const missing = missingOutputs(stepId, files);
      if (missing.length) ledger.rejectDone(stepId, `reported done, but ${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} missing`);
    }
  }
  const aborted = text(facts.aborted, 400);
  const blocked = text(facts.blocked, 400);
  const records = ledger.records(session);
  const titles = stepTitles(recipe, build.meta);
  const { decision, skipped } = decideNext(plan, records, running, titles);
  const view = planView(plan, records, running, skipped, titles);
  const answer = (payload: Record<string, unknown>) => ({ ...payload, plan: view, recipeVersion: recipe.version });

  // The workspace says it is stopped (BLOCKED.md / ABORTED.md): nothing more until it is cleared.
  if (aborted) { ledger.setStatus('aborted', aborted); return answer({ blocked: aborted, code: 'ABORTED' }); }
  if (blocked) { ledger.setStatus('blocked', blocked); return answer({ blocked, code: 'BLOCKED' }); }

  if (decision.kind === 'done') { if (ledger.status() !== 'done') ledger.setStatus('done', null); return answer({ done: true }); }
  if (decision.kind === 'wait') return answer({ wait: true });
  if (decision.kind === 'blocked') { ledger.setStatus('blocked', decision.reason); return answer({ blocked: decision.reason, code: 'STEP_FAILED' }); }
  if (ledger.stepsIssued() >= issueCap(build.pages.length)) {
    const reason = 'This build has asked for its steps too many times. Start a new build (Rebuild) — if it keeps happening, contact support.';
    ledger.setStatus('blocked', reason);
    return answer({ blocked: reason, code: 'STEP_LIMIT' });
  }
  const step = issueStep(recipe, build, ledger, decision.step, session, hooks.decorate);
  running.add(step.id);
  return { step, plan: planView(plan, ledger.records(session), running, skipped, titles), recipeVersion: recipe.version };
}

/** POST /result: how one step ended. Returns { ok, plan }. */
export function answerResult(recipe: Recipe, build: StepBuild, ledger: StepLedger, body: Record<string, unknown>, hooks: StepHooks = {}): Record<string, unknown> {
  const stepId = text(body.stepId, 80);
  const outcome = text(body.outcome, 20) as StepOutcome;
  if (!STEP_ID.test(stepId)) throw bad('stepId is not a step of this build.');
  if (!STEP_OUTCOMES.includes(outcome)) throw bad(`outcome must be one of ${STEP_OUTCOMES.join(', ')}.`);
  const plan = planSteps(build.pages, { verify: build.meta.verifySteps !== false });
  const step = plan.find((candidate) => candidate.id === stepId);
  if (!step && !stepId.startsWith('fix:')) throw bad('stepId is not a step of this build.');
  const session = SESSION.test(text(body.session, 64)) ? text(body.session, 64) : null;
  ledger.result(stepId, step?.kind ?? 'fix', outcome, text(body.detail, 500) || null, session);
  hooks.onUsage?.(stepId, body.usage);
  return { ok: true, plan: planOf(recipe, build, ledger, session) };
}
