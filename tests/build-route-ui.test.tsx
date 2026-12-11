// The hero's build route (src/factory/BuildRoute.tsx, owner 2026-12-08: "add animations here,
// interactive animation here"): every build on the step it is on now. Server render, no browser.
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BuildRoute, ROUTE_STEPS, countedAt, onRoute, stepOf } from '../src/factory/BuildRoute';
import { STATUS_META, isBuilding, type Job } from '../src/factory/types';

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
    expect(at({ status: 'paused', iteration: 2, last_score: 0.74 })).toBe('Checking');
    expect(at({ status: 'failed', iteration: 0, last_score: null })).toBe('Copying');
    expect(at({ status: 'exhausted', iteration: 0, last_score: 0.86 })).toBe('Checking');
    // A check that could not run (the store password page) leaves no score: still Checking.
    expect(at({ status: 'blocked', iteration: 5, last_score: null })).toBe('Checking');
  });

  it('the owner\'s builds on 2026-12-11: one needs you at Checking, the stopped ones are off the route, no "Fixing 3"', () => {
    const jobs: Job[] = [
      { ...base, id: 'wc1', name: 'WC1', status: 'blocked', iteration: 5, last_score: null, score_history: [] },
      { ...base, id: 'warriors', name: 'Warriors Council', status: 'canceled', iteration: 4, last_score: 0.35 },
      { ...base, id: 'omari', name: 'Omari`', status: 'canceled', iteration: 5, last_score: null, score_history: [] },
      { ...base, id: 'wc', name: 'WC', status: 'converged', iteration: 1, last_score: 1 },
    ];
    const html = text(renderToString(createElement(BuildRoute, { jobs, onOpen: () => {} })));
    expect(html).toContain('aria-label="Open WC1 · Paused, needs you"');
    expect(html).toContain('aria-label="Open WC · Done · 100% match"');
    expect(html).not.toContain('Warriors Council');
    expect(html).not.toContain('Omari`');
    expect(html).toMatch(/<span>Fixing<\/span><\/li>/); // no number: nothing is fixing
    expect(html).toMatch(/<span>Checking<\/span><\/li>/); // WC1 sits there, amber, but is not counted
    expect(html).toMatch(/<span>Finished<\/span><b>1<\/b>/);
  });

  it('a "+N" over 99 says "99+", so it fits the circle; the step still counts them all', () => {
    const jobs: Job[] = Array.from({ length: 999 }, (_, n) => ({ ...base, id: `done_${n}`, name: `Done ${n}` }));
    const html = text(renderToString(createElement(BuildRoute, { jobs, onOpen: () => {} })));
    expect(html).toContain('<b>99+</b>');
    expect(html).toMatch(/<span>Finished<\/span><b>999<\/b>/);
    const css = readFileSync('src/hosted/clean.css', 'utf8');
    expect(css).toMatch(/\.cs-route__track \{[^}]*container-type: inline-size/);
    expect(css).toContain('* var(--spread)) 0;');
  });

  it('only stopped builds: no route at all', () => {
    const jobs: Job[] = [{ ...base, status: 'canceled' }, { ...base, id: 'job_2', status: 'canceled', iteration: 0, last_score: null }];
    expect(renderToString(createElement(BuildRoute, { jobs, onOpen: () => {} }))).toBe('');
  });

  it('100 simulated builds in every state: the numbers only count builds that are really there now', () => {
    const statuses = Object.keys(STATUS_META) as Job['status'][];
    let seed = 7;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed / 2 ** 31; };
    for (let run = 0; run < 20; run++) {
      const jobs: Job[] = Array.from({ length: 100 }, (_, n) => {
        const status = statuses[Math.floor(rand() * statuses.length)];
        const iteration = rand() < 0.4 ? 0 : 1 + Math.floor(rand() * 10);
        const last_score = rand() < 0.5 ? null : Math.round(rand() * 100) / 100;
        return { ...base, id: `sim_${run}_${n}`, name: `Sim ${n}`, status, iteration, last_score, running: rand() < 0.05 };
      });
      for (const job of jobs) {
        const step = stepOf(job);
        if (ROUTE_STEPS[step] === 'Fixing') expect(job.status).toBe('fixing');
        if (ROUTE_STEPS[step] === 'Finished') expect(['converged', 'checked']).toContain(job.status);
      }
      const html = text(renderToString(createElement(BuildRoute, { jobs, onOpen: () => {} })));
      const shown = jobs.filter(onRoute);
      // At most 3 pictures and a "+N" per step (the spacing in clean.css is worked out for that).
      expect((html.match(/class="cs-route__bead /g) ?? []).length).toBeLessThanOrEqual(ROUTE_STEPS.length * 4);
      ROUTE_STEPS.forEach((name, step) => {
        const expected = shown.filter((job) => stepOf(job) === step && countedAt(job, step)).length;
        const label = html.match(new RegExp(`<span>${name}</span>(?:<b>(\\d+)</b>)?</li>`));
        expect(Number(label?.[1] ?? 0)).toBe(expected);
        if (step > 0 && step < ROUTE_STEPS.length - 1) expect(expected).toBe(shown.filter((job) => stepOf(job) === step && isBuilding(job)).length);
      });
      for (const job of jobs.filter((entry) => entry.status === 'canceled')) expect(html).not.toContain(`data-tip="${job.name} · Stopped by you`);
    }
  });

  it('shows every build with its name, step and match, the counts per step, and a "+N" past three', () => {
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
    // 6 finished builds: 3 shown, then "+3"; the step label counts all 6.
    expect(html).toContain('<b>+3</b>');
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
