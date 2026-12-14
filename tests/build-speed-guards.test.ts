// Build speed guards G4–G7 (2026-12-15, owner: "all accepted go all"): limits for the whole computer,
// a memory guard, uploads that take turns per store, and no two steps on the same theme files.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MIN_FREE_BYTES, PC_MAX_SESSIONS, START_GAP_MS, holdPcSlot, pcGate, pcLimitsForTest, pcSessions, pcWake, releasePcSlot, resetPcSlots } from '../server/factory/pc-slots';
import { decideNext, planSteps, sideBySide, slugForRoute, type BuildPage, type StepRecord } from '../cloud/src/steps/plan';

const GB = 1024 ** 3;
// The real limits (tests elsewhere run with the gap and the memory guard off).
beforeEach(() => pcLimitsForTest());
afterEach(() => resetPcSlots());

describe('G4 + G5: limits for the whole computer', () => {
  it('the first session always starts, even with little memory', () => {
    expect(pcGate(Date.now(), 0.1 * GB)).toBeNull();
  });

  it('never more than 4 sessions at once over all builds, and says so', () => {
    const now = 1_000_000;
    holdPcSlot('a', 'page:1', now); holdPcSlot('a', 'page:2', now); holdPcSlot('b', 'page:1', now); holdPcSlot('b', 'page:2', now);
    expect(pcSessions()).toBe(PC_MAX_SESSIONS);
    const gate = pcGate(now + START_GAP_MS + 1, 8 * GB);
    expect(gate?.reason).toBe('pc-full');
    expect(gate?.text).toMatch(/^Waiting: 4 pages are being built on this computer/);
    releasePcSlot('b', 'page:2');
    expect(pcGate(now + START_GAP_MS + 1, 8 * GB)).toBeNull();
    releasePcSlot('a');
    expect(pcSessions()).toBe(1);
  });

  it('waits for 0.6 GB of free memory before a second session', () => {
    holdPcSlot('a', 'page:1', 0);
    const gate = pcGate(START_GAP_MS + 1, MIN_FREE_BYTES - 1);
    expect(gate?.reason).toBe('memory');
    expect(gate?.text).toBe('Waiting for memory: this computer has 0.5 GB free. The next page starts when 0.6 GB are free.');
    expect(pcGate(START_GAP_MS + 1, MIN_FREE_BYTES)).toBeNull();
  });

  it('starts sessions at least 20 s apart', () => {
    holdPcSlot('a', 'page:1', 50_000);
    const gate = pcGate(55_000, 8 * GB);
    expect(gate).toMatchObject({ reason: 'gap', waitMs: 15_000, text: '' });
    expect(pcGate(70_001, 8 * GB)).toBeNull();
  });

  it('a session that ends wakes the builds that wait', async () => {
    holdPcSlot('a', 'page:1');
    const wake = pcWake(60_000);
    let woke = false;
    void wake.promise.then(() => { woke = true; });
    releasePcSlot('a', 'page:1');
    await wake.promise;
    expect(woke).toBe(true);
  });

  it('the step loop and the fix rounds use the limits (desktop only), and always give the places back', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'factory', 'convergence.ts'), 'utf8');
    expect(source).toMatch(/pcWait = config\.hosted \? null : pcGate\(\);/);
    expect(source).toMatch(/if \(!config\.hosted\) holdPcSlot\(job\.id, step\.id\);[\s\S]*if \(!config\.hosted\) holdPcSlot\(job\.id, step\.id\);/);
    expect(source).toMatch(/running\.delete\(ended\.id\);\r?\n\s*releasePcSlot\(job\.id, ended\.id\);/);
    expect(source).toMatch(/running\.delete\(id\);\r?\n\s*releasePcSlot\(job\.id, id\);/);
    expect(source.match(/releasePcSlot\(job\.id\);/g)?.length).toBe(2);
  });
});

const page = (route: string, extra: Partial<BuildPage> = {}): BuildPage => ({ route, slug: slugForRoute(route), name: route, handle: null, template: null, file: null, bands: 3, model: 'sonnet', type: null, ...extra });
const done = (): StepRecord => ({ done: true, failuresThisSession: 0, attempts: 1, lastStatus: 'done', lastDetail: null });
const failedTwice = (): StepRecord => ({ done: false, failuresThisSession: 2, attempts: 2, lastStatus: 'failed', lastDetail: 'x' });
const coreDone = () => new Map<string, StepRecord>(['preflight', 'inventory', 'bootstrap', 'store-setup'].map((id) => [id, done()]));

describe('G7: never two steps on the same theme files', () => {
  const pages = [
    page('/', { template: 'index.json', file: 'src/pages/Home.tsx' }),
    page('/products/a', { template: 'product.json', file: 'src/pages/Product.tsx' }),
    page('/products/b', { template: 'product.json', file: 'src/pages/Product.tsx' }),
    page('/services/x', { template: 'page.x.json', file: 'src/pages/Services.tsx' }),
    page('/services/y', { template: 'page.y.json', file: 'src/pages/Services.tsx' }),
    page('/about', { template: 'page.about.json', file: 'src/pages/About.tsx' }),
  ];
  const plan = planSteps(pages);
  const titles = () => 'step';
  const records = () => {
    const map = coreDone();
    // The plan's core steps: whatever planSteps put before the pages.
    for (const step of plan) if (step.kind !== 'page' && step.kind !== 'verify' && step.id !== 'final') map.set(step.id, done());
    return map;
  };
  const next = (map: Map<string, StepRecord>, running: string[]) => decideNext(plan, map, new Set(running), titles).decision;

  it('pages on one template run one at a time (their checks too)', () => {
    const map = records();
    map.set('page:home', done()); map.set('verify:home', done());
    map.set('page:products-a', done());
    // The check of product A changes product.json: product B waits, the service page goes.
    expect(next(map, ['verify:products-a'])).toMatchObject({ kind: 'issue', step: { id: 'page:services-x' } });
    const free = sideBySide(plan, map, new Set(['verify:products-a']));
    expect(free(plan.find((step) => step.id === 'page:products-b')!)).toBe(false);
  });

  it('the first page of a React file is built alone; the others start once it is built', () => {
    const map = records();
    map.set('page:home', done()); map.set('verify:home', done());
    map.set('page:products-a', done()); map.set('verify:products-a', done());
    map.set('page:products-b', done()); map.set('verify:products-b', done());
    // services-x builds: services-y waits, about goes instead.
    expect(next(map, ['page:services-x'])).toMatchObject({ kind: 'issue', step: { id: 'page:about' } });
    // About runs too: nothing else may start beside them.
    expect(next(map, ['page:services-x', 'page:about'])).toEqual({ kind: 'wait' });
    // services-x is built: services-y may run beside its check.
    map.set('page:services-x', done());
    expect(next(map, ['verify:services-x', 'page:about'])).toMatchObject({ kind: 'issue', step: { id: 'page:services-y' } });
  });

  it('if the first page of a React file fails all its tries, the others may go', () => {
    const map = records();
    for (const id of ['page:home', 'verify:home', 'page:products-a', 'verify:products-a', 'page:products-b', 'verify:products-b', 'page:about', 'verify:about']) map.set(id, done());
    map.set('page:services-x', failedTwice());
    expect(next(map, [])).toMatchObject({ kind: 'issue', step: { id: 'page:services-y' } });
  });

  it('with nothing running, the first step always goes (never stuck)', () => {
    const map = records();
    expect(next(map, [])).toMatchObject({ kind: 'issue', step: { id: 'page:home' } });
  });
});

describe('G6: uploads to one store take turns', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'store-lock-'));
  afterEach(() => fs.rmSync(path.join(temp, 'qa'), { recursive: true, force: true }));
  const lib = () => import(pathToFileURL(path.join(__dirname, '..', 'templates', 'factory', 'workspace', 'qa', 'lib.mjs')).href) as Promise<{ takeStoreLock: (root: string, options?: Record<string, unknown>) => Promise<(() => void) | null> }>;

  it('a second push waits until the first is done', async () => {
    const { takeStoreLock } = await lib();
    const lines: string[] = [];
    const first = await takeStoreLock(temp, { log: (line: string) => lines.push(line) });
    expect(first).toBeTypeOf('function');
    expect(fs.existsSync(path.join(temp, 'qa', 'state', 'push.lock'))).toBe(true);
    let secondHas = false;
    const second = takeStoreLock(temp, { log: (line: string) => lines.push(line) }).then((release) => { secondHas = true; return release; });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(secondHas).toBe(false);
    expect(lines).toEqual(['waiting: another page is uploading to this store (uploads take turns)…']);
    first!();
    const release = await second;
    expect(secondHas).toBe(true);
    release!();
    expect(fs.existsSync(path.join(temp, 'qa', 'state', 'push.lock'))).toBe(false);
  });

  it('takes over a lock that a crashed push left behind, and gives up after the wait', async () => {
    const { takeStoreLock } = await lib();
    const lock = path.join(temp, 'qa', 'state', 'push.lock');
    fs.mkdirSync(lock, { recursive: true });
    const old = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(lock, old, old);
    const release = await takeStoreLock(temp, { log: () => {} });
    expect(release).toBeTypeOf('function');
    // Held and fresh: a short wait ends with null (push.mjs then refuses and pushes nothing).
    expect(await takeStoreLock(temp, { waitMs: 300, staleMs: 60_000, log: () => {} })).toBeNull();
    release!();
  });

  it('push.mjs takes the lock after the live-theme check and before the first upload, and gives it back', () => {
    const push = fs.readFileSync(path.join(__dirname, '..', 'templates', 'factory', 'workspace', 'push.mjs'), 'utf8');
    const guard = push.indexOf("theme?.role === 'main'");
    const lock = push.indexOf('await takeStoreLock(ROOT)');
    const upload = push.indexOf('await Promise.all(batch.map(putAsset))');
    expect(guard).toBeGreaterThan(0);
    expect(lock).toBeGreaterThan(guard);
    expect(upload).toBeGreaterThan(lock);
    expect(push.indexOf('releaseLock();', upload)).toBeGreaterThan(upload);
  });
});
