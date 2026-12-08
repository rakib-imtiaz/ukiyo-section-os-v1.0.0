// Build pipeline fixes from the 2026-11-29 "before" test build: sessions stopped after their
// completion file count as finished, parallel sessions share the build's budget, the check reports
// its progress, a stopped theme-zip build still gets its zip, the activity log shows real file
// names, and "It's fine" keys agree between the check scripts and the server.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { finishedResult, holdSessionSlot, sessionBudget, sessionReserveUsd } from '../server/factory/runner';
import { checkEtaMin } from '../server/factory/qa';
import { dedupeActivity, hostedActivityText } from '../server/factory/customer-text';
import { issueKey as serverIssueKey } from '../server/factory/accepted-issues';
import { finishDownloadBuild } from '../server/factory/build-stores';
import { db } from '../server/db';
import { encrypt } from '../server/security';
// @ts-expect-error — plain-JS workspace template
import { issueKey as checkIssueKey, templateTitle, isAcceptedIssue } from '../templates/factory/qa/qa-shared.mjs';

describe('a session the factory stops after its completion file', () => {
  const aborted = { type: 'result', subtype: 'error_during_execution', is_error: true, result: 'Next I will spot-check the links.', themebot: { status: 'aborted' } };
  it('counts as finished (Usage page, logs), with a trace that it was stopped', () => {
    expect(finishedResult(aborted, true)).toMatchObject({ is_error: false, subtype: 'success', stopped_after_finish: true, themebot: { status: 'success' } });
  });
  it('reads the engine block under its new name "manasites" too (engine output since 2026-12-06)', () => {
    const current = { ...aborted, themebot: undefined, manasites: { status: 'aborted', tier: 'sonnet' } };
    expect(finishedResult(current, true)).toMatchObject({ is_error: false, subtype: 'success', stopped_after_finish: true, manasites: { status: 'success', tier: 'sonnet' } });
    expect(finishedResult(current, true)).not.toHaveProperty('themebot.status');
    const budget = { ...current, manasites: { status: 'budget' } };
    expect(finishedResult(budget, true)).toBe(budget);
  });
  it('stays an error when the factory did not stop it after a completion file, or on a budget stop', () => {
    expect(finishedResult(aborted, false)).toBe(aborted);
    const budget = { ...aborted, themebot: { status: 'budget' } };
    expect(finishedResult(budget, true)).toBe(budget);
    const assistant = { type: 'assistant', message: {} };
    expect(finishedResult(assistant, true)).toBe(assistant);
  });
});

describe('sessions of one build side by side share its budget', () => {
  it('a session that starts while others run holds back one reserve per other session', () => {
    expect(sessionBudget(20, 0)).toBe(20);
    expect(sessionReserveUsd(20)).toBe(0.8);
    expect(sessionBudget(20, 1)).toBe(19.2);
    expect(sessionReserveUsd(5)).toBe(0.2);
    expect(sessionBudget(5, 2)).toBe(4.6);
    expect(sessionBudget(0.3, 2)).toBe(0);
  });
  it('counts running sessions per build and frees the count once', () => {
    const first = holdSessionSlot('job-budget-a');
    const second = holdSessionSlot('job-budget-a');
    const other = holdSessionSlot('job-budget-b');
    expect([first.others, second.others, other.others]).toEqual([0, 1, 0]);
    second.release(); second.release();
    expect(holdSessionSlot('job-budget-a').others).toBe(1);
    first.release(); other.release();
  });
  it('two pages at once stay within one request of the cap (simulated ledger)', () => {
    // Both sessions check the ledger before each request, at the same moment, as the engine does.
    // In cents, so the sums are exact.
    const cap = 500; const request = 30;
    const run = (caps: number[]) => {
      let spent = 0;
      for (let round = 0; round < 100; round++) {
        const going = caps.filter((limit) => spent < limit);
        if (!going.length) break;
        spent += going.length * request;
      }
      return spent;
    };
    const before = run([cap, cap]);
    const after = run([cap, Math.round(sessionBudget(cap / 100, 1) * 100)]);
    expect(before).toBeGreaterThan(cap + request);   // the old overshoot: two requests
    expect(after).toBeLessThanOrEqual(cap + request);
  });
});

describe('check progress for the build page', () => {
  it('estimates minutes left from the pages done so far, plus the click test still to come', () => {
    const start = 1_000_000;
    // 4 of 16 pages compared in 80 s: 20 s a page, 12 left = 4 min, plus 16 × 15 s of clicks = 4 min.
    expect(checkEtaMin({ stage: 'sections', done: 4, total: 16, startedAt: start, updatedAt: start + 80_000 }, true)).toBe(8);
    expect(checkEtaMin({ stage: 'sections', done: 4, total: 16, startedAt: start, updatedAt: start + 80_000 }, false)).toBe(4);
    expect(checkEtaMin({ stage: 'clicks', done: 0, total: 16, startedAt: start, updatedAt: start }, false)).toBe(4);
    expect(checkEtaMin({ stage: 'clicks', done: 16, total: 16, startedAt: start, updatedAt: start + 60_000 }, false)).toBe(1);
  });
});

describe('the live activity online', () => {
  it('shows commands and errors with their real file names', () => {
    expect(hostedActivityText('$ node qa/scratch/files.mjs')).toBe('$ node qa/scratch/files.mjs');
    expect(hostedActivityText('grep: qa/state/handles.json: No such file or directory')).toBe('grep: qa/state/handles.json: No such file or directory');
    expect(hostedActivityText('$ env ONLY=sections/a.liquid node push.mjs --model claude-opus-5-5')).toBe('$ env ONLY=sections/a.liquid node push.mjs --model AI engine');
    // The best-known notes keep their plain names.
    expect(hostedActivityText('Read qa/state/inventory.json before changing it.')).toBe('Read the page plan before changing it.');
  });
  it('drops the same line repeated in the same second', () => {
    const events = [
      { at: 1000, text: 'Saved build notes' }, { at: 1200, text: 'Saved build notes' }, { at: 1900, text: 'Saved build notes' },
      { at: 2100, text: 'Saved build notes' }, { at: 2200, text: 'Writing sections/a.liquid' }, { at: 2300, text: 'Saved build notes' },
    ];
    expect(dedupeActivity(events).map((entry) => entry.at)).toEqual([1000, 2100, 2200, 2300]);
  });
});

describe('"It\'s fine" keys', () => {
  const issues = [
    { kind: 'text_drift', page: '/product/fig-leaf', title: '"Fig Leaf" text drifts from React (42% match)' },
    { kind: 'missing_section', page: '/about', title: 'Missing section: "Visit the workshop" (band 3 of 3)' },
    { kind: 'missing_interaction', page: '/', title: 'Missing on Shopify: button "Search" (header) — on every page' },
  ];
  it('the check scripts and the server compute the same key', () => {
    for (const issue of issues) expect(checkIssueKey(issue)).toBe(serverIssueKey(issue));
  });
  it('a key stays the same when the score in the title changes', () => {
    expect(checkIssueKey({ ...issues[0], title: '"Fig Leaf" text drifts from React (77% match)' })).toBe(checkIssueKey(issues[0]));
  });
  it('accepting the merged template issue accepts it on every page of the template', () => {
    const group = { template: 'product', size: 10, first: '/product/amber-hour' };
    const perPage = { kind: 'missing_section', page: '/product/fig-leaf', title: 'Missing section: "Care guide" (band 2 of 2)' };
    const merged = { kind: 'missing_section', page: group.first, title: templateTitle('Missing section: "Care guide" (band 2 of 2)', 9, 'product') };
    const accepted = new Set([serverIssueKey(merged)]);
    expect(isAcceptedIssue(perPage, accepted, group)).toBe(true);
    expect(isAcceptedIssue(perPage, accepted, null)).toBe(false);
  });
});

describe('a theme-zip build that stops', () => {
  let tmp: string;
  beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'tb-stop-export-')); });
  afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

  async function downloadJob(name: string, status: string, built: boolean) {
    const workspace = path.join(tmp, name);
    if (built) {
      await mkdir(path.join(workspace, 'qa', 'state'), { recursive: true });
      await writeFile(path.join(workspace, 'qa', 'state', 'theme.json'), JSON.stringify({ dev_theme_id: 123 }));
    }
    const job = await db.createFactoryJob({ name, slug: `${name}-${Math.random().toString(36).slice(2, 8)}`, workspace_path: workspace, react_url: 'https://example.com', store_url: 'https://pending-build-store.invalid', client_id_cipher: encrypt(''), client_secret_cipher: encrypt(''), storefront_password_cipher: null, prefix: 'st', dev_theme_name: `${name} (dev)`, autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, delivery: 'download' });
    await db.upsertBuildStore({ label: name, shop_domain: `${name}-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id: 'c'.repeat(32), client_secret_cipher: encrypt('shpss_test'), storefront_password_cipher: null });
    expect(await db.leaseBuildStore(job.id)).toBeTruthy();
    return (await db.updateFactoryJob(job.id, { status }))!;
  }

  it('exports "what was built so far" before the build store is freed (Stop, blocked, budget)', async () => {
    for (const status of ['canceled', 'blocked', 'paused']) {
      const job = await downloadJob(`stopped-${status}`, status, true);
      const calls: Array<{ partial: boolean; leased: boolean }> = [];
      await finishDownloadBuild(job, async (exported, options) => { calls.push({ partial: options.partial, leased: Boolean(await db.buildStoreForJob(exported.id)) }); });
      expect(calls).toEqual([{ partial: true, leased: true }]);
      expect(await db.buildStoreForJob(job.id)).toBeFalsy();
    }
  });
  it('a finished build exports the full theme; a build with nothing built exports nothing', async () => {
    const finished = await downloadJob('finished', 'converged', true);
    const calls: boolean[] = [];
    await finishDownloadBuild(finished, async (_job, options) => { calls.push(options.partial); });
    const empty = await downloadJob('empty', 'canceled', false);
    await finishDownloadBuild(empty, async (_job, options) => { calls.push(options.partial); });
    expect(calls).toEqual([false]);
    expect(await db.buildStoreForJob(empty.id)).toBeFalsy();
  });
  it('a build queued again at once (Resume) keeps its store', async () => {
    const job = await downloadJob('resumed', 'queued', true);
    let exported = false;
    await finishDownloadBuild(job, async () => { exported = true; });
    expect(exported).toBe(false);
    expect(await db.buildStoreForJob(job.id)).toBeTruthy();
  });
});
