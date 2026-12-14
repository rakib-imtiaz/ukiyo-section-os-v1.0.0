// Manasites Cloud step engine — the build recipe, one step at a time, to a signed-in app.
//
//   POST /v1/builds               { name, prefix, storeHost|storeUrl, reactUrl, root, devThemeName?, qaEngine?, pages?, rebuiltRoutes?, appVersion?, heartbeat? }
//                                 → 201 { buildId, recipeVersion, plan }
//                                 → 409 STORE_BUSY { device, since, retryAfterSec } while another device of the account builds the store
//   GET  /v1/builds/:id           → { build, plan, history }            (status only — never prompts)
//   POST /v1/builds/:id/pages     { pages: [...], replace?: true }      → { pages, plan }   (from qa/state/inventory.json)
//   POST /v1/builds/:id/next      { session, running?, finished?, facts?: { blocked?, aborted?, files?: { inventory, theme, bootstrap, handles, final, … } } }
//                                 → { step } | { wait: true } | { done: true } | { blocked: reason }   (+ plan, recipeVersion)
//                                 → 409 STORE_BUSY, as above (a resumed build waits for the other device's build)
//   POST /v1/builds/:id/alive     { release?: true } → { ok }   (newer apps: every 2 minutes while the build runs; release on stop)
//   POST /v1/builds/:id/result    { stepId, outcome, detail?, session?, usage? } → { ok, plan }
//                                 usage: { session, model?, input, output, cacheRead, cacheWrite, costUsd?, estimated? } — the AI
//                                 tokens the step used on the customer's own AI account (admin Builds & usage; also on /next `finished`)
//   POST /v1/builds/:id/fix       { iter, summary: { reportPath, issueCount?, regressed? }, session? }
//                                 → { prompt, model, signal, title, recipeVersion }
//
// Every call needs a valid pass (requirePass: signature, expiry, account usable, device signed in)
// and the build must belong to the pass's account — anyone else gets 404, as if it didn't exist.
// Prompts are rendered here (placeholders filled server-side), passed through `decoratePrompt`
// (identity by default; the watermark plugs in there) and never stored.
//
// One running build per store (decision D2, 2026-12-14): two computers on one account must not
// build the same store at once (they would both write its pages, menus and content). A build holds
// its store while it runs and its app is alive (store.ts storeHolder); a second device gets 409
// STORE_BUSY on create and on /next, and its app waits and asks again every minute.
import { Router, type Express } from 'express';
import { CloudError, bodyOf, handle, iso, type CloudContext } from '../context';
import { recordStepUsage } from '../admin-insights';
import { requirePass, type PassLocals } from '../middleware';
import { limitByIp } from '../rate-limit';
import { StepInputError, answerNext, answerResult, buildValues, pagesFromRequest, parseMeta, planOf, text, underRoot, SESSION, type StepLedger, type StepPromptInfo } from './protocol';
import { normalizePages } from './plan';
import { loadRecipe, type Recipe } from './recipe';
import { countFixIssues, createBuild, getBuildRow, loadBuild, markAlive, recordIssue, recordResult, rejectDone, savePages, setBuildStatus, stepHistory, stepRecords, storeHolder, type LoadedBuild } from './store';

/** What a prompt decorator learns about the prompt it is decorating. */
export interface PromptContext {
  accountId: string;
  deviceId: string;
  buildId: string;
  /** 'preflight', 'page:about', 'fix:3', ... */
  stepId: string;
  kind: string;
  attempt: number;
  recipeVersion: string;
}
/** Hook for Phase 4's watermark: gets every prompt before it leaves the Cloud. Default: unchanged. */
export type PromptDecorator = (prompt: string, context: PromptContext) => string;
export const identityDecorator: PromptDecorator = (prompt) => prompt;

export interface StepRouteOptions {
  decoratePrompt?: PromptDecorator;
  /** A preloaded recipe (tests); default: loadRecipe() from cloud/recipe or CLOUD_RECIPE_DIR. */
  recipe?: Recipe;
}

/** Wire-up for cloud/src/app.ts: after the JSON body parser, before notFound. */
export function registerStepRoutes(app: Express, ctx: CloudContext, options: StepRouteOptions = {}) {
  app.use('/v1/builds', stepsRouter(ctx, options));
}

/** Fix rounds per build: auto rounds (≤ 10 per run) plus hand-started "Fix" runs (≤ 10 each) on the
 *  same build for weeks — a Rebuild is the only reset, and it re-runs every step, so be generous. */
const MAX_FIX_ROUNDS = 120;
/** New builds per account per hour: every Rebuild and every job start makes one (several PCs, several jobs). */
const BUILDS_PER_HOUR = 60;
const bad = (message: string) => new CloudError(400, 'BAD_REQUEST', message);
/** Runs shared protocol code; its input errors become HTTP 400. */
function checked<T>(work: () => T): T {
  try { return work(); } catch (error) {
    if (error instanceof StepInputError) throw bad(error.message);
    throw error;
  }
}

export function stepsRouter(ctx: CloudContext, options: StepRouteOptions = {}) {
  const recipe = options.recipe ?? loadRecipe();
  const decorate = options.decoratePrompt ?? identityDecorator;
  try { ctx.db.sql.prepare('INSERT OR IGNORE INTO recipe_versions (id, version, notes, created_at) VALUES (?, ?, ?, ?)').run(`rv_${recipe.version}`, recipe.version, 'loaded by the step engine', ctx.now()); } catch { /* bookkeeping only */ }

  const router = Router();
  router.use(limitByIp(ctx, 'builds', 1200, 5 * 60_000), requirePass(ctx));

  const locals = (response: { locals: unknown }) => response.locals as PassLocals;
  /** The build, if it belongs to the pass's account (404 otherwise — no probing other accounts' ids). */
  const ownBuild = (id: string, accountId: string): LoadedBuild => {
    const row = /^bld_[A-Za-z0-9_-]{8,40}$/.test(id) ? getBuildRow(ctx, id) : null;
    if (!row || row.account_id !== accountId) throw new CloudError(404, 'NOT_FOUND', 'No such build.');
    return loadBuild(row);
  };
  const throttle = (accountId: string) => ctx.limiter.enforce(`acc:steps:${accountId}`, 900, 5 * 60_000);
  /** D2: refuses while another device of the account is building this store. Newer apps wait and ask
   *  again; older ones show the message as a stop (so it never promises a wait). */
  const refuseBusyStore = (accountId: string, deviceId: string, storeHost: string, buildId: string | null) => {
    const holder = storeHolder(ctx, accountId, deviceId, storeHost, buildId);
    if (!holder) return;
    throw new CloudError(409, 'STORE_BUSY', `Another computer${holder.deviceName ? ` (${holder.deviceName})` : ''} is building this store with your account. Try again when that build has finished.`,
      { device: holder.deviceName, since: iso(holder.createdAt), retryAfterSec: 60 });
  };

  /** The SQLite step history of one build, as the shared protocol code sees it. */
  const ledgerFor = (build: LoadedBuild, deviceId: string): StepLedger => ({
    records: (session) => stepRecords(ctx, build.row.id, session),
    issue: (stepId, kind, session) => recordIssue(ctx, build.row.id, stepId, kind, session, deviceId),
    result: (stepId, kind, outcome, detail, session) => { recordResult(ctx, build.row.id, stepId, kind, outcome, detail, session, deviceId); },
    rejectDone: (stepId, detail) => { rejectDone(ctx, build.row.id, stepId, detail); },
    setStatus: (status, detail) => setBuildStatus(ctx, build.row.id, status, detail),
    status: () => build.row.status,
    stepsIssued: () => build.row.steps_issued,
  });
  const viewOf = (build: LoadedBuild, session: string | null) => planOf(recipe, build, ledgerFor(build, ''), session);
  /** The watermark hook with the account, device and build added. */
  const decorateFor = (build: LoadedBuild, accountId: string, deviceId: string) => (prompt: string, info: StepPromptInfo) =>
    decorate(prompt, { accountId, deviceId, buildId: build.row.id, ...info, recipeVersion: recipe.version });

  router.post('/', handle((request, response) => {
    const { account, device } = locals(response);
    const body = bodyOf(request);
    const meta = checked(() => parseMeta(body));
    // Before the create limit: a waiting app asks every minute, and a refusal creates nothing.
    refuseBusyStore(account.id, device.id, meta.storeHost, null);
    ctx.limiter.enforce(`acc:build-create:${account.id}`, BUILDS_PER_HOUR, 60 * 60_000);
    const row = createBuild(ctx, account.id, device.id, meta, recipe.version, body.heartbeat === true);
    const pages = normalizePages(body.pages);
    if (pages.length) savePages(ctx, row.id, pages);
    ctx.db.audit(ctx.now(), 'device', 'build.created', account.id, { build: row.id, device: device.id, recipe: recipe.version, store: meta.storeHost });
    const build = loadBuild(getBuildRow(ctx, row.id)!);
    response.status(201).json({ buildId: row.id, recipeVersion: recipe.version, plan: viewOf(build, null) });
  }));

  router.get('/:id', handle((request, response) => {
    const { account } = locals(response);
    const build = ownBuild(String(request.params.id), account.id);
    response.json({
      build: { id: build.row.id, status: build.row.status, detail: build.row.detail, recipeVersion: build.row.recipe_version, createdAt: iso(build.row.created_at), updatedAt: iso(build.row.updated_at), pages: build.pages.length },
      plan: viewOf(build, null),
      history: stepHistory(ctx, build.row.id).map((entry) => ({ step: entry.step_id, kind: entry.kind, attempt: entry.attempt, status: entry.status, detail: entry.detail, issuedAt: iso(entry.issued_at), finishedAt: iso(entry.finished_at) })),
    });
  }));

  router.post('/:id/pages', handle((request, response) => {
    const { account } = locals(response);
    throttle(account.id);
    const build = ownBuild(String(request.params.id), account.id);
    const pages = checked(() => pagesFromRequest(build.pages, bodyOf(request)));
    savePages(ctx, build.row.id, pages);
    response.json({ pages: pages.map((page) => ({ route: page.route, slug: page.slug, name: page.name })), plan: viewOf({ ...build, pages }, null) });
  }));

  router.post('/:id/next', handle((request, response) => {
    const { account, device } = locals(response);
    throttle(account.id);
    const build = ownBuild(String(request.params.id), account.id);
    const body = bodyOf(request);
    // A resumed build (or one whose app was away) waits while another device builds the store.
    refuseBusyStore(account.id, device.id, build.meta.storeHost, build.row.id);
    const answer = checked(() => answerNext(recipe, build, ledgerFor(build, device.id), body, {
      decorate: decorateFor(build, account.id, device.id),
      // AI tokens on the customer's own account (newer apps)
      onUsage: (stepId, usage) => recordStepUsage(ctx, build.row.id, account.id, stepId, usage),
    }));
    if (body.heartbeat === true) markAlive(ctx, build.row.id, ctx.now());
    response.json(answer);
  }));

  router.post('/:id/alive', handle((request, response) => {
    const { account } = locals(response);
    throttle(account.id);
    const build = ownBuild(String(request.params.id), account.id);
    markAlive(ctx, build.row.id, bodyOf(request).release === true ? 0 : ctx.now());
    response.json({ ok: true });
  }));

  router.post('/:id/result', handle((request, response) => {
    const { account, device } = locals(response);
    throttle(account.id);
    const build = ownBuild(String(request.params.id), account.id);
    response.json(checked(() => answerResult(recipe, build, ledgerFor(build, device.id), bodyOf(request), {
      onUsage: (stepId, usage) => recordStepUsage(ctx, build.row.id, account.id, stepId, usage),
    })));
  }));

  router.post('/:id/fix', handle((request, response) => {
    const { account, device } = locals(response);
    throttle(account.id);
    const build = ownBuild(String(request.params.id), account.id);
    const body = bodyOf(request);
    const iter = Number(body.iter);
    if (!Number.isInteger(iter) || iter < 0 || iter > 999) throw bad('iter must be a whole number.');
    const summary = body.summary && typeof body.summary === 'object' ? body.summary as Record<string, unknown> : { reportPath: body.summary };
    const reportPath = text(summary.reportPath, 300).replace(/\\/g, '/');
    if (!/^qa\/reports\/[\w./-]+$/.test(reportPath) || reportPath.includes('..')) throw bad('summary.reportPath must be a report under qa/reports/.');
    if (countFixIssues(ctx, build.row.id) >= MAX_FIX_ROUNDS) throw new CloudError(429, 'FIX_LIMIT', 'This build has used all its fix rounds. Start a Rebuild to continue.');
    const issueCount = Number(summary.issueCount);
    const stepId = `fix:${iter}`;
    const session = SESSION.test(text(body.session, 64)) ? text(body.session, 64) : null;
    const attempt = recordIssue(ctx, build.row.id, stepId, 'fix', session, device.id);
    const signal = `qa/reports/fix-complete-${iter}.md`;
    const values: Record<string, string> = {
      ...buildValues(build.meta, recipe), STEP_ID: stepId, SIGNAL: signal, ITER: String(iter),
      REPORT_PATH: underRoot(build.meta.root, reportPath),
      ISSUE_COUNT: Number.isInteger(issueCount) && issueCount >= 0 ? String(issueCount) : 'every',
    };
    values.REGRESSION_BANNER = summary.regressed === true ? recipe.note('REGRESSION_BANNER', values) : '';
    const composed = recipe.fix(values);
    const prompt = decorate(composed.prompt, { accountId: account.id, deviceId: device.id, buildId: build.row.id, stepId, kind: 'fix', attempt, recipeVersion: recipe.version });
    response.json({ prompt, model: composed.model, signal, title: composed.title, recipeVersion: recipe.version });
  }));

  return router;
}

