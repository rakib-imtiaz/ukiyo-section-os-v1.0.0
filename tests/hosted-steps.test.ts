// Web (hosted) builds run in steps: one short Manasites Engine session per step, handed out by the
// local step service (server/factory/step-service.ts) — no Cloud, no network, no Shopify. The engine
// plays a scripted fake model (MANASITES_ENGINE_FAKE_SCRIPT). Every session plays the same script, so
// the script writes every file a step could need, every step's signal included.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ScriptedTurn } from '../engine/src/client';

const ENV_KEYS = ['MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_HOSTED_STEP_BUILDS', 'MANASITES_CLOUD_URL', 'MANASITES_CLOUD_PUBKEY', 'FACTORY_WORKSPACE_ROOT', 'MANASITES_DATA_DIR', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_BUILD_ENGINE', 'MANASITES_ENGINE_USAGE_LOG', 'MANASITES_BUILD_MODEL', 'DATABASE_URL'];
const saved: Record<string, string | undefined> = {};

let tmp: string;
type Db = typeof import('../server/db');
type Convergence = typeof import('../server/factory/convergence');
type Scaffolder = typeof import('../server/factory/scaffolder');
type Holds = typeof import('../server/hosted/holds');
type Runner = typeof import('../server/factory/runner');
type Progress = typeof import('../server/factory/progress');
type StepService = typeof import('../server/factory/step-service');
let dbm: Db; let convergence: Convergence; let scaffolder: Scaffolder; let holds: Holds; let runner: Runner; let progress: Progress; let stepService: StepService;

const SIGNALS = ['preflight', 'inventory', 'bootstrap', 'store-setup', 'page-home', 'verify-home', 'page-about', 'verify-about', 'final'];
const write = (id: string, file: string, content: string) => ({ type: 'tool_use', id, name: 'Write', input: { file_path: file, content } });

/** One script for every session: write the build's state files and every step signal, then stop. */
async function script(usage: Record<string, number>) {
  const turns: ScriptedTurn[] = [
    {
      content: [
        { type: 'text', text: 'Doing this step.' },
        write('w1', 'qa/state/inventory.json', JSON.stringify({ pages: [{ route: '/', name: 'Home', band_count: 2 }, { route: '/about', name: 'About', band_count: 2 }] })),
        write('w2', 'qa/state/theme.json', JSON.stringify({ dev_theme_id: 1, host: 'steps-shop.myshopify.com' })),
        write('w3', 'qa/state/bootstrap.json', '{}'),
        write('w4', 'qa/state/handles.json', '{}'),
        write('w5', 'qa/reports/final.md', '# Final report\n\nStatus: done\n'),
        ...SIGNALS.map((signal, index) => write(`s${index}`, `factory/steps/${signal}.done`, 'ok\n')),
      ],
      usage,
    },
    { content: [{ type: 'text', text: 'Step done.' }] },
  ];
  const file = path.join(tmp, `script-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(turns));
  process.env.MANASITES_ENGINE_FAKE_SCRIPT = file;
}

async function newJob(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const job = await dbm.db.createFactoryJob({
    name, slug, workspace_path: path.join(tmp, 'builds', slug),
    react_url: 'https://steps-site.example.com', store_url: `https://${slug}.myshopify.com`,
    client_id_cipher: 'x', client_secret_cipher: 'x', storefront_password_cipher: null,
    prefix: 'st', dev_theme_name: `${name} (draft)`, autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright',
    max_iterations: 3, score_threshold: 0.92,
  }, 'draft');
  await scaffolder.scaffoldWorkspace({ job, clientId: 'a'.repeat(32), clientSecret: 'shpss_never_on_disk' });
  return job;
}

/** The build run's credit hold: the engine may spend `capUsd` in all (markup 1). */
async function hold(jobId: string, capUsd: number) {
  await holds.writeHold(jobId, { ref: `job-${jobId}-run-1`, accountId: 'acc_test', jobName: 'test', budgetUsd: capUsd, markup: 1, amountUsd: capUsd, ledgerBefore: 0, at: new Date().toISOString() });
}

async function usageLines(jobId: string): Promise<Array<Record<string, any>>> {
  const text = await readFile(path.join(tmp, 'ai-usage.jsonl'), 'utf8').catch(() => '');
  return text.split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((line) => line.job === jobId);
}

const control = () => ({ signal: new AbortController().signal, registerKill: () => {} });

beforeAll(async () => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-hosted-steps-'));
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', MANASITES_HOSTED_DEMO: '1', FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), MANASITES_DATA_DIR: path.join(tmp, 'data'),
    MANASITES_ENGINE_USAGE_LOG: path.join(tmp, 'ai-usage.jsonl'),
  });
  vi.resetModules();
  dbm = await import('../server/db');
  scaffolder = await import('../server/factory/scaffolder');
  holds = await import('../server/hosted/holds');
  runner = await import('../server/factory/runner');
  progress = await import('../server/factory/progress');
  stepService = await import('../server/factory/step-service');
  convergence = await import('../server/factory/convergence');
}, 60_000);

afterAll(async () => {
  for (const key of ENV_KEYS) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('a web build in steps', () => {
  it('runs a 2-page build end to end, one engine session per step, with the step list and a cost per step kind', async () => {
    expect(convergence.recipeFromCloud()).toBe(false);
    expect(convergence.hostedStepBuilds()).toBe(true);
    // Sonnet: 100k in × $2/M + 1k out × $10/M = $0.21 per session.
    await script({ input_tokens: 100_000, output_tokens: 1_000 });
    const job = await newJob('Steps Shop');
    await hold(job.id, 50);
    await convergence.driveJob(job.id, control());

    const after = (await dbm.db.getFactoryJob(job.id))!;
    expect(after.status, after.status_detail ?? '').toBe('converged');
    // The step list the build page shows.
    const steps = await progress.readStepProgress(job.workspace_path);
    expect(steps).toMatchObject({ state: 'done' });
    // Web builds have no AI check step after each page (cost plan C5): the free check runs after the build.
    expect(steps!.steps.map((entry) => `${entry.id}:${entry.status}`)).toEqual(['preflight', 'inventory', 'bootstrap', 'store-setup', 'page:home', 'page:about', 'final'].map((id) => `${id}:done`));
    expect(steps!.buildId).toMatch(/^lbld_/);
    // The step history in the workspace: every step done once, no Cloud build.
    const state = (await stepService.readStepState(job.workspace_path))!;
    expect(state.status).toBe('done');
    expect(new Set(state.rows.filter((row) => row.status === 'done').map((row) => row.step_id)).size).toBe(7);
    expect(state.meta.verifySteps).toBe(false);

    // Each step was its own engine session, tagged with its step kind; all spend from one ledger.
    const lines = await usageLines(job.id);
    const purposes = new Set(lines.map((line) => line.purpose));
    for (const kind of ['preflight', 'inventory', 'bootstrap', 'store-setup', 'page', 'final']) expect(purposes, kind).toContain(`build:${kind}`);
    expect(purposes.has('build:verify')).toBe(false);
    expect(new Set(lines.map((line) => line.session)).size).toBeGreaterThanOrEqual(7);
    const ledger = await (await import('../engine/src/cost')).ledgerTotal(runner.engineLedgerPath(job.id));
    expect(ledger).toBeCloseTo(lines.reduce((sum, line) => sum + line.usd, 0), 6);
    const events = await readFile(path.join(job.workspace_path, 'factory', 'logs', 'clone-0.events.jsonl'), 'utf8');
    expect(events.match(/Session started \(AI engine\)/g)?.length ?? 0).toBeGreaterThanOrEqual(7);
    // No single /clone-theme session ran.
    expect(await readFile(path.join(job.workspace_path, 'factory', 'logs', 'clone-0.log'), 'utf8')).not.toContain('/clone-theme');

    // Resume of a finished build hands out nothing new and starts no session.
    const sessionsBefore = new Set(lines.map((line) => line.session)).size;
    await dbm.db.updateFactoryJob(job.id, { status: 'queued' });
    await convergence.driveJob(job.id, control());
    expect((await dbm.db.getFactoryJob(job.id))!.status).toBe('converged');
    expect(new Set((await usageLines(job.id)).map((line) => line.session)).size).toBe(sessionsBefore);
  }, 180_000);

  it('the build budget holds across steps: a step that would go over it stops the build', async () => {
    // $0.21 per session, a $0.50 cap: two steps fit, the third cannot start its AI call.
    await script({ input_tokens: 100_000, output_tokens: 1_000 });
    const job = await newJob('Budget Steps Shop');
    await hold(job.id, 0.5);
    await convergence.driveJob(job.id, control());
    const after = (await dbm.db.getFactoryJob(job.id))!;
    expect(after.status).toBe('blocked');
    expect(after.status_detail).toMatch(/^Build budget reached/);
    const ledger = await (await import('../engine/src/cost')).ledgerTotal(runner.engineLedgerPath(job.id));
    expect(ledger).toBeLessThanOrEqual(0.5);
    const steps = await progress.readStepProgress(job.workspace_path);
    expect(steps!.steps.filter((entry) => entry.status === 'done').map((entry) => entry.id)).toEqual(['preflight', 'inventory']);
  }, 120_000);

  it('a build that started as one session before step builds stays on it until a Rebuild', async () => {
    const job = await newJob('Started Before Shop');
    expect(await convergence.stepSource(job)).toMatchObject({ local: true });
    await writeFile(path.join(job.workspace_path, 'factory', 'logs', 'clone-0.log'), '[factory] spawn Manasites Engine -p /clone-theme\n');
    const started = (await dbm.db.updateFactoryJob(job.id, { started_at: new Date().toISOString() }))!;
    expect(await convergence.stepSource(started)).toBeNull();
    // A Rebuild clears started_at (and moves the logs aside): steps from then on.
    expect(await convergence.stepSource({ ...started, started_at: null })).toMatchObject({ local: true });
  });

  it('MANASITES_HOSTED_STEP_BUILDS=off runs the old single /clone-theme session', async () => {
    process.env.MANASITES_HOSTED_STEP_BUILDS = 'off';
    try {
      expect(convergence.hostedStepBuilds()).toBe(false);
      await script({ input_tokens: 1_000, output_tokens: 100 });
      const job = await newJob('Single Session Shop');
      await hold(job.id, 5);
      await convergence.driveJob(job.id, control());
      expect((await dbm.db.getFactoryJob(job.id))!.status).toBe('converged');
      expect(await stepService.readStepState(job.workspace_path)).toBeNull();
      expect((await usageLines(job.id)).every((line) => line.purpose === 'build')).toBe(true);
    } finally { delete process.env.MANASITES_HOSTED_STEP_BUILDS; }
  }, 120_000);
});
