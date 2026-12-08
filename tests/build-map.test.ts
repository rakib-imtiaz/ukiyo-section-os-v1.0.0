// The build map's view model (src/factory/buildMap.ts) and the step times the server records for it
// (server/factory/progress.ts stampSteps). Rules: real data only, unknown values stay empty, the map
// is capped, differences are labelled D1…Dn in fix order.
import { describe, expect, it } from 'vitest';
import { buildMapView, clock, cutLeft, mapDifferences, mapStages, MAX_PAGES, MAX_ROWS, MAX_ROWS_PER_PAGE, NARROW_PAGES, routeMatches, TASKS_SHOWN, type BuildMapInput, type CheckRound } from '../src/factory/buildMap';
import { progressCounts } from '../src/factory/panelModel';
import { dropOpenStepTimes, stampSteps, type StepEntry } from '../server/factory/progress';
import type { BuildProgress, BuildStep, Iteration } from '../src/factory/types';

const T0 = Date.parse('2026-12-06T10:00:00Z');
const MIN = 60_000;

function progress(over: Partial<BuildProgress> = {}): BuildProgress {
  return {
    step: null, planned: true,
    pages: [
      { route: '/', name: 'Home', planned: 4, built: 4, hasTemplate: true, sections: ['haw-hero', 'haw-best', 'haw-story', 'haw-reviews'] },
      { route: '/about', name: 'About', planned: 3, built: 1, hasTemplate: true, sections: ['haw-about-hero'] },
      { route: '/faq', name: 'FAQ', planned: 2, built: 0, hasTemplate: false, sections: [] },
    ],
    totals: { pagesPlanned: 3, pagesStarted: 2, pagesDone: 1, sectionsPlanned: 9, sectionsBuilt: 5, changedThisRun: 5 },
    files: { layout: 1, sections: 5, snippets: 2, templates: 2, config: 2, locales: 0, assets: 3 },
    startedAt: T0, elapsedMs: 20 * MIN, etaMs: null,
    ...over,
  };
}

const step = (id: string, kind: string, status: BuildStep['status'], times: { s?: number; e?: number } = {}, page?: string): BuildStep => ({
  id, kind, title: kind === 'page' ? `Building page: ${page}` : id, status, ...(page ? { page } : {}),
  ...(times.s != null ? { startedAt: T0 + times.s * MIN } : {}), ...(times.e != null ? { endedAt: T0 + times.e * MIN } : {}),
});

const job = (over: Partial<BuildMapInput['job']> = {}): BuildMapInput['job'] => ({ name: 'Hearth and Wick', status: 'cloning', last_score: null, iteration: 0, delivery: 'download', ...over });

describe('step times (server)', () => {
  it('starts a step when it runs, ends it when it stops, and carries times over a new Cloud plan', () => {
    const plan: StepEntry[] = [{ id: 'preflight', kind: 'preflight', title: 'Getting ready', status: 'pending' }];
    const started = stampSteps(plan.map((entry) => ({ ...entry, status: 'running' })), [], new Set(['preflight']), 1000);
    expect(started[0]).toMatchObject({ startedAt: 1000 });
    expect(started[0].endedAt).toBeUndefined();
    // Still running on the next save: the start stays.
    const again = stampSteps(started, started, new Set(['preflight']), 4000);
    expect(again[0]).toMatchObject({ startedAt: 1000 });
    // The Cloud's plan arrives without times: they carry over by id; the step ended now.
    const ended = stampSteps([{ id: 'preflight', kind: 'preflight', title: 'Getting ready', status: 'done' }], again, new Set(), 9000);
    expect(ended[0]).toMatchObject({ startedAt: 1000, endedAt: 9000, status: 'done' });
    // A step that runs again (a retry) starts a new time.
    const retry = stampSteps(ended, ended, new Set(['preflight']), 20_000);
    expect(retry[0]).toMatchObject({ startedAt: 20_000 });
    expect(retry[0].endedAt).toBeUndefined();
  });

  it('never invents a time: steps it did not see run have none, and times in the incoming list are ignored', () => {
    const out = stampSteps([{ id: 'page:faq', kind: 'page', title: 'x', status: 'skipped', startedAt: 5, endedAt: 6 }], [], new Set(), 99);
    expect(out[0]).toEqual({ id: 'page:faq', kind: 'page', title: 'x', status: 'skipped' });
  });

  it('drops the time of a step a crash left open (its end is not known), keeps closed ones', () => {
    const out = dropOpenStepTimes([
      { id: 'a', kind: 'page', title: 'a', status: 'pending', startedAt: 1 },
      { id: 'b', kind: 'page', title: 'b', status: 'done', startedAt: 1, endedAt: 2 },
    ]);
    expect(out[0]).toEqual({ id: 'a', kind: 'page', title: 'a', status: 'pending' });
    expect(out[1]).toMatchObject({ startedAt: 1, endedAt: 2 });
  });
});

describe('build map: stages', () => {
  it('groups the real step kinds into stages, with times from the steps (parallel pages count once)', () => {
    const steps = [
      step('preflight', 'preflight', 'done', { s: 0, e: 1 }),
      step('inventory', 'inventory', 'done', { s: 1, e: 3 }),
      step('bootstrap', 'bootstrap', 'done', { s: 3, e: 7 }),
      step('store-setup', 'store-setup', 'done', { s: 7, e: 9 }),
      step('page:home', 'page', 'done', { s: 9, e: 14 }, '/'),
      step('page:about', 'page', 'running', { s: 10 }, '/about'),
      step('page:faq', 'page', 'pending', {}, '/faq'),
      step('final', 'final', 'pending'),
    ];
    const input: BuildMapInput = { progress: progress({ steps }), job: job(), running: true };
    const stages = mapStages(input, progressCounts(input.progress), T0 + 20 * MIN);
    expect(stages.map((stage) => [stage.id, stage.state])).toEqual([
      ['prepare', 'done'], ['plan', 'done'], ['theme', 'done'], ['store', 'done'], ['pages', 'active'], ['wrap', 'pending'], ['check', 'pending'],
    ]);
    expect(stages.find((stage) => stage.id === 'plan')!.ms).toBe(2 * MIN);
    // Home 9→14 and About 10→now(20) overlap: 11 minutes, not 15.
    expect(stages.find((stage) => stage.id === 'pages')).toMatchObject({ ms: 11 * MIN, ticking: true, count: '1/3' });
    expect(stages.find((stage) => stage.id === 'wrap')!.ms).toBeNull();
  });

  it('shows no time for a stage whose steps have no recorded start (older builds)', () => {
    const steps = [step('preflight', 'preflight', 'done'), step('inventory', 'inventory', 'done', { s: 1, e: 2 })];
    const input: BuildMapInput = { progress: progress({ steps }), job: job(), running: true };
    const stages = mapStages(input, progressCounts(input.progress), T0 + 3 * MIN);
    expect(stages[0]).toMatchObject({ id: 'prepare', state: 'done', ms: null });
    expect(stages[1]).toMatchObject({ id: 'plan', ms: MIN });
  });

  it('gives a step kind it does not know its own stage, before Wrap up', () => {
    const steps = [step('preflight', 'preflight', 'done'), step('seo', 'seo-pass', 'pending'), step('final', 'final', 'pending')];
    const stages = mapStages({ progress: progress({ steps }), job: job(), running: false }, progressCounts(progress()), T0);
    const ids = stages.map((stage) => stage.id);
    expect(ids.indexOf('other:seo-pass')).toBe(ids.indexOf('wrap') - 1);
  });

  it('falls back to the phase of a single-session build, or to the status', () => {
    const phase = mapStages({ progress: progress({ step: { n: '4', label: 'Building the pages' } }), job: job(), running: true }, progressCounts(progress()), T0);
    expect(phase.map((stage) => stage.state)).toEqual(['done', 'done', 'done', 'done', 'active', 'pending', 'pending']);
    expect(phase.every((stage) => stage.ms === null)).toBe(true);
    const checking = mapStages({ progress: progress(), job: job({ status: 'qa_running', iteration: 1 }), running: true }, progressCounts(progress()), T0);
    expect(checking.at(-1)).toMatchObject({ id: 'check', state: 'active', count: 'round 1' });
    expect(checking.slice(0, -1).every((stage) => stage.state === 'done')).toBe(true);
  });

  it('times the Check stage from its check and fix rounds, the running one up to now', () => {
    const iterations: Array<Pick<Iteration, 'kind' | 'iteration' | 'status' | 'started_at' | 'finished_at'>> = [
      { kind: 'clone', iteration: 0, status: 'succeeded', started_at: new Date(T0).toISOString(), finished_at: new Date(T0 + 20 * MIN).toISOString() },
      { kind: 'qa', iteration: 1, status: 'succeeded', started_at: new Date(T0 + 20 * MIN).toISOString(), finished_at: new Date(T0 + 26 * MIN).toISOString() },
      { kind: 'fix', iteration: 1, status: 'running', started_at: new Date(T0 + 26 * MIN).toISOString(), finished_at: null },
    ];
    const input: BuildMapInput = { progress: progress({ elapsedMs: 30 * MIN }), job: job({ status: 'fixing', iteration: 1 }), running: true, iterations };
    const check = mapStages(input, progressCounts(input.progress), T0 + 30 * MIN).at(-1)!;
    expect(check).toMatchObject({ state: 'active', ms: 10 * MIN, ticking: true });
    // An interrupted round with no end: the time is not known.
    const broken = { ...input, iterations: [{ ...iterations[1], finished_at: null, status: 'interrupted' }, iterations[2]] };
    expect(mapStages(broken, progressCounts(input.progress), T0 + 30 * MIN).at(-1)!.ms).toBeNull();
  });
});

describe('build map: the map', () => {
  it('one block per planned page (not the 404 page), rows lit as sections are built, the page at work sparks', () => {
    const steps = [step('page:about', 'page', 'running', { s: 10 }, '/about')];
    const pages = [...progress().pages, { route: '*', name: 'Not Found', planned: 1, built: 1, hasTemplate: true }];
    const view = buildMapView({ progress: progress({ steps, pages }), job: job(), running: true });
    expect(view.regions.map((region) => region.label)).toEqual(['home', 'about', 'faq']);
    const about = view.regions[1];
    expect(about).toMatchObject({ state: 'active', count: '1/3' });
    expect(about.rows.map((row) => row.state)).toEqual(['built', 'active', 'planned']);
    expect(about.rows.filter((row) => row.spark)).toHaveLength(1);
    expect(view.regions[0].rows.every((row) => row.state === 'built')).toBe(true);
    // Resting: no sparks, no motion.
    const rest = buildMapView({ progress: progress({ steps }), job: job({ status: 'paused' }), running: false });
    expect(rest.live).toBe(false);
    expect(rest.regions.flatMap((region) => region.rows).some((row) => row.spark || row.state === 'active')).toBe(false);
  });

  it('caps the map: a 100-section site stays light; big pages share rows; phones get fewer blocks', () => {
    const pages = Array.from({ length: 40 }, (_, index) => ({ route: `/p${index}`, name: `Page ${index}`, planned: index === 0 ? 60 : 3, built: 1, hasTemplate: true }));
    const view = buildMapView({ progress: progress({ pages }), job: job(), running: true });
    expect(view.regions).toHaveLength(MAX_PAGES);
    expect(view.morePages).toEqual({ wide: 40 - MAX_PAGES, narrow: 40 - NARROW_PAGES });
    const rows = view.regions.reduce((sum, region) => sum + region.rows.length, 0);
    expect(rows).toBeLessThanOrEqual(MAX_ROWS);
    expect(view.regions[0].rows.length).toBeLessThanOrEqual(MAX_ROWS_PER_PAGE);
    expect(view.regions[0].perRow).toBeGreaterThan(1);
    expect(view.regions.filter((region) => !region.narrowHidden)).toHaveLength(NARROW_PAGES);
  });

  it('flashes the row whose section file just changed (Live code), and the files row of its folder', () => {
    const now = T0 + 20 * MIN;
    const recent = { now, files: [{ path: 'sections/haw-story.liquid', mtime: now - 2000 }, { path: 'assets/haw.css', mtime: now - 1000 }, { path: 'sections/haw-hero.liquid', mtime: now - 60_000 }] };
    const view = buildMapView({ progress: progress(), job: job(), running: true, recent });
    const home = view.regions[0];
    expect(home.rows.map((row) => row.flash != null)).toEqual([false, false, true, false]);
    expect(view.files!.rows.find((row) => row.dir === 'assets')!.flash).toBe(now - 1000);
    expect(view.files!.rows.find((row) => row.dir === 'sections')!.flash).toBe(now - 2000);
    // Single-session build (no steps): the page whose section just changed is the one at work.
    expect(home.state).toBe('active');
  });

  it('cuts long names from the left, like a path', () => {
    expect(cutLeft('collections-winter-candles', 12)).toBe('…ter-candles');
    expect(cutLeft('about', 12)).toBe('about');
    expect(clock(9 * MIN + 55_000)).toBe('9:55');
    expect(clock(62 * MIN + 3000)).toBe('1:02:03');
  });

  it('matches plan routes with parameters to checked routes', () => {
    expect(routeMatches('/product/:slug', '/product/fig-leaf')).toBe(true);
    expect(routeMatches('/product/:slug', '/product')).toBe(false);
    expect(routeMatches('/about/', '/about')).toBe(true);
    expect(routeMatches('/blog/*', '/blog/a/b')).toBe(true);
    expect(routeMatches('/shop', '/shop/x')).toBe(false);
  });
});

const issue = (id: string, kind: string, page: string, title: string) => ({ id, kind, page, title });
const round1: CheckRound = {
  round: 1,
  sections: {
    pages: [{ route: '/', status: 'ok', reactSections: 4, matched: 3, sections: [
      { react: 'Light something slow.', order: [0, 0], textScore: 1, structureMatch: true },
      { react: 'Bestsellers', order: [1, 1], textScore: 1, structureMatch: true },
      { react: 'Poured in a boatyard', order: [2, 2], textScore: 0.6, structureMatch: true },
    ] }],
    issues: [
      issue('s1-1', 'missing_section', '/', 'Missing section: "cedar smoke fills the whole flat" (band 4 of 4)'),
      issue('s1-2', 'text_drift', '/', '"Poured in a boatyard" text drifts from React (60% match)'),
      issue('s1-3', 'extra_section', '/about', 'Extra Shopify section not in React: "Bestsellers"'),
    ],
  },
  interactions: { issues: [issue('i1-1', 'missing_interaction', '/about', 'Missing on Shopify: a "Visit the workshop" (main)')] },
};
const round2: CheckRound = {
  round: 2,
  sections: { pages: [{ route: '/', status: 'ok', reactSections: 4, matched: 4, sections: [] }], issues: [issue('s2-1', 'text_drift', '/', '"Poured in a boatyard" text drifts from React (71% match)')] },
  interactions: { issues: [] },
};
const iter = (kind: 'qa' | 'fix', n: number, status = 'succeeded') => ({ kind, iteration: n, status, started_at: new Date(T0 + n * 10 * MIN).toISOString(), finished_at: status === 'running' ? null : new Date(T0 + n * 10 * MIN + 5 * MIN).toISOString() });

describe('build map: differences', () => {
  it('labels the latest check’s differences D1…Dn in fix order and marks their rows amber', () => {
    const view = buildMapView({ progress: progress(), job: job({ status: 'exhausted', last_score: 0.8, iteration: 1 }), running: false, checks: [round1], iterations: [iter('qa', 1)] });
    expect(view.differences!.rows.map((row) => [row.label, row.state, row.page])).toEqual([
      ['D1', 'found', 'Home'], ['D2', 'found', 'Home'], ['D3', 'found', 'About'], ['D4', 'found', 'About'],
    ]);
    const home = view.regions[0];
    expect(home.state).toBe('diff');
    expect(home.diffs).toEqual(['D1', 'D2']);
    // Band 4 of 4 → row 4; the drifting "Poured in a boatyard" is the check's section 3 → row 3.
    expect(home.rows.map((row) => [row.state, row.label])).toEqual([['passed', null], ['passed', null], ['diff', 'D2'], ['diff', 'D1']]);
    expect(view.funnel).toEqual({ found: 4, fixRounds: 0, fixed: 0, open: 4 });
  });

  it('after a fix round: still there = fix tried, gone = fixed; during a fix round = being fixed', () => {
    const model = mapDifferences([round1, round2], [iter('qa', 1), iter('fix', 1), iter('qa', 2)]);
    expect(model!.open.map((entry) => [entry.label, entry.state])).toEqual([['D1', 'tried']]);
    expect(model!.fixed.map((entry) => entry.label)).toEqual(['D2', 'D3', 'D4']);
    const fixing = mapDifferences([round1], [iter('qa', 1), iter('fix', 1, 'running')], new Set(), true);
    expect(fixing!.open.every((entry) => entry.state === 'fixing')).toBe(true);
    const view = buildMapView({ progress: progress(), job: job({ status: 'converged', last_score: 0.94, iteration: 2 }), running: false, checks: [round1, round2], iterations: [iter('qa', 1), iter('fix', 1), iter('qa', 2)] });
    expect(view.funnel).toEqual({ found: 4, fixRounds: 1, fixed: 3, open: 1 });
  });

  it('leaves out differences marked "It’s fine", and shows nothing before the first check', () => {
    const accepted = new Set(['extra_section|/about|extra shopify section not in react: "bestsellers"']);
    const model = mapDifferences([round1], [], accepted);
    expect(model!.open.map((entry) => entry.issue.id)).not.toContain('s1-3');
    expect(mapDifferences(null, [])).toBeNull();
    const view = buildMapView({ progress: progress(), job: job(), running: true });
    expect(view.funnel).toBeNull();
    expect(view.differences).toBeNull();
  });

  it('says how many hidden rows are still open and how many are fixed (only open ones are in "Still different")', () => {
    const many = (round: number, count: number): CheckRound => ({
      round,
      // Letters, not digits: the difference key ignores numbers.
      sections: { pages: [], issues: Array.from({ length: count }, (_, n) => issue(`m${round}-${n}`, 'text_drift', '/faq', `"Question ${'abcdefghij'[n]}" text drifts from React (50% match)`)) },
      interactions: { issues: [] },
    });
    const first = buildMapView({ progress: progress(), job: job({ status: 'exhausted', last_score: 0.5, iteration: 1 }), running: false, checks: [many(1, 9)], iterations: [iter('qa', 1)] });
    expect([first.differences!.rows.length, first.differences!.more, first.differences!.moreOpen]).toEqual([6, 3, 3]);
    const later = buildMapView({ progress: progress(), job: job({ status: 'exhausted', last_score: 0.9, iteration: 2 }), running: false, checks: [many(1, 9), many(2, 1)], iterations: [iter('qa', 1), iter('fix', 1), iter('qa', 2)] });
    expect([later.differences!.rows.length, later.differences!.more, later.differences!.moreOpen, later.differences!.open]).toEqual([6, 3, 0, 1]);
  });

  it('marks only the page (not sections) when the check saw a different number of sections than planned', () => {
    const odd: CheckRound = { round: 1, sections: { pages: [{ route: '/', status: 'ok', reactSections: 5, matched: 4, sections: [] }], issues: [issue('x', 'missing_section', '/', 'Missing section: "y" (band 2 of 5)')] }, interactions: null };
    const view = buildMapView({ progress: progress(), job: job({ status: 'exhausted', last_score: 0.5, iteration: 1 }), running: false, checks: [odd] });
    expect(view.regions[0].state).toBe('diff');
    expect(view.regions[0].rows.some((row) => row.state === 'diff' || row.state === 'passed')).toBe(false);
  });
});

describe('build map: missing data and no invented values', () => {
  it('a build with no plan, no steps and no live status still draws, with only what is known', () => {
    const bare: BuildProgress = { step: null, planned: false, pages: [], totals: { pagesPlanned: 0, pagesStarted: 0, pagesDone: 0, sectionsPlanned: 0, sectionsBuilt: 0, changedThisRun: 0 }, files: {}, startedAt: T0, elapsedMs: 0, etaMs: null };
    const view = buildMapView({ progress: bare, job: job({ status: 'draft' }), running: false });
    expect(view.regions).toEqual([]);
    expect(view.files).toBeNull();
    expect(view.timer).toBeNull();
    expect(view.tasks).toBeNull();
    expect(view.funnel).toBeNull();
    expect(view.counters.map((counter) => counter.id)).toEqual(['pages', 'sections', 'files']);
    expect(view.stages.every((stage) => stage.ms === null)).toBe(true);
    expect(view.line).toBe('Not planned yet');
  });

  it('counters: cost and helpers only when the server sent them; time left only while it runs', () => {
    const live = { state: 'working' as const, since: T0, lastActivityAt: T0, sessions: 1, command: null, aiLimit: null, shopify: null, tasksDone: 3,
      tasks: Array.from({ length: 6 }, (_, index) => ({ id: `t${index}`, kind: index === 5 ? 'command' as const : 'helper' as const, label: `Task ${index}`, startedAt: T0 + index * MIN, lastLine: index === 0 ? 'Running Compare the story band' : null, lastAt: T0 })) };
    const view = buildMapView({ progress: progress({ live, cost: { kind: 'credits', usd: 2.4, budgetUsd: 10, live: true } }), job: job(), running: true, eta: 'About 9 min left' });
    expect(view.counters.map((counter) => [counter.id, counter.value, counter.label])).toEqual([
      ['pages', '1/3', 'pages'], ['sections', '5/9', 'sections'], ['files', '15', 'theme files'],
      ['helpers', '5', 'helpers at work'], ['jobs', '1', 'background job'], ['cost', '$2.40', 'of $10.00 credits'], ['eta', 'About 9 min left', ''],
    ]);
    expect(view.tasks).toMatchObject({ working: 6, done: 3 });
    expect(view.tasks!.rows).toHaveLength(TASKS_SHOWN);
    expect(view.tasks!.more).toHaveLength(6 - TASKS_SHOWN);
    // Time running from the server's own clock (start + elapsed), not this computer's.
    expect(view.tasks!.rows[0].ms).toBe(20 * MIN);
    const resting = buildMapView({ progress: progress({ live }), job: job({ status: 'paused' }), running: false, eta: 'About 9 min left' });
    expect(resting.counters.some((counter) => ['helpers', 'eta', 'cost'].includes(counter.id))).toBe(false);
    expect(resting.tasks).toBeNull();
    expect(resting.timer).toMatchObject({ ticking: false, label: 'last run' });
  });

  it('an older server without finished-task counts shows none', () => {
    const live = { state: 'working' as const, since: T0, lastActivityAt: T0, sessions: 1, command: null, aiLimit: null, shopify: null, tasks: [{ id: 'a', kind: 'helper' as const, label: 'x', startedAt: T0, lastLine: null, lastAt: T0 }] };
    expect(buildMapView({ progress: progress({ live }), job: job(), running: true }).tasks).toMatchObject({ working: 1, done: null });
  });

  it('keeps the card’s status line words', () => {
    const steps = [step('page:about', 'page', 'running', { s: 1 }, '/about')];
    expect(buildMapView({ progress: progress({ steps, step: { n: '6/9', label: 'Building page: About' } }), job: job(), running: true }).line).toBe('Step 6 of 9: Building page: About');
    const built = progress({ pages: [{ route: '/', name: 'Home', planned: 2, built: 2, hasTemplate: true }] });
    expect(buildMapView({ progress: built, job: job({ status: 'paused' }), running: false }).line).toBe('Every planned page is built. Run a check to see how well it matches.');
    // Already checked: say the real score instead of asking for a check.
    expect(buildMapView({ progress: built, job: job({ status: 'converged', last_score: 0.938, iteration: 2 }), running: false }).line).toBe('Every planned page is built. The latest check: 94% match.');
    expect(buildMapView({ progress: progress(), job: job({ status: 'paused' }), running: false }).line).toBe('2 pages still to build');
  });
});
