// The build panel's rules (src/factory/panelModel.ts, differences.ts) and the server side they read
// (server/factory/progress.ts page counters, accepted-issues.ts): counters that move on every kind of
// build, a time left that only counts down, the check's stage line, the match meter, the cost meter,
// tabs that show only with content, plain words for raw errors and for each difference.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chatReady, checkStageText, costView, estimateLeftMs, friendlyError, isBudgetStop, matchMeter, progressCounts, steadyEta, stopRow, storeWaitLine, visibleTabs, type EtaMemory } from '../src/factory/panelModel';
import { groupDifferences, issueKey, pageLabel, plainIssue } from '../src/factory/differences';
import { plainDetail, stoppedAtStep, type BuildProgress, type Job } from '../src/factory/types';
import { pageProgress } from '../server/factory/progress';
import { aiNow, issueKey as serverIssueKey, modelTier } from '../server/factory/accepted-issues';

const progress = (over: Partial<BuildProgress>): BuildProgress => ({
  step: null, planned: true, pages: [], files: {},
  totals: { pagesPlanned: 0, pagesStarted: 0, pagesDone: 0, sectionsPlanned: 0, sectionsBuilt: 0, changedThisRun: 0 },
  startedAt: 0, elapsedMs: 0, etaMs: null, ...over,
});

describe('progress counters', () => {
  it('never count the page-not-found page ("7/7 pages done" was 6 real pages)', () => {
    const pages = ['Home', 'Shop', 'About', 'FAQ', 'Contact', 'Product'].map((name) => ({ route: `/${name.toLowerCase()}`, name, planned: 1, built: 1, hasTemplate: true }));
    const counts = progressCounts(progress({ pages: [...pages, { route: '*', name: 'Not Found', planned: 1, built: 1, hasTemplate: true }], files: { sections: 12 } }));
    expect(counts.pagesDone).toBe(6);
    expect(counts.pagesTotal).toBe(6);
  });
  it('count the page steps of a step build', () => {
    const steps = [
      { id: 'setup', kind: 'setup', title: 'Setting up', status: 'done' as const },
      { id: 'page:home', kind: 'page', title: 'Building page: Home', status: 'done' as const, page: '/' },
      { id: 'page:about', kind: 'page', title: 'Building page: About', status: 'running' as const, page: '/about' },
      { id: 'page:404', kind: 'page', title: 'Building page: Not Found', status: 'pending' as const, page: '*' },
    ];
    const counts = progressCounts(progress({ planned: false, steps, files: { sections: 3 } }));
    expect([counts.pagesDone, counts.pagesTotal]).toEqual([1, 2]);
  });
  it('still move with no page plan (Eco Eli: 0/– while 6 sections were on disk)', () => {
    const counts = progressCounts(progress({ planned: false, pages: [{ route: '', name: 'Home', planned: 3, built: 2, hasTemplate: true }], files: { sections: 6, templates: 8, snippets: 3 } }));
    expect(counts).toMatchObject({ pagesDone: 1, pagesTotal: null, sectionsBuilt: 6, sectionsTotal: null, files: 17 });
  });
});

describe('time left', () => {
  it('estimates from the pace of pages when the server has no estimate', () => {
    const data = progress({ elapsedMs: 10 * 60_000, pages: [1, 2, 3, 4].map((n) => ({ route: `/${n}`, name: `P${n}`, planned: 1, built: n <= 2 ? 1 : 0, hasTemplate: true })) });
    expect(estimateLeftMs(data)).toBe(10 * 60_000);
  });
  it('only counts down, unless the plan grew', () => {
    let memory: EtaMemory | null = steadyEta(null, 20 * 60_000, 0, 'a');
    memory = steadyEta(memory, 30 * 60_000, 60_000, 'a');   // the pace dipped: no jump up
    expect(memory!.leftMs).toBe(19 * 60_000);
    memory = steadyEta(memory, 5 * 60_000, 120_000, 'a');   // faster: it may drop
    expect(memory!.leftMs).toBe(5 * 60_000);
    memory = steadyEta(memory, 25 * 60_000, 180_000, 'b');  // more pages planned: a reason to go up
    expect(memory!.leftMs).toBe(25 * 60_000);
  });
  it('does not sit at "about 1 min" for ever when work is clearly left', () => {
    let memory: EtaMemory | null = steadyEta(null, 2 * 60_000, 0, 'a');
    memory = steadyEta(memory, 10 * 60_000, 2 * 60_000, 'a');
    expect(memory!.leftMs).toBe(60_000);
    memory = steadyEta(memory, 10 * 60_000, 6 * 60_000, 'a');
    expect(memory!.leftMs).toBe(10 * 60_000);
  });
});

describe('the check, the match meter and the card text', () => {
  it('says the stage and counts while it checks', () => {
    expect(checkStageText({ stage: 'sections', done: 9, total: 16, etaMin: 15 })).toBe('Comparing sections: 9 of 16 pages · about 15 min left');
    expect(checkStageText({ stage: 'clicks', done: 6, total: 16 })).toBe('Testing links and buttons: 6 of 16 pages');
    expect(checkStageText(null)).toBeNull();
  });
  it('hides the meter until there is a score, then labels the goal', () => {
    const job = { last_score: null, score_threshold: 0.92, status: 'cloning' as const, iteration: 0 };
    expect(matchMeter(job)).toBeNull();
    expect(matchMeter({ ...job, status: 'qa_running', iteration: 1, checkProgress: { stage: 'sections', done: 4, total: 16, scoreSoFar: 0.61 } })!.caption).toBe('Round 1: 4 of 16 pages checked, 61% so far · Goal 92%');
    expect(matchMeter({ ...job, status: 'exhausted', iteration: 2, last_score: 0.78 })!.caption).toBe('Goal 92% · after round 2');
  });
  it('card text reads as a sentence ("Iteration 1/5 — running checking comparison" was broken)', () => {
    expect(plainDetail('Iteration 1/5 — running QA comparison')).toBe('Checking round 1 of 5');
    expect(plainDetail('Iteration 2/5 — fixing 78 issue(s)')).toBe('Fixing, round 2 of 5: 78 differences');
    expect(plainDetail('Fix round 1 of 3 — fixing 1 issue(s)')).toBe('Fixing, round 1 of 3: 1 difference');
  });
});

describe('cost meter and budget stop', () => {
  const job = (credits: number, budget: number) => ({ running: true, cost: { creditsUsd: credits, budgetUsd: budget, live: true }, ai: { usd: credits / 2, tier: 'standard' as const, lastAt: Date.now(), capUsd: budget / 2 } });
  it('warns at 80% and forecasts from pages done', () => {
    const view = costView(job(8.2, 10), { pagesDone: 2, pagesTotal: 6 })!;
    expect(view.warn).toBe(true);
    expect(view.forecastUsd).toBe(24.6);
    expect(view.model).toBe('standard model');
    expect(view.ai).toEqual({ usd: 4.1, capUsd: 5 });
    expect(costView(job(2, 10), null)!.warn).toBe(false);
  });
  it('spots a build the budget stopped', () => {
    expect(isBudgetStop({ status: 'blocked', status_detail: 'This build stopped at its budget: what is left is not enough for its next step.' })).toBe(true);
    expect(isBudgetStop({ status: 'canceled', status_detail: 'Anything already built on the draft theme is kept.' })).toBe(false);
  });
});

describe('tabs and errors', () => {
  it('show only tabs with something in them', () => {
    expect(visibleTabs({ status: 'cloning', lastScore: null, reports: [], developer: false })).toEqual(['timeline', 'code']);
    expect(visibleTabs({ status: 'qa_running', lastScore: null, reports: [], developer: false })).toEqual(['timeline', 'compare', 'code']);
    expect(visibleTabs({ status: 'exhausted', lastScore: 0.7, reports: ['factory/sections-1.json'], developer: false })).toEqual(['timeline', 'compare', 'issues', 'code']);
    // The build chat has no tab of its own (2026-12-16): it lives in Live code, on the web and the desktop.
    expect(visibleTabs({ status: 'exhausted', lastScore: 0.7, reports: ['factory/sections-1.json'], developer: false })).not.toContain('chat');
    expect(chatReady({ lastScore: 0.7, reports: ['factory/sections-1.json'], running: false })).toBe(true);
    expect(chatReady({ lastScore: null, reports: ['factory/sections-1.json'], running: false })).toBe(true);
    expect(chatReady({ lastScore: 0.7, reports: [], running: true })).toBe(false);
    expect(chatReady({ lastScore: null, reports: [], running: false })).toBe(false);
  });
  it('turn raw server errors into plain words', () => {
    expect(friendlyError("ENOENT: no such file or directory, open '/var/lib/vibeport-app/builds/x/factory/export/theme.zip'")).toBe('The theme zip is made when the build finishes.');
    expect(friendlyError('Could not read /var/lib/vibeport-app/builds/a/b.json')).toBe('Could not read a build file');
    expect(friendlyError('Press Resume.')).toBe('Press Resume.');
  });
});

describe('What\'s still different', () => {
  const issues = [
    { id: 's1-23', kind: 'text_drift', page: '/product/amber-hour', title: '"You may also like" text drifts from React (42% match)' },
    { id: 's1-3', kind: 'missing_section', page: '/about', title: 'Missing section: "A camping stove, a borrowed pot and a lot of cedar." (band 1 of 3)' },
    { id: 's1-4', kind: 'extra_section', page: '/about', title: 'Extra Shopify section not in React: "Light something slow."' },
    { id: 'i1-1', kind: 'missing_interaction', page: '/', title: 'Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)' },
  ];
  it('says each one in plain words', () => {
    expect(plainIssue(issues[1])).toBe('A section is missing: “A camping stove, a borrowed pot and a lot of cedar.”.');
    expect(plainIssue(issues[0])).toBe('The words in “You may also like” don’t match yet (42% the same).');
    expect(plainIssue(issues[3])).toBe('A link or button is missing: “Bestseller Cedar & Smoke Candles From $24”.');
    expect(pageLabel('/product/amber-hour')).toBe('Product: amber hour');
  });
  it('groups by page, biggest first, and keeps accepted ones apart', () => {
    const accepted = new Set([issueKey(issues[0])]);
    const groups = groupDifferences(issues, accepted);
    expect(groups.map((group) => [group.label, group.open.length, group.accepted.length])).toEqual([['About', 2, 0], ['Home', 1, 0], ['Product: amber hour', 0, 1]]);
    expect(groups[0].open[0].kind).toBe('missing_section');
  });
  it('keeps the same key from round to round, the same on both sides', () => {
    const next = { ...issues[0], id: 's2-7', title: '"You may also like" text drifts from React (55% match)' };
    expect(issueKey(next)).toBe(issueKey(issues[0]));
    for (const issue of issues) expect(serverIssueKey(issue)).toBe(issueKey(issue));
  });
});

describe('server: page counters and AI spend', () => {
  let tmp = '';
  beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'tb-panel-')); });
  afterAll(async () => { if (tmp) await rm(tmp, { recursive: true, force: true }); });

  it('finds templates the plan does not name, counts pages the build marked built, skips the 404 page', async () => {
    const ws = path.join(tmp, 'a');
    await mkdir(path.join(ws, 'qa', 'state'), { recursive: true });
    await mkdir(path.join(ws, 'templates'), { recursive: true });
    await mkdir(path.join(ws, 'sections'), { recursive: true });
    await writeFile(path.join(ws, 'qa', 'state', 'inventory.json'), JSON.stringify({ pages: [
      { route: '/', react_file: 'src/pages/Home.tsx' },
      { route: '/about', react_file: 'src/pages/About.tsx' },
      { route: '/faq', react_file: 'src/pages/FAQ.tsx' },
      { route: '*', react_file: 'src/pages/NotFound.tsx', template: '404.json' },
    ] }));
    await writeFile(path.join(ws, 'qa', 'state', 'handles.json'), JSON.stringify({ '/': '/', '/about': '/pages/about', '/faq': '/pages/faq' }));
    await writeFile(path.join(ws, 'qa', 'state', 'progress.json'), JSON.stringify({ pages: { '/faq': 'built_render_ok' } }));
    await writeFile(path.join(ws, 'sections', 'x-hero.liquid'), '');
    await writeFile(path.join(ws, 'templates', 'index.json'), JSON.stringify({ sections: { a: { type: 'x-hero' } } }));
    await writeFile(path.join(ws, 'templates', 'page.x_about.json'), JSON.stringify({ sections: { a: { type: 'x-hero' } } }));
    const result = await pageProgress(ws);
    expect(result.pages.map((page) => [page.name, page.built, page.planned, page.hasTemplate])).toEqual([['Home', 1, 1, true], ['About', 1, 1, true], ['FAQ', 1, 1, true]]);
  });
  it('with no plan yet, counts the page templates written (panel only)', async () => {
    const ws = path.join(tmp, 'b');
    await mkdir(path.join(ws, 'templates'), { recursive: true });
    await mkdir(path.join(ws, 'sections'), { recursive: true });
    await writeFile(path.join(ws, 'sections', 'eco-hero.liquid'), '');
    await writeFile(path.join(ws, 'templates', 'index.json'), JSON.stringify({ sections: { a: { type: 'eco-hero' }, b: { type: 'eco-story' } } }));
    await writeFile(path.join(ws, 'templates', '404.json'), JSON.stringify({ sections: {} }));
    expect((await pageProgress(ws)).pages).toEqual([]);
    const guessed = await pageProgress(ws, { guessWithoutPlan: true });
    expect(guessed.planned).toBe(false);
    expect(guessed.pages.map((page) => [page.name, page.built, page.planned])).toEqual([['Home', 1, 2]]);
  });
  it('sums the AI spend ledger and names the model tier in plain words', async () => {
    const file = path.join(tmp, 'ledger.jsonl');
    await writeFile(file, ['{"model":"claude-sonnet-5-5","usd":0.5,"at":1}', '{"model":"claude-opus-5","usd":0.25,"at":2}', '{bad'].join('\n'));
    expect(await aiNow(file)).toEqual({ usd: 0.75, tier: 'strongest', lastAt: 2 });
    expect(modelTier('claude-haiku-5-5')).toBe('light');
    expect(await aiNow(path.join(tmp, 'none.jsonl'))).toBeNull();
  });
});

describe('a stopped build says why and what to do (owner 2026-12-15)', () => {
  // Axiom's real stop text (2026-12-14 test build).
  const axiom = '# BLOCKED: Services page check (verify-services) | **Blocker:** the storefront is password protected, and no password is on file. | - `https://v7qtng-ms.myshopify.com/pages/services?preview_theme_id=195947397412` redirects to `/password` (HTTP 200 on the password form).';
  const stopped = (over: Partial<Job>) => ({ status: 'blocked', status_detail: axiom, error: null, needs_store_password: false, store_password_resume: false, ...over }) as Job;

  it('turns the AI stop note into plain words: no markdown, ids or links', () => {
    expect(stoppedAtStep(axiom)).toBe('Services page check');
    expect(plainDetail(axiom)).toBe('Stopped at “Services page check”. The storefront is password protected, and no password is on file.');
    expect(plainDetail('# BLOCKED: Home page build | The theme upload was refused')).toBe('Stopped at “Home page build”. The theme upload was refused.');
    expect(plainDetail('# BLOCKED')).toBe('The build stopped.');
    expect(stoppedAtStep('Paused by you')).toBe('');
  });

  it('a password stop: paused, the reason, the step, and the button to the password field', () => {
    const row = stopRow(stopped({ needs_store_password: true, store_password_resume: true }), false)!;
    expect(row.label).toBe('Paused, needs you');
    expect(row.tone).toBe('warning');
    expect(row.action).toBe('password');
    expect(row.why).toBe('Stopped at “Services page check”. Your store asks visitors for a password, so the build can’t open its pages to check them.');
    expect(row.todo).toMatch(/^Enter the store password, then press Save and resume\./);
    expect(stopRow(stopped({ needs_store_password: true, store_password_resume: false, status_detail: 'QA capture failed — the storefront password page showed instead of the theme' }), false)!.todo).toMatch(/Save and run check/);
  });

  it('other stops: plain reason and the next step; nothing while it runs or after the customer stopped it', () => {
    const paused = stopRow(stopped({ status_detail: 'Paused by user — press Retry to resume' }), false)!;
    expect(paused.why).toBe('Paused by you');
    expect(paused.todo).toMatch(/Press Resume/);
    expect(paused.action).toBeNull();
    const failed = stopRow(stopped({ status: 'failed', status_detail: null, error: 'connect ECONNREFUSED 127.0.0.1:443' }), false)!;
    expect(failed.label).toBe('Stopped by an error');
    expect(failed.why).toBe('The store didn’t answer. Try again in a minute.');
    expect(failed.todo).toMatch(/Press Retry/);
    expect(stopRow(stopped({}), true)).toBeNull();
    expect(stopRow(stopped({ status: 'aborted' }), false)).toBeNull();
    expect(stopRow(stopped({ status: 'converged' }), false)).toBeNull();
  });
});

describe('waiting for another computer on the same store (D2)', () => {
  it('the card says it waits, without the computer name or "with your account"', () => {
    expect(storeWaitLine('Waiting — another computer (Rafi’s PC v2.1) is building this store with your account. This build starts by itself when that one ends.')).toBe('Waiting: another computer is building this store');
    expect(storeWaitLine('Waiting — another build is working on this store. This build starts by itself when that one ends.')).toBe('Waiting: another build is working on this store');
    expect(storeWaitLine('Building page: Home')).toBeNull();
    expect(storeWaitLine('Waiting for a free build slot')).toBeNull();
    expect(storeWaitLine(null)).toBeNull();
  });
});
