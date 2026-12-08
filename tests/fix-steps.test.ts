// Fix rounds of web builds in short steps (server/factory/fix-steps.ts, planner version 2): how a
// check's findings are split into steps, which model each step gets, what its prompt holds, the stop
// rules before an automatic round, and the round-result record. No AI, no network.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadRecipe, placeholdersIn } from '../cloud/src/steps/recipe';
import type { FactoryJobRecord } from '../server/db';
import {
  ALL_KEY, appendFixRecord, isSharedIssue, jobValues, MAX_FINDINGS_PER_STEP, meanStepCost, ONE_SESSION_MAX, PATTERN_KEY, planFixRound, readFixRecords,
  judgeSteps, pageScore, recordRoundResult, renderFixStepPrompt, roundStopReason, sectionFilesFor, SHARED_KEY, STEP_CAP_USD, STEP_MAX_CONTEXT, stepTurns,
  type FixPage, type FixRecord, type FixStepRecord,
} from '../server/factory/fix-steps';
import type { QaIssue } from '../server/factory/qa';

let tmp: string;
const previousLog = process.env.MANASITES_FIX_ROUNDS_LOG;
beforeAll(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-fix-steps-'));
  process.env.MANASITES_FIX_ROUNDS_LOG = path.join(tmp, 'server-fix-rounds.jsonl');
});
afterAll(async () => {
  if (previousLog === undefined) delete process.env.MANASITES_FIX_ROUNDS_LOG; else process.env.MANASITES_FIX_ROUNDS_LOG = previousLog;
  if (tmp) await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const product = (slug: string): FixPage => ({ route: `/product/${slug}`, slug: `product-${slug}`, name: `/product/${slug}`, template: 'templates/product.json', file: null });
const PAGES: FixPage[] = [
  { route: '/', slug: 'home', name: 'Home', template: 'templates/index.json', file: 'src/pages/Home.tsx' },
  { route: '/tables', slug: 'tables', name: 'Tables', template: 'templates/page.ab_tables.json', file: 'src/pages/Tables.tsx' },
  { route: '/storage', slug: 'storage', name: 'Storage', template: 'templates/page.ab_storage.json', file: null },
  { route: '/kitchen', slug: 'kitchen', name: 'Kitchen', template: 'templates/page.ab_kitchen.json', file: null },
  { route: '/about', slug: 'about', name: 'About', template: 'templates/page.ab_about.json', file: null },
  { route: '/faq', slug: 'faq', name: 'FAQ', template: 'templates/page.ab_faq.json', file: null },
  product('amber'), product('cedar'), product('fig'),
];

let counter = 0;
const issue = (page: string, kind = 'missing_interaction', title?: string): QaIssue => ({ id: `i${++counter}`, kind, page, title: title ?? `Missing on Shopify: button "B${counter}" (main)` });
const many = (page: string, count: number, kind?: string) => Array.from({ length: count }, () => issue(page, kind));
const options = (previous: FixRecord[] = [], fixCap: 'opus' | 'sonnet' | 'haiku' = 'opus') => ({ iteration: 3, fixCap, previous });

function jobIn(name: string): FactoryJobRecord {
  return { id: `job-${name}`, name, workspace_path: path.join(tmp, name), store_url: `https://${name}.myshopify.com`, react_url: 'https://site.example.com/', dev_theme_name: '', prefix: 'ab', qa_engine: 'playwright', qa_mode: 'both' } as unknown as FactoryJobRecord;
}

const stepRecord = (iteration: number, model: string, issuesByPage: Record<string, number>): FixStepRecord => ({
  v: 1, type: 'step', at: '', jobId: 'j', jobName: 'j', iteration, stepId: `fix-${iteration}-x`, kind: 'pages', label: 'x', pages: Object.keys(issuesByPage),
  model, escalated: false, maxTurns: 30, issues: 0, omitted: 0, issuesByPage, issueKinds: {}, promptChars: 0, outcome: 'sentinel', detail: null,
  startedAt: '', durationMs: 0, session: null, usage: null, summary: null,
});

describe('planning a fix round (version 2)', () => {
  it('runs a small round as ONE session and never makes work of "extra section" findings', () => {
    const issues = [...many('/tables', 10), ...many('/about', 5), issue('/', 'missing_interaction', 'Missing on Shopify: button "Menu" (header) — on every page'), issue('/about', 'extra_section', 'Extra Shopify section not in React: "Say hello"')];
    const round = planFixRound(issues, PAGES, options());
    expect(round.steps).toHaveLength(1);
    const [step] = round.steps;
    expect(step).toMatchObject({ kind: 'all', label: 'All differences', model: 'sonnet', capUsd: STEP_CAP_USD.sonnet, maxContext: STEP_MAX_CONTEXT });
    expect(step.issues).toHaveLength(16);
    expect(step.issues.some((entry) => entry.kind === 'extra_section')).toBe(false);
    expect(step.notes).toHaveLength(1);
    expect(round).toMatchObject({ notes: 1, fixable: 16 });
    expect(step.maxTurns).toBe(stepTurns(16, 'all'));
  });

  it('puts repeated findings in one pattern step, pages that share a template in one step, and the shared parts last', () => {
    // 8 different controls missing on the same 3 page types: one cause, a pattern step.
    const repeated = Array.from({ length: 8 }, (_, n) => ['/tables', '/storage', '/kitchen'].map((page) => issue(page, 'missing_interaction', `Missing on Shopify: button "Wood ${n}" (main)`))).flat();
    const issues = [
      ...repeated,
      ...many('/tables', 18), ...many('/', 16),
      ...many('/product/amber', 3), ...many('/product/cedar', 2), ...many('/product/fig', 2),
      ...many('/about', 3), ...many('/faq', 2),
      issue('/', 'missing_interaction', 'Missing on Shopify: button "Menu" (header) — on every page'),
      issue('/journal', 'missing_page', 'Shopify page /blogs/news does not exist (HTTP 404)'),
    ];
    expect(issues.filter((entry) => entry.kind !== 'extra_section').length).toBeGreaterThan(ONE_SESSION_MAX);
    const { steps } = planFixRound(issues, PAGES, options());
    expect(steps.map((step) => step.kind)).toEqual(['pattern', 'pages', 'pages', 'pages', 'shared']);
    const pattern = steps[0];
    expect(pattern.issues).toHaveLength(8);   // one line per cause, each with its 3 pages
    expect(pattern.issues[0].pages).toEqual(['/tables', '/storage', '/kitchen']);
    expect(pattern.keyCounts).toEqual({ [PATTERN_KEY]: 24 });
    expect(steps[1].label).toBe('Tables');
    expect(steps[2].label).toBe('Home');
    // The 3 product pages share templates/product.json: ONE step for them, merged with the small pages.
    const small = steps[3];
    expect(small.issues).toHaveLength(12);
    expect(small.label).toContain('Product pages (3)');
    expect(small.pages.map((page) => page.route)).toEqual(expect.arrayContaining(['/product/amber', '/product/cedar', '/product/fig', '/about', '/faq']));
    expect(steps.at(-1)!.issues.every(isSharedIssue)).toBe(true);
    // Every fixable finding is in exactly one step (the pattern step lists each cause once).
    expect(steps.reduce((sum, step) => sum + step.issues.length + step.omitted, 0)).toBe(issues.length - 16);
    for (const step of steps) {
      expect(step.signal).toMatch(/^factory\/steps\/[a-z0-9][a-z0-9._-]{0,90}\.done$/);
      expect(step.maxTurns).toBe(stepTurns(step.issues.length, step.kind));
    }
    expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
  });

  it('sends a few repeated findings to the shared step instead of a step of their own', () => {
    const repeated = (page: string) => issue(page, 'missing_interaction', 'Missing on Shopify: button "Dimensions" (main)');
    const issues = [repeated('/tables'), repeated('/storage'), repeated('/kitchen'), ...many('/tables', 18), ...many('/', 16)];
    const { steps } = planFixRound(issues, PAGES, options());
    expect(steps.map((step) => step.kind)).toEqual(['pages', 'pages', 'shared']);
    const shared = steps.at(-1)!;
    expect(shared).toMatchObject({ label: 'Shared parts and repeated differences', keyCounts: { [PATTERN_KEY]: 3 } });
    expect(shared.issues[0].pages).toEqual(['/tables', '/storage', '/kitchen']);
    expect(shared.pages.map((page) => page.route)).toEqual(['/tables', '/storage', '/kitchen']);
  });

  it('limits turns by findings: min(45, 12 + 1.5 × findings), +15 for pattern, shared and one-session steps', () => {
    expect(stepTurns(4, 'pages')).toBe(18);
    expect(stepTurns(40, 'pages')).toBe(45);
    expect(stepTurns(4, 'shared')).toBe(33);
    expect(stepTurns(20, 'all')).toBe(57);
  });

  it('lists at most MAX_FINDINGS_PER_STEP findings per step, most important first', () => {
    const list = [...many('/tables', MAX_FINDINGS_PER_STEP + 5), issue('/tables', 'text_drift', 'Heading text drifts')];
    const [step] = planFixRound(list, PAGES, options()).steps;
    expect(step.issues).toHaveLength(MAX_FINDINGS_PER_STEP);
    expect(step.omitted).toBe(6);
    expect(step.issues[0].kind).toBe('text_drift');
  });

  it('gives a part a second try on Sonnet when the first did not improve it, and stops paying after that (plan B1)', () => {
    const issues = [...many('/tables', 18), ...many('/', 16), ...many('/about', 6)];
    let steps = planFixRound(issues, PAGES, options([stepRecord(2, 'sonnet', { '/tables': 19, '/': 30 })])).steps;
    expect(steps.find((step) => step.label === 'Tables')).toMatchObject({ model: 'sonnet', escalated: true, capUsd: STEP_CAP_USD.sonnet });
    expect(steps.find((step) => step.label === 'Home')).toMatchObject({ model: 'sonnet', escalated: false });
    expect(steps.every((step) => step.model !== 'opus')).toBe(true);
    // The second try left 18 of 19 on Tables: not paid for again.
    const round = planFixRound(issues, PAGES, options([stepRecord(1, 'sonnet', { '/tables': 20 }), { ...stepRecord(2, 'sonnet', { '/tables': 19 }), escalated: true }]));
    steps = round.steps;
    expect(steps.some((step) => step.label === 'Tables')).toBe(false);
    expect(round.skipped).toEqual([expect.objectContaining({ key: '/tables', findings: 18, reason: expect.stringMatching(/second try/) })]);
    // An Opus step from before 2026-12-02 counts as a second try.
    expect(planFixRound(issues, PAGES, options([stepRecord(2, 'opus', { '/tables': 19 })])).steps.some((step) => step.label === 'Tables')).toBe(false);
    // One-session rounds take their second try on their own key.
    expect(planFixRound(many('/about', 10), PAGES, options([stepRecord(2, 'sonnet', { [ALL_KEY]: 11 })])).steps[0]).toMatchObject({ kind: 'all', model: 'sonnet', escalated: true });
  });

  it('never goes above the fix-round tier the owner set', () => {
    const steps = planFixRound([...many('/tables', 30)], PAGES, options([stepRecord(2, 'sonnet', { '/tables': 31 })], 'haiku')).steps;
    expect(steps.every((step) => step.model === 'haiku')).toBe(true);
  });

  it('plans nothing when only notes are left', () => {
    const round = planFixRound([issue('/about', 'extra_section', 'Extra Shopify section not in React: "x"')], PAGES, options());
    expect(round).toMatchObject({ steps: [], notes: 1, fixable: 0 });
  });

  it('uses the mean cost of earlier steps, else $0.60', () => {
    expect(meanStepCost([])).toBe(0.6);
    const costed = (usd: number): FixRecord => ({ ...stepRecord(1, 'sonnet', {}), usage: { session: null, model: null, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: usd, estimated: false } });
    expect(meanStepCost([costed(0.4), costed(0.8)])).toBeCloseTo(0.6);
  });
});

describe('fix step prompts', () => {
  const recipe = loadRecipe();
  const job = () => jobIn('prompt-shop');
  const issues = [...many('/tables', 16, 'text_drift'), ...many('/', 9), ...many('/about', 6), issue('/tables', 'extra_section', 'Extra Shopify section not in React: "Promo"'), issue('/', 'missing_interaction', 'Missing on Shopify: button "Menu" (header) — on every page')];
  const plan = planFixRound(issues, PAGES, { iteration: 2, fixCap: 'opus', previous: [] }).steps;

  it('holds only the step\'s own findings, its scope, the check facts and the rules, with every placeholder filled', () => {
    const tables = plan.find((step) => step.label === 'Tables')!;
    const prompt = renderFixStepPrompt(recipe, jobValues(job(), recipe), tables, { iteration: 2, regressed: false, allIssues: issues, requests: null, sectionFiles: '- `templates/page.ab_tables.json`: `sections/ab-tables-hero.liquid` (40 lines)' })!;
    expect(placeholdersIn(prompt)).toEqual([]);
    expect(prompt).not.toContain('(unknown)');
    expect(prompt).toContain('fix round 2 — Tables');
    expect(prompt).toContain('`react_files/src/pages/Tables.tsx`');
    expect(prompt).toContain('`sections/ab-tables-hero.liquid` (40 lines)');
    expect(prompt).toContain('factory/steps/fix-2-tables.done');
    expect(prompt).toContain('qa/reports/fix-2-shared-requests.md');
    expect(prompt).toContain('Notes, not work');
    expect(prompt).toContain('How the check reads a page');
    expect(prompt).toContain('Do not read `qa/factory/*.mjs`');
    expect(prompt).not.toContain('(header) — on every page');
    expect(prompt.length).toBeLessThan(30_000);
  });

  it('gives the shared step the page steps\' requests', () => {
    const shared = plan.find((step) => step.kind === 'shared')!;
    const prompt = renderFixStepPrompt(recipe, jobValues(job(), recipe), shared, { iteration: 2, regressed: true, allIssues: issues, requests: '- snippets/ab-modal.liquid: close button missing' })!;
    expect(placeholdersIn(prompt)).toEqual([]);
    expect(prompt).toContain('snippets/ab-modal.liquid: close button missing');
    expect(prompt).toContain('(header) — on every page');
    expect(prompt).toContain('REGRESSION');
  });

  it('lists the section files of a step\'s pages from their templates, with line counts', async () => {
    const workspace = path.join(tmp, 'section-files');
    await mkdir(path.join(workspace, 'templates'), { recursive: true });
    await mkdir(path.join(workspace, 'sections'), { recursive: true });
    await writeFile(path.join(workspace, 'templates', 'page.ab_tables.json'), '/* auto-generated */\n{"sections":{"a":{"type":"ab-tables-hero"},"b":{"type":"ab-tables-grid"}},"order":["a","b"]}');
    await writeFile(path.join(workspace, 'sections', 'ab-tables-hero.liquid'), 'a\nb\nc');
    const tables = plan.find((step) => step.label === 'Tables')!;
    expect(await sectionFilesFor(workspace, tables)).toBe('- `templates/page.ab_tables.json`: `sections/ab-tables-hero.liquid` (3 lines), `sections/ab-tables-grid.liquid` (missing)');
  });
});

describe('stop rules before an automatic round', () => {
  const goal = 0.92;

  it('stops when fixing every listed difference cannot reach the goal', async () => {
    // Clicks are the only gap with findings; presence and text gaps have none.
    const why = await roundStopReason({ workspace_path: path.join(tmp, 'reach') }, 2, 0.85, { presence: 0.9, text: 0.8, interaction: 0.8 }, goal, [issue('/', 'missing_interaction')]);
    expect(why).toMatch(/^Stopped at 85\.0% match: fixing every difference the check lists reaches about 89\.0%/);
    expect(await roundStopReason({ workspace_path: path.join(tmp, 'reach') }, 2, 0.85, { presence: 0.9, text: 0.8, interaction: 0.8 }, goal, [issue('/', 'missing_section'), issue('/', 'missing_interaction')])).toBeNull();
  });

  it('stops after a flat round that was a second try, and at more than $3 per point far from the goal', async () => {
    const workspace = path.join(tmp, 'flat');
    const parts = { presence: 0.9, text: 0.9, interaction: 0.6 };
    const findings = [issue('/', 'missing_section'), issue('/', 'missing_interaction'), issue('/', 'text_drift')];
    await appendFixRecord({ workspace_path: workspace }, { ...stepRecord(2, 'sonnet', { '/': 5 }), escalated: true });
    await appendFixRecord({ workspace_path: workspace }, { v: 1, type: 'round-result', at: '', jobId: 'j', jobName: 'j', fixIteration: 2, checkIteration: 3, mode: 'steps', scoreBefore: 0.8, scoreAfter: 0.805, issuesBefore: 10, issuesAfter: 9, fixed: 1, added: 0, byPage: {}, byKind: {}, costUsd: 1, usdPerFixed: 1 });
    expect(await roundStopReason({ workspace_path: workspace }, 3, 0.805, parts, goal, findings)).toMatch(/was a second try and gained under 1 point/);
    const costly = path.join(tmp, 'costly');
    await appendFixRecord({ workspace_path: costly }, { ...stepRecord(2, 'sonnet', { '/': 5 }) });
    await appendFixRecord({ workspace_path: costly }, { v: 1, type: 'round-result', at: '', jobId: 'j', jobName: 'j', fixIteration: 2, checkIteration: 3, mode: 'steps', scoreBefore: 0.78, scoreAfter: 0.8, issuesBefore: 10, issuesAfter: 8, fixed: 2, added: 0, byPage: {}, byKind: {}, costUsd: 8, usdPerFixed: 4 });
    expect(await roundStopReason({ workspace_path: costly }, 3, 0.8, parts, goal, findings)).toMatch(/cost \$4\.00 of AI per point, and the goal is 12\.0 points away/);
    // Near the goal, an expensive round is still allowed.
    expect(await roundStopReason({ workspace_path: costly }, 3, 0.89, parts, goal, findings)).toBeNull();
  });
});

describe('fix round records', () => {
  it('records what a round fixed and cost after the next check', async () => {
    const job = jobIn('record-shop');
    const reports = path.join(job.workspace_path, 'qa', 'reports', 'factory');
    await mkdir(reports, { recursive: true });
    const a = issue('/tables'); const b = issue('/tables'); const c = issue('/about', 'text_drift', 'Heading drifts'); const d = issue('/about');
    const write = (iteration: number, list: QaIssue[]) => Promise.all([
      writeFile(path.join(reports, `sections-${iteration}.json`), JSON.stringify({ presence: 1, text: 1, pages: [], issues: list.filter((entry) => entry.kind === 'text_drift') })),
      writeFile(path.join(reports, `interactions-${iteration}.json`), JSON.stringify({ interaction: 1, issues: list.filter((entry) => entry.kind !== 'text_drift') })),
    ]);
    await write(4, [a, b, c]);
    await write(5, [b, d]);
    expect(await recordRoundResult(job, 4, 5, 0.7, 0.8)).toBeNull();   // no round record yet
    await appendFixRecord(job, { v: 1, type: 'round', at: '', jobId: job.id, jobName: job.name, iteration: 4, mode: 'steps', issues: 3 });
    for (const usd of [0.5, 0.25]) {
      await appendFixRecord(job, { ...stepRecord(4, 'sonnet', { '/tables': 2 }), jobId: job.id, jobName: job.name, stepId: `fix-4-${usd}`, usage: { session: null, model: 'claude-sonnet-5-5', input: 1, output: 1, cacheRead: 1, cacheWrite: 1, costUsd: usd, estimated: false } });
    }
    const result = await recordRoundResult(job, 4, 5, 0.7, 0.8);
    expect(result).toMatchObject({ mode: 'steps', issuesBefore: 3, issuesAfter: 2, fixed: 2, added: 1, costUsd: 0.75, usdPerFixed: 0.375, usdPerPoint: 0.075, scoreBefore: 0.7, scoreAfter: 0.8 });
    expect(result!.byPage).toEqual({ '/about': [1, 1], '/tables': [2, 1] });
    expect(result!.byKind).toEqual({ missing_interaction: [2, 2], text_drift: [1, 0] });
    expect(await recordRoundResult(job, 4, 5, 0.7, 0.8)).toBeNull();   // written once
    expect((await readFixRecords(job.workspace_path)).filter((record) => record.type === 'round-result')).toHaveLength(1);
    expect((await readFile(process.env.MANASITES_FIX_ROUNDS_LOG!, 'utf8')).split('\n').filter(Boolean).length).toBeGreaterThanOrEqual(4);
  });
});

describe('keep or undo a fix step (plan I6 stage 2, log only)', () => {
  const row = (route: string, matched: number, of: number, text: number | null) => ({ route, status: 'ok', reactSections: of, matched, textScore: text });
  it('scores a page with the build weights over the parts it has', () => {
    expect(pageScore(row('/', 4, 4, 1), { route: '/', tested: 10, same: 10 } as never)).toBeCloseTo(1);
    expect(pageScore(row('/', 2, 4, null), undefined)).toBeCloseTo(0.5);
    expect(pageScore({ route: '/', status: 'not_checked' } as never, undefined)).toBeNull();
  });
  it('flags a step whose pages got worse or lost a section, and keeps the others', async () => {
    const job = jobIn('judge-shop');
    const reports = path.join(job.workspace_path, 'qa', 'reports', 'factory');
    await mkdir(reports, { recursive: true });
    const sections = (rows: unknown[]) => JSON.stringify({ pages: rows, issues: [] });
    await writeFile(path.join(reports, 'sections-6.json'), sections([row('/tables', 4, 4, 0.9), row('/about', 3, 3, 0.9), row('/faq', 2, 2, 0.8), row('/', 5, 5, 0.95)]));
    await writeFile(path.join(reports, 'sections-7.json'), sections([row('/tables', 4, 4, 0.95), row('/about', 2, 3, 0.9), row('/faq', 2, 2, 0.6), row('/', 5, 5, 0.95)]));
    const lost = issue('/about', 'missing_section', 'Section "Team" is missing on Shopify');
    const steps = [
      { ...stepRecord(6, 'sonnet', { '/tables': 2 }), stepId: 'tables' },
      { ...stepRecord(6, 'sonnet', { '/about': 1 }), stepId: 'about' },
      { ...stepRecord(6, 'sonnet', { '/faq': 1 }), stepId: 'faq' },
      { ...stepRecord(6, 'sonnet', {}), stepId: 'shared', kind: 'shared' as const, pages: [] },
      { ...stepRecord(6, 'sonnet', { '/kitchen': 1 }), stepId: 'kitchen' },
    ];
    const verdicts = await judgeSteps(job, 6, 7, steps, [], [lost]);
    const by = Object.fromEntries(verdicts.map((verdict) => [verdict.stepId, verdict]));
    expect(by.tables).toMatchObject({ verdict: 'keep' });
    expect(by.about).toMatchObject({ verdict: 'would_undo', newBlocking: 1 });
    expect(by.faq.verdict).toBe('would_undo');
    expect(by.faq.reason).toMatch(/lost 2(\.\d)? points|lost \d+\.\d points/);
    expect(by.shared).toMatchObject({ verdict: 'keep', pages: ['/'] });   // judged on the pages no page step touched
    expect(by.kitchen).toMatchObject({ verdict: 'unclear' });             // not scored in either check
  });
});

it('keeps SHARED_KEY stable (it is stored in fix-rounds.jsonl)', () => { expect(SHARED_KEY).toBe('(shared)'); });

describe('finding keys between checks (plan A6)', () => {
  it('drops only the parts that change from one check to the next', async () => {
    const { stableTitle } = await import('../server/factory/fix-steps');
    expect(stableTitle('"Fig Leaf" text drifts from React (60% match)')).toBe(stableTitle('"Fig Leaf" text drifts from React (72% match)'));
    expect(stableTitle('Missing section: "Shop" (band 2 of 5)')).toBe('Missing section: "Shop"');
    expect(stableTitle('Missing control 1')).not.toBe(stableTitle('Missing control 2'));
  });
});
