// The hero's build route (src/factory/BuildRoute.tsx, owner 2026-12-08: "add animations here,
// interactive animation here"): every build on the step it is on now. Server render, no browser.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BuildRoute, ROUTE_STEPS, stepOf } from '../src/factory/BuildRoute';
import type { Job } from '../src/factory/types';

const base: Job = {
  id: 'job_1', name: 'Omari Rose', slug: 'omari', workspace_path: '', react_url: 'https://omari.example.com/', store_url: 'https://pending-build-store.invalid',
  prefix: 'om', dev_theme_name: 'Omari (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', status: 'converged', status_detail: null,
  iteration: 1, max_iterations: 5, score_threshold: 0.92, last_score: 0.93, score_history: [{ iter: 1, score: 0.93, at: '2026-12-08T10:00:00Z' }],
  error: null, created_at: '2026-12-08T09:00:00Z', updated_at: '2026-12-08T11:00:00Z', started_at: '2026-12-08T09:00:00Z', finished_at: '2026-12-08T09:10:00Z',
  running: false, cost: { creditsUsd: 8.17, budgetUsd: 45, live: false }, delivery: 'download',
};
const text = (html: string) => html.replace(/<!-- -->/g, '');

describe('build route', () => {
  it('puts each build on the step it is on now, or as far as it got', () => {
    const at = (patch: Partial<Job>) => ROUTE_STEPS[stepOf({ ...base, ...patch })];
    expect(at({ status: 'queued', iteration: 0, last_score: null })).toBe('Waiting');
    expect(at({ status: 'cloning', iteration: 0, last_score: null })).toBe('Copying');
    expect(at({ status: 'qa_running', iteration: 0, last_score: null })).toBe('Checking');
    expect(at({ status: 'fixing' })).toBe('Fixing');
    expect(at({ status: 'converged' })).toBe('Finished');
    expect(at({ status: 'checked' })).toBe('Finished');
    expect(at({ status: 'paused', iteration: 0, last_score: null })).toBe('Waiting');
    expect(at({ status: 'paused', iteration: 2, last_score: 0.74 })).toBe('Fixing');
    expect(at({ status: 'failed', iteration: 0, last_score: null })).toBe('Copying');
    expect(at({ status: 'exhausted', iteration: 0, last_score: 0.86 })).toBe('Checking');
  });

  it('shows every build with its name, step and match, the counts per step, and a "+N" past four', () => {
    const jobs: Job[] = [
      base,
      { ...base, id: 'job_2', name: 'Running shop', status: 'cloning', running: true, iteration: 0, last_score: null },
      { ...base, id: 'job_3', name: 'Needs a look', status: 'exhausted', iteration: 0, last_score: 0.86 },
      ...Array.from({ length: 5 }, (_, n) => ({ ...base, id: `done_${n}`, name: `Done ${n}` })),
    ];
    const html = text(renderToString(createElement(BuildRoute, { jobs, onOpen: () => {} })));
    expect(html).toContain('aria-label="Open Omari Rose · Done · 93% match"');
    expect(html).toContain('aria-label="Open Running shop · Building"');
    expect(html).toContain('aria-label="Open Needs a look · Needs a look · 86% match"');
    expect(html).toMatch(/class="cs-route__bead is-now[^"]*"/);
    expect(html).toMatch(/class="cs-route__bead is-need[^"]*"/);
    // 6 finished builds: 4 shown, then "+2"; the step label counts all 6.
    expect(html).toContain('<b>+2</b>');
    expect(html).toMatch(/<span>Finished<\/span><b>6<\/b>/);
    expect(html).toMatch(/<span>Copying<\/span><b>1<\/b>/);
    for (const step of ROUTE_STEPS) expect(html).toContain(`<span>${step}</span>`);
  });

  it('shows nothing without builds', () => {
    expect(renderToString(createElement(BuildRoute, { jobs: [], onOpen: () => {} }))).toBe('');
  });

  it('sits under the hero buttons, lights up the card, and stops moving with reduce motion', () => {
    const home = readFileSync('src/factory/BuildsHome.tsx', 'utf8');
    expect(home).toContain('<BuildRoute jobs={jobs} onOpen={onOpen} />');
    expect(home).toContain('data-job={job.id}');
    const css = readFileSync('src/hosted/clean.css', 'utf8');
    expect(css).toContain('.cs-card.is-spot { box-shadow: 0 0 0 2px var(--mm-text); }');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cs-route \*, \.cs-route \*::before \{ animation: none !important; \}/);
    expect(css).toContain(":root[data-motion='off'] .cs-route *");
  });
});
