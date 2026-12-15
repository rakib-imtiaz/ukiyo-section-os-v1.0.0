// Build chat (server/factory/chat.ts, 2026-12-07): plan → apply → undo on a real workspace, with the
// fake AI engine (MANASITES_CHAT_FAKE_AI=1: Manasites Engine plays a scripted model, no AI call). The
// draft-theme upload is replaced by a recorder, so no store is contacted. This file runs as the
// desktop app (config.hosted false): no credits are held or settled (chat-billing is a spy).
// 2026-12-16: versions (V2, V3…), rollback, undo rollback, the page check on the desktop (a stub
// writes its report), and a desktop run on the owner's Claude Code plan (tests/fixtures/fake-claude-chat.mjs).
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ uploads: [] as string[][], deletes: [] as string[][], failUpload: false, checks: [] as Array<{ tag: string; routes: string[] }>, billing: [] as string[] }));
vi.mock('../server/factory/theme-sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/factory/theme-sync')>();
  return {
    ...actual,
    uploadToDraft: vi.fn(async (_job: unknown, options?: { only?: string[] }) => {
      calls.uploads.push(options?.only ?? ['(everything)']);
      if (calls.failUpload) return { uploaded: [], failed: (options?.only ?? []).map((key) => ({ key, error: 'HTTP 503 (test)' })) };
      return { uploaded: options?.only ?? [], failed: [] };
    }),
    deleteFromDraft: vi.fn(async (_job: unknown, keys: string[]) => { calls.deletes.push(keys); return { uploaded: keys, failed: [] }; }),
  };
});
// The one-page check after a change: no browser, no store. It writes the report a real check writes.
vi.mock('../server/factory/qa', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/factory/qa')>();
  const fs = await import('node:fs/promises');
  const nodePath = await import('node:path');
  return {
    ...actual,
    runPageCheck: vi.fn(async (job: { workspace_path: string }, tag: string, routes: string[]) => {
      calls.checks.push({ tag, routes });
      const dir = nodePath.join(job.workspace_path, 'qa', 'reports', 'chat');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(nodePath.join(dir, `sections-${tag}.json`), JSON.stringify({ pages: routes.map((route) => ({ route, reactSections: 4, matched: 4, textScore: 0.95 })) }));
    }),
  };
});
// Credits: the desktop app must never hold or settle any.
vi.mock('../server/hosted/chat-billing', () => ({
  chatMarkup: vi.fn(async () => { calls.billing.push('markup'); return 3; }),
  placeChatHold: vi.fn(async () => { calls.billing.push('hold'); throw new Error('no credit hold on the desktop'); }),
  settleChatHold: vi.fn(async () => { calls.billing.push('settle'); return 0; }),
}));

type Chat = typeof import('../server/factory/chat');
type Db = typeof import('../server/db');
let chat: Chat; let dbm: Db; let tmp: string;
const ENV = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_CHAT_FAKE_AI', 'MANASITES_HOSTED', 'MANASITES_CLOUD_URL', 'MANASITES_BUILD_ENGINE', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_ENGINE_API_KEY', 'DATABASE_URL', 'MANASITES_FAKE_CLAUDE', 'FACTORY_CLAUDE_PATH', 'CLAUDE_FAKE_LOG', 'CLAUDE_CONFIG_DIR'];
const saved: Record<string, string | undefined> = {};

const HERO = `<section class="hero"><h1>{{ section.settings.title }}</h1></section>
{% schema %}
{ "name": "Hero", "settings": [{ "type": "text", "id": "title", "label": "Title", "default": "Hello" }] }
{% endschema %}
`;

async function newBuild(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const workspace = path.join(tmp, 'root', slug);
  await mkdir(path.join(workspace, 'sections'), { recursive: true });
  await mkdir(path.join(workspace, 'templates'), { recursive: true });
  await writeFile(path.join(workspace, 'sections', 'hero.liquid'), HERO);
  await writeFile(path.join(workspace, 'sections', 'footer.liquid'), '<footer>Bye</footer>\n');
  await writeFile(path.join(workspace, 'templates', 'index.json'), '/* Shopify comment */\n{"sections":{"hero_ab12":{"type":"hero"}},"order":["hero_ab12"]}');
  await writeFile(path.join(workspace, 'API.txt'), 'shpss_never_read\n');
  // The last check: page "/" with one theme section and its picture.
  await mkdir(path.join(workspace, 'qa', 'reports', 'factory'), { recursive: true });
  await writeFile(path.join(workspace, 'qa', 'reports', 'factory', 'sections-2.json'), JSON.stringify({ pages: [{ route: '/', status: 'ok', reactSections: 4, matched: 3, textScore: 0.91, themeLayout: { desktop: { width: 1440, height: 2000, sections: [{ id: 'template--9__hero_ab12', top: 0, height: 700, heading: 'Hello' }] } } }] }));
  await mkdir(path.join(workspace, 'qa', 'screenshots', 'factory', '2', '_home'), { recursive: true });
  await writeFile(path.join(workspace, 'qa', 'screenshots', 'factory', '2', '_home', 'shopify-desktop.png'), 'png');
  const job = await dbm.db.createFactoryJob({
    name, slug, workspace_path: workspace, react_url: 'https://chat-site.example.com', store_url: `https://${slug}.myshopify.com`,
    client_id_cipher: 'x', client_secret_cipher: 'x', storefront_password_cipher: null, prefix: 'en', dev_theme_name: `${name} (dev)`,
    autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.92,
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
const view = (job: { id: string }) => dbm.db.getFactoryJob(job.id).then((record) => chat.chatView(record!, { pages: true }));
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const ASK = { text: 'Make the heading bigger', page: '/', pageName: 'Home', part: { label: 'Hero', sectionId: 'template--9__hero_ab12', file: 'sections/hero.liquid' } };

beforeAll(async () => {
  for (const key of ENV) saved[key] = process.env[key];
  tmp = await mkdtemp(path.join(tmpdir(), 'build-chat-'));
  process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'root');
  process.env.MANASITES_CHAT_FAKE_AI = '1';
  process.env.DATABASE_URL = '';
  // A desktop run without the fake AI engine runs "Claude Code": this fixture, never the real program.
  process.env.MANASITES_FAKE_CLAUDE = '1';
  process.env.FACTORY_CLAUDE_PATH = path.resolve('tests/fixtures/fake-claude-chat.mjs');
  process.env.CLAUDE_CONFIG_DIR = path.join(tmp, 'claude-config');
  for (const key of ['MANASITES_HOSTED', 'MANASITES_CLOUD_URL', 'MANASITES_BUILD_ENGINE', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_ENGINE_API_KEY']) delete process.env[key];
  vi.resetModules();
  dbm = await import('../server/db');
  chat = await import('../server/factory/chat');
}, 60_000);

afterAll(async () => {
  for (const key of ENV) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('plan, apply, undo', () => {
  it('a request gets a plan from a read-only run; Apply changes only the planned file and uploads only it; Undo puts it back', async () => {
    const job = await newBuild('Chat Shop');
    const heroFile = path.join(job.workspace_path, 'sections', 'hero.liquid');

    // The page view: the last check's picture and the section, named from the template.
    const first = await view(job);
    expect(first.pages?.[0]).toMatchObject({ route: '/', shots: { desktop: 'factory/2/_home/shopify-desktop.png' }, match: { matched: 3, total: 4 } });
    expect(first.pages?.[0].layout.desktop?.sections[0]).toMatchObject({ label: 'Hero', file: 'sections/hero.liquid' });

    // Ask → plan.
    await chat.askForChange(job, ASK);
    const planned = await until(() => view(job), (state) => Object.values(state.proposals).some((proposal) => proposal.status !== 'planning'));
    const proposal = Object.values(planned.proposals)[0];
    expect(proposal.status).toBe('proposed');
    expect(proposal.files).toEqual([{ path: 'sections/hero.liquid', action: 'change', why: expect.any(String) }]);
    expect(proposal.planCost?.aiUsd).toBeGreaterThan(0);
    expect(proposal.estimate.maxAiUsd).toBe(chat.APPLY_CAP_USD);
    expect('hashes' in proposal).toBe(false);   // server-only
    expect(await readFile(heroFile, 'utf8')).toBe(HERO);   // the plan run changed nothing
    expect(planned.running).toBeNull();

    // Apply → the file changes, only it is uploaded.
    await chat.applyProposal(job, proposal.id);
    const applied = await until(() => view(job), (state) => !state.running && Object.values(state.changes).length > 0);
    const change = Object.values(applied.changes)[0];
    expect(applied.proposals[proposal.id].status).toBe('applied');
    expect(change).toMatchObject({ status: 'applied', files: [{ path: 'sections/hero.liquid', action: 'changed', beforeSha: sha(HERO) }] });
    expect(change.cost?.aiUsd).toBeGreaterThan(0);
    expect(await readFile(heroFile, 'utf8')).toContain('Build chat (fake AI engine)');
    expect(calls.uploads.at(-1)).toEqual(['sections/hero.liquid']);
    expect(await readFile(path.join(job.workspace_path, 'sections', 'footer.liquid'), 'utf8')).toBe('<footer>Bye</footer>\n');

    // Every AI call is on the Usage page, tagged with what it was for.
    const usage = await readFile(path.join(tmp, 'root', '.factory', 'ai-usage.jsonl'), 'utf8');
    expect(usage).toContain('"purpose":"chat:plan"');
    expect(usage).toContain('"purpose":"chat:apply"');
    // The chat's spend never lands in the build's own ledger.
    const runner = await import('../server/factory/runner');
    expect(existsSync(runner.engineLedgerPath(job.id))).toBe(false);
    expect(existsSync(runner.engineLedgerPath(chat.chatLedgerKey(job.id)))).toBe(true);

    // Undo → back as before, uploaded again.
    await chat.undoChange(job, change.id);
    const undone = await until(() => view(job), (state) => !state.running);
    expect(await readFile(heroFile, 'utf8')).toBe(HERO);
    expect(undone.changes[change.id].status).toBe('reverted');
    expect(calls.uploads.at(-1)).toEqual(['sections/hero.liquid']);
    await expect(chat.undoChange(job, change.id)).rejects.toMatchObject({ status: 409 });
  }, 90_000);

  it('a plan whose file changed after it was made is refused, and nothing runs', async () => {
    const job = await newBuild('Changed Shop');
    await chat.askForChange(job, ASK);
    const planned = await until(() => view(job), (state) => Object.values(state.proposals).some((proposal) => proposal.status === 'proposed'));
    const proposal = Object.values(planned.proposals)[0];
    await writeFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), `${HERO}<!-- edited by hand -->\n`);
    await expect(chat.applyProposal(job, proposal.id)).rejects.toMatchObject({ status: 409 });
    expect((await view(job)).proposals[proposal.id].status).toBe('expired');
    expect(chat.chatBusy(job.id)).toBe(false);
  }, 60_000);

  it('Undo refuses when the file changed after the change (it would lose newer work)', async () => {
    const job = await newBuild('Undo Guard Shop');
    await chat.askForChange(job, ASK);
    const planned = await until(() => view(job), (state) => Object.values(state.proposals).some((proposal) => proposal.status === 'proposed'));
    await chat.applyProposal(job, Object.values(planned.proposals)[0].id);
    const applied = await until(() => view(job), (state) => !state.running && Object.values(state.changes).length > 0);
    const heroFile = path.join(job.workspace_path, 'sections', 'hero.liquid');
    await writeFile(heroFile, `${await readFile(heroFile, 'utf8')}<!-- newer -->\n`);
    await expect(chat.undoChange(job, Object.values(applied.changes)[0].id)).rejects.toMatchObject({ status: 409 });
    expect(await readFile(heroFile, 'utf8')).toContain('<!-- newer -->');
  }, 90_000);
});

describe('busy rules', () => {
  it('one request at a time; none while the build runs', async () => {
    const job = await newBuild('Busy Shop');
    chat._test.active.set(job.id, { kind: 'plan', handle: null, release: () => chat._test.active.delete(job.id) });
    expect(chat.chatBusy(job.id)).toBe(true);
    await expect(chat.askForChange(job, ASK)).rejects.toMatchObject({ status: 409 });
    chat._test.active.delete(job.id);
    const running = (await dbm.db.updateFactoryJob(job.id, { status: 'cloning' }))!;
    await expect(chat.askForChange(running, ASK)).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/build is running/) });
    await expect(chat.askForChange(running, { text: '   ' })).rejects.toMatchObject({ status: 422 });
  });

  it('after a restart, an apply that was cut off puts its files back and says so', async () => {
    const job = await newBuild('Restart Shop');
    const heroFile = path.join(job.workspace_path, 'sections', 'hero.liquid');
    const snap = path.join(chat.chatDir(job.id), 'snapshots', 'c1', 'sections');
    await mkdir(snap, { recursive: true });
    await writeFile(path.join(snap, 'hero.liquid'), HERO);
    await writeFile(heroFile, 'half a change');
    const proposal = { id: 'p1', status: 'applying', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600_000).toISOString(), request: { text: 'x', page: '/', pageName: 'Home', part: null }, summary: 's', steps: [], files: [{ path: 'sections/hero.liquid', action: 'change', why: '' }], question: null, warnings: [], hashes: { 'sections/hero.liquid': sha(HERO) }, estimate: { aiUsd: 0.1, maxAiUsd: 1 }, planCost: null, error: null, changeId: 'c1', holds: [] };
    await chat._test.writeState(job.id, { v: 1, messages: [], proposals: { p1: proposal as never }, changes: {}, running: { kind: 'apply', id: 'p1', runId: 'p1-apply', startedAt: new Date().toISOString() }, unsettled: [] });
    const state = await view(job);
    expect(await readFile(heroFile, 'utf8')).toBe(HERO);
    expect(state.proposals.p1.status).toBe('failed');
    expect(state.running).toBeNull();
    expect(state.messages.at(-1)?.text).toMatch(/server restarted/);
  });
});

describe('checks on what the AI engine sends', () => {
  it('a plan names top-level theme files of an editable type only, and at most 6', () => {
    for (const bad of ['API.txt', '../x.liquid', 'sections/a/b.liquid', 'sections/x.exe', 'qa/state/theme.json', '/etc/passwd']) expect(chat.themeFilePath(bad)).toBeNull();
    expect(chat.themeFilePath('assets\\base.css')).toBe('assets/base.css');
    expect(chat.parsePlan('```json\n{"summary":"s","steps":["a"],"files":[{"path":"API.txt"}]}\n```')).toMatchObject({ error: expect.stringMatching(/may not change/) });
    const seven = Array.from({ length: 7 }, (_, index) => ({ path: `sections/s${index}.liquid`, action: 'change' }));
    expect(chat.parsePlan(JSON.stringify({ summary: 's', steps: [], files: seven }))).toMatchObject({ error: expect.stringMatching(/at most 6/) });
    expect(chat.parsePlan('no json here')).toMatchObject({ error: expect.any(String) });
    expect(chat.parsePlan('Plan:\n```json\n{"summary":"","steps":[],"files":[],"question":"Which page?"}\n```')).toMatchObject({ question: 'Which page?', files: [] });
  });

  it('a broken section schema or JSON file is caught before anything is uploaded', () => {
    expect(chat.validateThemeFile('sections/a.liquid', HERO)).toBeNull();
    expect(chat.validateThemeFile('sections/a.liquid', '{% schema %}{ "name": }{% endschema %}')).toMatch(/not valid JSON/);
    expect(chat.validateThemeFile('sections/a.liquid', '{% schema %}{ "name": "x" }')).toMatch(/never closes/);
    expect(chat.validateThemeFile('templates/index.json', '/* comment */\n{"sections":{}}')).toBeNull();
    expect(chat.validateThemeFile('templates/index.json', '{"sections":')).toMatch(/not valid JSON/);
  });

  it('section names drop the build prefix', () => {
    expect(chat.sectionLabel('en-product-grid', 'en')).toBe('Product grid');
    expect(chat.sectionLabel('image_with_text', null)).toBe('Image with text');
  });
});

// --- Versions and rollback (2026-12-16) -------------------------------------------------------------

const FOOTER = '<footer>Bye</footer>\n';
const ASK_FOOTER = { ...ASK, text: 'Make the footer darker', part: { label: 'Footer', sectionId: null, file: 'sections/footer.liquid' } };

/** Ask, wait for the plan, Apply, wait until the change and its page check are done. */
async function applyOne(job: { id: string }, ask: import('../server/factory/chat').AskInput = ASK) {
  const record = (await dbm.db.getFactoryJob(job.id))!;
  const { proposal } = await chat.askForChange(record, ask);
  await until(() => view(job), (state) => state.proposals[proposal.id]?.status === 'proposed');
  await chat.applyProposal(record, proposal.id);
  const done = await until(() => view(job), (state) => !state.running && Object.values(state.changes).some((change) => change.proposalId === proposal.id));
  return Object.values(done.changes).find((change) => change.proposalId === proposal.id)!;
}
const files = async (job: { workspace_path: string }) => ({
  hero: await readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8'),
  footer: await readFile(path.join(job.workspace_path, 'sections', 'footer.liquid'), 'utf8'),
});
const usageCount = async () => (await readFile(path.join(tmp, 'root', '.factory', 'ai-usage.jsonl'), 'utf8').catch(() => '')).split('\n').filter(Boolean).length;
const chatLedger = async (jobId: string) => {
  const runner = await import('../server/factory/runner');
  return readFile(runner.engineLedgerPath(chat.chatLedgerKey(jobId)), 'utf8').catch(() => '');
};

describe('versions and rollback', () => {
  it('numbers versions V2, V3, V4; rolls back over two changes in one free step; Undo rollback brings them back; numbers are never used again', async () => {
    const job = await newBuild('Versions Shop');
    const v2 = await applyOne(job);
    const afterV2 = await files(job);
    const v3 = await applyOne(job, ASK_FOOTER);
    const v4 = await applyOne(job);
    const afterV4 = await files(job);
    expect([v2.n, v3.n, v4.n]).toEqual([2, 3, 4]);
    expect(afterV4.footer).not.toBe(FOOTER);
    expect((await view(job)).versions).toEqual({ oldestTarget: 'base', lockReason: null, undoRollback: null });

    // Roll back to V2: V3 and V4 are undone, newest first, in one step.
    const usageBefore = await usageCount();
    const ledgerBefore = await chatLedger(job.id);
    const uploadsBefore = calls.uploads.length;
    const record = await chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, v2.id);
    const rolled = await until(() => view(job), (state) => !state.running);
    expect(await files(job)).toEqual(afterV2);
    expect(rolled.changes[v3.id].status).toBe('reverted');
    expect(rolled.changes[v4.id].status).toBe('reverted');
    expect(rolled.changes[v2.id].status).toBe('applied');
    expect(rolled.changes[record.id]).toMatchObject({ status: 'undo', undid: [v4.id, v3.id], backTo: v2.id, undoOf: v4.id });
    expect(rolled.changes[record.id].n).toBeUndefined();
    // Each file went to the draft theme once, in one upload; no AI call and no spend.
    const sent = calls.uploads.slice(uploadsBefore);
    expect(sent).toHaveLength(1);
    expect([...sent[0]].sort()).toEqual(['sections/footer.liquid', 'sections/hero.liquid']);
    expect(await usageCount()).toBe(usageBefore);
    expect(await chatLedger(job.id)).toBe(ledgerBefore);
    expect(rolled.messages.at(-1)?.text).toMatch(/^Rolled back to V2\. V3 and V4 are undone/);
    expect(rolled.versions).toEqual({ oldestTarget: 'base', lockReason: null, undoRollback: record.id });
    // The page check after the rollback ran (free, local).
    expect(rolled.changes[record.id].check).toMatchObject({ status: 'done', after: { matched: 4, total: 4 } });

    // Undo rollback: V3 and V4 come back.
    await chat.undoRollback((await dbm.db.getFactoryJob(job.id))!, record.id);
    const redone = await until(() => view(job), (state) => !state.running);
    expect(await files(job)).toEqual(afterV4);
    expect(redone.changes[v3.id].status).toBe('applied');
    expect(redone.changes[v4.id].status).toBe('applied');
    expect(redone.changes[record.id].status).toBe('reverted');
    expect(redone.messages.at(-1)?.text).toBe('Rollback undone. V3 and V4 are back.');
    expect(redone.versions?.undoRollback).toBeNull();
    await expect(chat.undoRollback((await dbm.db.getFactoryJob(job.id))!, record.id)).rejects.toMatchObject({ status: 409 });
    expect(await usageCount()).toBe(usageBefore);

    // Roll back to V1 (the theme as built), then a new change is V5: numbers are never used again.
    await chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base');
    const base = await until(() => view(job), (state) => !state.running);
    expect(await files(job)).toEqual({ hero: HERO, footer: FOOTER });
    expect(base.versions?.oldestTarget).toBeNull();
    expect(base.messages.at(-1)?.text).toMatch(/^Rolled back to V1 \(the theme as built\)\. V2, V3 and V4 are undone/);
    await expect(chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base')).rejects.toMatchObject({ status: 409 });
    const v5 = await applyOne(job);
    expect(v5.n).toBe(5);
    expect(calls.billing).toEqual([]);
  }, 180_000);

  it('refuses a rollback past a file the build changed later (409): files, states and the slot are untouched', async () => {
    const job = await newBuild('Locked Shop');
    const v2 = await applyOne(job);
    const v3 = await applyOne(job, ASK_FOOTER);
    // A fix round changes the hero after V2 (outside the chat).
    const heroFile = path.join(job.workspace_path, 'sections', 'hero.liquid');
    await writeFile(heroFile, `${await readFile(heroFile, 'utf8')}<!-- fix round -->\n`);
    const before = await files(job);
    const state = await view(job);
    expect(state.versions).toEqual({ oldestTarget: v2.id, lockReason: 'The build changed these files later.', undoRollback: null });
    const uploadsBefore = calls.uploads.length;
    await expect(chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base')).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/build changed these files later/) });
    expect(await files(job)).toEqual(before);
    const after = await view(job);
    expect(after.changes[v2.id].status).toBe('applied');
    expect(after.changes[v3.id].status).toBe('applied');
    expect(Object.keys(after.changes)).toHaveLength(2);
    expect(calls.uploads.length).toBe(uploadsBefore);
    expect(chat.chatBusy(job.id)).toBe(false);
    expect(after.running).toBeNull();
    // V2 is still a target: only V3 is undone.
    await chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, v2.id);
    await until(() => view(job), (value) => !value.running);
    expect((await files(job)).footer).toBe(FOOTER);
    // Unknown versions and the current version are refused.
    await expect(chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'cnope')).rejects.toMatchObject({ status: 404 });
    await expect(chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, v2.id)).rejects.toMatchObject({ status: 409 });
  }, 180_000);

  it('a failed upload puts everything back, here and on the draft theme (502), and nothing is marked undone', async () => {
    const job = await newBuild('Upload Fail Shop');
    const v2 = await applyOne(job);
    const v3 = await applyOne(job, ASK_FOOTER);
    const before = await files(job);
    calls.failUpload = true;
    try {
      await expect(chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base')).rejects.toMatchObject({ status: 502, code: 'UPLOAD' });
    } finally { calls.failUpload = false; }
    expect(await files(job)).toEqual(before);
    const state = await view(job);
    expect(state.changes[v2.id].status).toBe('applied');
    expect(state.changes[v3.id].status).toBe('applied');
    expect(Object.keys(state.changes)).toHaveLength(2);
    expect(state.running).toBeNull();
    expect(state.messages.at(-1)?.text).toMatch(/Nothing was rolled back/);
    expect((await chat._test.readState(job.id)).moving).toBeNull();
    expect(chat.chatBusy(job.id)).toBe(false);
    // The put-back files went to the draft theme again (the last upload names both).
    expect([...calls.uploads.at(-1)!].sort()).toEqual(['sections/footer.liquid', 'sections/hero.liquid']);
  }, 180_000);

  it('an old chat.json without numbers gets them by order, the same on every read; undo records get none', async () => {
    const job = await newBuild('Old State Shop');
    const at = (minute: number) => `2026-12-10T10:0${minute}:00.000Z`;
    const change = (id: string, minute: number, status: 'applied' | 'reverted') => ({ id, proposalId: null, undoOf: null, at: at(minute), status, files: [], upload: { sent: [], failed: [] }, check: null, cost: null, reply: null });
    await chat._test.writeState(job.id, {
      v: 1, messages: [], proposals: {}, running: null, unsettled: [],
      changes: {
        cB: change('cB', 3, 'applied') as never, cA: change('cA', 1, 'reverted') as never,
        cU: { ...change('cU', 2, 'reverted'), status: 'undo', undoOf: 'cA' } as never,
      },
    });
    const first = await view(job);
    expect([first.changes.cA.n, first.changes.cB.n, first.changes.cU.n]).toEqual([2, 3, undefined]);
    const second = await view(job);
    expect([second.changes.cA.n, second.changes.cB.n]).toEqual([2, 3]);
  });

  it('after a restart, a rollback that was cut off puts its files back and says so', async () => {
    const job = await newBuild('Restart Rollback Shop');
    const heroFile = path.join(job.workspace_path, 'sections', 'hero.liquid');
    const guard = path.join(chat.chatDir(job.id), 'snapshots', 'cguard1', 'sections');
    await mkdir(guard, { recursive: true });
    await writeFile(path.join(guard, 'hero.liquid'), HERO);
    await writeFile(heroFile, 'half a rollback');
    await chat._test.writeState(job.id, {
      v: 1, messages: [], proposals: {}, changes: {}, unsettled: [],
      running: { kind: 'undo', id: 'cguard1', runId: null, startedAt: new Date().toISOString() },
      moving: { kind: 'rollback', id: 'cguard1', guard: 'cguard1', files: [{ path: 'sections/hero.liquid', existed: true }] },
    });
    const state = await view(job);
    expect(await readFile(heroFile, 'utf8')).toBe(HERO);
    expect(state.running).toBeNull();
    expect(state.messages.at(-1)?.text).toMatch(/server restarted/);
    expect((await chat._test.readState(job.id)).moving).toBeNull();
  });

  it('Undo is the same core: one change, the same refusals, and an undo record with undid/backTo', async () => {
    const job = await newBuild('Undo Core Shop');
    const v2 = await applyOne(job);
    const v3 = await applyOne(job, ASK_FOOTER);
    await expect(chat.undoChange((await dbm.db.getFactoryJob(job.id))!, v2.id)).rejects.toMatchObject({ status: 409, message: 'Undo the newer change first.' });
    const record = await chat.undoChange((await dbm.db.getFactoryJob(job.id))!, v3.id);
    expect(record).toMatchObject({ status: 'undo', undoOf: v3.id, undid: [v3.id], backTo: v2.id });
    const state = await until(() => view(job), (value) => !value.running);
    expect(state.messages.at(-1)?.text).toBe('Undone. The file is back as before this change.');
    expect(state.versions?.undoRollback).toBe(record.id);
  }, 180_000);
});

describe('request details', () => {
  it('keeps the screen the owner looked at, and tells the AI engine about a phone screen', async () => {
    const job = await newBuild('Screen Shop');
    const { proposal } = await chat.askForChange(job, { ...ASK, screen: 'mobile' });
    expect(proposal.request.screen).toBe('mobile');
    await until(() => view(job), (state) => state.proposals[proposal.id]?.status !== 'planning');
    const prompt = chat.planPrompt(proposal.request, await chat._test.readState(job.id), proposal.id);
    expect(prompt).toContain('phone screen');
    expect(chat.planPrompt({ ...proposal.request, screen: undefined }, await chat._test.readState(job.id), proposal.id)).not.toContain('phone screen');
    const { proposal: other } = await chat.askForChange(job, { ...ASK, screen: 'tv' });
    expect(other.request.screen).toBeUndefined();
    await until(() => view(job), (state) => !state.running);
  }, 90_000);
});

describe('desktop app on the owner\'s Claude Code plan', () => {
  it('plans, applies, undoes and rolls back with the chat\'s own narrow permission list; no credits', async () => {
    const job = await newBuild('Desktop Claude Shop');
    const log = path.join(tmp, 'fake-claude-chat.jsonl');
    delete process.env.MANASITES_CHAT_FAKE_AI;
    process.env.CLAUDE_FAKE_LOG = log;
    try {
      const v2 = await applyOne(job);
      expect(await readFile(path.join(job.workspace_path, 'sections', 'hero.liquid'), 'utf8')).toContain('Build chat (fake Claude Code)');
      const state = await view(job);
      const proposal = state.proposals[v2.proposalId!];
      // The owner's own plan: nothing charged, the session's own cost shown.
      expect(state.pricing).toEqual({ markup: 1, owner: true, credits: false });
      expect(proposal.planCost).toEqual({ aiUsd: 0.0123, chargedUsd: 0, owner: true });
      expect(v2.cost).toEqual({ aiUsd: 0.0123, chargedUsd: 0, owner: true });

      // The permission lists Claude Code got: the plan may not write; the apply writes the planned file only.
      const runs = (await readFile(log, 'utf8')).split('\n').filter(Boolean).map((line) => JSON.parse(line) as { argv: string[]; plan: boolean });
      const settings = (run: { argv: string[] }) => JSON.parse(run.argv[run.argv.indexOf('--settings') + 1]).permissions as { allow: string[]; deny: string[] };
      const plan = settings(runs.find((run) => run.plan)!);
      const apply = settings(runs.find((run) => !run.plan)!);
      expect(plan.deny).toEqual(expect.arrayContaining(['Edit', 'Write', 'Bash', 'WebFetch']));
      expect(plan.allow).toEqual(['Read', 'Glob', 'Grep']);
      expect(apply.allow).toEqual(['Read', 'Glob', 'Grep', 'Edit(./sections/hero.liquid)', 'Write(./sections/hero.liquid)']);
      expect(apply.deny).toEqual(expect.arrayContaining(['Bash', 'Agent', 'WebFetch', 'Edit(./.claude/**)', 'Edit(./qa/**)', 'Edit(./chat-input/**)', 'Write(./chat-input/**)']));
      for (const run of runs) {
        expect(run.argv).toEqual(expect.arrayContaining(['--strict-mcp-config', '--model', 'sonnet']));
        expect(run.argv).not.toContain('--dangerously-skip-permissions');
        // v2: the run has only its own tools at all (`--tools`), on top of the permission list.
        expect(run.argv[run.argv.indexOf('--tools') + 1]).toBe(run.plan ? 'Read,Glob,Grep' : 'Read,Glob,Grep,Edit,Write');
      }

      // Every AI call is in the desktop's usage log.
      const usage = await readFile(path.join(tmp, 'root', '.factory', 'usage.jsonl'), 'utf8');
      expect(usage).toContain('"kind":"chat:plan"');
      expect(usage).toContain('"kind":"chat:apply"');

      // Undo and rollback work the same on the desktop.
      const v3 = await applyOne(job, ASK_FOOTER);
      await chat.undoChange((await dbm.db.getFactoryJob(job.id))!, v3.id);
      await until(() => view(job), (value) => !value.running);
      await chat.rollbackTo((await dbm.db.getFactoryJob(job.id))!, 'base');
      const base = await until(() => view(job), (value) => !value.running);
      expect(await files(job)).toEqual({ hero: HERO, footer: FOOTER });
      expect(base.changes[v2.id].status).toBe('reverted');
      expect(calls.billing).toEqual([]);
    } finally {
      process.env.MANASITES_CHAT_FAKE_AI = '1';
      delete process.env.CLAUDE_FAKE_LOG;
    }
  }, 180_000);
});
