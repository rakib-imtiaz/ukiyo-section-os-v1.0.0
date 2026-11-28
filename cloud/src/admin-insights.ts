// Builds & usage for the owner's admin console (docs/ADMIN-CONSOLE.md "Builds & usage"): what every
// account built, on the desktop app (the Cloud's `builds` table) and on the web (credit holds), so
// the owner can pick people for free gifts. Also the AI tokens a desktop build used on the
// customer's OWN AI account, which the desktop app sends with each step result (newer apps only).
//
//   GET /v1/admin/insights/accounts        one row per account (all of them; the web app pages, sorts, caches)
//   GET /v1/admin/insights/accounts/:id    one account: its desktop stores and builds, its web runs per build
//   GET /v1/admin/insights/queue           desktop builds in progress now
//
// ADMIN_TOKEN only. No keys, tokens, prompts or project paths in any answer: a build shows its name,
// its *.myshopify.com store, its status, steps, match score and token counts.
//
// Table `build_step_usage` (created here, idempotent, like qa_rounds): one row per AI session of a
// step, keyed by (build, session) so a result delivered twice counts once.
import { Router, type Express } from 'express';
import { CloudError, handle, iso, type CloudContext } from './context';
import type { CloudDb } from './db';
import { requireAdmin } from './middleware';

/** A desktop build with no news for this long is no longer "running" (the app closed mid-build). */
export const STALE_RUNNING_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TOKENS = 10_000_000_000;
const MAX_COST_USD = 10_000;
const SESSION_KEY = /^[A-Za-z0-9_.:-]{1,100}$/;

const ready = new WeakSet<CloudDb>();
/** Creates the step-usage table if it is missing. Cheap after the first call per database. */
export function ensureInsightsSchema(db: CloudDb) {
  if (ready.has(db)) return;
  db.sql.exec(`
    CREATE TABLE IF NOT EXISTS build_step_usage (
      build_id TEXT NOT NULL REFERENCES builds (id) ON DELETE CASCADE,
      account_id TEXT NOT NULL,
      step_id TEXT NOT NULL,
      session_key TEXT NOT NULL,
      model TEXT,
      input_tokens INTEGER NOT NULL,
      output_tokens INTEGER NOT NULL,
      cache_read_tokens INTEGER NOT NULL,
      cache_write_tokens INTEGER NOT NULL,
      cost_micros INTEGER,
      cost_estimated INTEGER NOT NULL DEFAULT 0,
      at INTEGER NOT NULL,
      PRIMARY KEY (build_id, session_key)
    );
    CREATE INDEX IF NOT EXISTS build_step_usage_account ON build_step_usage (account_id);
  `);
  ready.add(db);
}

export interface StepUsage { session: string | null; model: string | null; input: number; output: number; cacheRead: number; cacheWrite: number; costUsd: number | null; estimated: boolean }

const count = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n >= 0 ? Math.min(MAX_TOKENS, Math.round(n)) : 0; };

/** The `usage` object a desktop app sends with a step result, cleaned; null when there is none. */
export function parseStepUsage(raw: unknown): StepUsage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const usage = { input: count(value.input), output: count(value.output), cacheRead: count(value.cacheRead), cacheWrite: count(value.cacheWrite) };
  const cost = Number(value.costUsd);
  const costUsd = value.costUsd != null && Number.isFinite(cost) && cost >= 0 ? Math.min(MAX_COST_USD, cost) : null;
  if (!usage.input && !usage.output && !usage.cacheRead && !usage.cacheWrite && costUsd == null) return null;
  const session = typeof value.session === 'string' && SESSION_KEY.test(value.session) ? value.session : null;
  const model = typeof value.model === 'string' ? value.model.trim().slice(0, 60) || null : null;
  return { session, model, ...usage, costUsd, estimated: value.estimated === true };
}

/** Saves one step's AI usage (the app's own account). A repeat of the same session changes nothing. */
export function recordStepUsage(ctx: CloudContext, buildId: string, accountId: string, stepId: string, raw: unknown): boolean {
  const usage = parseStepUsage(raw);
  if (!usage) return false;
  ensureInsightsSchema(ctx.db);
  const now = ctx.now();
  // Without a session id there is nothing to tell a repeat apart: the step and the time stand in.
  const key = usage.session ?? `${stepId}@${now}`;
  const result = ctx.db.sql.prepare(`INSERT OR IGNORE INTO build_step_usage (build_id, account_id, step_id, session_key, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_micros, cost_estimated, at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(buildId, accountId, stepId.slice(0, 80), key, usage.model, usage.input, usage.output, usage.cacheRead, usage.cacheWrite, usage.costUsd == null ? null : Math.round(usage.costUsd * 1_000_000), usage.estimated ? 1 : 0, now);
  return Number(result.changes) > 0;
}

const usd = (micros: number | null | undefined) => (micros == null ? null : Math.round(Number(micros) / 10_000) / 100);
const usd4 = (micros: number | null | undefined) => (micros == null ? null : Math.round(Number(micros) / 100) / 10_000);
const storeOf = (meta: string | null) => { try { const host = (JSON.parse(meta ?? '{}') as { storeHost?: unknown }).storeHost; return typeof host === 'string' ? host : null; } catch { return null; } };
const nameOf = (meta: string | null) => { try { const name = (JSON.parse(meta ?? '{}') as { name?: unknown }).name; return typeof name === 'string' ? name : null; } catch { return null; } };
const appVersionOf = (meta: string | null) => { try { const version = (JSON.parse(meta ?? '{}') as { appVersion?: unknown }).appVersion; return typeof version === 'string' ? version : null; } catch { return null; } };
const hasTable = (db: CloudDb, name: string) => Boolean(db.sql.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));

/** A desktop build's status in words the console uses: running (fresh), stopped (no news), done, failed. */
export function desktopState(status: string, updatedAt: number, now: number): 'running' | 'stopped' | 'done' | 'failed' {
  if (status === 'done') return 'done';
  if (status === 'blocked' || status === 'aborted') return 'failed';
  return updatedAt >= now - STALE_RUNNING_MS ? 'running' : 'stopped';
}

export interface AccountInsight {
  id: string; email: string; name: string | null; company: string | null; plan: string; usable: boolean; createdAt: string | null;
  devices: number; paidCents: number;
  desktop: {
    builds: number; done: number; failed: number; running: number; stopped: number; last30: number; lastBuildAt: string | null;
    stores: number; tokensIn: number; tokensOut: number; cacheRead: number; cacheWrite: number; aiCostUsd: number | null; buildsWithUsage: number; bestScore: number | null;
  };
  web: { runs: number; last30: number; chargedUsd: number; aiCostUsd: number; heldUsd: number; lastRunAt: string | null };
}

/** One row per account, all of them, each with a handful of grouped queries (no per-account loop). */
export function accountInsights(ctx: CloudContext): AccountInsight[] {
  ensureInsightsSchema(ctx.db);
  const sql = ctx.db.sql;
  const now = ctx.now();
  const since30 = now - 30 * DAY_MS;
  const accounts = sql.prepare('SELECT id, email, name, company, plan, status, expires_at, created_at FROM accounts ORDER BY created_at DESC').all() as Array<{ id: string; email: string; name: string | null; company: string | null; plan: string; status: string; expires_at: number | null; created_at: number }>;
  const byAccount = <T>(rows: Array<T & { account_id: string }>) => new Map(rows.map((row) => [row.account_id, row]));

  const builds = byAccount(sql.prepare(`SELECT account_id, COUNT(*) AS builds,
      SUM(status = 'done') AS done, SUM(status IN ('blocked', 'aborted')) AS failed,
      SUM(status = 'running' AND updated_at >= ?) AS running, SUM(status = 'running' AND updated_at < ?) AS stopped,
      SUM(created_at >= ?) AS last30, MAX(created_at) AS last,
      COUNT(DISTINCT json_extract(meta, '$.storeHost')) AS stores
    FROM builds GROUP BY account_id`).all(now - STALE_RUNNING_MS, now - STALE_RUNNING_MS, since30) as Array<{ account_id: string; builds: number; done: number; failed: number; running: number; stopped: number; last30: number; last: number; stores: number }>);
  const usage = byAccount(sql.prepare(`SELECT account_id, SUM(input_tokens) AS input, SUM(output_tokens) AS output, SUM(cache_read_tokens) AS cache_read, SUM(cache_write_tokens) AS cache_write,
      SUM(cost_micros) AS cost, COUNT(DISTINCT build_id) AS builds FROM build_step_usage GROUP BY account_id`).all() as Array<{ account_id: string; input: number; output: number; cache_read: number; cache_write: number; cost: number | null; builds: number }>);
  // Desktop builds score on the Cloud (qa_rounds.build_ref = the Cloud build id); scores are 0–1.
  const scores = hasTable(ctx.db, 'qa_rounds')
    ? byAccount(sql.prepare('SELECT account_id, MAX(score) AS best FROM qa_rounds WHERE capture_failed = 0 GROUP BY account_id').all() as Array<{ account_id: string; best: number }>)
    : new Map<string, { account_id: string; best: number }>();
  const web = byAccount(sql.prepare(`SELECT account_id, COUNT(*) AS runs, SUM(created_at >= ?) AS last30, MAX(created_at) AS last,
      COALESCE(SUM(CASE WHEN status = 'settled' THEN charged_micros END), 0) AS charged,
      COALESCE(SUM(CASE WHEN status = 'settled' THEN engine_micros END), 0) AS engine,
      COALESCE(SUM(CASE WHEN status = 'open' THEN amount_micros END), 0) AS held
    FROM credit_holds WHERE status IN ('open', 'settled') GROUP BY account_id`).all(since30) as Array<{ account_id: string; runs: number; last30: number; last: number; charged: number; engine: number; held: number }>);
  const devices = byAccount(sql.prepare('SELECT account_id, COUNT(*) AS n FROM devices WHERE signed_out_at IS NULL GROUP BY account_id').all() as Array<{ account_id: string; n: number }>);
  const paid = hasTable(ctx.db, 'purchases')
    ? byAccount(sql.prepare('SELECT account_id, COALESCE(SUM(amount_cents), 0) AS cents FROM purchases GROUP BY account_id').all() as Array<{ account_id: string; cents: number }>)
    : new Map<string, { account_id: string; cents: number }>();

  return accounts.map((account) => {
    const b = builds.get(account.id); const u = usage.get(account.id); const w = web.get(account.id);
    return {
      id: account.id, email: account.email, name: account.name ?? null, company: account.company ?? null, plan: account.plan,
      usable: account.status === 'active' && (account.expires_at == null || account.expires_at > now), createdAt: iso(account.created_at),
      devices: Number(devices.get(account.id)?.n ?? 0), paidCents: Number(paid.get(account.id)?.cents ?? 0),
      desktop: {
        builds: Number(b?.builds ?? 0), done: Number(b?.done ?? 0), failed: Number(b?.failed ?? 0), running: Number(b?.running ?? 0), stopped: Number(b?.stopped ?? 0),
        last30: Number(b?.last30 ?? 0), lastBuildAt: iso(b?.last ?? null), stores: Number(b?.stores ?? 0),
        tokensIn: Number(u?.input ?? 0), tokensOut: Number(u?.output ?? 0), cacheRead: Number(u?.cache_read ?? 0), cacheWrite: Number(u?.cache_write ?? 0),
        aiCostUsd: u?.cost == null ? null : usd4(u.cost), buildsWithUsage: Number(u?.builds ?? 0), bestScore: scores.get(account.id)?.best ?? null,
      },
      web: { runs: Number(w?.runs ?? 0), last30: Number(w?.last30 ?? 0), chargedUsd: usd(w?.charged ?? 0) ?? 0, aiCostUsd: usd4(w?.engine ?? 0) ?? 0, heldUsd: usd(w?.held ?? 0) ?? 0, lastRunAt: iso(w?.last ?? null) },
    };
  });
}

interface BuildRowLite { id: string; account_id: string; status: string; detail: string | null; created_at: number; updated_at: number; meta: string | null; steps_issued: number }

/** Per build: step counts (done / all handed out), the steps open now, token totals and the best score. */
interface BuildFact { stepsDone: number; openSteps: string[]; tokensIn: number; tokensOut: number; cacheRead: number; cacheWrite: number; costUsd: number | null; hasUsage: boolean; bestScore: number | null; rounds: number }
function buildFacts(ctx: CloudContext, ids: string[]) {
  const sql = ctx.db.sql;
  const facts = new Map<string, BuildFact>();
  if (!ids.length) return facts;
  const marks = ids.map(() => '?').join(', ');
  for (const id of ids) facts.set(id, { stepsDone: 0, openSteps: [], tokensIn: 0, tokensOut: 0, cacheRead: 0, cacheWrite: 0, costUsd: null, hasUsage: false, bestScore: null, rounds: 0 });
  for (const row of sql.prepare(`SELECT build_id, COUNT(DISTINCT CASE WHEN status = 'done' THEN step_id END) AS done FROM build_steps WHERE build_id IN (${marks}) GROUP BY build_id`).all(...ids) as Array<{ build_id: string; done: number }>) facts.get(row.build_id)!.stepsDone = Number(row.done);
  for (const row of sql.prepare(`SELECT build_id, step_id FROM build_steps WHERE build_id IN (${marks}) AND status = 'issued' ORDER BY id`).all(...ids) as Array<{ build_id: string; step_id: string }>) facts.get(row.build_id)!.openSteps.push(row.step_id);
  for (const row of sql.prepare(`SELECT build_id, SUM(input_tokens) AS input, SUM(output_tokens) AS output, SUM(cache_read_tokens) AS cache_read, SUM(cache_write_tokens) AS cache_write, SUM(cost_micros) AS cost FROM build_step_usage WHERE build_id IN (${marks}) GROUP BY build_id`).all(...ids) as Array<{ build_id: string; input: number; output: number; cache_read: number; cache_write: number; cost: number | null }>) {
    Object.assign(facts.get(row.build_id)!, { tokensIn: Number(row.input), tokensOut: Number(row.output), cacheRead: Number(row.cache_read), cacheWrite: Number(row.cache_write), costUsd: row.cost == null ? null : usd4(row.cost), hasUsage: true });
  }
  if (hasTable(ctx.db, 'qa_rounds')) {
    for (const row of sql.prepare(`SELECT build_ref, MAX(CASE WHEN capture_failed = 0 THEN score END) AS best, COUNT(*) AS rounds FROM qa_rounds WHERE build_ref IN (${marks}) GROUP BY build_ref`).all(...ids) as Array<{ build_ref: string; best: number | null; rounds: number }>) {
      const fact = facts.get(row.build_ref);
      if (fact) { fact.bestScore = row.best; fact.rounds = Number(row.rounds); }
    }
  }
  return facts;
}

function buildView(row: BuildRowLite, fact: BuildFact | undefined, now: number) {
  return {
    id: row.id, name: nameOf(row.meta), store: storeOf(row.meta), appVersion: appVersionOf(row.meta),
    status: row.status, state: desktopState(row.status, row.updated_at, now), detail: row.detail ? row.detail.slice(0, 200) : null,
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
    stepsDone: fact?.stepsDone ?? 0, openSteps: fact?.openSteps ?? [], qaRounds: fact?.rounds ?? 0, bestScore: fact?.bestScore ?? null,
    // null = this app version didn't send its AI numbers (older desktop apps).
    tokensIn: fact?.hasUsage ? fact.tokensIn : null, tokensOut: fact?.hasUsage ? fact.tokensOut : null,
    cacheRead: fact?.hasUsage ? fact.cacheRead : null, cacheWrite: fact?.hasUsage ? fact.cacheWrite : null, aiCostUsd: fact?.hasUsage ? fact.costUsd : null,
  };
}

/** One account: its desktop builds (newest 100), its stores, and its web runs grouped per build. */
export function accountDetail(ctx: CloudContext, accountId: string) {
  ensureInsightsSchema(ctx.db);
  const sql = ctx.db.sql;
  const now = ctx.now();
  const account = sql.prepare('SELECT id FROM accounts WHERE id = ?').get(accountId);
  if (!account) throw new CloudError(404, 'NOT_FOUND', 'No such account.');
  const rows = sql.prepare('SELECT id, account_id, status, detail, created_at, updated_at, meta, steps_issued FROM builds WHERE account_id = ? ORDER BY created_at DESC LIMIT 100').all(accountId) as unknown as BuildRowLite[];
  const total = Number((sql.prepare('SELECT COUNT(*) AS n FROM builds WHERE account_id = ?').get(accountId) as { n: number }).n);
  const facts = buildFacts(ctx, rows.map((row) => row.id));
  const stores = (sql.prepare(`SELECT json_extract(meta, '$.storeHost') AS store, COUNT(*) AS builds, MAX(created_at) AS last FROM builds WHERE account_id = ? GROUP BY store ORDER BY last DESC`).all(accountId) as Array<{ store: string | null; builds: number; last: number }>)
    .filter((row) => row.store).map((row) => ({ store: row.store!, builds: Number(row.builds), lastBuildAt: iso(row.last) }));
  // Web runs: ref "job-<build>-run-<n>" (server/hosted/holds.ts) → per web build.
  const webRuns = new Map<string, { jobId: string; runs: number; chargedUsd: number; aiCostUsd: number; heldUsd: number; lastRunAt: number }>();
  for (const hold of sql.prepare("SELECT ref, status, amount_micros, charged_micros, engine_micros, created_at FROM credit_holds WHERE account_id = ? AND status IN ('open', 'settled')").all(accountId) as Array<{ ref: string; status: string; amount_micros: number; charged_micros: number | null; engine_micros: number | null; created_at: number }>) {
    const jobId = /^job-(.+)-run-\d+$/.exec(hold.ref)?.[1];
    if (!jobId) continue;
    const entry = webRuns.get(jobId) ?? { jobId, runs: 0, chargedUsd: 0, aiCostUsd: 0, heldUsd: 0, lastRunAt: 0 };
    entry.runs += 1;
    if (hold.status === 'settled') { entry.chargedUsd += Number(hold.charged_micros ?? 0); entry.aiCostUsd += Number(hold.engine_micros ?? 0); }
    else entry.heldUsd += Number(hold.amount_micros);
    entry.lastRunAt = Math.max(entry.lastRunAt, hold.created_at);
    webRuns.set(jobId, entry);
  }
  return {
    accountId,
    desktop: { total, stores, builds: rows.map((row) => buildView(row, facts.get(row.id), now)) },
    webRuns: [...webRuns.values()].map((entry) => ({ jobId: entry.jobId, runs: entry.runs, chargedUsd: usd(entry.chargedUsd) ?? 0, aiCostUsd: usd4(entry.aiCostUsd) ?? 0, heldUsd: usd(entry.heldUsd) ?? 0, lastRunAt: iso(entry.lastRunAt) })),
  };
}

/** Desktop builds in progress now (status running, news within STALE_RUNNING_MS), oldest first. */
export function desktopQueue(ctx: CloudContext) {
  ensureInsightsSchema(ctx.db);
  const now = ctx.now();
  const rows = ctx.db.sql.prepare(`SELECT b.id, b.account_id, b.status, b.detail, b.created_at, b.updated_at, b.meta, b.steps_issued, a.email
    FROM builds b JOIN accounts a ON a.id = b.account_id WHERE b.status = 'running' AND b.updated_at >= ? ORDER BY b.created_at LIMIT 500`).all(now - STALE_RUNNING_MS) as unknown as Array<BuildRowLite & { email: string }>;
  const facts = buildFacts(ctx, rows.map((row) => row.id));
  return rows.map((row) => ({ ...buildView(row, facts.get(row.id), now), accountId: row.account_id, email: row.email, lastSeenAt: iso(row.updated_at) }));
}

export function insightsRouter(ctx: CloudContext) {
  const router = Router();
  router.use(requireAdmin(ctx));
  router.get('/accounts', handle((_request, response) => { response.json({ generatedAt: iso(ctx.now()), staleAfterMinutes: STALE_RUNNING_MS / 60_000, accounts: accountInsights(ctx) }); }));
  router.get('/accounts/:id', handle((request, response) => {
    const id = String(request.params.id);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new CloudError(404, 'NOT_FOUND', 'No such account.');
    response.json(accountDetail(ctx, id));
  }));
  router.get('/queue', handle((_request, response) => { response.json({ generatedAt: iso(ctx.now()), items: desktopQueue(ctx) }); }));
  return router;
}

/** Wire-up for cloud/src/app.ts: after the JSON parser, before the general /v1/admin router. */
export function registerInsightsRoutes(app: Express, ctx: CloudContext) {
  app.use('/v1/admin/insights', insightsRouter(ctx));
}
