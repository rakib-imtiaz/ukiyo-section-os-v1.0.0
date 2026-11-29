// The local step service of web builds (server/factory/step-service.ts): the Cloud's step protocol
// in this process, with its history in factory/steps-build.json. No Cloud, no network, no AI.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_TRIES } from '../cloud/src/steps/plan';
import { placeholdersIn } from '../cloud/src/steps/recipe';
import type { FactoryJobRecord } from '../server/db';
import { localStepService, readStepState, stepStatePath, type StepCall } from '../server/factory/step-service';

let tmp: string;
beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'tb-step-service-')); });
afterAll(async () => { if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });

type Answer = Record<string, any>;
const ALL_FILES = { inventory: true, theme: true, bootstrap: true, handles: true, images: true, final: true };

function jobIn(name: string): FactoryJobRecord {
  return { id: `job-${name}`, name, workspace_path: path.join(tmp, name), store_url: `https://${name}.myshopify.com`, react_url: 'https://site.example.com', dev_theme_name: `${name} (draft)`, prefix: 'ab', qa_engine: 'playwright' } as unknown as FactoryJobRecord;
}

async function create(call: StepCall, job: FactoryJobRecord) {
  return call<Answer>('/v1/builds', { name: job.name, prefix: job.prefix, storeHost: new URL(job.store_url).host, reactUrl: job.react_url, root: job.workspace_path, devThemeName: job.dev_theme_name, qaEngine: job.qa_engine, rebuiltRoutes: [] });
}

/** Asks for the next step and reports `outcome` for it. Returns the step. */
async function runNext(call: StepCall, buildId: string, session: string, outcome = 'done', running: string[] = [], files: Record<string, boolean> = ALL_FILES) {
  const answer = await call<Answer>(`/v1/builds/${buildId}/next`, { session, running, finished: [], facts: { blocked: null, aborted: null, files } });
  expect(answer.step, JSON.stringify(answer)).toBeTruthy();
  await call(`/v1/builds/${buildId}/result`, { stepId: answer.step.id, outcome, session });
  return answer.step as Answer;
}

describe('the local step service', () => {
  it('plans, hands out rendered steps one at a time, and carries on after a restart', async () => {
    const job = jobIn('plan-shop');
    let call = localStepService(job);
    const created = await create(call, job);
    expect(created.buildId).toMatch(/^lbld_/);
    expect(created.plan.map((entry: Answer) => entry.id)).toEqual(['preflight', 'inventory', 'bootstrap', 'store-setup', 'final']);

    const session = 'session-one-1111';
    const preflight = await call<Answer>(`/v1/builds/${created.buildId}/next`, { session, running: [], facts: { files: ALL_FILES } });
    expect(preflight.step).toMatchObject({ id: 'preflight', kind: 'preflight', title: 'Getting ready', model: 'sonnet', signal: 'factory/steps/preflight.done', attempt: 1 });
    // Every placeholder is filled with the job's own values; no watermark is added.
    expect(placeholdersIn(preflight.step.prompt)).toEqual([]);
    expect(preflight.step.prompt).toContain(job.workspace_path);
    expect(preflight.step.prompt).toContain('https://plan-shop.myshopify.com');
    expect(preflight.step.prompt).toContain('factory/steps/preflight.done');
    expect(preflight.step.prompt).not.toContain('(unknown)');
    // A core step runs alone: nothing else while it runs.
    expect((await call<Answer>(`/v1/builds/${created.buildId}/next`, { session, running: ['preflight'] })).wait).toBe(true);
    await call(`/v1/builds/${created.buildId}/result`, { stepId: 'preflight', outcome: 'done', session });

    expect((await runNext(call, created.buildId, session)).id).toBe('inventory');
    // The inventory's pages arrive; the plan gets one build and one check step per page.
    const pages = await call<Answer>(`/v1/builds/${created.buildId}/pages`, { pages: [{ route: '/' }, { route: '/about', name: 'About us', bands: 3 }], replace: true });
    expect(pages.pages).toEqual([{ route: '/', slug: 'home', name: 'Home' }, { route: '/about', slug: 'about', name: 'About us' }]);
    expect((await runNext(call, created.buildId, session)).id).toBe('bootstrap');
    expect((await runNext(call, created.buildId, session)).id).toBe('store-setup');

    // Page steps share a group: two can run side by side.
    const home = await call<Answer>(`/v1/builds/${created.buildId}/next`, { session, running: [], facts: { files: ALL_FILES } });
    expect(home.step).toMatchObject({ id: 'page:home', kind: 'page', parallelGroup: 'pages', page: { route: '/', slug: 'home', name: 'Home' } });
    expect(home.step.prompt).toContain('https://site.example.com/');
    const about = await call<Answer>(`/v1/builds/${created.buildId}/next`, { session, running: ['page:home'], facts: { files: ALL_FILES } });
    expect(about.step).toMatchObject({ id: 'page:about', model: 'sonnet', title: 'Building page: About us' }); // 3 sections → Sonnet
    expect(about.plan.find((entry: Answer) => entry.id === 'page:home').status).toBe('running');

    // A restart: a new service over the same workspace, a new session. Both page steps were handed
    // out but never finished, so they come again; the core steps stay done.
    const state = await readStepState(job.workspace_path);
    expect(state).toMatchObject({ buildId: created.buildId, stepsIssued: 6, status: 'running' });
    call = localStepService(job);
    const again = 'session-two-2222';
    const resumed = await call<Answer>(`/v1/builds/${created.buildId}/next`, { session: again, running: [], facts: { files: ALL_FILES } });
    expect(resumed.step).toMatchObject({ id: 'page:home', attempt: 2 });
    expect(resumed.plan.filter((entry: Answer) => entry.status === 'done').map((entry: Answer) => entry.id)).toEqual(['preflight', 'inventory', 'bootstrap', 'store-setup']);
    await call(`/v1/builds/${created.buildId}/result`, { stepId: 'page:home', outcome: 'done', session: again });
    // A built page is checked before the next page starts.
    expect((await runNext(call, created.buildId, again)).id).toBe('verify:home');
    expect((await runNext(call, created.buildId, again)).id).toBe('page:about');
    expect((await runNext(call, created.buildId, again)).id).toBe('verify:about');
    expect((await runNext(call, created.buildId, again)).id).toBe('final');
    const done = await call<Answer>(`/v1/builds/${created.buildId}/next`, { session: again, running: [], facts: { files: ALL_FILES } });
    expect(done.done).toBe(true);
    expect(done.plan.every((entry: Answer) => entry.status === 'done')).toBe(true);
    expect((await readStepState(job.workspace_path))!.status).toBe('done');
    // The file holds ids, states and the job's values — never a prompt.
    expect(await readFile(stepStatePath(job.workspace_path), 'utf8')).not.toContain('tbr-canary-');
  });

  it(`retries a failed page ${MAX_TRIES} times, then skips it so the other pages and the final step still run`, async () => {
    const job = jobIn('retry-shop');
    const call = localStepService(job);
    const { buildId } = await create(call, job);
    await call(`/v1/builds/${buildId}/pages`, { pages: [{ route: '/' }, { route: '/broken' }] });
    const session = 'session-retry-33';
    for (const id of ['preflight', 'inventory', 'bootstrap', 'store-setup', 'page:home', 'verify:home']) expect((await runNext(call, buildId, session)).id).toBe(id);
    for (let attempt = 1; attempt <= MAX_TRIES; attempt += 1) {
      const step = await runNext(call, buildId, session, 'failed');
      expect(step).toMatchObject({ id: 'page:broken', attempt });
    }
    const last = await runNext(call, buildId, session);
    expect(last.id).toBe('final');
    const answer = await call<Answer>(`/v1/builds/${buildId}/next`, { session, running: [], facts: { files: ALL_FILES } });
    expect(answer.done).toBe(true);
    const status = Object.fromEntries(answer.plan.map((entry: Answer) => [entry.id, entry.status]));
    expect(status).toMatchObject({ 'page:home': 'done', 'verify:home': 'done', 'page:broken': 'skipped', 'verify:broken': 'skipped', final: 'done' });
    // The next Resume (a new session) tries the skipped page again.
    expect((await call<Answer>(`/v1/builds/${buildId}/next`, { session: 'session-retry-44', running: [], facts: { files: ALL_FILES } })).step).toMatchObject({ id: 'page:broken', attempt: 3 });
  });

  it('a step that says done without its required files runs again, then blocks the build', async () => {
    const job = jobIn('missing-shop');
    const call = localStepService(job);
    const { buildId } = await create(call, job);
    const session = 'session-missing-5';
    const noInventory = { ...ALL_FILES, inventory: false };
    expect((await runNext(call, buildId, session)).id).toBe('preflight');
    expect((await runNext(call, buildId, session, 'done', [], noInventory)).id).toBe('inventory');
    // Its "done" left no qa/state/inventory.json: a failed try, handed out again.
    const retry = await runNext(call, buildId, session, 'done', [], noInventory);
    expect(retry).toMatchObject({ id: 'inventory', attempt: 2 });
    const blocked = await call<Answer>(`/v1/builds/${buildId}/next`, { session, running: [], facts: { files: noInventory } });
    expect(blocked).toMatchObject({ code: 'STEP_FAILED', blocked: expect.stringMatching(/"Planning the pages" did not finish after 2 tries \(reported done, but qa\/state\/inventory\.json is missing\)/) });
    expect((await readStepState(job.workspace_path))!.status).toBe('blocked');
  });

  it('a stopped workspace (BLOCKED.md) stops the build; unknown builds answer 404 and bad requests 400', async () => {
    const job = jobIn('stopped-shop');
    const call = localStepService(job);
    const { buildId } = await create(call, job);
    const answer = await call<Answer>(`/v1/builds/${buildId}/next`, { session: 'session-stop-666', facts: { blocked: 'The store has no Admin API scope for themes.' } });
    expect(answer).toMatchObject({ blocked: 'The store has no Admin API scope for themes.', code: 'BLOCKED' });
    await expect(call('/v1/builds/lbld_someoneelse/next', { session: 'session-stop-666' })).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
    await expect(call(`/v1/builds/${buildId}/next`, { session: 'x' })).rejects.toMatchObject({ status: 400, code: 'BAD_REQUEST' });
    await expect(call(`/v1/builds/${buildId}/result`, { stepId: 'page:nowhere', outcome: 'done' })).rejects.toMatchObject({ status: 400 });
    await expect(call('/v1/builds', { name: 'x', prefix: 'ab', storeHost: 'not-shopify.example.com', reactUrl: 'https://a.example', root: job.workspace_path })).rejects.toMatchObject({ status: 400 });
  });
});
