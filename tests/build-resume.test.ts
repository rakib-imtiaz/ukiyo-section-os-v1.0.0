// An interrupted local build carries on in its own AI session (`claude -p <note> --resume <id>`)
// instead of starting /clone-theme over; a session that can't be resumed falls back to a fresh one;
// "Finish now" ends a build where it is. The AI CLI is tests/fixtures/fake-claude-clone.mjs — no AI.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

type Db = typeof import('../server/db');
type Convergence = typeof import('../server/factory/convergence');
type Runner = typeof import('../server/factory/runner');
type Security = typeof import('../server/security');

const ENV = ['MANASITES_CLOUD_URL', 'MANASITES_FAKE_CLAUDE', 'FACTORY_CLAUDE_PATH', 'CLAUDE_CONFIG_DIR', 'CLAUDE_FAKE_LOG', 'CLAUDE_FAKE_HANG_FRESH', 'CLAUDE_FAKE_RESUME_FAIL', 'FACTORY_WORKSPACE_ROOT', 'MANASITES_BUILD_ENGINE'];
const saved: Record<string, string | undefined> = {};
let tmp: string;
let dbm: Db; let convergence: Convergence; let runner: Runner; let security: Security;

const fakeLog = () => path.join(tmp, 'fake-claude.jsonl');
async function runs(): Promise<Array<{ at: number; argv: string[]; sessionId?: string; resumed?: string | null; failed?: boolean }>> {
  try { return (await readFile(fakeLog(), 'utf8')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)); } catch { return []; }
}
async function waitFor(check: () => Promise<boolean> | boolean, ms = 20_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 100)); }
  throw new Error('timed out waiting');
}

async function newJob(slug: string) {
  const workspace = path.join(tmp, 'workspace-root', slug);
  await mkdir(workspace, { recursive: true });
  return dbm.db.createFactoryJob({
    name: `Resume ${slug}`, slug, workspace_path: workspace, react_url: 'https://example.com', store_url: `https://${slug.replace(/_/g, '-')}.myshopify.com`,
    client_id_cipher: security.encrypt('a'.repeat(32)), client_secret_cipher: security.encrypt('shpss_x'), storefront_password_cipher: null,
    prefix: 'rs', dev_theme_name: `${slug} (dev)`, autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 5, score_threshold: 0.92,
  });
}

function control() {
  const abort = new AbortController();
  let kill: ((reason?: string) => void | Promise<void>) | null = null;
  return {
    abort,
    stop: async () => { abort.abort(); await kill?.('killed'); },
    drive: { signal: abort.signal, registerKill: (fn: typeof kill) => { kill = fn; } },
  };
}

beforeAll(async () => {
  for (const key of ENV) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-resume-'));
  delete process.env.MANASITES_CLOUD_URL; // the local /clone-theme path, not Manasites Cloud steps
  delete process.env.MANASITES_BUILD_ENGINE;
  delete process.env.CLAUDE_FAKE_HANG_FRESH;
  delete process.env.CLAUDE_FAKE_RESUME_FAIL;
  process.env.MANASITES_FAKE_CLAUDE = '1';
  process.env.FACTORY_CLAUDE_PATH = path.resolve('tests/fixtures/fake-claude-clone.mjs');
  process.env.CLAUDE_CONFIG_DIR = path.join(tmp, 'claude-config');
  process.env.CLAUDE_FAKE_LOG = fakeLog();
  // Usage lines go to <workspace root>/.factory/usage.jsonl — this test's temp folder, never a real one.
  process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'workspace-root');
  vi.resetModules();
  dbm = await import('../server/db');
  security = await import('../server/security');
  runner = await import('../server/factory/runner');
  convergence = await import('../server/factory/convergence');
  expect(convergence.recipeFromCloud()).toBe(false);
}, 60_000);

afterAll(async () => {
  for (const key of ENV) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  await rm(tmp, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
});

describe('local build resume', () => {
  it('builds the fresh and the resume command lines', async () => {
    const job = await newJob('args_only');
    expect(runner.cloneArgs(job, 'opus')).toEqual(expect.arrayContaining(['-p', '/clone-theme', '--model', 'opus']));
    const resume = runner.cloneArgs(job, 'sonnet', { sessionId: 'abc12345-0000' });
    expect(resume.slice(0, 4)).toEqual(['-p', runner.RESUME_NOTE, '--resume', 'abc12345-0000']);
    expect(resume).not.toContain('/clone-theme');
  });

  it('an interrupted build carries on in the same AI session', async () => {
    const job = await newJob('carry_on');
    process.env.CLAUDE_FAKE_HANG_FRESH = '1';
    const first = control();
    const firstRun = convergence.driveJob(job.id, first.drive);
    const sessionFile = runner.cloneSessionFile(job);
    await waitFor(() => existsSync(sessionFile));
    const savedId = (JSON.parse(await readFile(sessionFile, 'utf8')) as { sessionId: string }).sessionId;
    expect(await runner.resumableCloneSession(job)).toBe(savedId);
    await first.stop(); // the app closing, a Pause, a stuck session restarted
    await firstRun;
    delete process.env.CLAUDE_FAKE_HANG_FRESH;

    await convergence.driveJob(job.id, control().drive);
    const all = await runs();
    const mine = all.filter((entry) => entry.sessionId === savedId || entry.resumed === savedId);
    expect(mine).toHaveLength(2);
    expect(mine[1].argv).toEqual(expect.arrayContaining(['--resume', savedId]));
    expect(mine[1].argv).not.toContain('/clone-theme');
    expect((await dbm.db.getFactoryJob(job.id))?.status).toBe('converged');
    expect(await readFile(path.join(job.workspace_path, 'qa', 'reports', 'final.md'), 'utf8')).toContain('resumed session');
    expect(existsSync(sessionFile)).toBe(false); // finished: nothing left to resume
    const activity = await readFile(path.join(job.workspace_path, 'factory', 'logs', 'clone-0.events.jsonl'), 'utf8');
    expect(activity).toContain('Carrying on in the same AI session');
  }, 60_000);

  it('falls back to a fresh session when the old one cannot be continued', async () => {
    const job = await newJob('fall_back');
    const id = '11111111-2222-3333-4444-555555555555';
    await mkdir(path.dirname(runner.cloneSessionFile(job)), { recursive: true });
    await writeFile(runner.cloneSessionFile(job), JSON.stringify({ sessionId: id }));
    const transcripts = path.join(process.env.CLAUDE_CONFIG_DIR!, 'projects', runner.transcriptFolderName(job.workspace_path));
    await mkdir(transcripts, { recursive: true });
    await writeFile(path.join(transcripts, `${id}.jsonl`), '{}\n');
    process.env.CLAUDE_FAKE_RESUME_FAIL = '1';
    try { await convergence.driveJob(job.id, control().drive); } finally { delete process.env.CLAUDE_FAKE_RESUME_FAIL; }
    const all = await runs();
    const failed = all.find((entry) => entry.resumed === id && entry.failed);
    expect(failed).toBeTruthy();
    const fresh = all.filter((entry) => entry.argv.includes('/clone-theme') && entry.at >= failed!.at);
    expect(fresh.length).toBeGreaterThanOrEqual(1);
    expect((await dbm.db.getFactoryJob(job.id))?.status).toBe('converged');
    expect(await readFile(path.join(job.workspace_path, 'qa', 'reports', 'final.md'), 'utf8')).toContain('fresh session');
  }, 60_000);

  it('only resumes a session Claude Code still has a transcript for', async () => {
    const job = await newJob('no_transcript');
    await mkdir(path.dirname(runner.cloneSessionFile(job)), { recursive: true });
    await writeFile(runner.cloneSessionFile(job), JSON.stringify({ sessionId: '99999999-0000-0000-0000-000000000000' }));
    expect(await runner.resumableCloneSession(job)).toBeNull();
    await writeFile(runner.cloneSessionFile(job), JSON.stringify({ sessionId: '../../etc/passwd' }));
    expect(await runner.resumableCloneSession(job)).toBeNull();
  });
});

describe('Finish now', () => {
  it('writes a short final report, sets a blocker note aside and marks the build finished', async () => {
    const job = await newJob('finish_now');
    const ws = job.workspace_path;
    await mkdir(path.join(ws, 'qa', 'state'), { recursive: true });
    await mkdir(path.join(ws, 'qa', 'reports'), { recursive: true });
    await mkdir(path.join(ws, 'templates'), { recursive: true });
    await mkdir(path.join(ws, 'sections'), { recursive: true });
    await writeFile(path.join(ws, 'qa', 'state', 'inventory.json'), JSON.stringify({ pages: [
      { route: '/', name: 'Home', band_count: 1, shopify_template: 'index.json' },
      { route: '/about', name: 'About', band_count: 2, shopify_template: 'page.rs_about.json' },
    ] }));
    await writeFile(path.join(ws, 'templates', 'index.json'), JSON.stringify({ sections: { hero: { type: 'rs-hero' } }, order: ['hero'] }));
    await writeFile(path.join(ws, 'sections', 'rs-hero.liquid'), '<section class="full-width rs-hero"></section>');
    await writeFile(path.join(ws, 'qa', 'reports', 'BLOCKED.md'), 'Blocked: menu scope missing');
    await dbm.db.updateFactoryJob(job.id, { status: 'blocked', status_detail: 'Blocked: menu scope missing' });

    await convergence.finishBuildNow(job.id);

    const after = await dbm.db.getFactoryJob(job.id);
    expect(after).toMatchObject({ status: 'converged', status_detail: convergence.FINISHED_EARLY });
    expect(after?.finished_at).toBeTruthy();
    const final = await readFile(path.join(ws, 'qa', 'reports', 'final.md'), 'utf8');
    expect(final).toContain('finished early');
    expect(final).toContain('| Home | built | 1/1 |');
    expect(final).toContain('| About | not built | 0/2 |');
    const reports = await readdir(path.join(ws, 'qa', 'reports'));
    expect(reports).not.toContain('BLOCKED.md');
    expect(reports.some((name) => /^BLOCKED-before-finish-.*\.md$/.test(name))).toBe(true);
  });

  it('keeps a final report the build wrote itself', async () => {
    const job = await newJob('finish_keep');
    await mkdir(path.join(job.workspace_path, 'qa', 'reports'), { recursive: true });
    await writeFile(path.join(job.workspace_path, 'qa', 'reports', 'final.md'), '# Own report\n');
    await convergence.finishBuildNow(job.id);
    expect(await readFile(path.join(job.workspace_path, 'qa', 'reports', 'final.md'), 'utf8')).toBe('# Own report\n');
  });
});
