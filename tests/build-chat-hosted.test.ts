// Build chat money rules on the web app (server/factory/chat.ts, 2026-12-16, owner's answer 2c): an
// apply settles after the upload, and an apply that ends "failed" is never charged (waived). Undo,
// rollback and undo rollback hold and settle nothing. Hosted mode with the fake AI engine; the
// credits (chat-billing), the draft-theme upload and the page check are stubs: no Cloud, no store.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ failUpload: false, holds: [] as string[], caps: [] as Array<{ ref: string; engineCapUsd: number }>, settles: [] as Array<{ ref: string; engineUsd: number; waive: boolean }> }));
vi.mock('../server/factory/theme-sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/factory/theme-sync')>();
  return {
    ...actual,
    uploadToDraft: vi.fn(async (_job: unknown, options?: { only?: string[] }) => (calls.failUpload
      ? { uploaded: [], failed: (options?.only ?? []).map((key) => ({ key, error: 'HTTP 503 (test)' })) }
      : { uploaded: options?.only ?? [], failed: [] })),
    deleteFromDraft: vi.fn(async (_job: unknown, keys: string[]) => ({ uploaded: keys, failed: [] })),
  };
});
vi.mock('../server/factory/qa', async (importOriginal) => ({ ...(await importOriginal<typeof import('../server/factory/qa')>()), runPageCheck: vi.fn(async () => {}) }));
vi.mock('../server/hosted/owners', async (importOriginal) => ({ ...(await importOriginal<typeof import('../server/hosted/owners')>()), isOwnerAccount: vi.fn(async () => false) }));
vi.mock('../server/hosted/chat-billing', () => ({
  chatMarkup: vi.fn(async () => 3),
  placeChatHold: vi.fn(async (_job: unknown, ref: string, engineCapUsd: number) => {
    calls.holds.push(ref);
    calls.caps.push({ ref, engineCapUsd });
    return { ref, accountId: 'acc_chat', owner: false, markup: 3, amountUsd: engineCapUsd * 3, engineCapUsd };
  }),
  settleChatHold: vi.fn(async (hold: { ref: string; markup: number }, engineUsd: number, waive: boolean) => {
    calls.settles.push({ ref: hold.ref, engineUsd, waive });
    return waive ? 0 : Math.round(engineUsd * hold.markup * 100) / 100;
  }),
}));

const ENV = ['MANASITES_CHAT_FAKE_DELAY_MS', 'MANASITES_HOSTED', 'MANASITES_HOSTED_DEMO', 'MANASITES_CLOUD_URL', 'FACTORY_WORKSPACE_ROOT', 'MANASITES_DATA_DIR', 'MANASITES_ENGINE_USAGE_LOG', 'MANASITES_CHAT_FAKE_AI', 'MANASITES_BUILD_ENGINE', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_ENGINE_API_KEY', 'DATABASE_URL'];
const saved: Record<string, string | undefined> = {};
type Chat = typeof import('../server/factory/chat');
type Db = typeof import('../server/db');
let chat: Chat; let dbm: Db; let tmp: string;

const HERO = '<section class="hero"><h1>Hello</h1></section>\n';
const ASK = { text: 'Make the heading bigger', page: '/', pageName: 'Home', part: { label: 'Hero', sectionId: null, file: 'sections/hero.liquid' } };

async function newBuild(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const workspace = path.join(tmp, 'builds', slug);
  await mkdir(path.join(workspace, 'sections'), { recursive: true });
  await mkdir(path.join(workspace, 'templates'), { recursive: true });
  await writeFile(path.join(workspace, 'sections', 'hero.liquid'), HERO);
  await writeFile(path.join(workspace, 'templates', 'index.json'), '{"sections":{"hero_ab12":{"type":"hero"}},"order":["hero_ab12"]}');
  const job = await dbm.db.createFactoryJob({
    name, slug, workspace_path: workspace, react_url: 'https://chat-site.example.com', store_url: `https://${slug}.myshopify.com`,
    client_id_cipher: 'x', client_secret_cipher: 'x', storefront_password_cipher: null, prefix: 'en', dev_theme_name: `${name} (dev)`,
    autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.92, account_id: 'acc_chat',
  }, 'draft');
  return (await dbm.db.updateFactoryJob(job.id, { status: 'done' }))!;
}

async function until<T>(read: () => Promise<T>, done: (value: T) => boolean, ms = 30_000): Promise<T> {
  const stop = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > stop) throw new Error(`timed out: ${JSON.stringify(value).slice(0, 400)}`);
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}
const view = (job: { id: string }) => dbm.db.getFactoryJob(job.id).then((record) => chat.chatView(record!));

async function planned(job: { id: string }) {
  const record = (await dbm.db.getFactoryJob(job.id))!;
  const { proposal } = await chat.askForChange(record, ASK);
  await until(() => view(job), (state) => state.proposals[proposal.id]?.status === 'proposed');
  return { record, proposalId: proposal.id };
}

beforeAll(async () => {
  for (const key of ENV) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'build-chat-hosted-'));
  for (const key of ENV) delete process.env[key];
  Object.assign(process.env, {
    MANASITES_HOSTED: '1', FACTORY_WORKSPACE_ROOT: path.join(tmp, 'builds'), MANASITES_DATA_DIR: path.join(tmp, 'data'),
    MANASITES_ENGINE_USAGE_LOG: path.join(tmp, 'ai-usage.jsonl'), MANASITES_CHAT_FAKE_AI: '1', DATABASE_URL: '',
  });
  vi.resetModules();
  dbm = await import('../server/db');
  chat = await import('../server/factory/chat');
}, 60_000);

afterAll(async () => {
  for (const key of ENV) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('web app: what a chat change costs', () => {
  it('an apply whose upload fails is not charged (waived), and its files are put back', async () => {
    const job = await newBuild('Waive Shop');
    const { record, proposalId } = await planned(job);
    calls.failUpload = true;
    try {
      await chat.applyProposal(record, proposalId);
      const state = await until(() => view(job), (value) => !value.running && value.proposals[proposalId].status !== 'applying');
      const proposal = state.proposals[proposalId] as typeof state.proposals[string] & { waived?: boolean };
      expect(proposal.status).toBe('failed');
      expect(proposal.error).toMatch(/could not be sent to the draft theme/);
      expect(proposal.waived).toBe(true);
      expect(proposal.applyCost).toMatchObject({ chargedUsd: 0, owner: false });
      expect(proposal.applyCost?.aiUsd).toBeGreaterThan(0);   // the AI call still counts on the Usage page
    } finally { calls.failUpload = false; }
    const apply = calls.settles.find((entry) => entry.ref.endsWith(`${proposalId}-apply`));
    expect(apply).toMatchObject({ waive: true });
    expect(apply!.engineUsd).toBeGreaterThan(0);
    expect(await readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8')).toBe(HERO);
    expect(await readFile(path.join(tmp, 'ai-usage.jsonl'), 'utf8')).toContain('"purpose":"chat:apply"');
  }, 90_000);

  it('a good apply is charged once, after the upload; undo and rollback hold and settle nothing', async () => {
    const job = await newBuild('Charge Shop');
    const { record, proposalId } = await planned(job);
    await chat.applyProposal(record, proposalId);
    const state = await until(() => view(job), (value) => !value.running && Object.keys(value.changes).length > 0);
    const change = Object.values(state.changes)[0];
    expect(change.n).toBe(2);
    expect(state.pricing).toEqual({ markup: 3, owner: false, credits: true });
    const apply = calls.settles.filter((entry) => entry.ref.endsWith(`${proposalId}-apply`));
    expect(apply).toHaveLength(1);
    expect(apply[0].waive).toBe(false);
    expect(change.cost?.chargedUsd).toBeGreaterThan(0);

    const holds = calls.holds.length;
    const settles = calls.settles.length;
    await chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base');
    const rolled = await until(() => view(job), (value) => !value.running);
    expect(rolled.versions?.undoRollback).toBeTruthy();
    await chat.undoRollback((await dbm.db.getFactoryJob(job.id))!, rolled.versions!.undoRollback!);
    await until(() => view(job), (value) => !value.running);
    await chat.undoChange((await dbm.db.getFactoryJob(job.id))!, change.id);
    await until(() => view(job), (value) => !value.running);
    expect(await readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8')).toBe(HERO);
    expect(calls.holds.length).toBe(holds);
    expect(calls.settles.length).toBe(settles);
  }, 120_000);

  it('v2: holds each model\'s caps; a greeting is free; a stopped plan and a stopped apply are charged up to the stop and say so (F7)', async () => {
    const job = await newBuild('Stop Charge Shop');
    const record = (await dbm.db.getFactoryJob(job.id))!;
    const holds = calls.holds.length;
    await chat.sendRequest(record, { text: 'hi' });
    expect(calls.holds.length).toBe(holds);

    // Fastest: the plan holds $0.05 of AI, the apply $0.25.
    const { proposal } = await chat.askForChange(record, { ...ASK, model: 'haiku' });
    await until(() => view(job), (state) => state.proposals[proposal.id]?.status === 'proposed');
    expect(calls.caps.find((entry) => entry.ref.endsWith(`${proposal.id}-plan`))?.engineCapUsd).toBe(0.05);

    process.env.MANASITES_CHAT_FAKE_DELAY_MS = '20000';
    try {
      await chat.applyProposal(record, proposal.id);
      expect(calls.caps.find((entry) => entry.ref.endsWith(`${proposal.id}-apply`))?.engineCapUsd).toBe(0.25);
      await until(() => readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8'), (text) => text !== HERO);
      const stopped = await chat.stopRun(record);
      expect(await readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8')).toBe(HERO);
      const plan = stopped.proposals[proposal.id];
      expect(plan.status).toBe('proposed');
      const settle = calls.settles.find((entry) => entry.ref.endsWith(`${proposal.id}-apply`))!;
      expect(settle.waive).toBe(false);
      expect(settle.engineUsd).toBeGreaterThan(0);
      expect(plan.stoppedCost?.chargedUsd).toBeGreaterThan(0);
      expect(stopped.messages.at(-1)?.text).toBe(`${chat.STOPPED_APPLY} You paid $${plan.stoppedCost!.chargedUsd.toFixed(2)} for the work before the stop.`);
      expect(stopped.spent?.chargedUsd).toBeGreaterThanOrEqual(plan.stoppedCost!.chargedUsd);

      const { proposal: next } = await chat.askForChange(record, { ...ASK, text: 'Make it smaller' });
      await until(() => readFile(path.join(chat.chatDir(job.id), 'logs', `${next.id}-plan.events.jsonl`), 'utf8').catch(() => ''), (text) => text.length > 0);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const planStop = await chat.stopRun(record);
      expect(planStop.proposals[next.id].status).toBe('stopped');
      expect(planStop.messages.at(-1)?.text).toMatch(/^Stopped\. Nothing changed\./);
      expect(calls.settles.find((entry) => entry.ref.endsWith(`${next.id}-plan`))?.waive).toBe(false);
    } finally { delete process.env.MANASITES_CHAT_FAKE_DELAY_MS; }
  }, 120_000);
});
