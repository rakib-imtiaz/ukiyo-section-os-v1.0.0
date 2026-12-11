// /api/hosted/admin/insights/* — the owner's "Builds & usage" page (docs/ADMIN-CONSOLE.md): per account,
// how many stores and builds it has on the web app and on the desktop app, what is queued and running
// now, the AI tokens and cost, and the credits it spent — to pick people for free gifts.
//
//   GET /accounts?q=&filter=&sort=&limit=&offset=&format=csv
//        → { items, total, offset, limit, totals, counts, generatedAt, desktopKnown, cloudNote }
//        filter: all | web | desktop | both | active30 | building | none
//        sort:   builds | finished | failed | running | queued | last | stores | tokens | cost | owncost |
//                credits | paid | score | active30 | email | created   ('-' in front = highest first)
//   GET /accounts/:id   → { web: { stores, builds }, desktop: { total, stores, builds } | null, cloudNote }
//   GET /queue          → { items: [...queued and running builds, web and desktop], generatedAt, cloudNote }
//
// Owner only (MANASITES_ADMIN_EMAILS, like every admin route: anyone else gets 404, signed out 401).
// Where the numbers come from:
//   web builds and stores   this server's database (factory_jobs, factory_stores with account_id)
//   web AI tokens and cost  the AI usage log (ai-usage.jsonl), read incrementally: only the bytes added
//                           since the last read are parsed (a new or shorter file starts over)
//   accounts, credits, desktop builds   the Cloud's GET /v1/admin/insights/* (cloud/src/admin-insights.ts)
// No keys, store tokens, client ids, folders or prompts are in any answer. Per-account rows are
// cached 15 s; the page asks again when the owner changes the search, filter, sort or page.
import { open, stat } from 'node:fs/promises';
import { StringDecoder } from 'node:string_decoder';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { db, type FactoryJobRecord, type FactoryStoreRecord } from '../db';
import { redactForJob } from '../factory/redact';
import { aiUsageLogPath } from '../factory/runner';
import { ACTIVE_STATUSES } from '../factory/types';
import { hostedConfig } from './config';
import { hostedCloud } from './cloud';
import { requireOwner } from './routes';
import { requireHostedAccount } from './session';

const DAY_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_TTL_MS = 15_000;
const USAGE_TTL_MS = 10_000;
const round4 = (usd: number) => Math.round(usd * 10_000) / 10_000;
const round2 = (usd: number) => Math.round(usd * 100) / 100;

// ---- the AI usage log, per web build (incremental) -------------------------------------------------

export interface JobUsage { input: number; output: number; cacheRead: number; cacheWrite: number; usd: number; calls: number; first: number; last: number }

/** Totals per build of the AI usage log. refresh() reads only what was added since the last read. */
export function createUsageAggregator(pathOf: () => string = aiUsageLogPath, ttlMs = USAGE_TTL_MS) {
  let file = '';
  let offset = 0;
  let rest = '';
  let checkedAt = 0;
  let decoder = new StringDecoder('utf8');
  const jobs = new Map<string, JobUsage>();
  let running: Promise<void> | null = null;
  const reset = (next: string) => { file = next; offset = 0; rest = ''; decoder = new StringDecoder('utf8'); jobs.clear(); };
  const take = (raw: string) => {
    if (!raw.trim()) return;
    try {
      const line = JSON.parse(raw) as Record<string, unknown>;
      const job = typeof line.job === 'string' && line.job ? line.job : null;
      const usd = Number(line.usd);
      const at = Number(line.at);
      if (!job || !Number.isFinite(usd) || !Number.isFinite(at)) return; // internal calls and torn lines
      const entry = jobs.get(job) ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, calls: 0, first: at, last: at };
      entry.input += Number(line.input) || 0; entry.output += Number(line.output) || 0;
      entry.cacheRead += Number(line.cacheRead) || 0; entry.cacheWrite += Number(line.cacheWrite) || 0;
      entry.usd += usd; entry.calls += 1; entry.first = Math.min(entry.first, at); entry.last = Math.max(entry.last, at);
      jobs.set(job, entry);
    } catch { /* torn line */ }
  };
  const read = async () => {
    const path = pathOf();
    let size = 0;
    try { size = (await stat(path)).size; } catch { reset(path); return; }
    if (path !== file || size < offset) reset(path);
    if (size === offset) return;
    const handle = await open(path, 'r');
    try {
      const chunk = Buffer.alloc(Math.min(4 * 1024 * 1024, size - offset));
      while (offset < size) {
        const { bytesRead } = await handle.read(chunk, 0, Math.min(chunk.length, size - offset), offset);
        if (!bytesRead) break;
        offset += bytesRead;
        const lines = (rest + decoder.write(chunk.subarray(0, bytesRead))).split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines) take(line);
      }
    } finally { await handle.close(); }
  };
  return {
    async refresh(force = false) {
      if (!force && Date.now() - checkedAt < ttlMs) return;
      running ??= read().finally(() => { checkedAt = Date.now(); running = null; });
      await running;
    },
    get: (jobId: string) => jobs.get(jobId) ?? null,
    jobs: () => jobs as ReadonlyMap<string, JobUsage>,
    /** Bytes read so far (tests: proves the second read starts where the first stopped). */
    offset: () => offset,
  };
}
const usageLog = createUsageAggregator();

// ---- what the Cloud knows (accounts, credits, desktop builds) ---------------------------------------

/** One account as GET /v1/admin/insights/accounts gives it (cloud/src/admin-insights.ts AccountInsight). */
export interface CloudAccountInsight {
  id: string; email: string; name: string | null; company: string | null; plan: string; usable: boolean; createdAt: string | null; devices: number; paidCents: number;
  desktop: { builds: number; done: number; failed: number; running: number; stopped: number; last30: number; lastBuildAt: string | null; stores: number; tokensIn: number; tokensOut: number; cacheRead: number; cacheWrite: number; aiCostUsd: number | null; buildsWithUsage: number; bestScore: number | null } | null;
  web: { runs: number; last30: number; chargedUsd: number; aiCostUsd: number; heldUsd: number; lastRunAt: string | null } | null;
}

class CloudAdminError extends Error { constructor(readonly status: number, message: string) { super(message); } }

async function cloudAdmin<T>(route: string): Promise<T> {
  if (!hostedConfig.adminToken) throw new CloudAdminError(503, 'The admin token is not configured (MANASITES_CLOUD_ADMIN_TOKEN).');
  if (!hostedConfig.cloudUrl) throw new CloudAdminError(503, 'The account service address is not configured.');
  let response: globalThis.Response;
  try { response = await fetch(`${hostedConfig.cloudUrl}/v1/admin${route}`, { headers: { Authorization: `Bearer ${hostedConfig.adminToken}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }); }
  catch { throw new CloudAdminError(503, "Manasites can't reach its account service right now."); }
  const data = await response.json().catch(() => null) as T & { message?: string } | null;
  if (!response.ok || !data) throw new CloudAdminError(response.status, (data as { message?: string } | null)?.message ?? `The account service answered ${response.status}.`);
  return data;
}

/** Accounts from the Cloud. An older Cloud (no insights route yet) gives the customer list and the
 *  credits charged in the last 400 days instead; its desktop numbers are then unknown (null). */
async function cloudAccounts(now: number): Promise<{ accounts: CloudAccountInsight[]; desktopKnown: boolean; note: string | null }> {
  try {
    const answer = await cloudAdmin<{ accounts: CloudAccountInsight[] }>('/insights/accounts');
    return { accounts: answer.accounts ?? [], desktopKnown: true, note: null };
  } catch (error) {
    if (!(error instanceof CloudAdminError) || error.status !== 404) return { accounts: [], desktopKnown: false, note: error instanceof Error ? error.message : 'The account service did not answer.' };
  }
  const accounts: CloudAccountInsight[] = [];
  try {
    for (let offset = 0; offset < 20_000; offset += 200) {
      const page = await cloudAdmin<{ items: Array<{ id: string; email: string; name?: string | null; company?: string | null; plan: string; status: string; createdAt: string | null; devicesActive?: number; totalPaidCents?: number | null }>; total: number }>(`/customers?limit=200&offset=${offset}`);
      for (const row of page.items ?? []) accounts.push({ id: row.id, email: row.email, name: row.name ?? null, company: row.company ?? null, plan: row.plan, usable: row.status !== 'inactive', createdAt: row.createdAt, devices: row.devicesActive ?? 0, paidCents: row.totalPaidCents ?? 0, desktop: null, web: null });
      if (!page.items?.length || accounts.length >= page.total) break;
    }
    const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const report = await hostedCloud.usage(day(now - 399 * DAY_MS), day(now)).catch(() => null);
    const charged = new Map((report?.byAccount ?? []).map((row) => [row.accountId, row]));
    for (const account of accounts) {
      const row = charged.get(account.id);
      if (row) account.web = { runs: row.runs, last30: 0, chargedUsd: row.chargedUsd, aiCostUsd: row.aiCostUsd, heldUsd: row.openHoldsUsd, lastRunAt: null };
    }
    return { accounts, desktopKnown: false, note: 'Desktop numbers need the newest account service (Cloud update). Web numbers are complete.' };
  } catch (error) {
    return { accounts, desktopKnown: false, note: error instanceof Error ? error.message : 'The account service did not answer.' };
  }
}

// ---- one row per account ---------------------------------------------------------------------------

export type Version = 'web' | 'desktop' | 'both';
export interface InsightRow {
  id: string; email: string; name: string | null; company: string | null; plan: string | null; usable: boolean | null; createdAt: string | null;
  version: Version;
  stores: { web: number; desktop: number | null };
  builds: { total: number; finished: number; failed: number; running: number; queued: number };
  web: { builds: number; finished: number; failed: number; running: number; queued: number; tokensIn: number; tokensOut: number; aiCostUsd: number; creditsSpentUsd: number; lastBuildAt: string | null };
  /** null: the Cloud doesn't say (older Cloud). Token fields null: no build of this account sent them (older desktop app). */
  desktop: { builds: number; finished: number; failed: number; running: number; stopped: number; tokensIn: number | null; tokensOut: number | null; aiCostUsd: number | null; buildsWithUsage: number; lastBuildAt: string | null } | null;
  tokensIn: number; tokensOut: number; bestScore: number | null; paidCents: number | null; active30: number; lastBuildAt: string | null;
}

const WEB_FINISHED = new Set(['converged', 'exhausted', 'checked']);
const WEB_FAILED = new Set(['blocked', 'aborted', 'failed']);
const WEB_RUNNING = new Set<string>(ACTIVE_STATUSES);
export const storeHost = (url: string | null | undefined) => String(url ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || null;
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);
const maxOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));

export interface RowInputs {
  accounts: CloudAccountInsight[]; desktopKnown: boolean;
  jobs: Array<Pick<FactoryJobRecord, 'id' | 'account_id' | 'status' | 'created_at' | 'started_at' | 'store_url' | 'best_score' | 'last_score'>>;
  stores: Array<Pick<FactoryStoreRecord, 'account_id' | 'shop_domain'>>;
  usage: (jobId: string) => JobUsage | null;
  now: number;
}

/** Joins the Cloud's accounts with this server's builds, stores and AI usage: one row per account. */
export function buildRows(input: RowInputs): InsightRow[] {
  const since30 = new Date(input.now - 30 * DAY_MS).toISOString();
  const jobsBy = new Map<string, RowInputs['jobs']>();
  for (const job of input.jobs) if (job.account_id) jobsBy.set(job.account_id, [...(jobsBy.get(job.account_id) ?? []), job]);
  const storesBy = new Map<string, Set<string>>();
  for (const store of input.stores) if (store.account_id) storesBy.set(store.account_id, (storesBy.get(store.account_id) ?? new Set()).add(store.shop_domain.toLowerCase()));
  // Web builds of an account the Cloud didn't list (deleted there, or the Cloud didn't answer) still show.
  const known = new Map(input.accounts.map((account) => [account.id, account]));
  const all = [...input.accounts];
  for (const accountId of jobsBy.keys()) if (!known.has(accountId)) all.push({ id: accountId, email: accountId, name: null, company: null, plan: '', usable: false, createdAt: null, devices: 0, paidCents: 0, desktop: null, web: null });

  return all.map((account) => {
    const jobs = jobsBy.get(account.id) ?? [];
    const web = { builds: jobs.length, finished: 0, failed: 0, running: 0, queued: 0, tokensIn: 0, tokensOut: 0, aiCostUsd: 0, creditsSpentUsd: round2(account.web?.chargedUsd ?? 0), lastBuildAt: null as string | null };
    let best: number | null = null; let active30 = 0;
    for (const job of jobs) {
      if (WEB_FINISHED.has(job.status)) web.finished += 1;
      else if (WEB_FAILED.has(job.status)) web.failed += 1;
      else if (WEB_RUNNING.has(job.status)) web.running += 1;
      else if (job.status === 'queued') web.queued += 1;
      const used = input.usage(job.id);
      if (used) { web.tokensIn += used.input + used.cacheRead + used.cacheWrite; web.tokensOut += used.output; web.aiCostUsd += used.usd; }
      web.lastBuildAt = later(web.lastBuildAt, job.created_at);
      if (job.created_at >= since30 || (job.started_at ?? '') >= since30) active30 += 1;
      best = maxOf(best, job.best_score ?? job.last_score ?? null);
    }
    web.aiCostUsd = round4(web.aiCostUsd);
    const d = account.desktop;
    const desktop = d ? {
      builds: d.builds, finished: d.done, failed: d.failed, running: d.running, stopped: d.stopped,
      tokensIn: d.buildsWithUsage ? d.tokensIn + d.cacheRead + d.cacheWrite : null, tokensOut: d.buildsWithUsage ? d.tokensOut : null,
      aiCostUsd: d.buildsWithUsage ? d.aiCostUsd : null, buildsWithUsage: d.buildsWithUsage, lastBuildAt: d.lastBuildAt,
    } : null;
    if (d) { active30 += d.last30; best = maxOf(best, d.bestScore); }
    const usesWeb = account.plan === 'web' || jobs.length > 0 || (storesBy.get(account.id)?.size ?? 0) > 0 || (account.web?.runs ?? 0) > 0;
    const usesDesktop = (account.plan !== 'web' && account.plan !== '') || (d?.builds ?? 0) > 0 || account.devices > 0;
    return {
      id: account.id, email: account.email, name: account.name, company: account.company, plan: account.plan || null,
      usable: known.has(account.id) ? account.usable : null, createdAt: account.createdAt,
      version: usesWeb && usesDesktop ? 'both' : usesDesktop ? 'desktop' : 'web',
      stores: { web: storesBy.get(account.id)?.size ?? 0, desktop: d ? d.stores : null },
      builds: {
        total: web.builds + (d?.builds ?? 0), finished: web.finished + (d?.done ?? 0), failed: web.failed + (d?.failed ?? 0),
        running: web.running + (d?.running ?? 0), queued: web.queued,
      },
      web, desktop,
      tokensIn: web.tokensIn + (desktop?.tokensIn ?? 0), tokensOut: web.tokensOut + (desktop?.tokensOut ?? 0),
      bestScore: best, paidCents: known.has(account.id) ? account.paidCents : null, active30,
      lastBuildAt: later(web.lastBuildAt, d?.lastBuildAt ?? null),
    } satisfies InsightRow;
  });
}

// ---- search, filter, sort, page, totals ------------------------------------------------------------

export const FILTERS = ['all', 'web', 'desktop', 'both', 'active30', 'building', 'none'] as const;
const FILTER_TEST: Record<typeof FILTERS[number], (row: InsightRow) => boolean> = {
  all: () => true,
  web: (row) => row.version === 'web',
  desktop: (row) => row.version === 'desktop',
  both: (row) => row.version === 'both',
  active30: (row) => row.active30 > 0,
  building: (row) => row.builds.running + row.builds.queued > 0,
  none: (row) => row.builds.total === 0,
};
const SORTS: Record<string, (row: InsightRow) => number | string> = {
  builds: (row) => row.builds.total, finished: (row) => row.builds.finished, failed: (row) => row.builds.failed,
  running: (row) => row.builds.running, queued: (row) => row.builds.queued, last: (row) => row.lastBuildAt ?? '',
  stores: (row) => row.stores.web + (row.stores.desktop ?? 0), tokens: (row) => row.tokensIn + row.tokensOut,
  cost: (row) => row.web.aiCostUsd, owncost: (row) => row.desktop?.aiCostUsd ?? -1, credits: (row) => row.web.creditsSpentUsd,
  paid: (row) => row.paidCents ?? -1, score: (row) => row.bestScore ?? -1, active30: (row) => row.active30,
  email: (row) => row.email.toLowerCase(), created: (row) => row.createdAt ?? '',
};
export const SORT_KEYS = Object.keys(SORTS);

export interface RowQuery { q?: string; filter?: string; sort?: string; limit?: number; offset?: number }

export function totalsOf(rows: InsightRow[]) {
  const totals = { accounts: rows.length, webStores: 0, desktopStores: 0, builds: 0, finished: 0, failed: 0, running: 0, queued: 0, tokensIn: 0, tokensOut: 0, aiCostUsd: 0, ownAiCostUsd: 0, creditsSpentUsd: 0, paidCents: 0 };
  for (const row of rows) {
    totals.webStores += row.stores.web; totals.desktopStores += row.stores.desktop ?? 0;
    totals.builds += row.builds.total; totals.finished += row.builds.finished; totals.failed += row.builds.failed; totals.running += row.builds.running; totals.queued += row.builds.queued;
    totals.tokensIn += row.tokensIn; totals.tokensOut += row.tokensOut; totals.aiCostUsd += row.web.aiCostUsd; totals.ownAiCostUsd += row.desktop?.aiCostUsd ?? 0;
    totals.creditsSpentUsd += row.web.creditsSpentUsd; totals.paidCents += row.paidCents ?? 0;
  }
  return { ...totals, aiCostUsd: round4(totals.aiCostUsd), ownAiCostUsd: round4(totals.ownAiCostUsd), creditsSpentUsd: round2(totals.creditsSpentUsd) };
}

/** Search (email, name, company, id), filter chip, sort (ties: newest build, then email), page. */
export function queryRows(rows: InsightRow[], query: RowQuery) {
  const q = (query.q ?? '').trim().toLowerCase();
  const searched = q ? rows.filter((row) => [row.email, row.name, row.company, row.id].some((value) => value?.toLowerCase().includes(q))) : rows;
  const counts = Object.fromEntries(FILTERS.map((filter) => [filter, searched.filter(FILTER_TEST[filter]).length])) as Record<typeof FILTERS[number], number>;
  const filter = (FILTERS as readonly string[]).includes(query.filter ?? '') ? query.filter as typeof FILTERS[number] : 'all';
  const filtered = searched.filter(FILTER_TEST[filter]);
  const raw = query.sort && SORTS[query.sort.replace(/^-/, '')] ? query.sort : '-last';
  const key = SORTS[raw.replace(/^-/, '')];
  const direction = raw.startsWith('-') ? -1 : 1;
  const compare = (a: number | string, b: number | string) => (a < b ? -1 : a > b ? 1 : 0);
  const sorted = [...filtered].sort((a, b) => direction * compare(key(a), key(b)) || compare(b.lastBuildAt ?? '', a.lastBuildAt ?? '') || compare(a.email, b.email));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(query.limit) || 50)));
  const offset = Math.max(0, Math.floor(Number(query.offset) || 0));
  return { items: sorted.slice(offset, offset + limit), all: sorted, total: sorted.length, offset, limit, sort: raw, filter, counts, totals: totalsOf(sorted) };
}

const CSV_HEADER = ['Email', 'Name', 'Company', 'Version', 'Plan', 'Web stores', 'Desktop stores', 'Builds', 'Finished', 'Failed', 'Running', 'Queued', 'Active last 30 days',
  'Last build', 'AI tokens in', 'AI tokens out', 'Web AI cost (USD, ours)', 'Desktop AI cost (USD, their own account, estimated)', 'Credits spent (USD)', 'Paid total (USD)', 'Best match score (%)', 'Joined', 'Account id'];
export function rowsCsv(rows: InsightRow[]): string {
  const cell = (value: unknown) => {
    let text = value == null ? '' : String(value);
    if (/^[=+\-@]/.test(text)) text = `'${text}`; // never a formula in a spreadsheet
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = rows.map((row) => [
    row.email, row.name, row.company, row.version, row.plan, row.stores.web, row.stores.desktop, row.builds.total, row.builds.finished, row.builds.failed, row.builds.running, row.builds.queued, row.active30,
    row.lastBuildAt, row.tokensIn, row.tokensOut, row.web.aiCostUsd.toFixed(4), row.desktop?.aiCostUsd == null ? '' : row.desktop.aiCostUsd.toFixed(4), row.web.creditsSpentUsd.toFixed(2),
    row.paidCents == null ? '' : (row.paidCents / 100).toFixed(2), row.bestScore == null ? '' : Math.round(row.bestScore * 100), row.createdAt, row.id,
  ].map(cell).join(','));
  return [CSV_HEADER.map(cell).join(','), ...lines].join('\n');
}

// ---- snapshot (cached), queue, one account ----------------------------------------------------------

interface Snapshot { rows: InsightRow[]; generatedAt: string; desktopKnown: boolean; cloudNote: string | null; emails: Map<string, string>; at: number }
let snapshot: Snapshot | null = null;
let building: Promise<Snapshot> | null = null;

async function makeSnapshot(): Promise<Snapshot> {
  const now = Date.now();
  const [cloud, jobs, stores] = await Promise.all([cloudAccounts(now), db.listFactoryJobs(), db.listFactoryStores(), usageLog.refresh()]);
  const rows = buildRows({ accounts: cloud.accounts, desktopKnown: cloud.desktopKnown, jobs, stores, usage: usageLog.get, now });
  return { rows, generatedAt: new Date(now).toISOString(), desktopKnown: cloud.desktopKnown, cloudNote: cloud.note, emails: new Map(cloud.accounts.map((account) => [account.id, account.email])), at: now };
}
async function currentSnapshot(fresh = false): Promise<Snapshot> {
  if (!fresh && snapshot && Date.now() - snapshot.at < SNAPSHOT_TTL_MS) return snapshot;
  building ??= makeSnapshot().then((made) => { snapshot = made; return made; }).finally(() => { building = null; });
  return building;
}
/** Tests: forget the cached rows. */
export function forgetInsights() { snapshot = null; }

const STATUS_WORD: Record<string, string> = {
  draft: 'Draft', queued: 'Waiting in the queue', scaffolding: 'Getting ready', cloning: 'Building pages', qa_running: 'Checking the match', fixing: 'Fixing differences',
  converged: 'Finished', exhausted: 'Finished (below target)', checked: 'Checked', blocked: 'Stopped: needs attention', aborted: 'Stopped', failed: 'Failed', paused: 'Paused', canceled: 'Cancelled',
};
export const statusWord = (status: string) => STATUS_WORD[status] ?? status;
/** A Cloud step id in words: "page:about" → "Page /about", "fix:3" → "Fix round 3". */
export function stepWord(id: string): string {
  const words: Record<string, string> = { preflight: 'Getting ready', inventory: 'Reading the website', bootstrap: 'Setting up the theme', 'store-setup': 'Setting up the store', final: 'Final check' };
  if (words[id]) return words[id];
  const [kind, rest] = id.split(':');
  if (kind === 'page') return `Page /${rest === 'home' ? '' : rest}`;
  if (kind === 'verify') return `Checking /${rest === 'home' ? '' : rest}`;
  if (kind === 'fix') return `Fix round ${rest}`;
  return id;
}

/** One build in the queue: web (this server) or desktop (the Cloud). Desktop AI numbers are the
 *  person's own account (ownAccount), null when their app is older and didn't send them. */
export interface QueueItem {
  kind: 'web' | 'desktop'; id: string; accountId: string; email: string | null; build: string; store: string | null;
  state: 'queued' | 'running'; stage: string; detail: string | null; position: number | null;
  startedAt: string | null; elapsedSec: number | null; lastSeenAt: string | null;
  aiCostUsd: number | null; tokensIn: number | null; tokensOut: number | null; ownAccount: boolean;
}

interface CloudQueueItem { id: string; accountId: string; email: string; name: string | null; store: string | null; createdAt: string | null; lastSeenAt: string | null; stepsDone: number; openSteps: string[]; aiCostUsd: number | null; tokensIn: number | null; tokensOut: number | null }

async function queue(now = Date.now()) {
  const [jobs] = await Promise.all([db.listFactoryJobs(), usageLog.refresh()]);
  const known = (await currentSnapshot().catch(() => null))?.emails ?? new Map<string, string>();
  const waiting = jobs.filter((job) => job.account_id && job.status === 'queued').sort((a, b) => a.updated_at.localeCompare(b.updated_at));
  const web: QueueItem[] = jobs.filter((job) => job.account_id && (WEB_RUNNING.has(job.status) || job.status === 'queued')).map((job) => {
    const used = usageLog.get(job.id);
    const started = WEB_RUNNING.has(job.status) ? job.started_at ?? job.updated_at : job.updated_at;
    return {
      kind: 'web', id: job.id, accountId: job.account_id!, email: known.get(job.account_id!) ?? null, build: job.name, store: storeHost(job.store_url),
      // status_detail is the build's own log line (engine words), not for this page: the stage word only.
      state: job.status === 'queued' ? 'queued' : 'running', stage: statusWord(job.status), detail: null,
      position: job.status === 'queued' ? waiting.indexOf(job) + 1 : null,
      startedAt: started, elapsedSec: started ? Math.max(0, Math.round((now - Date.parse(started)) / 1000)) : null, lastSeenAt: job.updated_at,
      aiCostUsd: used ? round4(used.usd) : 0, tokensIn: used ? used.input + used.cacheRead + used.cacheWrite : 0, tokensOut: used?.output ?? 0, ownAccount: false,
    };
  });
  let cloudNote: string | null = null;
  let desktop: QueueItem[] = [];
  try {
    const answer = await cloudAdmin<{ items: CloudQueueItem[] }>('/insights/queue');
    desktop = (answer.items ?? []).map((item): QueueItem => ({
      kind: 'desktop', id: item.id, accountId: item.accountId, email: item.email, build: item.name ?? 'Desktop build', store: item.store,
      state: 'running', stage: item.openSteps.length ? `${item.openSteps.slice(0, 2).map(stepWord).join(', ')}${item.openSteps.length > 2 ? ` +${item.openSteps.length - 2} more` : ''}` : 'Between steps',
      detail: `${item.stepsDone} ${item.stepsDone === 1 ? 'step' : 'steps'} done`, position: null,
      startedAt: item.createdAt, elapsedSec: item.createdAt ? Math.max(0, Math.round((now - Date.parse(item.createdAt)) / 1000)) : null, lastSeenAt: item.lastSeenAt,
      aiCostUsd: item.aiCostUsd, tokensIn: item.tokensIn, tokensOut: item.tokensOut, ownAccount: true,
    }));
  } catch (error) {
    cloudNote = error instanceof CloudAdminError && error.status === 404 ? 'Desktop builds show here after the account service update.' : error instanceof Error ? error.message : 'The account service did not answer.';
  }
  const items = [...web, ...desktop].sort((a, b) => (a.state === b.state ? String(a.startedAt ?? '').localeCompare(String(b.startedAt ?? '')) : a.state === 'running' ? -1 : 1));
  return { generatedAt: new Date(now).toISOString(), items, cloudNote };
}

interface CloudAccountDetail { desktop: { total: number; stores: Array<{ store: string; builds: number; lastBuildAt: string | null }>; builds: Array<Record<string, unknown>> }; webRuns: Array<{ jobId: string; runs: number; chargedUsd: number; aiCostUsd: number; heldUsd: number; lastRunAt: string | null }> }

const STOPPED_STATUSES = new Set(['blocked', 'failed', 'aborted', 'exhausted']);
function stopText(job: FactoryJobRecord): string | null {
  const text = (job.status_detail || job.error || '').trim();
  return text ? redactForJob(job, text).slice(0, 700) : null;
}

async function accountView(accountId: string) {
  const [jobs, stores] = await Promise.all([db.listFactoryJobsForAccount(accountId), db.listFactoryStores({ accountId }), usageLog.refresh()]);
  let cloud: CloudAccountDetail | null = null; let cloudNote: string | null = null;
  try { cloud = await cloudAdmin<CloudAccountDetail>(`/insights/accounts/${encodeURIComponent(accountId)}`); }
  catch (error) { cloudNote = error instanceof CloudAdminError && error.status === 404 ? 'Desktop builds and credits per build show here after the account service update.' : error instanceof Error ? error.message : 'The account service did not answer.'; }
  const runs = new Map((cloud?.webRuns ?? []).map((run) => [run.jobId, run]));
  return {
    web: {
      stores: stores.map((store) => ({ domain: store.shop_domain, label: store.label, createdAt: store.created_at })),
      builds: jobs.map((job) => {
        const used = usageLog.get(job.id); const run = runs.get(job.id);
        return {
          id: job.id, name: job.name, store: storeHost(job.store_url), status: job.status, statusWord: statusWord(job.status),
          createdAt: job.created_at, startedAt: job.started_at, finishedAt: job.finished_at, score: job.best_score ?? job.last_score ?? null,
          tokensIn: used ? used.input + used.cacheRead + used.cacheWrite : 0, tokensOut: used?.output ?? 0, aiCostUsd: used ? round4(used.usd) : 0,
          runs: run?.runs ?? null, creditsUsd: run ? run.chargedUsd : null,
          // The server's own stop text (not the customer's wording), so the owner can see why a build
          // stopped without a server login. Only for stopped builds; the build's secrets removed.
          detail: STOPPED_STATUSES.has(job.status) ? stopText(job) : null,
        };
      }),
    },
    desktop: cloud?.desktop ?? null,
    cloudNote,
  };
}

// ---- routes ----------------------------------------------------------------------------------------

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);
const textParam = (value: unknown, max = 200) => (typeof value === 'string' && value.length <= max ? value : undefined);

export function createAdminInsightsRouter() {
  const router = Router();
  // Signed in → owner (everyone else: 404). Read-only routes; /api's same-origin check runs before.
  router.use(requireHostedAccount, requireOwner, (_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });

  router.get('/accounts', handle(async (request, response) => {
    const current = await currentSnapshot(request.query.fresh === '1');
    const result = queryRows(current.rows, { q: textParam(request.query.q), filter: textParam(request.query.filter, 20), sort: textParam(request.query.sort, 20), limit: Number(request.query.limit), offset: Number(request.query.offset) });
    if (request.query.format === 'csv') {
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader('Content-Disposition', `attachment; filename="manasites-builds-usage-${current.generatedAt.slice(0, 10)}.csv"`);
      response.send(rowsCsv(result.all));
      return;
    }
    const { all: _all, ...page } = result;
    response.json({ ...page, generatedAt: current.generatedAt, desktopKnown: current.desktopKnown, cloudNote: current.cloudNote });
  }));

  router.get('/queue', handle(async (_request, response) => { response.json(await queue()); }));

  router.get('/accounts/:id', handle(async (request, response) => {
    const id = String(request.params.id);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) { response.status(404).json({ error: 'No such account.', code: 'NOT_FOUND' }); return; }
    response.json(await accountView(id));
  }));

  return router;
}
