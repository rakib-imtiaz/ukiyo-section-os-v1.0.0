// Build speed on the build card + "AI busy" is not a plan limit + limit stops go on by themselves
// (owner 2026-12-15: "build the speed chip and fixes"; research report
// _deliverables/2026-12-15_build-speed-research/).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUSY_SLOWDOWN_MS, clampSpeed, effectiveSpeed, memoryAdvice, noteBusy, readBuildSpeed, resetBuildSpeedState, slowedUntil, speedWake, writeBuildSpeed } from '../server/factory/build-speed';
import { busyRetryEvent, limitDetail, limitKind, resetTimeFromText } from '../server/factory/runner';
import { FactoryScheduler, isBusyStop, limitOpensAt } from '../server/factory/scheduler';
import { BUSY_RETRIES, busyStopText, busyWaitMs } from '../server/factory/convergence';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { updateFactorySettings } from '../server/factory/settings';
import { plainDetail } from '../src/factory/types';
import { memoryNote, timeAt } from '../src/factory/SpeedChip';

const read = (file: string) => readFileSync(path.join(__dirname, '..', file), 'utf8');
const GB = 2 ** 30;

describe('build speed (build-speed.ts)', () => {
  let dir: string;
  beforeEach(() => { resetBuildSpeedState(); dir = mkdtempSync(path.join(os.tmpdir(), 'speed-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps 1 to 4 pages and saves the speed in the build folder', async () => {
    expect([clampSpeed(0), clampSpeed(1), clampSpeed(3.4), clampSpeed(9), clampSpeed('x')]).toEqual([2, 1, 3, 4, 2]);
    expect(await readBuildSpeed(dir)).toBeNull();
    expect(await writeBuildSpeed(dir, 'job-a', 3)).toBe(3);
    expect(await readBuildSpeed(dir)).toBe(3);
    expect(JSON.parse(readFileSync(path.join(dir, 'factory', 'speed.json'), 'utf8')).pages).toBe(3);
  });

  it('gives the speed this computer has the memory for (7.4 GB → 2, 12 GB → 3, 16 GB → 4)', () => {
    expect(memoryAdvice(7.4 * GB)).toMatchObject({ totalGb: 7.4, recommended: 2 });
    expect(memoryAdvice(12 * GB).recommended).toBe(3);
    expect(memoryAdvice(15.7 * GB).recommended).toBe(4);
  });

  it('runs one page fewer for 10 minutes while the AI engine is busy, never under 1', () => {
    const now = 1_000_000;
    expect(effectiveSpeed(3, 'job-b', now)).toBe(3);
    expect(noteBusy('job-b', now)).toBe(true);
    expect(noteBusy('job-b', now + 1000)).toBe(false); // already slowed
    expect(effectiveSpeed(3, 'job-b', now + 5_000)).toBe(2);
    expect(effectiveSpeed(1, 'job-b', now + 5_000)).toBe(1);
    expect(slowedUntil('job-b', now + 1000 + BUSY_SLOWDOWN_MS + 1)).toBeNull();
    expect(effectiveSpeed(3, 'job-b', now + 1000 + BUSY_SLOWDOWN_MS + 1)).toBe(3);
  });

  it('wakes the step loop when the speed changes', async () => {
    const wake = speedWake('job-c');
    let woke = false;
    void wake.promise.then(() => { woke = true; });
    await writeBuildSpeed(dir, 'job-c', 4);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(woke).toBe(true);
  });
});

describe('"AI busy" is not the plan limit (runner.ts)', () => {
  it('sorts the AI program\'s own error lines', () => {
    expect(limitKind('{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}')).toBe('busy');
    expect(limitKind('API Error: Repeated 529 Overloaded errors')).toBe('busy');
    expect(limitKind('Request rejected (429) · too many requests')).toBe('busy');
    expect(limitKind('rate_limit_error: Number of request tokens has exceeded your per-minute rate limit')).toBe('busy');
    expect(limitKind('You\'ve hit your session limit · resets 3:45pm')).toBe('plan');
    expect(limitKind('You\'ve hit your weekly limit · resets Mon 12:00am')).toBe('plan');
    expect(limitKind('You\'ve hit your Opus limit · resets 9pm')).toBe('plan');
    expect(limitKind('Claude AI usage limit reached|1765900000')).toBe('plan');
    expect(limitKind('Your credit balance is too low to access the Anthropic API.')).toBe('plan');
    expect(limitKind('The page respects rate limits and shows 429 pages')).toBeNull();
  });

  it('reads Claude Code\'s retry notes for 429 / 529 as busy, never as a stop', () => {
    expect(busyRetryEvent({ type: 'system', subtype: 'api_retry', error_status: 529, error: 'overloaded' })).toBe(true);
    expect(busyRetryEvent({ type: 'system', subtype: 'api_retry', error_status: 429, error: 'rate_limit' })).toBe(true);
    expect(busyRetryEvent({ type: 'system', subtype: 'api_retry', error_status: 500, error: 'server_error' })).toBe(false);
    expect(busyRetryEvent({ type: 'assistant' })).toBe(false);
  });

  it('reads the reset time from the limit line (this computer\'s time)', () => {
    const now = new Date(2026, 11, 15, 14, 0, 0).getTime(); // Tue 15 Dec 2026, 2:00 pm
    expect(new Date(resetTimeFromText('You\'ve hit your session limit · resets 3:45pm', now)!)).toEqual(new Date(2026, 11, 15, 15, 45, 0));
    expect(new Date(resetTimeFromText('resets 9am (Asia/Dhaka)', now)!)).toEqual(new Date(2026, 11, 16, 9, 0, 0));
    expect(new Date(resetTimeFromText('You\'ve hit your weekly limit · resets Mon 12:00am', now)!)).toEqual(new Date(2026, 11, 21, 0, 0, 0));
    expect(resetTimeFromText('You\'ve hit your session limit', now)).toBeNull();
    expect(limitDetail('You\'ve hit your session limit · resets 3:45pm', null)).toMatch(/^AI plan limit reached — resets at \d{4}-\d{2}-\d{2}T/);
  });

  it('a busy step waits 1, 2, then 4 minutes and runs again in its place; then the build stops and goes on later', () => {
    expect(BUSY_RETRIES).toBe(3);
    expect([1, 2, 3].map(busyWaitMs)).toEqual([60_000, 120_000, 240_000]);
    const text = busyStopText(Date.UTC(2026, 11, 15, 10, 0));
    expect(text).toBe('AI engine busy — tries again at 2026-12-15T10:15:00.000Z');
    expect(isBusyStop(text)).toBe(true);
    expect(limitOpensAt(text)).toBe(Date.UTC(2026, 11, 15, 10, 15));
    const source = read('server/factory/convergence.ts');
    expect(source).toMatch(/ai_busy: 'usage_limit'/);                  // the Cloud keeps both of the step's tries
    expect(source).toMatch(/result\.outcome === 'ai_busy' && attempt <= BUSY_RETRIES/);
    expect(source).toMatch(/limit = await slotLimit\(\);[\s\S]{0,400}while \(!stop/); // read again before filling free slots
    expect(source).toMatch(/speedWake\(job\.id\)/);
  });

  it('says what happens in plain words', () => {
    expect(plainDetail('AI engine busy — tries again at 2026-12-15T10:15:00.000Z')).toMatch(/^Paused: the AI engine is busy right now\. The build tries again by itself at .+\.$/);
    expect(plainDetail('AI engine busy — press Resume in a few minutes')).toBe('Paused: the AI engine is busy right now. Press Resume in a few minutes.');
  });
});

describe('a limit stop goes on by itself (scheduler.ts)', () => {
  beforeEach(async () => {
    await updateFactorySettings({ concurrency: 2, launchStaggerSec: 0 });
    for (const job of await db.listFactoryJobs()) await db.deleteFactoryJob(job.id);
  });
  const jobInput = (suffix: string) => ({
    name: `Speed ${suffix}`, slug: `speed_${suffix}`, workspace_path: `C:/tmp/factory/speed_${suffix}`,
    react_url: 'https://example.com', store_url: `https://speed-${suffix}.myshopify.com`,
    client_id_cipher: encrypt('a'.repeat(32)), client_secret_cipher: encrypt('shpss_x'), storefront_password_cipher: null,
    prefix: 'sp', dev_theme_name: 'dev', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright',
    max_iterations: 5, score_threshold: 0.92,
  });

  it('queues the stopped build a minute after the limit opens, only if nothing changed', async () => {
    const started: string[] = [];
    const scheduler = new FactoryScheduler(async (jobId) => { started.push(jobId); });
    const detail = `AI engine busy — tries again at ${new Date(Date.now() - 61_000).toISOString()}`;
    const same = await db.createFactoryJob(jobInput(`a${Math.random().toString(36).slice(2, 6)}`));
    await db.updateFactoryJob(same.id, { status: 'blocked', status_detail: detail });
    const changed = await db.createFactoryJob(jobInput(`b${Math.random().toString(36).slice(2, 6)}`));
    await db.updateFactoryJob(changed.id, { status: 'blocked', status_detail: detail });
    scheduler.resumeWhenOpen(same.id, detail);
    scheduler.resumeWhenOpen(changed.id, detail);
    await db.updateFactoryJob(changed.id, { status: 'paused', status_detail: 'Paused by user — press Retry to resume' });
    await new Promise((resolve) => setTimeout(resolve, 1_300));
    expect((await db.getFactoryJob(same.id))?.status).not.toBe('blocked');
    expect((await db.getFactoryJob(changed.id))?.status).toBe('paused');
  });

  it('never resumes a stop from long ago, or one without a time', () => {
    const scheduler = new FactoryScheduler(async () => {});
    const timers = (scheduler as unknown as { jobResumeTimers: Map<string, unknown> }).jobResumeTimers;
    scheduler.resumeWhenOpen('old', `AI plan limit reached — resets at ${new Date(Date.now() - 3 * 3_600_000).toISOString()}`);
    scheduler.resumeWhenOpen('none', 'Usage limit reached — retry later');
    expect(timers.size).toBe(0);
  });
});

describe('the speed chip (SpeedChip.tsx) and where it is', () => {
  it('marks speeds this computer has no memory for', () => {
    const memory = memoryAdvice(7.4 * GB);
    expect(memoryNote(2, memory).level).toBe('ok');
    expect(memoryNote(3, memory)).toEqual({ level: 'warn', text: 'Needs 12 GB memory · this computer has 7.4 GB' });
    expect(memoryNote(4, memory)).toEqual({ level: 'off', text: 'Needs 16 GB memory · this computer has 7.4 GB' });
    expect(memoryNote(4, memoryAdvice(16 * GB)).level).toBe('ok');
  });

  it('shows this build\'s time at each speed', () => {
    const hours4 = 4 * 3_600_000;
    expect(timeAt(hours4, 2, 4)).toBe('about 2 h 0 min');
    expect(timeAt(hours4, 2, 1)).toBe('about 8 h 0 min');
    expect(timeAt(null, 2, 3)).toBeNull();
  });

  it('sits on the build card (desktop), on the review screen, and is not a web route', () => {
    const card = read('src/factory/BuildProgressCard.tsx');
    expect(card).toMatch(/!isHosted\(\) && \(running \|\| SPEED_STATUSES\.has\(job\.status\)\) \? <SpeedChip/);
    expect(read('src/factory/BuildMapConsole.tsx')).toMatch(/\{countersEnd\}/);
    const wizard = read('src/factory/NewJobWizard.tsx');
    expect(wizard).toMatch(/step === 2 && !hosted && <SpeedPicker/);
    expect(wizard).toMatch(/!hosted && speedPages \? \{ pageConcurrency: speedPages \}/);
    const routes = read('server/factory/routes.ts');
    expect(routes).toMatch(/router\.put\('\/jobs\/:id\/speed'/);
    const hostedRoutes = routes.slice(routes.indexOf('const HOSTED_ROUTES'), routes.indexOf('];', routes.indexOf('const HOSTED_ROUTES')));
    expect(hostedRoutes).not.toMatch(/speed/);
  });
});
