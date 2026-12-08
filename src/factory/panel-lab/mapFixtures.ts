// Build map lab fixtures (dev only, /panel-lab.html?view=map): the five states the owner asked to
// see, in the real GET /jobs/:id/progress shape, so the lab draws the real card (BuildProgressView).
// Pages, section names, check titles and the $10 budget follow the Hearth and Wick test build
// (2026-11-28 / 2026-12-01: 6 pages + the 404 page, check round 1 differences). No API calls.
import type { CheckRound } from '../buildMap';
import type { BuildProgress, BuildStep, Iteration, Job, LiveStatus, QaIssue } from '../types';

export type MapLabState = 'planning' | 'building' | 'checking' | 'fixing' | 'done';
export const MAP_STATES: MapLabState[] = ['planning', 'building', 'checking', 'fixing', 'done'];

export interface MapFixture {
  progress: BuildProgress;
  job: Pick<Job, 'id' | 'name' | 'status' | 'last_score' | 'iteration' | 'delivery' | 'checkProgress'>;
  running: boolean;
  iterations: Array<Pick<Iteration, 'kind' | 'iteration' | 'status' | 'started_at' | 'finished_at'>>;
  recent: { files: Array<{ path: string; mtime: number }>; now: number } | null;
  checks: CheckRound[] | null;
  etaShown: number | null;
  canFinish: boolean;
}

const T0 = Date.parse('2026-11-28T21:10:00Z');
const MIN = 60_000;
const at = (minutes: number) => T0 + Math.round(minutes * MIN);
const iso = (minutes: number) => new Date(at(minutes)).toISOString();

/** The plan: Home 4, Shop 2, Product 3, About 3, FAQ 2, Contact 2 sections (+ the 404 page, never shown). */
const PLAN = [
  { route: '/', name: 'Home', planned: 4, sections: ['haw-hero', 'haw-bestsellers', 'haw-boatyard', 'haw-reviews'] },
  { route: '/shop', name: 'Shop', planned: 2, sections: ['haw-shop-head', 'haw-product-grid'] },
  { route: '/product/:slug', name: 'Product', planned: 3, sections: ['haw-product-main', 'haw-notes', 'haw-related'] },
  { route: '/about', name: 'About', planned: 3, sections: ['haw-about-story', 'haw-values', 'haw-workshop'] },
  { route: '/faq', name: 'FAQ', planned: 2, sections: ['haw-faq-head', 'haw-faq-list'] },
  { route: '/contact', name: 'Contact', planned: 2, sections: ['haw-contact-head', 'haw-contact-form'] },
];
const pagesBuilt = (built: number[]) => [
  ...PLAN.map((page, index) => ({ route: page.route, name: page.name, planned: page.planned, built: built[index], hasTemplate: built[index] > 0, sections: page.sections.slice(0, built[index]) })),
  { route: '*', name: 'Not Found', planned: 1, built: 1, hasTemplate: true, sections: ['haw-404'] },
];
const totals = (built: number[]) => ({
  pagesPlanned: 6, pagesStarted: built.filter((count) => count > 0).length, pagesDone: built.filter((count, index) => count >= PLAN[index].planned).length,
  sectionsPlanned: 16, sectionsBuilt: built.reduce((sum, count) => sum + count, 0), changedThisRun: built.reduce((sum, count) => sum + count, 0),
});

const step = (id: string, kind: string, title: string, status: BuildStep['status'], start?: number, end?: number, page?: string): BuildStep => ({
  id, kind, title, status, ...(page ? { page } : {}), ...(start != null ? { startedAt: at(start) } : {}), ...(end != null ? { endedAt: at(end) } : {}),
});
const core = (upTo: number): BuildStep[] => [
  step('preflight', 'preflight', 'Getting ready', 'done', 0, 1.6),
  step('inventory', 'inventory', 'Planning the pages', upTo > 1 ? 'done' : 'running', 1.6, upTo > 1 ? 4.2 : undefined),
  step('bootstrap', 'bootstrap', 'Setting up the theme', upTo > 2 ? 'done' : 'pending', upTo > 2 ? 4.2 : undefined, upTo > 2 ? 8.9 : undefined),
  step('store-setup', 'store-setup', 'Setting up the store', upTo > 3 ? 'done' : 'pending', upTo > 3 ? 8.9 : undefined, upTo > 3 ? 10.6 : undefined),
];
const pageStep = (index: number, status: BuildStep['status'], start?: number, end?: number) => step(`page:${PLAN[index].name.toLowerCase()}`, 'page', `Building page: ${PLAN[index].name}`, status, start, end, PLAN[index].route);
const allPagesDone = [pageStep(0, 'done', 10.6, 15.2), pageStep(1, 'done', 10.6, 13.9), pageStep(2, 'done', 13.9, 18.4), pageStep(3, 'done', 15.2, 20.8), pageStep(4, 'done', 18.4, 21.5), pageStep(5, 'done', 20.8, 23.1)];
const finalDone = step('final', 'final', 'Wrapping up', 'done', 23.1, 24.0);
const doneSteps = [...core(4), ...allPagesDone, finalDone];

const FILES_DONE = { layout: 1, sections: 18, blocks: 0, snippets: 6, templates: 8, config: 2, locales: 1, assets: 9 };

const task = (id: string, kind: 'helper' | 'command', label: string, startedMin: number, lastLine: string | null): LiveStatus['tasks'][number] => ({ id, kind, label, startedAt: at(startedMin), lastLine, lastAt: at(startedMin) });
const live = (tasks: LiveStatus['tasks'], tasksDone: number, sinceMin: number): LiveStatus => ({ state: 'working', since: at(sinceMin), lastActivityAt: at(sinceMin), sessions: 2, tasks, tasksDone, command: null, aiLimit: null, shopify: null });

const issue = (id: string, kind: string, page: string, title: string): QaIssue => ({ id, kind, page, title });
/** Check round 1: the real titles of the test build's first check (a selection). */
const ROUND_1: CheckRound = {
  round: 1,
  sections: {
    pages: [
      { route: '/', status: 'ok', reactSections: 4, matched: 3, sections: [
        { react: 'Light something slow.', order: [0, 0], textScore: 1, structureMatch: true },
        { react: 'Bestsellers', order: [1, 1], textScore: 0.98, structureMatch: true },
        { react: 'Poured in a boatyard, ten candles at a time.', order: [2, 2], textScore: 1, structureMatch: true },
      ] },
      { route: '/about', status: 'ok', reactSections: 3, matched: 1, sections: [{ react: 'What we care about', order: [1, 0], textScore: 0.9, structureMatch: true }] },
      { route: '/shop', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'The shop', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Cedar & Smoke', order: [1, 1], textScore: 0.64, structureMatch: true }] },
      { route: '/faq', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'Questions, answered', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Shipping', order: [1, 1], textScore: 1, structureMatch: true }] },
      { route: '/contact', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'Say hello', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Write to us', order: [1, 1], textScore: 1, structureMatch: true }] },
      { route: '/product/fig-leaf', status: 'ok', reactSections: 3, matched: 3, sections: [{ react: 'Fig Leaf', order: [0, 0], textScore: 0.84, structureMatch: true }, { react: 'Notes', order: [1, 1], textScore: 1, structureMatch: true }, { react: 'You may also like', order: [2, 2], textScore: 0.42, structureMatch: true }] },
    ],
    issues: [
      issue('s1-1', 'missing_section', '/', 'Missing section: "cedar smoke fills the whole flat without being" (band 4 of 4)'),
      issue('s1-2', 'missing_section', '/about', 'Missing section: "A camping stove, a borrowed pot and a lot of cedar." (band 1 of 3)'),
      issue('s1-3', 'missing_section', '/about', 'Missing section: "Visit the workshop" (band 3 of 3)'),
      issue('s1-4', 'text_drift', '/shop', '"Cedar & Smoke" text drifts from React (64% match)'),
      issue('s1-5', 'text_drift', '/product/fig-leaf', '"You may also like" text drifts from React (42% match)'),
      issue('s1-6', 'extra_section', '/about', 'Extra Shopify section not in React: "Light something slow."'),
    ],
  },
  interactions: {
    issues: [
      issue('i1-1', 'missing_interaction', '/', 'Missing on Shopify: a "BestsellerCedar & SmokeCandlesFrom $24" (main)'),
      issue('i1-2', 'interaction_target', '/contact', '"Topic" behaves differently'),
    ],
  },
};
/** Check round 2, after one fix round: one difference left. */
const ROUND_2: CheckRound = {
  round: 2,
  sections: {
    pages: [
      { route: '/', status: 'ok', reactSections: 4, matched: 4, sections: [0, 1, 2, 3].map((index) => ({ react: ['Light something slow.', 'Bestsellers', 'Poured in a boatyard, ten candles at a time.', 'cedar smoke fills the whole flat without being'][index], order: [index, index] as [number, number], textScore: 1, structureMatch: true })) },
      { route: '/about', status: 'ok', reactSections: 3, matched: 3, sections: [0, 1, 2].map((index) => ({ react: ['A camping stove, a borrowed pot and a lot of cedar.', 'What we care about', 'Visit the workshop'][index], order: [index, index] as [number, number], textScore: 1, structureMatch: true })) },
      { route: '/shop', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'The shop', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Cedar & Smoke', order: [1, 1], textScore: 0.97, structureMatch: true }] },
      { route: '/faq', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'Questions, answered', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Shipping', order: [1, 1], textScore: 1, structureMatch: true }] },
      { route: '/contact', status: 'ok', reactSections: 2, matched: 2, sections: [{ react: 'Say hello', order: [0, 0], textScore: 1, structureMatch: true }, { react: 'Write to us', order: [1, 1], textScore: 1, structureMatch: true }] },
      { route: '/product/fig-leaf', status: 'ok', reactSections: 3, matched: 3, sections: [{ react: 'Fig Leaf', order: [0, 0], textScore: 0.95, structureMatch: true }, { react: 'Notes', order: [1, 1], textScore: 1, structureMatch: true }, { react: 'You may also like', order: [2, 2], textScore: 0.48, structureMatch: true }] },
    ],
    issues: [issue('s2-1', 'text_drift', '/product/fig-leaf', '"You may also like" text drifts from React (48% match)')],
  },
  interactions: { issues: [] },
};

const JOB = { id: 'lab', name: 'Hearth and Wick', delivery: 'download' as const, checkProgress: null };
const BUILT_ALL = [4, 2, 3, 3, 2, 2];

export const MAP_FIXTURES: Record<MapLabState, MapFixture> = {
  planning: {
    progress: {
      step: { n: '2/4', label: 'Planning the pages' }, planned: false, pages: [], totals: totals([0, 0, 0, 0, 0, 0]),
      files: { layout: 0, sections: 0, blocks: 0, snippets: 0, templates: 0, config: 2, locales: 0, assets: 0 },
      startedAt: T0, elapsedMs: 2.9 * MIN, etaMs: null,
      cost: { kind: 'credits', usd: 0.31, budgetUsd: 10, live: true },
      steps: core(1), stepTotals: { done: 1, total: 4 },
      live: live([], 0, 1.6),
    },
    job: { ...JOB, status: 'cloning', last_score: null, iteration: 0 },
    running: true, iterations: [{ kind: 'clone', iteration: 0, status: 'running', started_at: iso(0), finished_at: null }],
    recent: null, checks: null, etaShown: null, canFinish: true,
  },
  building: {
    progress: {
      step: { n: '9/11', label: 'Building page: About · Building page: FAQ' }, planned: true,
      pages: pagesBuilt([4, 2, 3, 1, 1, 0]), totals: totals([4, 2, 3, 1, 1, 0]),
      files: { layout: 1, sections: 11, blocks: 0, snippets: 5, templates: 6, config: 2, locales: 1, assets: 7 },
      startedAt: T0, elapsedMs: 19.6 * MIN, etaMs: null,
      cost: { kind: 'credits', usd: 2.4, budgetUsd: 10, live: true },
      steps: [...core(4), pageStep(0, 'done', 10.6, 15.2), pageStep(1, 'done', 10.6, 13.9), pageStep(2, 'done', 13.9, 18.4), pageStep(3, 'running', 15.2), pageStep(4, 'running', 18.4), pageStep(5, 'pending'), step('final', 'final', 'Wrapping up', 'pending')],
      stepTotals: { done: 7, total: 11 },
      live: live([
        task('a1', 'helper', 'Build the About page story section', 15.4, 'Running Compare the story band with the website'),
        task('a2', 'helper', 'Write the FAQ accordion', 18.6, 'Editing sections/haw-faq-list.liquid'),
        task('b1', 'command', 'Push the theme files to the draft theme', 19.3, null),
      ], 5, 15.2),
    },
    job: { ...JOB, status: 'cloning', last_score: null, iteration: 0 },
    running: true, iterations: [{ kind: 'clone', iteration: 0, status: 'running', started_at: iso(0), finished_at: null }],
    recent: { now: at(19.6), files: [{ path: 'sections/haw-about-story.liquid', mtime: at(19.55) }, { path: 'assets/haw-about.css', mtime: at(19.5) }, { path: 'sections/haw-hero.liquid', mtime: at(12) }] },
    checks: null, etaShown: 9 * MIN, canFinish: true,
  },
  checking: {
    progress: {
      step: { n: 'qa', label: 'Checking against your website' }, planned: true,
      pages: pagesBuilt(BUILT_ALL), totals: totals(BUILT_ALL), files: FILES_DONE,
      startedAt: T0, elapsedMs: 31.2 * MIN, etaMs: 0,
      cost: { kind: 'credits', usd: 3.35, budgetUsd: 10, live: true },
      steps: doneSteps, stepTotals: { done: 11, total: 11 }, live: null,
    },
    job: { ...JOB, status: 'qa_running', last_score: null, iteration: 1, checkProgress: { stage: 'sections', done: 9, total: 16, etaMin: 15 } },
    running: true,
    iterations: [{ kind: 'clone', iteration: 0, status: 'succeeded', started_at: iso(0), finished_at: iso(24) }, { kind: 'qa', iteration: 1, status: 'running', started_at: iso(24.2), finished_at: null }],
    recent: null, checks: null, etaShown: 0, canFinish: false,
  },
  fixing: {
    progress: {
      step: { n: 'qa', label: 'Fixing differences' }, planned: true,
      pages: pagesBuilt(BUILT_ALL), totals: totals(BUILT_ALL), files: FILES_DONE,
      startedAt: T0, elapsedMs: 44.5 * MIN, etaMs: 0,
      cost: { kind: 'credits', usd: 6.1, budgetUsd: 10, live: true },
      steps: doneSteps, stepTotals: { done: 11, total: 11 },
      live: live([
        task('f1', 'helper', 'Fix the About page: 3 differences', 41.0, 'Running Add the missing workshop section'),
        task('f2', 'helper', 'Fix the Home page: 2 differences', 41.2, 'Editing sections/haw-reviews.liquid'),
      ], 2, 41.0),
    },
    job: { ...JOB, status: 'fixing', last_score: 0.74, iteration: 1 },
    running: true,
    iterations: [
      { kind: 'clone', iteration: 0, status: 'succeeded', started_at: iso(0), finished_at: iso(24) },
      { kind: 'qa', iteration: 1, status: 'succeeded', started_at: iso(24.2), finished_at: iso(39.8) },
      { kind: 'fix', iteration: 1, status: 'running', started_at: iso(40.1), finished_at: null },
    ],
    recent: { now: at(44.5), files: [{ path: 'sections/haw-reviews.liquid', mtime: at(44.45) }] },
    checks: [ROUND_1], etaShown: 0, canFinish: false,
  },
  done: {
    progress: {
      step: null, planned: true,
      pages: pagesBuilt(BUILT_ALL), totals: totals(BUILT_ALL), files: FILES_DONE,
      startedAt: T0, elapsedMs: 63.7 * MIN, etaMs: 0,
      cost: { kind: 'credits', usd: 7.9, budgetUsd: 10, live: false },
      steps: doneSteps, stepTotals: { done: 11, total: 11 }, live: null,
    },
    job: { ...JOB, status: 'converged', last_score: 0.94, iteration: 2 },
    running: false,
    iterations: [
      { kind: 'clone', iteration: 0, status: 'succeeded', started_at: iso(0), finished_at: iso(24) },
      { kind: 'qa', iteration: 1, status: 'succeeded', started_at: iso(24.2), finished_at: iso(39.8) },
      { kind: 'fix', iteration: 1, status: 'succeeded', started_at: iso(40.1), finished_at: iso(52.6) },
      { kind: 'qa', iteration: 2, status: 'succeeded', started_at: iso(52.8), finished_at: iso(63.7) },
    ],
    recent: null, checks: [ROUND_1, ROUND_2], etaShown: null, canFinish: false,
  },
};
