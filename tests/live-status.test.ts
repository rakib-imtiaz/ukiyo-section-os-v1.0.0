// The build panel's "what is it doing right now": server/factory/live-status.ts reads the session's
// stream-json, src/factory/types.ts liveSentence() turns it into one line. Messages below are shaped
// like the real ones in the Find a spring build log (2026-10-27).
import { afterEach, describe, expect, it } from 'vitest';
import { QUIET_AFTER_MS, liveSnapshot, openLiveSession, resetLiveStatus } from '../server/factory/live-status';
import { liveSentence, plainDetail, type LiveStatus } from '../src/factory/types';

const MIN = 60_000;
let now = 1_800_000_000_000;
const clock = () => now;
const JOB = 'job-live';

afterEach(() => resetLiveStatus());

const init = { type: 'system', subtype: 'init', session_id: 's1', model: 'claude-opus-5-5' };
const bash = (id: string, description: string, background = false) => ({ type: 'assistant', message: { id: `m-${id}`, content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'node seed/smoke.mjs', description, ...(background ? { run_in_background: true } : {}) } }] } });
const toolResult = (id: string, text: string) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: text }] } });
const result = { type: 'result', subtype: 'success', is_error: false };

describe('live status', () => {
  it('names the command the session is waiting on, then goes back to working', () => {
    const live = openLiveSession(JOB, clock);
    live.feed(init);
    live.feed(bash('t1', 'Run the site-wide smoke test'));
    now += 4 * MIN;
    expect(liveSnapshot(JOB, now)).toMatchObject({ state: 'running_command', command: { label: 'Run the site-wide smoke test' } });
    live.feed(toolResult('t1', '67/67 clean'));
    expect(liveSnapshot(JOB, now)?.state).toBe('working');
  });

  it('lists helpers and background jobs while the session waits for them (turn ended)', () => {
    const live = openLiveSession(JOB, clock);
    live.feed(init);
    live.feed({ type: 'system', subtype: 'task_started', task_id: 'a1', task_type: 'local_agent', description: 'Build Atlas map and Favorites pages', is_backgrounded: true });
    live.feed({ type: 'system', subtype: 'background_tasks_changed', tasks: [{ task_id: 'a1', task_type: 'local_agent', description: 'Build Atlas map and Favorites pages' }, { task_id: 'b1', task_type: 'local_bash', description: 'Wait for storefront rate limit to clear' }] });
    live.feed({ type: 'system', subtype: 'task_progress', task_id: 'a1', description: 'Running Compare the map pins' });
    live.feed(result);
    now += 9 * MIN;
    const snapshot = liveSnapshot(JOB, now)!;
    expect(snapshot.state).toBe('waiting_jobs');
    expect(snapshot.tasks.map((task) => [task.kind, task.label, task.lastLine])).toEqual([
      ['helper', 'Build Atlas map and Favorites pages', 'Running Compare the map pins'],
      ['command', 'Wait for storefront rate limit to clear', null],
    ]);
    // Nothing printed for 9 minutes, but two things are running: that is waiting, not stuck.
    expect(liveSentence(snapshot as LiveStatus, now)).toMatchObject({ tone: 'ok', text: expect.stringContaining('Waiting for 1 helper and 1 background job to finish · 9 min') });

    expect(snapshot.tasksDone).toBe(0);

    live.feed({ type: 'system', subtype: 'task_notification', task_id: 'a1', status: 'completed' });
    // The same task ending twice (notification, then the list without it) counts once.
    live.feed({ type: 'system', subtype: 'task_notification', task_id: 'a1', status: 'completed' });
    live.feed({ type: 'system', subtype: 'background_tasks_changed', tasks: [] });
    expect(liveSnapshot(JOB, now)?.tasks).toEqual([]);
    // The build map's "N finished": both ended tasks, each once.
    expect(liveSnapshot(JOB, now)?.tasksDone).toBe(2);
  });

  it('says it looks stuck after 10 quiet minutes with nothing running', () => {
    const live = openLiveSession(JOB, clock);
    live.feed(init);
    live.feed(result);
    now += QUIET_AFTER_MS - 1000;
    expect(liveSnapshot(JOB, now)?.state).toBe('working');
    now += 2000;
    const snapshot = liveSnapshot(JOB, now)!;
    expect(snapshot.state).toBe('quiet');
    expect(liveSentence(snapshot as LiveStatus, now)).toEqual({ tone: 'stuck', text: 'Nothing has happened for 10 min and nothing is running. The build may be stuck.' });
  });

  it('notices Shopify throttling in tool results (but not a token count with 429 in it)', () => {
    const live = openLiveSession(JOB, clock);
    live.feed(init);
    live.feed(toolResult('x', 'Session used 14734429 tokens so far'));
    expect(liveSnapshot(JOB, now)?.shopify).toBeNull();
    live.feed(toolResult('y', '429 /pages/faqs 18 local_rate_limited'));
    live.feed({ type: 'user', parent_tool_use_id: 'helper', message: { content: [{ type: 'tool_result', tool_use_id: 'z', content: [{ type: 'text', text: 'HTTP 429 Too Many Requests' }] }] } });
    expect(liveSnapshot(JOB, now)?.shopify).toMatchObject({ count: 2 });
    now += 11 * MIN;
    expect(liveSnapshot(JOB, now)?.shopify).toBeNull();
  });

  it('reports the AI plan limit with its reset time, and a heads-up near the limit', () => {
    const live = openLiveSession(JOB, clock);
    live.feed(init);
    live.feed({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.27, resetsAt: 1_800_010_000, status: 'allowed' }, seven_day: { utilization: 0.16, status: 'allowed' } } } });
    expect(liveSnapshot(JOB, now)?.aiLimit).toBeNull(); // plenty left: nothing to say
    live.feed({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', unifiedWindows: { five_hour: { utilization: 0.9, resetsAt: 1_800_010_000, status: 'allowed' } } } });
    expect(liveSnapshot(JOB, now)?.aiLimit).toMatchObject({ window: 'five_hour', utilization: 0.9 });
    live.feed({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: 1_800_010_000, unifiedWindows: { five_hour: { utilization: 1, resetsAt: 1_800_010_000, status: 'rejected' } } } });
    const snapshot = liveSnapshot(JOB, now)!;
    expect(snapshot).toMatchObject({ state: 'waiting_ai_limit', aiLimit: { status: 'rejected', resetsAt: 1_800_010_000_000 } });
    expect(liveSentence(snapshot as LiveStatus, now).tone).toBe('wait');
  });

  it('merges a build’s concurrent sessions and forgets them when they end', () => {
    const a = openLiveSession(JOB, clock);
    const b = openLiveSession(JOB, clock);
    a.feed(init); b.feed(init);
    b.feed(bash('c1', 'Capture the Home page'));
    expect(liveSnapshot(JOB, now)).toMatchObject({ sessions: 2, state: 'running_command' });
    a.close(); b.close();
    expect(liveSnapshot(JOB, now)).toBeNull();
  });

  it('never lets a strange message break the build', () => {
    const live = openLiveSession(JOB, clock);
    expect(() => live.feed({ type: 'assistant', message: null } as never)).not.toThrow();
    expect(() => live.feed({ type: 'system', subtype: 'background_tasks_changed', tasks: 'nope' } as never)).not.toThrow();
  });
});

describe('build status wording', () => {
  it('turns the AI plan limit into a plain sentence with the time it opens again', () => {
    const text = plainDetail('AI plan limit reached — resets at 2026-10-27T06:00:00.000Z');
    expect(text).toMatch(/^Paused: your AI plan’s usage limit is reached\. It opens again at .+ and the build goes on by itself\.$/);
    expect(plainDetail('Usage limit reached — retry later')).toBe('Paused: your AI plan’s usage limit is reached.');
  });
});
