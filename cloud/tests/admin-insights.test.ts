// Builds & usage on the Cloud (src/admin-insights.ts): the per-account aggregation (desktop build
// counts, stores, step-usage tokens and cost, best score, web runs and credits), the desktop queue,
// and the step-usage the desktop app sends with step results (/result and late /next `finished`),
// counted once per session. The routes need the admin token and never carry project folders.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accountDetail, accountInsights, desktopQueue, parseStepUsage, recordStepUsage, STALE_RUNNING_MS } from '../src/admin-insights';
import { createCloud } from '../src/app';
import { loadConfig } from '../src/config';
import { saveRound } from '../src/qa/store';
import { createBuild, recordIssue, recordResult, setBuildStatus, type BuildMeta } from '../src/steps/store';
import { PAGES, buildRequest, startStepsCloud, type StepsCloud } from './steps-harness';

const silent = { info() {}, warn() {}, error() {} };
const START = Date.parse('2026-11-20T12:00:00Z');
const meta = (name: string, storeHost: string): BuildMeta => ({ name, prefix: 'ab', storeHost, reactUrl: 'https://site.example.com', root: 'C:\\secret\\project-folder', devThemeName: `${name} (dev)`, qaEngine: 'playwright', rebuiltRoutes: [], appVersion: '1.4.0' });

describe('the per-account aggregation', () => {
  let dir: string;
  let clock = START;
  let cloud: ReturnType<typeof createCloud>;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'tb-insights-'));
    clock = START;
    cloud = createCloud({ config: loadConfig({ NODE_ENV: 'test', CLOUD_DATA_DIR: dir, ADMIN_TOKEN: 'x'.repeat(32) }), now: () => clock, mailer: { async send() {} }, log: silent });
  });
  afterEach(() => { cloud.close(); rmSync(dir, { recursive: true, force: true }); });

  it('counts builds, stores, tokens, cost, scores, web runs and credits per account', () => {
    const { ctx } = cloud;
    const a = ctx.db.createAccount('agency@example.com', { plan: 'desktop_studio', name: 'Agency A' }, clock);
    const b = ctx.db.createAccount('web@example.com', { plan: 'web' }, clock);
    const idle = ctx.db.createAccount('idle@example.com', { plan: 'desktop_solo' }, clock);

    // Account A: 4 desktop builds on 2 stores — done, blocked, running now, running but silent for 3 h.
    const done = createBuild(ctx, a.id, 'dev_1', meta('Shop one', 'one.myshopify.com'), 'r1');
    setBuildStatus(ctx, done.id, 'done', null);
    const blocked = createBuild(ctx, a.id, 'dev_1', meta('Shop one again', 'one.myshopify.com'), 'r1');
    setBuildStatus(ctx, blocked.id, 'blocked', 'needs a key');
    const old = createBuild(ctx, a.id, 'dev_1', meta('Old run', 'two.myshopify.com'), 'r1');
    clock += 3 * 60 * 60 * 1000;
    const live = createBuild(ctx, a.id, 'dev_1', meta('Live', 'two.myshopify.com'), 'r1');
    recordIssue(ctx, live.id, 'preflight', 'preflight', 'sess-0001', 'dev_1');
    recordResult(ctx, live.id, 'preflight', 'preflight', 'done', null, 'sess-0001', 'dev_1');
    recordIssue(ctx, live.id, 'inventory', 'inventory', 'sess-0001', 'dev_1');

    // Step usage: two sessions on `done` (one repeated: counted once), one on `live`.
    expect(recordStepUsage(ctx, done.id, a.id, 'preflight', { session: 's-1', model: 'claude-sonnet', input: 1000, output: 200, cacheRead: 5000, cacheWrite: 300, costUsd: 0.05 })).toBe(true);
    expect(recordStepUsage(ctx, done.id, a.id, 'preflight', { session: 's-1', input: 1000, output: 200, cacheRead: 5000, cacheWrite: 300, costUsd: 0.05 })).toBe(false);
    expect(recordStepUsage(ctx, done.id, a.id, 'page:home', { session: 's-2', input: 500, output: 100, cacheRead: 0, cacheWrite: 0, costUsd: 0.02, estimated: true })).toBe(true);
    expect(recordStepUsage(ctx, live.id, a.id, 'preflight', { session: 's-3', input: 10, output: 5, cacheRead: 0, cacheWrite: 0 })).toBe(true);
    expect(recordStepUsage(ctx, live.id, a.id, 'preflight', { session: 's-4' })).toBe(false); // nothing used: not stored

    saveRound(ctx.db, { accountId: a.id, deviceId: 'dev_1', buildRef: done.id, iter: 1, score: 0.81, subscores: {}, issueKeys: [], captureFailed: false }, clock);
    saveRound(ctx.db, { accountId: a.id, deviceId: 'dev_1', buildRef: done.id, iter: 2, score: 0.93, subscores: {}, issueKeys: [], captureFailed: false }, clock);
    saveRound(ctx.db, { accountId: a.id, deviceId: 'dev_1', buildRef: done.id, iter: 3, score: 0.99, subscores: {}, issueKeys: [], captureFailed: true }, clock); // not measured: ignored

    // Account B: three web runs (two settled, one open) and a purchase.
    const hold = ctx.db.sql.prepare('INSERT INTO credit_holds (account_id, ref, amount_micros, status, charged_micros, engine_micros, note, created_at, settled_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)');
    hold.run(b.id, 'job-j1-run-1', 10_000_000, 'settled', 4_000_000, 2_000_000, clock - 40 * 86_400_000, clock);
    hold.run(b.id, 'job-j1-run-2', 10_000_000, 'settled', 1_500_000, 750_000, clock - 86_400_000, clock);
    hold.run(b.id, 'job-j2-run-1', 10_000_000, 'open', null, null, clock, null);
    hold.run(b.id, 'job-j3-run-1', 10_000_000, 'released', null, null, clock, clock);
    ctx.db.sql.prepare("INSERT INTO purchases (id, account_id, at, source, kind, amount_cents, currency, ref) VALUES ('pur_1', ?, ?, 'stripe', 'credits', 2500, 'usd', 'test:1')").run(b.id, clock);

    const rows = new Map(accountInsights(ctx).map((row) => [row.email, row]));
    const ra = rows.get('agency@example.com')!;
    expect(ra.desktop).toMatchObject({ builds: 4, done: 1, failed: 1, running: 1, stopped: 1, stores: 2, tokensIn: 1510, tokensOut: 305, cacheRead: 5000, cacheWrite: 300, buildsWithUsage: 2, bestScore: 0.93 });
    expect(ra.desktop.aiCostUsd).toBeCloseTo(0.07, 6);
    expect(ra.name).toBe('Agency A');
    expect(ra.web).toMatchObject({ runs: 0, chargedUsd: 0 });
    const rb = rows.get('web@example.com')!;
    expect(rb.web).toMatchObject({ runs: 3, last30: 2, chargedUsd: 5.5, heldUsd: 10 });
    expect(rb.web.aiCostUsd).toBeCloseTo(2.75, 6);
    expect(rb.paidCents).toBe(2500);
    expect(rb.desktop).toMatchObject({ builds: 0, aiCostUsd: null, bestScore: null });
    expect(rows.get('idle@example.com')!.desktop.builds).toBe(0);
    expect(rows.size).toBe(3);
    expect(idle.id).toBeTruthy();

    // The queue: only the fresh running build, with its open step and its own-AI numbers.
    const queue = desktopQueue(ctx);
    expect(queue.map((item) => item.id)).toEqual([live.id]);
    expect(queue[0]).toMatchObject({ email: 'agency@example.com', store: 'two.myshopify.com', stepsDone: 1, openSteps: ['inventory'], tokensIn: 10, tokensOut: 5, aiCostUsd: null, state: 'running' });
    clock += STALE_RUNNING_MS + 1;
    expect(desktopQueue(ctx)).toEqual([]);

    // One account: builds newest first with per-build numbers; stores; web runs per web build.
    const detail = accountDetail(ctx, a.id);
    expect(detail.desktop.total).toBe(4);
    expect(detail.desktop.stores.map((store) => store.store).sort()).toEqual(['one.myshopify.com', 'two.myshopify.com']);
    const first = detail.desktop.builds.find((build) => build.id === done.id)!;
    expect(first).toMatchObject({ name: 'Shop one', store: 'one.myshopify.com', state: 'done', tokensIn: 1500, tokensOut: 300, bestScore: 0.93, qaRounds: 3 });
    expect(detail.desktop.builds.find((build) => build.id === blocked.id)).toMatchObject({ state: 'failed', tokensIn: null, aiCostUsd: null });
    expect(detail.desktop.builds.find((build) => build.id === old.id)!.state).toBe('stopped');
    expect(JSON.stringify(detail)).not.toContain('secret'); // never the project folder
    const web = accountDetail(ctx, b.id).webRuns;
    expect(web.find((run) => run.jobId === 'j1')).toMatchObject({ runs: 2, chargedUsd: 5.5 });
    expect(web.find((run) => run.jobId === 'j2')).toMatchObject({ runs: 1, chargedUsd: 0, heldUsd: 10 });
    expect(web.find((run) => run.jobId === 'j3')).toBeUndefined();
  });

  it('cleans what the app sends', () => {
    expect(parseStepUsage(null)).toBeNull();
    expect(parseStepUsage({ input: 0, output: 0 })).toBeNull();
    expect(parseStepUsage({ session: 'bad session!', input: -5, output: '12', cacheRead: 1e20, costUsd: -1 })).toEqual({ session: null, model: null, input: 0, output: 12, cacheRead: 10_000_000_000, cacheWrite: 0, costUsd: null, estimated: false });
    expect(parseStepUsage({ session: 'abc-123', input: 1, costUsd: 99_999 })!.costUsd).toBe(10_000);
  });

  it('handles 1,000 accounts in one answer', () => {
    const { ctx } = cloud;
    ctx.db.transaction(() => {
      for (let index = 0; index < 1000; index += 1) {
        const account = ctx.db.createAccount(`user${index}@example.com`, { plan: index % 2 ? 'web' : 'desktop_solo' }, clock);
        if (index % 10 === 0) createBuild(ctx, account.id, 'dev', meta(`B${index}`, `s${index}.myshopify.com`), 'r1');
      }
    });
    const started = performance.now();
    const rows = accountInsights(ctx);
    expect(rows).toHaveLength(1000);
    expect(rows.reduce((sum, row) => sum + row.desktop.builds, 0)).toBe(100);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('the desktop app sends step usage', () => {
  let t: StepsCloud;
  beforeAll(async () => { t = await startStepsCloud(); });
  afterAll(async () => { await t.close(); });

  it('stores /result usage once per session, takes late results from /next, and shows it to the admin only', async () => {
    const { pass, accountId } = await t.account('desktop-user@example.com');
    const created = await t.builds(pass, 'POST', '', buildRequest({ pages: PAGES }));
    expect(created.status).toBe(201);
    const buildId = created.body.buildId as string;
    const first = await t.builds(pass, 'POST', `/${buildId}/next`, { session: 'session-aaaa-1111' });
    const stepId = first.body.step.id as string;
    const usage = { session: 'cc-session-1', model: 'claude-sonnet-5-5', input: 1200, output: 340, cacheRead: 9000, cacheWrite: 800, costUsd: 0.1234, estimated: false };
    expect((await t.builds(pass, 'POST', `/${buildId}/result`, { stepId, outcome: 'done', session: 'session-aaaa-1111', usage })).status).toBe(200);
    // The same session again (a retry after a lost answer): counted once.
    await t.builds(pass, 'POST', `/${buildId}/result`, { stepId, outcome: 'done', session: 'session-aaaa-1111', usage });
    // A result delivered late, with the next /next.
    const next = await t.builds(pass, 'POST', `/${buildId}/next`, { session: 'session-aaaa-1111' });
    const second = next.body.step.id as string;
    await t.builds(pass, 'POST', `/${buildId}/next`, { session: 'session-aaaa-1111', running: [], finished: [{ id: second, outcome: 'done', usage: { session: 'cc-session-2', input: 100, output: 50, cacheRead: 0, cacheWrite: 0, costUsd: 0.01, estimated: true } }] });
    // An old app: no usage at all — still fine.
    expect((await t.builds(pass, 'POST', `/${buildId}/result`, { stepId: 'fix:1', outcome: 'done' })).status).toBe(200);

    expect((await t.call('GET', '/v1/admin/insights/accounts')).status).toBe(401);
    expect((await t.call('GET', '/v1/admin/insights/queue', undefined, { Authorization: 'Bearer wrong-token-0123456789' })).status).toBe(401);
    const accounts = await t.admin('GET', '/insights/accounts');
    expect(accounts.status).toBe(200);
    const row = (accounts.body.accounts as Array<Record<string, any>>).find((entry) => entry.id === accountId)!;
    expect(row.desktop).toMatchObject({ builds: 1, running: 1, stores: 1, tokensIn: 1300, tokensOut: 390, cacheRead: 9000, cacheWrite: 800, buildsWithUsage: 1 });
    expect(row.desktop.aiCostUsd).toBeCloseTo(0.1334, 6);

    const queue = await t.admin('GET', '/insights/queue');
    expect(queue.body.items).toHaveLength(1);
    expect(queue.body.items[0]).toMatchObject({ id: buildId, store: 'wild-sacred.myshopify.com', name: 'Wild & Sacred', stepsDone: 3 }); // preflight, the late one, fix:1
    const detail = await t.admin('GET', `/insights/accounts/${accountId}`);
    expect(detail.body.desktop.builds[0]).toMatchObject({ id: buildId, appVersion: '1.0.0', tokensIn: 1300 });
    const text = JSON.stringify([accounts.body, queue.body, detail.body]);
    expect(text).not.toContain('wild_sacred'); // the project folder (root) never leaves the Cloud
    expect(text).not.toContain('wild-sacred.example.com'); // nor the website link
    expect((await t.admin('GET', '/insights/accounts/acc_missing')).status).toBe(404);
  });
});
