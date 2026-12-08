// What a running build is doing or waiting on right now, for the build panel's status line.
//
// Read from the stream-json lines the runner already parses (runner.ts run()): helpers and
// background jobs starting and ending, the command the session is waiting on, Shopify answering
// "429 Too Many Requests", and the AI plan's usage windows. One entry per running session (a Cloud
// build runs several page steps at once); GET /jobs/:id/progress returns the merged view as `live`.
// Memory only: a restart starts from nothing, which is right — nothing runs after a restart.

export type LiveState = 'working' | 'running_command' | 'waiting_jobs' | 'waiting_ai_limit' | 'quiet';

export interface LiveTask {
  id: string;
  /** helper = an AI helper (sub-agent); command = a background script (a check, an import). */
  kind: 'helper' | 'command';
  label: string;
  startedAt: number;
  /** The helper's latest step ("Running Inspect the header"), when it reported one. */
  lastLine: string | null;
  lastAt: number;
}

export interface LiveSnapshot {
  state: LiveState;
  /** When the current state began (ms). */
  since: number;
  /** The last time any session printed anything (ms). */
  lastActivityAt: number;
  sessions: number;
  tasks: LiveTask[];
  /** Helpers and background jobs that finished in the sessions still running (the build map's "N finished"). */
  tasksDone: number;
  /** The command the session itself is waiting on (it runs in the foreground). */
  command: { label: string; since: number } | null;
  /** The AI plan's usage window, when it is close to or at its limit (Claude Code on a plan only). */
  aiLimit: { status: string; window: string | null; utilization: number | null; resetsAt: number | null } | null;
  /** Shopify answered "429 Too Many Requests" recently: the build waits and retries on its own. */
  shopify: { since: number; lastAt: number; count: number } | null;
}

/** Nothing printed and nothing running for this long: the build "looks stuck". */
export const QUIET_AFTER_MS = 10 * 60_000;
/** A Shopify 429 counts as "recent" for this long. */
const SHOPIFY_WINDOW_MS = 10 * 60_000;
/** AI plan usage above this share shows as a heads-up. */
const AI_WARN_SHARE = 0.85;

// Shopify's own throttling answers, never a token count or a byte size that happens to contain 429.
const SHOPIFY_THROTTLE = /local_rate_limited|Too Many Requests|\b429\b[^\n]{0,60}\b(?:rate|limit|throttl)|\b(?:HTTP|status)[ :]*429\b/i;

type Message = Record<string, unknown>;
const text = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

function blocks(message: Message): Array<Record<string, unknown>> {
  return ((message.message as { content?: unknown } | undefined)?.content ?? []) as Array<Record<string, unknown>>;
}

function toolLabel(block: Record<string, unknown>): string | null {
  const input = (block.input ?? {}) as Record<string, unknown>;
  // Only commands are worth naming as "waiting on": every other tool returns in seconds.
  if (block.name !== 'Bash') return null;
  return text(input.description) || text(input.command).slice(0, 120) || 'a command';
}

function resultText(block: Record<string, unknown>): string {
  return Array.isArray(block.content) ? (block.content as Array<{ text?: string }>).map((part) => part.text ?? '').join(' ') : String(block.content ?? '');
}

class LiveSession {
  openedAt: number;
  lastStreamAt: number;
  turnOpen = false;
  turnAt: number;
  idleAt: number;
  tasks = new Map<string, LiveTask & { background: boolean }>();
  /** Tasks that ended in this session. */
  tasksDone = 0;
  commands = new Map<string, { label: string; since: number }>();
  aiLimit: LiveSnapshot['aiLimit'] & { at: number } | null = null;
  shopify: LiveSnapshot['shopify'] = null;

  constructor(now: number) { this.openedAt = now; this.lastStreamAt = now; this.turnAt = now; this.idleAt = now; }

  feed(message: Message, now: number) {
    this.lastStreamAt = now;
    const type = message.type;
    const subtype = message.subtype;
    const main = !message.parent_tool_use_id;
    if (type === 'system' && subtype === 'init') { this.turnOpen = true; this.turnAt = now; return; }
    if (type === 'assistant') {
      if (main && !this.turnOpen) { this.turnOpen = true; this.turnAt = now; }
      if (main) for (const block of blocks(message)) {
        if (block.type !== 'tool_use' || typeof block.id !== 'string') continue;
        const label = toolLabel(block);
        if (label && !(block.input as { run_in_background?: boolean } | undefined)?.run_in_background) this.commands.set(block.id, { label, since: now });
      }
      return;
    }
    if (type === 'user') {
      for (const block of blocks(message)) {
        if (block.type !== 'tool_result') continue;
        if (typeof block.tool_use_id === 'string') this.commands.delete(block.tool_use_id);
        if (SHOPIFY_THROTTLE.test(resultText(block))) this.noteShopify(now);
      }
      return;
    }
    if (type === 'result') { this.turnOpen = false; this.idleAt = now; this.commands.clear(); return; }
    if (type === 'rate_limit_event') {
      const info = (message.rate_limit_info ?? {}) as { status?: string; rateLimitType?: string; resetsAt?: number; unifiedWindows?: Record<string, { utilization?: number; resetsAt?: number; status?: string }> };
      const windows = Object.entries(info.unifiedWindows ?? {});
      // The window that is closest to its limit says the most.
      const [name, worst] = windows.sort((a, b) => (b[1].utilization ?? 0) - (a[1].utilization ?? 0))[0] ?? [info.rateLimitType ?? null, {}];
      const resetsAt = Number(worst?.resetsAt ?? info.resetsAt ?? 0) || null;
      this.aiLimit = { status: String(info.status ?? worst?.status ?? 'allowed'), window: name ?? info.rateLimitType ?? null, utilization: typeof worst?.utilization === 'number' ? worst.utilization : null, resetsAt: resetsAt ? resetsAt * 1000 : null, at: now };
      return;
    }
    if (type !== 'system' || typeof message.task_id !== 'string') return;
    const id = message.task_id;
    if (subtype === 'task_started') {
      this.tasks.set(id, { id, kind: message.task_type === 'local_agent' ? 'helper' : 'command', label: text(message.description) || 'A background job', startedAt: now, lastLine: null, lastAt: now, background: message.is_backgrounded !== false });
    } else if (subtype === 'task_progress') {
      const task = this.tasks.get(id);
      if (task) { task.lastLine = text(message.description).slice(0, 160) || task.lastLine; task.lastAt = now; }
    } else if (subtype === 'task_notification') {
      this.endTask(id);
    } else if (subtype === 'task_updated') {
      const status = (message.patch as { status?: string } | undefined)?.status;
      if (status && !['running', 'pending'].includes(status)) this.endTask(id);
    }
  }

  /** A task ended: it leaves the list and counts as finished (once). */
  endTask(id: string) {
    if (this.tasks.delete(id)) this.tasksDone += 1;
  }

  /** The full list of background jobs (Claude Code sends it whenever it changes). */
  syncBackground(message: Message, now: number) {
    const listed = (message.tasks ?? []) as Array<{ task_id?: string; task_type?: string; description?: string }>;
    const ids = new Set(listed.map((task) => task.task_id).filter((id): id is string => typeof id === 'string'));
    for (const [id, task] of this.tasks) if (task.background && !ids.has(id)) this.endTask(id);
    for (const task of listed) {
      if (!task.task_id || this.tasks.has(task.task_id)) continue;
      this.tasks.set(task.task_id, { id: task.task_id, kind: task.task_type === 'local_agent' ? 'helper' : 'command', label: text(task.description) || 'A background job', startedAt: now, lastLine: null, lastAt: now, background: true });
    }
  }

  noteShopify(now: number) {
    if (this.shopify && now - this.shopify.lastAt < SHOPIFY_WINDOW_MS) { this.shopify.lastAt = now; this.shopify.count += 1; }
    else this.shopify = { since: now, lastAt: now, count: 1 };
  }
}

const sessions = new Map<string, Set<LiveSession>>();

export interface LiveHandle { feed: (message: Message) => void; close: () => void }

/** A session of this build started: feed it every stream-json message, close it when it ends. */
export function openLiveSession(jobId: string, clock: () => number = Date.now): LiveHandle {
  const session = new LiveSession(clock());
  const set = sessions.get(jobId) ?? new Set<LiveSession>();
  set.add(session);
  sessions.set(jobId, set);
  return {
    feed: (message) => {
      try {
        if (message.type === 'system' && message.subtype === 'background_tasks_changed') { session.syncBackground(message, clock()); session.lastStreamAt = clock(); }
        else session.feed(message, clock());
      } catch { /* a message we don't understand never breaks the build */ }
    },
    close: () => { set.delete(session); if (!set.size && sessions.get(jobId) === set) sessions.delete(jobId); },
  };
}

/** What the build is doing now, merged over its running sessions — null when none runs. */
export function liveSnapshot(jobId: string, now = Date.now()): LiveSnapshot | null {
  const set = sessions.get(jobId);
  if (!set?.size) return null;
  const all = [...set];
  const lastActivityAt = Math.max(...all.map((session) => session.lastStreamAt));
  const tasks = all.flatMap((session) => [...session.tasks.values()].map(({ background: _background, ...task }) => task)).sort((a, b) => a.startedAt - b.startedAt);
  const commands = all.flatMap((session) => [...session.commands.values()]).sort((a, b) => a.since - b.since);
  const command = commands[0] ?? null;

  // The AI plan window that is closest to its limit, across sessions (they share one plan).
  const limits = all.map((session) => session.aiLimit).filter((limit): limit is NonNullable<LiveSession['aiLimit']> => Boolean(limit)).sort((a, b) => b.at - a.at);
  const latest = limits[0] ?? null;
  const aiLimit = latest && (latest.status !== 'allowed' || (latest.utilization ?? 0) >= AI_WARN_SHARE)
    ? { status: latest.status, window: latest.window, utilization: latest.utilization, resetsAt: latest.resetsAt }
    : null;

  const shopifyAll = all.map((session) => session.shopify).filter((entry): entry is NonNullable<LiveSnapshot['shopify']> => Boolean(entry) && now - entry!.lastAt < SHOPIFY_WINDOW_MS);
  const shopify = shopifyAll.length
    ? { since: Math.min(...shopifyAll.map((entry) => entry.since)), lastAt: Math.max(...shopifyAll.map((entry) => entry.lastAt)), count: shopifyAll.reduce((sum, entry) => sum + entry.count, 0) }
    : null;

  const turnOpen = all.some((session) => session.turnOpen);
  let state: LiveState;
  let since: number;
  if (latest && latest.status === 'rejected') { state = 'waiting_ai_limit'; since = latest.at; }
  else if (command) { state = 'running_command'; since = command.since; }
  else if (!turnOpen && tasks.length) { state = 'waiting_jobs'; since = Math.max(...all.map((session) => session.idleAt)); }
  else if (!tasks.length && now - lastActivityAt >= QUIET_AFTER_MS) { state = 'quiet'; since = lastActivityAt; }
  else { state = 'working'; since = Math.min(...all.filter((session) => session.turnOpen).map((session) => session.turnAt).concat(now)); }

  const tasksDone = all.reduce((sum, session) => sum + session.tasksDone, 0);
  return { state, since, lastActivityAt, sessions: all.length, tasks, tasksDone, command, aiLimit, shopify };
}

/** Test hook: forget every session. */
export function resetLiveStatus() { sessions.clear(); }
