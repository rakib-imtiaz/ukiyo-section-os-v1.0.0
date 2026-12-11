// The time a build really ran (owner 2026-12-09: "99 hours?!" on a card whose build sat paused for days).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeRunMs } from '../server/factory/run-time';
import { estimateLeftMs } from '../src/factory/panelModel';
import { runDurationMs, type BuildProgress } from '../src/factory/types';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.parse('2026-12-04T10:00:00.000Z');
const at = (ms: number) => new Date(T0 + ms).toISOString();

describe('activeRunMs (server)', () => {
  it('adds up the sessions and leaves out the days in between', () => {
    const job = { started_at: at(0), finished_at: at(99 * HOUR + 26 * MIN), updated_at: at(99 * HOUR + 26 * MIN) };
    const sessions = [
      { started_at: at(0), finished_at: at(1 * HOUR) }, // the build, until the AI plan limit
      { started_at: at(97 * HOUR), finished_at: at(98 * HOUR) }, // resumed days later
      { started_at: at(99 * HOUR), finished_at: at(99 * HOUR + 20 * MIN) }, // one check
    ];
    expect(activeRunMs(job, sessions, { running: false })).toBe(2 * HOUR + 20 * MIN);
  });

  it('a session cut off by a server restart ends where the next one starts', () => {
    const job = { started_at: at(0), finished_at: at(3 * HOUR), updated_at: at(3 * HOUR) };
    const sessions = [{ started_at: at(0), finished_at: null }, { started_at: at(40 * MIN), finished_at: at(1 * HOUR) }];
    expect(activeRunMs(job, sessions, { running: false })).toBe(1 * HOUR);
  });

  it('the session that runs now counts up to now; a last open one that does not run ends with the build', () => {
    const sessions = [{ started_at: at(0), finished_at: at(10 * MIN) }, { started_at: at(2 * HOUR), finished_at: null }];
    const running = { started_at: at(0), finished_at: null, updated_at: at(2 * HOUR) };
    expect(activeRunMs(running, sessions, { running: true, now: T0 + 2 * HOUR + 5 * MIN })).toBe(15 * MIN);
    const failed = { started_at: at(0), finished_at: at(2 * HOUR + 30 * MIN), updated_at: at(50 * HOUR) };
    expect(activeRunMs(failed, sessions, { running: false })).toBe(40 * MIN);
  });

  it('counts only the current build (a Rebuild resets the start) and overlaps once', () => {
    const job = { started_at: at(10 * HOUR), finished_at: at(12 * HOUR), updated_at: at(12 * HOUR) };
    const sessions = [
      { started_at: at(0), finished_at: at(5 * HOUR) }, // the build before the Rebuild
      { started_at: at(10 * HOUR), finished_at: at(11 * HOUR) },
      { started_at: at(10 * HOUR + 30 * MIN), finished_at: at(11 * HOUR + 30 * MIN) },
    ];
    expect(activeRunMs(job, sessions, { running: false })).toBe(90 * MIN);
  });

  it('reads Postgres Date objects too; no start or no session means no figure', () => {
    const job = { started_at: new Date(T0), finished_at: new Date(T0 + HOUR), updated_at: new Date(T0 + HOUR) };
    expect(activeRunMs(job, [{ started_at: new Date(T0), finished_at: new Date(T0 + 25 * MIN) }], { running: false })).toBe(25 * MIN);
    expect(activeRunMs({ started_at: null, finished_at: null, updated_at: at(0) }, [], { running: false })).toBeNull();
    // No session saved (an old build): no figure, the card keeps start → end.
    expect(activeRunMs({ ...job, started_at: new Date(T0) }, [], { running: false })).toBeNull();
  });
});

describe('the card and the build page', () => {
  const job = { status: 'canceled' as const, running: false, started_at: at(0), created_at: at(0), finished_at: at(99 * HOUR + 26 * MIN), updated_at: at(99 * HOUR + 26 * MIN) };

  it('the card shows the server figure; an older server without it keeps start → end', () => {
    expect(runDurationMs({ ...job, run_ms: 2 * HOUR + 20 * MIN })).toBe(2 * HOUR + 20 * MIN);
    expect(runDurationMs({ ...job, run_ms: 0 })).toBe(0);
    expect(runDurationMs(job)).toBe(99 * HOUR + 26 * MIN);
  });

  it('time left is paced on the real run time, not on the days paused', () => {
    const progress = { stepTotals: { total: 10, done: 5 }, elapsedMs: 90 * HOUR, activeMs: 1 * HOUR, etaMs: null } as unknown as BuildProgress;
    expect(estimateLeftMs(progress)).toBe(1 * HOUR);
    expect(estimateLeftMs({ ...progress, activeMs: undefined } as BuildProgress)).toBe(90 * HOUR);
  });

  it('the routes send the figure; the build page timer and the server pace use it', () => {
    const routes = readFileSync('server/factory/routes.ts', 'utf8');
    const map = readFileSync('src/factory/buildMap.ts', 'utf8');
    expect(routes).toMatch(/run_ms: activeRunMs\(job, sessions\.get\(job\.id\) \?\? \[\], \{ running: factoryScheduler\.isRunning\(job\.id\) \}\)/);
    // Since 2026-12-11 the build detail also carries the cost estimate: `shown` is publicJob(...).
    expect(routes).toMatch(/const shown = publicJob\(job, costs\.get\(job\.id\)\);/);
    expect(routes).toMatch(/\{ \.\.\.shown, run_ms, /);
    expect(routes).toMatch(/files, startedAt, elapsedMs, activeMs, etaMs,/);
    expect(routes).toMatch(/changedThisRun >= 3 && activeMs > 0 \? Math\.round\(remaining \/ \(changedThisRun \/ activeMs\)\)/);
    expect(map).toMatch(/\{ ms: progress\.activeMs \?\? progress\.elapsedMs, ticking: running/);
  });
});
