// Rebuild keeps the last run's theme files and draft theme on purpose (server/factory/scheduler.ts
// rebuild()). Owner 2026-12-14 saw a full file tree and "2/34 pages" next to "0 of 73 steps done" right
// after Rebuild and asked why. Now the box says what is kept, the map counts last-run pages apart, and
// Live code does not type out an old file as "writing".
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildMapView } from '../src/factory/buildMap';
import { progressCounts, stopRow } from '../src/factory/panelModel';
import { rebuildText } from '../src/factory/types';
import type { BuildProgress, BuildStep } from '../src/factory/types';
import { setHostedMode } from '../src/hosted/mode';

const pageStep = (route: string, status: BuildStep['status']): BuildStep => ({ id: `page-${route}`, kind: 'page', title: `Building page: ${route}`, status, page: route });
const progress = (over: Partial<BuildProgress> = {}): BuildProgress => ({
  step: null, planned: true,
  pages: [
    { route: '/', name: 'Home', planned: 3, built: 3, hasTemplate: true },
    { route: '/about', name: 'About', planned: 2, built: 2, hasTemplate: true },
    { route: '/faq', name: 'FAQ', planned: 2, built: 0, hasTemplate: false },
  ],
  totals: { pagesPlanned: 3, pagesStarted: 2, pagesDone: 2, sectionsPlanned: 7, sectionsBuilt: 5, changedThisRun: 0 },
  files: { sections: 5, templates: 2 }, startedAt: 0, elapsedMs: 0, etaMs: null,
  steps: [pageStep('/', 'pending'), pageStep('/about', 'pending'), pageStep('/faq', 'pending')],
  ...over,
});

describe('after Rebuild, the last run\'s pages are counted apart', () => {
  it('pages built in the last run are "from the last run", not done, until their step is done again', () => {
    const counts = progressCounts(progress({ kept: ['/', '/about'] }));
    expect(counts).toMatchObject({ pagesDone: 0, pagesKept: 2, pagesTotal: 3 });
    const view = buildMapView({ progress: progress({ kept: ['/', '/about'] }), job: { name: 'Axiom', status: 'cloning', last_score: null, iteration: 0 }, running: true });
    expect(view.counters.find((counter) => counter.id === 'pages')?.value).toBe('0/3');
    expect(view.counters.find((counter) => counter.id === 'kept')).toMatchObject({ value: '2', label: 'from the last run' });
  });

  it('a page whose step is done again counts as done, and the rest stay "from the last run"', () => {
    const counts = progressCounts(progress({ kept: ['/', '/about'], steps: [pageStep('/', 'done'), pageStep('/about', 'pending'), pageStep('/faq', 'pending')] }));
    expect(counts).toMatchObject({ pagesDone: 1, pagesKept: 1 });
  });

  it('without Rebuild nothing changes: pages built on disk count as done', () => {
    expect(progressCounts(progress())).toMatchObject({ pagesDone: 2, pagesKept: 0 });
  });
});

describe('the Rebuild box says what is kept', () => {
  it('names the theme files and the draft theme, and that built pages are checked, not written again', () => {
    setHostedMode(false);
    expect(rebuildText()).toMatch(/Kept: the theme files and the draft theme from the last run/);
    expect(rebuildText()).toMatch(/checks the pages already built/);
    setHostedMode(true);
    expect(rebuildText()).toMatch(/Kept: the theme files and the draft theme/);
    expect(rebuildText({ delivery: 'download' })).toMatch(/Kept: the theme files from the last run/);
    expect(rebuildText({ delivery: 'download' })).not.toMatch(/draft theme|store/);
    setHostedMode(false);
  });
});

describe('Rebuild on a locked store', () => {
  it('the stop row says Save and rebuild', () => {
    const row = stopRow({ status: 'blocked', status_detail: 'Waiting for the store password to rebuild: …', error: null, needs_store_password: true, store_password_resume: true, store_password_rebuild: true }, false);
    expect(row?.todo).toBe('Enter the store password, then press Save and rebuild. The rebuild starts again from the first step.');
  });
});

describe('Live code after Rebuild', () => {
  it('on first load, an old newest file is shown as it is, not typed out as "writing"', () => {
    const source = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'LiveCode.tsx'), 'utf8');
    expect(source).toMatch(/if \(!primed\.current && toReplay\.length === 1 && data\.now - toReplay\[0\]\.mtime > RECENT_MS\) showAsIs\(toReplay\[0\]\)/);
    expect(source).toMatch(/typed: '', prefix: lines/);
  });
});
