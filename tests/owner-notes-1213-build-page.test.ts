// Owner's notes 2026-12-13 (night): the build page and the Builds cards.
// - The Builds card: one chip, one line by status, one bar; the same time left as the build page.
// - The strip under the hero: every page at work, "+N more" instead of a cut word.
// - The build page: no jump on a tab or the Live activity switch, the "…" items as buttons, and a
//   page-colour mat behind the stuck "Building now" bar.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardLine, type Live } from '../src/factory/BuildsHome';
import { buildEta, rememberProgress, workingOn, workingOnText } from '../src/factory/panelModel';
import type { BuildProgress, Job } from '../src/factory/types';

const read = (file: string) => readFileSync(file, 'utf8');

const job = (over: Partial<Job> = {}): Job => ({
  id: 'job_1', name: 'Axiom', slug: 'axiom', workspace_path: '', react_url: 'https://axiom.example.com/', store_url: 'https://axiom.myshopify.com',
  prefix: 'ax', dev_theme_name: 'Axiom (draft)', autoswap: false, auto_qa: true, qa_mode: 'both', status: 'cloning', status_detail: null,
  iteration: 0, max_iterations: 5, score_threshold: 0.92, last_score: null, score_history: [], error: null,
  created_at: '2026-12-13T01:00:00Z', updated_at: '2026-12-13T02:00:00Z', started_at: '2026-12-13T01:00:00Z', finished_at: null,
  running: true, ...over,
});
const live = (over: Partial<Live> = {}): Live => ({ total: 34, done: 12, leftMs: 2 * 3_600_000, waiting: false, ...over });

describe('the Builds card line', () => {
  it('a running build: "12 of 34 pages · about 2 h left", never "page 13 of 34"', () => {
    expect(cardLine(job(), live())).toEqual({ text: '12 of 34 pages', time: 'about 2 h left', bar: 12 / 34 });
    expect(cardLine(job(), live({ total: 999, done: 987, leftMs: (123 * 60 + 45) * 60_000 }))).toMatchObject({ text: '987 of 999 pages', time: 'about 123 h 45 min left' });
    expect(cardLine(job(), live({ total: 1, done: 0, leftMs: 20_000 }))).toMatchObject({ text: '0 of 1 page', time: 'about 1 min left' });
    expect(cardLine(job(), live({ total: 1, done: 1 })).text).toBe('The page is built');
    expect(cardLine(job(), live({ done: 34 })).text).toBe('All 34 pages built');
    expect(cardLine(job(), live({ total: 0, done: 0 }))).toEqual({ text: 'Getting ready', bar: 0 });
    expect(cardLine(job(), null)).toEqual({ text: 'Getting ready', bar: 0 });
    // Waiting on the AI plan limit or on a helper: no time that would only grow.
    expect(cardLine(job(), live({ waiting: true })).time).toBeUndefined();
  });

  it('finished: the match; stopped: one word; needs you: the reason in one plain line', () => {
    expect(cardLine(job({ status: 'converged', running: false, last_score: 0.94 }), null)).toEqual({ text: '94% match · goal met', bar: 0.94, goal: 0.92 });
    expect(cardLine(job({ status: 'converged', running: false, last_score: 0.9 }), null).text).toBe('90% match · goal 92%');
    expect(cardLine(job({ status: 'canceled', running: false, last_score: 0.81 }), null)).toEqual({ text: 'Stopped by you', bar: null });
    expect(cardLine(job({ status: 'draft', running: false }), null).text).toBe('Not started yet');
    expect(cardLine(job({ status: 'blocked', running: false, status_detail: 'The check could not open your store.' }), null).text).toBe('The check could not open your store.');
  });

  it('raw AI report text ("# BLOCKED …") never shows on a card', () => {
    const raw = '# BLOCKED\n\nThe storefront answered with the password page. Steps tried: 1. …';
    expect(cardLine(job({ status: 'blocked', running: false, status_detail: raw, needs_store_password: true }), null).text).toBe('Stopped: needs your store password');
    expect(cardLine(job({ status: 'failed', running: false, status_detail: '## BLOCKED — the check could not run' }), null).text).toBe('Stopped: needs your attention');
  });

  it('the card has no step text, steps count, address, "First build", page cells, credits or "so far"', () => {
    const home = read('src/factory/BuildsHome.tsx');
    for (const gone of ['cs-cells', 'cs-foot', 'cs-note', 'First build', 'roundText', 'targetOf']) expect(home).not.toContain(gone);
    // The same smoothed time left as the build page.
    expect(home).toContain('buildEta(props.job.id, fetched, true)');
    expect(read('src/factory/BuildProgressCard.tsx')).toContain('buildEta(jobId, fetched, running)');
    const css = read('src/hosted/clean.css');
    expect(css).toMatch(/\.cs-card__chip \{ position: absolute;/);
    expect(css).toMatch(/\.cs-card__line > span:first-child \{[^}]*text-overflow: ellipsis;/);
    expect(css).toMatch(/\.cs-grid\.is-rows \.cs-card__chip \{[^}]*min-width: 96px;/);
  });
});

describe('the time left is the same on the card and the build page', () => {
  const progress = (done: number, activeMs: number): BuildProgress => ({
    step: null, planned: false, pages: [], totals: { pagesPlanned: 0, pagesStarted: 0, pagesDone: 0, sectionsPlanned: 0, sectionsBuilt: 0, changedThisRun: 0 },
    files: {}, startedAt: 0, elapsedMs: activeMs, activeMs, etaMs: null, stepTotals: { done, total: 40 },
  });

  it('one memory per build: a second reader gets the same number, and it only counts down', () => {
    const t0 = 1_000_000;
    const first = buildEta('eta_a', progress(10, 50 * 60_000), true, t0);
    expect(first).toBe(150 * 60_000);
    // The page asks a moment later with no new reading: the remembered value, not a fresh guess.
    expect(buildEta('eta_a', null, true, t0 + 1000)).toBe(first);
    // A slower pace a minute later would say 156 min; the shown time still goes down.
    const later = buildEta('eta_a', progress(10, 52 * 60_000), true, t0 + 60_000)!;
    expect(later).toBeLessThanOrEqual(first! - 60_000);
    // Not running: no time, and the memory is gone.
    expect(buildEta('eta_a', progress(10, 50 * 60_000), false, t0)).toBeNull();
    expect(buildEta('eta_a', null, true, t0)).toBeNull();
  });

  it('the last reading stays until a new one comes (no empty box after a tab switch)', () => {
    const reading = progress(3, 60_000);
    expect(rememberProgress('mem_a', null)).toBeNull();
    expect(rememberProgress('mem_a', reading)).toBe(reading);
    expect(rememberProgress('mem_a', null)).toBe(reading);
  });
});

describe('the strip under the hero: every page at work', () => {
  it('lists every page, ends a long list in "+N more", and keeps other work as it is', () => {
    const two = workingOn('Building page: Home · Building page: Services (16 of 73 steps done)');
    expect(two).toEqual({ pages: ['Home', 'Services'], shown: 2, other: [] });
    expect(workingOnText(two)).toBe('Building pages: Home, Services');
    const twelve = ['Home', 'Services', 'About', 'Journal', 'Contact', 'Pricing', 'Team', 'Careers', 'Studio', 'Work', 'Case study', 'Process'];
    const many = workingOn(twelve.map((name) => `Building page: ${name}`).join(' · '), 22);
    expect(many.pages).toHaveLength(12);
    expect(many.pages.slice(0, many.shown).join(', ')).toBe('Home, Services, About');
    // At least one name, even in a tiny strip; the same page twice counts once.
    expect(workingOn('Building page: Collections · Building page: Collections', 4)).toEqual({ pages: ['Collections'], shown: 1, other: [] });
    expect(workingOn('Planning the pages')).toEqual({ pages: [], shown: 0, other: ['Planning the pages'] });
    expect(workingOnText(workingOn('Building page: Home'))).toBe('Building page: Home');
    const home = read('src/factory/BuildsHome.tsx');
    expect(home).toContain('className="cs-live__more">+{more} more</span>');
    expect(home).not.toContain("split(' · ')[0]");
  });
});

describe('the build page', () => {
  const detail = read('src/factory/JobDetail.tsx');
  const css = read('src/factory/build-panel.css');

  it('the "…" items are buttons next to Storefront · Admin · Themes; "…" stays only for developer tools', () => {
    for (const label of ['Storefront', 'Admin', 'Themes', 'Preview draft theme', 'Open website', 'Download theme zip', 'Copy build link', 'Open project folder']) expect(detail).toContain(`<b>${label}`);
    expect(detail).toMatch(/\{devMode && \(\s*<DropdownMenu\s+label="Developer tools"/);
    expect(detail).not.toContain("label: 'Open website'");
    // The row also shows for a theme zip build (no store links there).
    expect(detail).toMatch(/<div className="jd-links">\s*\{!download && <>/);
    expect(css).toContain('.mm-jd-head:not(:has(> .mm-jd-head__match)) > .mm-jd-head__who { grid-column: span 2; }');
  });

  it('no sideways jump, a short fade, and a Live activity feed that grows in place under a switch that stays put', () => {
    expect(css).toContain('.glass-main:has(.bpage) { scrollbar-gutter: stable; }');
    expect(detail).toContain("document.documentElement.dataset.motion === 'off'");
    expect(detail).toMatch(/duration: 180,/);
    expect(detail).toContain('<div className={`jd-fold${on ? \' is-open\' : \'\'}`} aria-hidden={!on}>');
    expect(css).toMatch(/\.jd-fold \{ display: grid; grid-template-rows: 0fr;[^}]*transition: grid-template-rows \.2s/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.jd-fold, \.jd-fold__inner \{ transition: none; \} \}/);
    expect(css).toContain(":root[data-motion='off'] :is(.jd-fold, .jd-fold__inner) { transition: none; }");
    // The page keeps its height under the pointer: measured before an earlier hold is let go.
    expect(detail).toMatch(/let held = Math\.min\(box\.offsetHeight, onScreen\(\)\);\s+heldPages\.get\(box\)\?\.\(\);/);
    expect(detail).toContain('release.current = holdPageHeight(self.current);');
  });

  it('the stuck "Building now" bar sits on a page-colour mat that covers its corners and 10 px under it', () => {
    expect(css).toMatch(/\.bpage-main > \.jd-bar \{ position: sticky;[^}]*border-color: transparent; background: transparent; \}/);
    expect(css).toMatch(/\.bpage-main > \.jd-bar::before \{ content: ''; position: absolute; top: -15px; right: -4px; bottom: -10px; left: -4px; z-index: -1; background: var\(--mm-bg/);
    expect(css).toMatch(/\.bpage-main > \.jd-bar::after \{ content: ''; position: absolute; inset: -1px; z-index: -1; border: 1px solid var\(--border, #e3e6ee\); border-radius: 12px;/);
  });
});

// The agent's open fault: with 12 pages at work, "Building now" and the dark panel listed
// "Building page: X" 12 times (about 5 lines at 1000 px).
describe('the status line stays short with many pages at work', async () => {
  const { shortWorkText } = await import('../src/factory/panelModel');
  it('names the pages once, with "+N more" past the budget, and keeps the step count', () => {
    const twelve = ['Home', 'Services', 'About', 'Journal', 'Contact', 'Pricing', 'Team', 'Careers', 'Studio', 'Work', 'Case study', 'Process'].map((name) => `Building page: ${name}`).join(' · ');
    expect(shortWorkText(`${twelve} (4 of 73 steps done)`)).toBe('Building 12 pages: Home, Services, About, Journal, Contact +7 more (4 of 73 steps done)');
    expect(shortWorkText('Building page: Home · Building page: Services')).toBe('Building 2 pages: Home, Services');
  });
  it('leaves one page and other text as they are', () => {
    expect(shortWorkText('Building page: Home')).toBe('Building page: Home');
    expect(shortWorkText('Setting up the theme')).toBe('Setting up the theme');
    expect(shortWorkText('')).toBe('');
  });
});
