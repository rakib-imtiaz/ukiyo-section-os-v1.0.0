// The cost estimate (2026-12-11, _deliverables/2026-12-11_cost-estimate-plan/PLAN.md): the zip scan,
// the estimate at upload / after planning / while the pages build, the two owner switches (both off by
// default), the "bigger than we counted" question, the page-step cap, the engine cap of the promise,
// the refusal when credits are below "at most", the run-end alerts and the calibration. Local only:
// memory database, temp folders, spies in place of the Cloud. No AI call.
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await mkdtemp(path.join(os.tmpdir(), 'cost-estimate-'));
const ENV_KEYS = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_ENGINE_USAGE_LOG', 'MANASITES_ADMIN_EMAILS', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD', 'MANASITES_AI_ACCOUNT_DAILY_CAP_USD'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
for (const key of ENV_KEYS) delete process.env[key];
process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'builds');
process.env.MANASITES_ENGINE_USAGE_LOG = path.join(tmp, 'ai-usage.jsonl');
process.env.MANASITES_ADMIN_EMAILS = 'owner@estimate-test.example';

const { scanSite } = await import('../server/factory/site-features');
const est = await import('../server/hosted/estimate');
const flow = await import('../server/hosted/estimate-flow');
const { calibrate, calibration, conformalFactor } = await import('../server/hosted/calibration');
const { db } = await import('../server/db');
const { encrypt } = await import('../server/security');
const holds = await import('../server/hosted/holds');
const billing = await import('../server/hosted/billing');
const { hostedCloud } = await import('../server/hosted/cloud');

afterEach(async () => { vi.restoreAllMocks(); await flow.saveEstimateSettings({ autoBudget: false, promise: false }); });
afterAll(async () => {
  for (const key of ENV_KEYS) { if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key]; }
  await rm(tmp, { recursive: true, force: true });
});

async function put(root: string, files: Record<string, string>) {
  for (const [rel, text] of Object.entries(files)) { await mkdir(path.dirname(path.join(root, rel)), { recursive: true }); await writeFile(path.join(root, rel), text); }
}
const page = (name: string, sections: number) => `export default function ${name}() { return <main>${'<section>x</section>'.repeat(sections)}</main>; }\n`;
let jobs = 0;
async function newJob(accountId: string | null = 'acc-estimate') {
  jobs += 1;
  const workspace = path.join(tmp, 'ws', `job-${jobs}`);
  await mkdir(workspace, { recursive: true });
  const job = await db.createFactoryJob({ name: `Estimate ${jobs}`, slug: `estimate-${jobs}-${Math.random().toString(36).slice(2, 6)}`, workspace_path: workspace, react_url: 'https://example.com', store_url: 'https://estimate.myshopify.com', client_id_cipher: encrypt('c'), client_secret_cipher: encrypt('s'), storefront_password_cipher: null, prefix: 'es', dev_theme_name: 'Estimate (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, account_id: accountId });
  return job;
}
async function writePlan(workspace: string, pages: Array<{ handle: string; bands: number; model?: string }>) {
  await put(workspace, { 'qa/state/inventory.json': JSON.stringify({ pages: pages.map((entry) => ({ route: `/${entry.handle}`, shopify_handle: entry.handle, band_count: entry.bands, model: entry.model ?? 'claude-sonnet' })) }) });
}

describe('the zip scan (site-features.ts)', () => {
  it('reads the router, follows lazy imports, adds pages from data and sees 3D', async () => {
    const root = path.join(tmp, 'site-router');
    await put(root, {
      'package.json': JSON.stringify({ dependencies: { react: '18', 'react-router-dom': '6', three: '0.160', vite: '5' } }),
      'src/App.tsx': [
        "import { lazy } from 'react';",
        "import { Routes, Route } from 'react-router-dom';",
        "import Home from './pages/Home';",
        "import About from './pages/About';",
        "const Post = lazy(() => import('./pages/Post'));",
        'export default function App() { return <Routes>',
        '  <Route path="/" element={<Home />} />',
        '  <Route path="/about" element={<About />} />',
        '  <Route path="/:slug" element={<Post />} />',
        '  <Route path="*" element={<Home />} />',
        '</Routes>; }',
      ].join('\n'),
      'src/pages/Home.tsx': page('Home', 4),
      'src/pages/About.tsx': page('About', 2),
      'src/pages/Post.tsx': page('Post', 1),
      'src/data/posts.ts': 'export const posts = [{ path: "/first-post" }, { path: "/second-post" }];\n',
    });
    const features = await scanSite(root);
    expect(features.routeSource).toBe('router');
    expect(features.sure).toBe(true);
    expect(features.three).toBe(true);
    expect(features.framework).toBe('vite');
    const routes = features.perPage.map((entry) => entry.route);
    expect(routes).toEqual(expect.arrayContaining(['/', '/about', '/first-post', '/second-post']));
    expect(routes).not.toContain('*'); // the 404 page is not a page of the site
    expect(features.perPage.find((entry) => entry.route === '/')?.sections).toBe(4);
    expect(features.pages).toBe(features.perPage.length);
  });

  it('uses page folders only when there is no router, and never throws on an empty folder', async () => {
    const root = path.join(tmp, 'site-folders');
    await put(root, {
      'package.json': JSON.stringify({ dependencies: { next: '14', react: '18' } }),
      'app/page.tsx': page('Home', 3),
      'app/about/page.tsx': page('About', 2),
      'app/shop/page.tsx': page('Shop', 2),
      'app/components/Nav.tsx': 'export const Nav = () => <nav />;\n',
    });
    const features = await scanSite(root);
    expect(features.routeSource).toBe('folders');
    expect(features.framework).toBe('next');
    expect(features.pages).toBe(3);
    const empty = await scanSite(path.join(tmp, 'no-such-folder'));
    expect(empty.sure).toBe(false);
    expect(empty.pages).toBe(0);
  });
});

describe('the estimate (estimate.ts)', () => {
  it('rounds credits to half dollars under $5 and whole dollars above', () => {
    for (const value of [0.3, 1.26, 3.2, 4.9]) expect(Number.isInteger(est.roundCredits(value) * 2)).toBe(true);
    for (const value of [5.4, 12.3, 99.9]) expect(Number.isInteger(est.roundCredits(value))).toBe(true);
  });

  it('gives "about" and "at most" from a page count (the old quote, same numbers)', () => {
    const estimate = est.pagesEstimate(7, 2);
    expect(estimate).toMatchObject({ stage: 'upload', pages: 7, sure: true, aboutUsd: 7, atMostUsd: 11 });
    const shown = est.publicEstimate(estimate)!;
    expect(shown).not.toHaveProperty('ai');
    expect(shown).not.toHaveProperty('markup');
  });

  it('falls back to a typical site when nothing was counted', () => {
    const estimate = est.uploadEstimate(null, 2);
    expect(estimate.stage).toBe('typical');
    expect(estimate.sure).toBe(false);
    expect(estimate.atMostUsd).toBeGreaterThan(estimate.aboutUsd);
  });

  it('after planning: more bands cost more, Haiku pages less, and "at most" is above "about"', () => {
    const small = est.planEstimate([{ bands: 4, model: 'claude-sonnet' }, { bands: 4, model: 'claude-sonnet' }], 2);
    const big = est.planEstimate(Array.from({ length: 12 }, () => ({ bands: 10, model: 'claude-sonnet' })), 2);
    const cheap = est.planEstimate(Array.from({ length: 12 }, () => ({ bands: 10, model: 'claude-haiku' })), 2);
    expect(big.aboutUsd).toBeGreaterThan(small.aboutUsd);
    expect(cheap.aboutUsd).toBeLessThan(big.aboutUsd);
    for (const estimate of [small, big, cheap]) expect(estimate.atMostUsd).toBeGreaterThanOrEqual(estimate.aboutUsd * 1.15 - 1);
    expect(big.stage).toBe('plan');
  });

  it('calibration factors move "about" and "at most" of a scanned upload', async () => {
    const features = await scanSite(path.join(tmp, 'site-router'));
    const plain = est.uploadEstimate(features, 2);
    const corrected = est.uploadEstimate(features, 2, { about: 1.5, atMost: 2.2 });
    expect(corrected.aboutUsd).toBeGreaterThan(plain.aboutUsd);
    expect(corrected.atMostUsd).toBeGreaterThan(corrected.aboutUsd);
  });

  it('the live line: pages that cost more than planned raise "to go", within 0.5× to 2.5×', () => {
    const plan = Array.from({ length: 6 }, (_, index) => ({ handle: `p${index}`, bands: 8, model: 'claude-sonnet' }));
    const estimate = est.planEstimate(plan, 2);
    const predicted = est.pageAiAtPlan(plan[0]);
    const onPlan = est.liveForecast({ estimate, usedUsd: 3, done: plan.slice(0, 3).map((entry) => ({ ...entry, ai: predicted })), left: plan.slice(3) });
    const dear = est.liveForecast({ estimate, usedUsd: 6, done: plan.slice(0, 3).map((entry) => ({ ...entry, ai: predicted * 3 })), left: plan.slice(3) });
    const wild = est.liveForecast({ estimate, usedUsd: 9, done: plan.slice(0, 3).map((entry) => ({ ...entry, ai: predicted * 100 })), left: plan.slice(3) });
    expect(onPlan).toMatchObject({ pagesDone: 3, pagesTotal: 6 });
    expect(onPlan.toGoUsd).toBe(est.roundCredits((3 * predicted + 0.05) * 2));
    expect(dear.toGoUsd!).toBeGreaterThan(onPlan.toGoUsd!);
    expect(wild.toGoUsd!).toBeLessThanOrEqual(est.roundCredits((3 * predicted * 2.5 + 0.05) * 2));
  });
});

describe('the owner switches (estimate-flow.ts): both off by default', () => {
  it('"at most is a promise" needs "budget from the estimate"', async () => {
    expect(await flow.estimateSettings()).toEqual({ autoBudget: false, promise: false });
    expect(await flow.saveEstimateSettings({ promise: true })).toEqual({ autoBudget: false, promise: false });
    expect(await flow.saveEstimateSettings({ autoBudget: true, promise: true })).toEqual({ autoBudget: true, promise: true });
    expect(await flow.saveEstimateSettings({ autoBudget: false })).toEqual({ autoBudget: false, promise: false });
  });
});

describe('"Your website is bigger than we counted"', () => {
  it('asks only with the budget from the estimate on, once, and Continue raises the budget', async () => {
    const job = await newJob();
    await est.writeBuildEstimate(job.workspace_path, { upload: est.pagesEstimate(2, 2) });
    await writePlan(job.workspace_path, Array.from({ length: 12 }, (_, index) => ({ handle: `page-${index}`, bands: 9 })));

    expect(await flow.afterPlanning(job, 2)).toBeNull(); // switch off: the plan estimate is only recorded
    expect((await est.readBuildEstimate(job.workspace_path)).plan?.pages).toBe(12);

    await flow.saveEstimateSettings({ autoBudget: true });
    const question = await flow.afterPlanning(job, 2);
    expect(question).toMatch(new RegExp(`^${flow.BIGGER_THAN_COUNTED}`));
    expect(flow.waitsForAnswer({ status: 'blocked', status_detail: question })).toBe(true);
    expect(flow.waitsForAnswer({ status: 'blocked', status_detail: 'Something else' })).toBe(false);

    const record = await est.readBuildEstimate(job.workspace_path);
    expect(await flow.answerBigger(job)).toBe(record.plan!.atMostUsd);
    expect(await flow.afterPlanning(job, 2)).toBeNull(); // answered: never asked twice
  });

  it('does not ask when the plan is not bigger than the upload', async () => {
    const job = await newJob();
    await est.writeBuildEstimate(job.workspace_path, { upload: est.pagesEstimate(20, 2) });
    await writePlan(job.workspace_path, [{ handle: 'home', bands: 5 }, { handle: 'about', bands: 3 }]);
    await flow.saveEstimateSettings({ autoBudget: true });
    expect(await flow.afterPlanning(job, 2)).toBeNull();
  });
});

describe('caps', () => {
  it('a page step gets a cap of 3× its estimate (at least $1) only with the switch on', async () => {
    const job = await newJob();
    await writePlan(job.workspace_path, [{ handle: 'home', bands: 10 }]);
    expect(await flow.pageStepCap(job, { id: 'page:home', kind: 'page' })).toBeNull();
    await flow.saveEstimateSettings({ autoBudget: true });
    expect(await flow.pageStepCap(job, { id: 'page:home', kind: 'page' })).toBe(1.26); // 10 bands × $0.042 × 3
    expect(await flow.pageStepCap(job, { id: 'page:unknown', kind: 'page' })).toBe(1.2);
    expect(await flow.pageStepCap(job, { id: 'final', kind: 'final' })).toBeNull();
  });

  it('the promise lets the engine use up to 90% of a customer hold; owner holds stay at ÷ markup', async () => {
    const customer = await newJob('acc-promise');
    const owner = await newJob('acc-owner');
    const sample = (ref: string, isOwner: boolean) => ({ ref, accountId: isOwner ? 'acc-owner' : 'acc-promise', jobName: 'Held', budgetUsd: 10, markup: 2, amountUsd: 10, ledgerBefore: 1, at: new Date().toISOString(), ...(isOwner ? { owner: true } : {}) });
    await holds.writeHold(customer.id, sample('c-1', false));
    await holds.writeHold(owner.id, sample('o-1', true));
    expect(await holds.hostedEngineCap(customer.id)).toBe(6); // 1 + 10 ÷ 2
    await flow.saveEstimateSettings({ autoBudget: true, promise: true });
    expect(await holds.hostedEngineCap(customer.id)).toBe(10); // 1 + 0.9 × 10
    expect(await holds.hostedEngineCap(owner.id)).toBe(6);
    await holds.writeHold(customer.id, null);
    await holds.writeHold(owner.id, null);
  });

  it('with the budget from the estimate, a build with less free credit than "at most" does not start', async () => {
    const job = await newJob('acc-short');
    await holds.writeBudget(job.id, 14);
    const credits = { balanceUsd: 5, heldUsd: 0, availableUsd: 5, markup: 2 };
    vi.spyOn(hostedCloud, 'credits').mockResolvedValue({ credits } as Awaited<ReturnType<typeof hostedCloud.credits>>);
    const hold = vi.spyOn(hostedCloud, 'hold').mockResolvedValue({ hold: { ref: 'x', amountUsd: 5, status: 'open', chargedUsd: null, createdAt: null, settledAt: null }, credits });
    await flow.saveEstimateSettings({ autoBudget: true });
    await expect(billing.placeRunHold(job)).rejects.toMatchObject({ status: 402, code: 'INSUFFICIENT_CREDITS', message: expect.stringMatching(/up to \$14\.00 of credits\. You have \$5\.00 free/) });
    expect(hold).not.toHaveBeenCalled();
    // Switch off: the run holds what is free, as before.
    await flow.saveEstimateSettings({ autoBudget: false });
    expect((await billing.placeRunHold(job)).amountUsd).toBeCloseTo(5, 1); // what is free (less a cent of margin)
    await holds.writeHold(job.id, null);
  });
});

describe('run-end log, alerts and calibration (calibration.ts)', () => {
  it('logs the start and the run end, alerts once per kind, and the admin table shows the build', async () => {
    const job = await newJob('acc-alerts');
    const features = await scanSite(path.join(tmp, 'site-router'));
    await put(job.workspace_path, {});
    const intake = path.join(tmp, 'intake', 'react_files');
    await mkdir(intake, { recursive: true });
    await writeFile(path.join(tmp, 'intake', 'intake.json'), JSON.stringify({ features }));
    const start = await flow.recordStartEstimate(job, { accountId: 'acc-alerts', markup: 2, reactFilesPath: intake });
    expect(start.budgetUsd).toBeNull(); // switch off: the customer's own budget stays
    const atMost = start.estimate.atMostUsd;
    await flow.noteRunEnd(job.id, { aiTotal: atMost, chargedUsd: atMost * 2, totalChargedUsd: atMost * 2, atLimit: true });
    await flow.noteRunEnd(job.id, { aiTotal: atMost, chargedUsd: atMost * 2, totalChargedUsd: atMost * 2, atLimit: true });
    const lines = (await readFile(est.estimateLogPath(), 'utf8')).trim().split('\n').map((line) => JSON.parse(line) as { kind: string; job?: string; alert?: string });
    const mine = lines.filter((line) => line.job === job.id);
    expect(mine.filter((line) => line.kind === 'start')).toHaveLength(1);
    expect(mine.filter((line) => line.kind === 'run-end')).toHaveLength(2);
    expect(mine.filter((line) => line.kind === 'alert').map((line) => line.alert).sort()).toEqual(['above-at-most', 'at-limit']);
    const view = await calibration();
    expect(view.rows.find((row) => row.job === job.id)).toMatchObject({ above: true, atLimit: true, realUsd: atMost * 2 });
  });

  it('conformal "at most": the ceil((n + 1) × 0.9)-th smallest ratio, none below 9 sites', () => {
    expect(conformalFactor([1, 2, 3, 4, 5, 6, 7, 8])).toBeNull();
    expect(conformalFactor([9, 1, 2, 3, 4, 5, 6, 7, 8])).toBe(9);
    expect(conformalFactor(Array.from({ length: 19 }, (_, index) => index + 1))).toBe(18);
  });

  it('one site counts once; factors from 5 sites; a drift alarm when recent builds move away', () => {
    const lines: Array<Record<string, unknown>> = [];
    const add = (job: string, site: string, ratio: number, day: number) => {
      const at = new Date(Date.UTC(2026, 11, day)).toISOString();
      lines.push({ kind: 'start', at, job, site, estimate: { aboutUsd: 10, atMostUsd: 16, markup: 2, ai: { build: 5 } } });
      lines.push({ kind: 'run-end', at, job, status: 'converged', aiTotal: (10 * ratio) / 2 });
    };
    // Site "a" built 3 times: it must not outvote the others.
    add('a1', 'a', 2, 1); add('a2', 'a', 2, 2); add('a3', 'a', 2, 3);
    for (const [index, ratio] of [0.9, 1, 1, 1.1].entries()) add(`s${index}`, `site-${index}`, ratio, 4 + index);
    const few = calibrate(lines);
    expect(few.sites).toBe(5);
    expect(few.builds).toBe(7);
    expect(few.middleRatio).toBe(1);
    expect(few.factors?.about).toBe(1);
    expect(few.aboveShare).toBeCloseTo(3 / 7, 3); // the three builds of site "a" cost $20, above $16

    const drifted = calibrate([...lines, ...Array.from({ length: 10 }, (_, index) => index).flatMap((index) => {
      const at = new Date(Date.UTC(2026, 11, 20 + index)).toISOString();
      return [{ kind: 'start', at, job: `d${index}`, site: `drift-${index}`, estimate: { aboutUsd: 10, atMostUsd: 16, markup: 2, ai: { build: 5 } } }, { kind: 'run-end', at, job: `d${index}`, status: 'converged', aiTotal: 7.5 }];
    })]);
    expect(drifted.drift).toEqual({ middleRatio: 1.5, builds: 10 });
    expect(few.drift).toBeNull();
    expect(calibrate([]).factors).toBeNull();
  });
});
