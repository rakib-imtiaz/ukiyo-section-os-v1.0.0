// The web app's Builds home v2 (src/factory/BuildsHome.tsx) renders every kind of build without a
// crash: the headline, the board's counts and match line, picture cards, a running build's card.
// Server render: no browser, no effects (numbers show their final value).
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BuildCards, BuildsHero, type HomeCounts } from '../src/factory/BuildsHome';
import { statGroup, type Job } from '../src/factory/types';

const base: Job = {
  id: 'job_1', name: 'Hearth and Wick', slug: 'hearth', workspace_path: '', react_url: 'https://site.example.com/', store_url: 'https://hearth.myshopify.com',
  prefix: 'hw', dev_theme_name: 'Hearth (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', status: 'converged', status_detail: null,
  iteration: 2, max_iterations: 5, score_threshold: 0.92, last_score: 0.98, score_history: [{ iter: 1, score: 0.9, at: '2026-12-07T10:00:00Z' }, { iter: 2, score: 0.98, at: '2026-12-07T11:00:00Z' }],
  error: null, created_at: '2026-12-07T09:00:00Z', updated_at: '2026-12-07T11:00:00Z', started_at: '2026-12-07T09:00:00Z', finished_at: '2026-12-07T11:18:00Z',
  running: false, cost: { creditsUsd: 3.69, budgetUsd: 30, live: false }, delivery: 'download',
};
const jobs: Job[] = [
  base,
  { ...base, id: 'job_2', name: '3d furniture', react_url: 'https://furniture.example.com', status: 'blocked', last_score: 0.865, status_detail: 'Stopped at 86.5% match.', score_history: [{ iter: 1, score: 0.865, at: '2026-12-07T10:00:00Z' }] },
  { ...base, id: 'job_3', name: 'Eco Eli', react_url: 'https://eco.example.com', status: 'draft', last_score: null, score_history: [], started_at: null, cost: { creditsUsd: 0, budgetUsd: 30, live: false } },
  { ...base, id: 'job_4', name: 'Running shop', status: 'cloning', running: true, last_score: null, score_history: [], cost: { creditsUsd: 1.2, budgetUsd: 30, live: true } },
];
const counts = jobs.reduce<HomeCounts>((all, job) => { all[statGroup(job.status)] += 1; return all; }, { running: 0, queued: 0, attention: 0, converged: 0, stopped: 0 });
const noop = () => {};
const text = (html: string) => html.replace(/<!-- -->/g, '');

describe('Builds home v2', () => {
  it('the headline and the board say what the builds say', () => {
    const html = text(renderToString(createElement(BuildsHero, { jobs, counts, filter: null, onFilter: noop, onNew: noop, onOpen: noop })));
    expect(counts.attention).toBe(2);
    expect(html).toContain('aria-label="2 builds need you. 1 is building."');
    expect(html).toContain('Your builds');
    expect(html).toMatch(/<span>4 in all<\/span>/);
    for (const label of ['Needs you', 'Building', 'Finished', 'Stopped']) expect(html).toContain(label);
    // Two checked builds (the running one is not on the line), the best is 98%.
    expect(html).toMatch(/<b>2<\/b> checked · best <b>98%<\/b>/);
    expect(html).toContain('aria-label="Open Hearth and Wick, 98% match"');
    expect(html).toContain('goal 92%');
  });

  // Simple cards since 2026-12-13 (owner): picture, name, "…", one status chip, one line, one thin bar.
  it('every build is a card with its picture, one chip and one line; no steps, cells, credits or address', () => {
    const html = text(renderToString(createElement(BuildCards, { jobs, counts, filter: null, onFilter: noop, query: '', onQuery: noop, onOpen: noop, menuFor: () => [], leaving: new Set<string>() })));
    for (const job of jobs) expect(html).toContain(`src="/api/factory/jobs/${job.id}/thumb"`);
    expect(html).toContain('98% match · goal met');
    expect(html).toContain('Stopped at 86.5% match.');
    expect(html).toContain('Not started yet');
    expect(html).toContain('Getting ready');
    for (const chip of ['Finished', 'Needs you', 'Building']) expect(html).toContain(`>${chip}</span>`);
    expect(html).toContain('cs-pic__scan');
    expect(html).toContain('aria-label="Rows"');
    for (const gone of ['$3.69', 'cs-cells', 'First build', 'so far', 'steps', 'site.example.com']) expect(html).not.toContain(gone);
  });

  it('a filter shows only its builds, and a search with no match says so', () => {
    const only = text(renderToString(createElement(BuildCards, { jobs, counts, filter: 'converged', onFilter: noop, query: '', onQuery: noop, onOpen: noop, menuFor: () => [], leaving: new Set<string>() })));
    expect(only).toContain('Hearth and Wick');
    expect(only).not.toContain('Eco Eli');
    const none = text(renderToString(createElement(BuildCards, { jobs, counts, filter: null, onFilter: noop, query: 'zzz', onQuery: noop, onOpen: noop, menuFor: () => [], leaving: new Set<string>() })));
    expect(none).toContain('No build matches “zzz”.');
  });
});
