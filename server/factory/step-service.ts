// The build steps of a web (hosted) build, in this process: no Cloud, no network.
//
// It answers the same requests as the Cloud's step routes (cloud/src/steps/routes.ts), with the
// same shared protocol code (cloud/src/steps/protocol.ts) and the same recipe (cloud/recipe), so
// convergence.ts runs a hosted build exactly like a desktop build on Manasites Cloud:
//
//   POST /v1/builds             → { buildId, recipeVersion, plan }
//   POST /v1/builds/:id/pages   → { pages, plan }
//   POST /v1/builds/:id/next    → { step } | { wait } | { done } | { blocked, code }   (+ plan, recipeVersion)
//   POST /v1/builds/:id/result  → { ok, plan }
//
// The step history is kept in factory/steps-build.json in the build's workspace (outside
// factory/steps/, which a new build empties). Resume and a server restart read it back and carry
// on at the first unfinished step. Hosted prompts get no watermark: the server is ours.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { normalizePages, type BuildPage } from '../../cloud/src/steps/plan';
import { answerNext, answerResult, pagesFromRequest, parseMeta, planOf, recordsFromRows, StepInputError, type BuildMeta, type BuildStatus, type StepBuild, type StepLedger, type StepRow } from '../../cloud/src/steps/protocol';
import { loadRecipe, type Recipe } from '../../cloud/src/steps/recipe';
import { CloudRequestError } from '../cloud-client';
import type { FactoryJobRecord } from '../db';

/** The same cap as the Cloud's (store.ts MAX_STEP_ROWS_PER_BUILD). */
const MAX_ROWS = 5000;

interface LocalRow extends StepRow { kind: string; issued_at: string; finished_at: string | null }

/** factory/steps-build.json */
export interface LocalStepState {
  v: 1;
  buildId: string;
  createdAt: string;
  recipeVersion: string;
  meta: BuildMeta;
  pages: BuildPage[];
  status: BuildStatus;
  detail: string | null;
  stepsIssued: number;
  rows: LocalRow[];
}

export const stepStatePath = (workspace: string) => path.join(workspace, 'factory', 'steps-build.json');

let cachedRecipe: Recipe | null = null;
/** The recipe, read once per process (cloud/recipe, or CLOUD_RECIPE_DIR). */
export function localRecipe(): Recipe {
  cachedRecipe ??= loadRecipe();
  return cachedRecipe;
}

export async function readStepState(workspace: string): Promise<LocalStepState | null> {
  try {
    const state = JSON.parse(await readFile(stepStatePath(workspace), 'utf8')) as LocalStepState;
    return state && state.v === 1 && typeof state.buildId === 'string' && Array.isArray(state.rows) ? state : null;
  } catch { return null; }
}

async function writeStepState(workspace: string, state: LocalStepState) {
  const file = stepStatePath(workspace);
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(state, null, 2) + '\n');
  await rename(temp, file);
}

/** The step history in the state object, with the same rules as the Cloud's SQLite store. */
function ledgerOf(state: LocalStepState): StepLedger {
  const startStatus = state.status;
  const startIssued = state.stepsIssued;
  const now = () => new Date().toISOString();
  const lastAttempt = (stepId: string) => state.rows.reduce((max, row) => (row.step_id === stepId ? Math.max(max, row.attempt) : max), 0);
  return {
    records: (session) => recordsFromRows(state.rows, session),
    issue(stepId, kind, session) {
      const attempt = lastAttempt(stepId) + 1;
      state.rows.push({ step_id: stepId, kind, attempt, session, status: 'issued', detail: null, issued_at: now(), finished_at: null });
      state.stepsIssued += 1;
      if (state.status !== 'done') state.status = 'running';
      return attempt;
    },
    result(stepId, kind, outcome, detail, session) {
      // Closes the newest open row of the step, or adds a row for a result that was never handed
      // out here (a repeat of the step's last result changes nothing).
      const open = [...state.rows].reverse().find((row) => row.step_id === stepId && row.status === 'issued');
      if (open) {
        Object.assign(open, { status: outcome, detail, finished_at: now(), session: session ?? open.session });
        return;
      }
      const last = [...state.rows].reverse().find((row) => row.step_id === stepId);
      if (last?.status === outcome || state.rows.length >= MAX_ROWS) return;
      state.rows.push({ step_id: stepId, kind, attempt: Math.max(1, lastAttempt(stepId)), session, status: outcome, detail, issued_at: now(), finished_at: now() });
    },
    rejectDone(stepId, detail) {
      for (const row of state.rows) if (row.step_id === stepId && row.status === 'done') Object.assign(row, { status: 'failed', detail });
    },
    setStatus(status, detail) { state.status = status; state.detail = detail; },
    status: () => startStatus,
    stepsIssued: () => startIssued,
  };
}

/** The values that come from the job record (the build store can change between runs of a web build). */
function liveMeta(job: FactoryJobRecord, meta: BuildMeta): BuildMeta {
  let storeHost = meta.storeHost;
  try { storeHost = new URL(job.store_url).host.toLowerCase() || storeHost; } catch { /* keep the stored one */ }
  return { ...meta, root: job.workspace_path, storeHost, devThemeName: job.dev_theme_name || meta.devThemeName };
}

// One request at a time per workspace (each request reads, changes and writes the state file).
const queues = new Map<string, Promise<unknown>>();
function serialized<T>(workspace: string, work: () => Promise<T>): Promise<T> {
  const previous = queues.get(workspace) ?? Promise.resolve();
  const next = previous.then(work, work);
  const tail = next.catch(() => {});
  queues.set(workspace, tail);
  void tail.then(() => { if (queues.get(workspace) === tail) queues.delete(workspace); });
  return next;
}

export type StepCall = <T = unknown>(route: string, body: Record<string, unknown>) => Promise<T>;

/**
 * The step service of one job, called like cloudFetch. An unknown build id answers 404 (as the
 * Cloud does), so the build loop starts a new build and carries over the steps already done.
 */
export function localStepService(job: FactoryJobRecord, options: { recipe?: Recipe } = {}): StepCall {
  const recipe = options.recipe ?? localRecipe();
  const workspace = job.workspace_path;
  const notFound = () => new CloudRequestError(404, 'NOT_FOUND', 'No such build.');
  const buildOf = (state: LocalStepState): StepBuild => ({ meta: liveMeta(job, state.meta), pages: state.pages });
  const invalid = (error: unknown) => (error instanceof StepInputError ? new CloudRequestError(400, 'BAD_REQUEST', error.message) : error);

  const call = async (route: string, body: Record<string, unknown>): Promise<unknown> => {
    if (route === '/v1/builds') {
      const meta = parseMeta(body);
      const state: LocalStepState = {
        v: 1, buildId: `lbld_${randomBytes(9).toString('base64url')}`, createdAt: new Date().toISOString(), recipeVersion: recipe.version,
        meta, pages: normalizePages(body.pages), status: 'running', detail: null, stepsIssued: 0, rows: [],
      };
      await writeStepState(workspace, state);
      return { buildId: state.buildId, recipeVersion: recipe.version, plan: planOf(recipe, buildOf(state), ledgerOf(state), null) };
    }
    const match = /^\/v1\/builds\/([^/]+)\/(pages|next|result)$/.exec(route);
    if (!match) throw new Error(`The step service has no route ${route}.`);
    const state = await readStepState(workspace);
    if (!state || state.buildId !== match[1]) throw notFound();
    const build = buildOf(state);
    const ledger = ledgerOf(state);
    let answer: unknown;
    if (match[2] === 'pages') {
      state.pages = pagesFromRequest(state.pages, body);
      answer = { pages: state.pages.map((page) => ({ route: page.route, slug: page.slug, name: page.name })), plan: planOf(recipe, { ...build, pages: state.pages }, ledger, null) };
    } else if (match[2] === 'next') {
      answer = answerNext(recipe, build, ledger, body);
    } else {
      answer = answerResult(recipe, build, ledger, body);
    }
    await writeStepState(workspace, state);
    return answer;
  };
  return <T>(route: string, body: Record<string, unknown>) => serialized(workspace, () => call(route, body).catch((error) => { throw invalid(error); })) as Promise<T>;
}
