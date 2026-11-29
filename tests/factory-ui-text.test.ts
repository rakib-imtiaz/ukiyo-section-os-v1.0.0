// The build screens' shared rules (src/factory/types.ts): every status lands in one stat tile, the
// card menu and the panel offer the same actions, durations read the same everywhere, and status
// lines come out in plain words — online without server paths or desktop advice.
import { afterEach, describe, expect, it } from 'vitest';
import { setHostedMode } from '../src/hosted/mode';
import {
  STATUS_META, blockedHint, buildActions, buildIdFromHash, formatDuration, plainDetail, plainRoundStatus, rebuildText, runDurationMs, statGroup,
  type Job, type JobStatus,
} from '../src/factory/types';

const ALL = Object.keys(STATUS_META) as JobStatus[];
afterEach(() => setHostedMode(false));

describe('stat tiles', () => {
  it('count every status in exactly one tile, so the tiles add up to the cards', () => {
    const counts = { running: 0, queued: 0, converged: 0, stopped: 0, attention: 0 };
    for (const status of ALL) counts[statGroup(status)] += 1;
    expect(counts.running + counts.queued + counts.converged + counts.stopped + counts.attention).toBe(ALL.length);
    expect((['paused', 'queued'] as JobStatus[]).map(statGroup)).toEqual(['queued', 'queued']);
    expect(['converged', 'checked'].map((status) => statGroup(status as JobStatus))).toEqual(['converged', 'converged']);
    // A build stopped by the owner is not Finished (owner 2026-11-29).
    expect(statGroup('canceled')).toBe('stopped');
    expect(['draft', 'blocked', 'exhausted', 'failed', 'aborted'].map((status) => statGroup(status as JobStatus))).toEqual(Array(5).fill('attention'));
  });
});

describe('build actions', () => {
  const job = (status: JobStatus, running = false) => ({ status, running });
  it('offer Resume for paused builds and Retry for ended ones — never both', () => {
    for (const status of ALL) {
      const can = buildActions(job(status));
      expect(can.resume && can.retry).toBe(false);
    }
    expect(buildActions(job('paused')).resume).toBe(true);
    expect(buildActions(job('blocked')).resume).toBe(true);
    expect(buildActions(job('failed')).retry).toBe(true);
    expect(buildActions(job('exhausted')).retry).toBe(true);
  });
  it('rebuild only what has finished or stopped, and never while it runs', () => {
    expect(ALL.filter((status) => buildActions(job(status)).rebuild).sort()).toEqual(['aborted', 'canceled', 'checked', 'converged', 'exhausted', 'failed']);
    expect(buildActions(job('converged', true)).rebuild).toBe(false);
  });
  it('stop what is not final, delete what is (and paused builds)', () => {
    expect(buildActions(job('cloning', true)).stop).toBe(true);
    expect(buildActions(job('converged')).stop).toBe(false);
    expect(buildActions(job('paused')).remove).toBe(true);
    expect(buildActions(job('cloning', true)).remove).toBe(false);
  });
});

describe('durations', () => {
  it('read the same on the card and in the panel', () => {
    expect(formatDuration(20_000)).toBe('under 1 min');
    expect(formatDuration(65_000)).toBe('1 min');
    expect(formatDuration(42 * 60_000)).toBe('42 min');
    expect(formatDuration(65 * 60_000)).toBe('1 h 5 min');
  });
  it('stop counting when a run is not going (paused, blocked) instead of running on to "now"', () => {
    const base = { started_at: '2026-10-20T10:00:00.000Z', created_at: '2026-10-20T09:59:00.000Z', finished_at: null, updated_at: '2026-10-20T10:02:00.000Z' };
    const now = Date.parse('2026-10-20T12:00:00.000Z');
    expect(runDurationMs({ ...base, status: 'blocked', running: false } as Job, now)).toBe(2 * 60_000);
    expect(runDurationMs({ ...base, status: 'cloning', running: true } as Job, now)).toBe(2 * 3600_000);
    expect(runDurationMs({ ...base, status: 'converged', running: false, finished_at: '2026-10-20T10:30:00.000Z' } as Job, now)).toBe(30 * 60_000);
  });
});

describe('status lines in plain words', () => {
  it('say how a build ended without the checker\'s vocabulary', () => {
    expect(plainDetail('Clone complete — QA skipped (auto-QA off)')).toBe('Theme built — automatic checking was off');
    expect(plainDetail('Converged at 93.0% after 2 iteration(s)')).toBe('Done — 93% match after 2 rounds');
    expect(plainDetail('Iterations exhausted at 85.5% (< 92%).')).toBe('Stopped at 85.5% match (goal 92%): no fix rounds left.');
    expect(plainDetail('Re-queued')).toBe('Waiting for its turn to start');
    expect(plainDetail('Canceled by user')).toBe('Anything already built on the draft theme is kept.');
  });
  it('online: no server paths, and the brand is Manasites', () => {
    const exhausted = 'Iterations exhausted at 85.0% (< 92%). Report: C:\\builds\\x\\qa-summary-3.md';
    expect(plainDetail(exhausted)).toContain('Report: C:\\builds');      // desktop keeps the path to open
    setHostedMode(true);
    expect(plainDetail(exhausted)).toBe('Stopped at 85% match (goal 92%): no fix rounds left.');
    expect(plainDetail('Interrupted by server restart — press Retry to resume')).toBe('Paused because Manasites restarted');
    expect(plainRoundStatus('interrupted')).toBe('stopped part-way (paused or Manasites restarted)');
    expect(rebuildText()).toMatch(/^Manasites starts this build again/);
    expect(rebuildText()).not.toMatch(/folder/);
    // A theme-zip build runs on a Manasites build store: never "the same store".
    expect(rebuildText({ delivery: 'download' })).not.toMatch(/store/);
    expect(rebuildText({ delivery: 'download' })).toMatch(/theme zip/);
  });
  it('a build waiting for a slot or a build store says so plainly, with its place in line', () => {
    expect(plainDetail('Waiting for a free build slot. It starts by itself.')).toBe('Waiting for a free build slot'); // server/factory/build-stores.ts WAITING_DETAIL
    expect(plainDetail('Waiting for a free build slot…')).toBe('Waiting for a free build slot');
    expect(plainDetail('Waiting for a free build slot (2 builds ahead)')).toBe('Waiting for a free build slot (2 builds ahead)');
    expect(plainDetail('Waiting for a free build slot. 2 builds ahead.')).toBe('Waiting for a free build slot (2 builds ahead)');
    // server/hosted/build-slots.ts waitText
    expect(plainDetail('Waiting for a free build slot (2nd in line). It starts by itself.')).toBe('Waiting for a free build slot (2nd in line)');
    expect(plainDetail('Waiting — your plan runs 1 build at a time. It starts when your other build ends.')).toBe('Waiting — your plan runs 1 build at a time. It starts when your other build ends.');
    expect(plainDetail('Waiting for a free slot')).toBe('Waiting for its turn to start');
  });
});

describe('the paused box', () => {
  it('does not contradict the budget line, and never claims the store is untouched or fine', () => {
    const budget = blockedHint('This build stopped at its budget: what is left is not enough for its next step. Raise "Budget per build" in Settings, then press Resume.');
    expect(budget).toBe('Everything built so far is kept.');
    for (const detail of ['Build budget reached: $2.50 of the $2.50 cap is spent.', 'CLI stalled: no CLI activity for 20m', 'QA failed: boom', 'QA failed: QA capture failed — timeout', 'Sign in to Manasites again, then press Resume']) {
      expect(blockedHint(detail)).not.toMatch(/store (and its connection )?(is|are) fine|untouched|not touched/i);
    }
  });
  it('online, never sends people to a desktop-only self-test', () => {
    expect(blockedHint('QA failed: boom')).toMatch(/QA self-test/);
    setHostedMode(true);
    expect(blockedHint('QA failed: boom')).not.toMatch(/self-test|this computer/);
  });
});

describe('build deep links', () => {
  it('read "#builds/<id>" and nothing else', () => {
    expect(buildIdFromHash('#builds/job_123')).toBe('job_123');
    expect(buildIdFromHash('#builds/a%20b')).toBe('a b');
    expect(buildIdFromHash('#builds')).toBeNull();
    expect(buildIdFromHash('#store')).toBeNull();
    expect(buildIdFromHash('#builds/x/y')).toBeNull();
    expect(buildIdFromHash('#builds/%E0%A4%A')).toBeNull();
  });
});
