// Build chat (server/factory/chat.ts, 2026-12-07): plan → apply → undo on a real workspace, with the
// fake AI engine (MANASITES_CHAT_FAKE_AI=1: Manasites Engine plays a scripted model, no AI call). The
// draft-theme upload is replaced by a recorder, so no store is contacted.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ uploads: [] as string[][], deletes: [] as string[][] }));
vi.mock('../server/factory/theme-sync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../server/factory/theme-sync')>();
  return {
    ...actual,
    uploadToDraft: vi.fn(async (_job: unknown, options?: { only?: string[] }) => { calls.uploads.push(options?.only ?? ['(everything)']); return { uploaded: options?.only ?? [], failed: [] }; }),
    deleteFromDraft: vi.fn(async (_job: unknown, keys: string[]) => { calls.deletes.push(keys); return { uploaded: keys, failed: [] }; }),
  };
});

type Chat = typeof import('../server/factory/chat');
type Db = typeof import('../server/db');
let chat: Chat; let dbm: Db; let tmp: string;
const ENV = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_CHAT_FAKE_AI', 'MANASITES_HOSTED', 'MANASITES_CLOUD_URL', 'MANASITES_BUILD_ENGINE', 'MANASITES_ENGINE_FAKE_SCRIPT', 'MANASITES_ENGINE_API_KEY', 'DATABASE_URL'];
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
