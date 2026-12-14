// AI sessions left running after the server ended without stopping them (2026-12-13, lifecycle audit
// item 3, FATAL on the desktop).
//
// An AI session is its own process (on macOS/Linux the leader of its own process group, so a kill
// reaches its children). If the server crashes, the session carries on. The server restarts, queues
// the build again, and a second session then works in the same folder and the same store while the
// first one still writes there.
//
// Every session's process id is kept in `.factory/sessions.json` while it runs. At the next start the
// scheduler stops the ones from the earlier server process that are still alive. A process id can be
// reused by another program, so a process is stopped only when its start time matches the recorded
// one (within 15 seconds). If the start time can't be read, it is left alone.
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';

export interface SessionRecord { pid: number; jobId: string | null; startedAt: number }

const registryPath = () => path.join(config.factory.workspaceRoot, '.factory', 'sessions.json');
const current = new Map<number, SessionRecord>();
/** Sessions of an earlier server process, until stopLeftoverSessions has dealt with them. */
let earlier: SessionRecord[] | null = null;
let writing: Promise<void> = Promise.resolve();

async function readEarlier(): Promise<SessionRecord[]> {
  if (earlier) return earlier;
  try {
    const parsed = JSON.parse(await readFile(registryPath(), 'utf8')) as unknown;
    earlier = Array.isArray(parsed) ? parsed.filter((entry): entry is SessionRecord => Number.isInteger(entry?.pid) && entry.pid > 0 && typeof entry.startedAt === 'number') : [];
  } catch { earlier = []; }
  return earlier;
}

function save(): Promise<void> {
  writing = writing.then(async () => {
    const all = [...(await readEarlier()), ...current.values()];
    const file = registryPath();
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(all));
    await rename(temporary, file);
  }).catch(() => { /* best effort: a missing list only means no clean-up after a crash */ });
  return writing;
}

/** A session started: keep its process id until it ends. */
export function recordSession(pid: number | undefined, jobId: string | null): void {
  if (!pid) return;
  current.set(pid, { pid, jobId, startedAt: Date.now() });
  void save();
}

/** A session ended. */
export function forgetSession(pid: number | undefined): void {
  if (!pid || !current.delete(pid)) return;
  void save();
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM'; }
}

const run = (command: string, args: string[]) => new Promise<string>((resolve, reject) => {
  execFile(command, args, { windowsHide: true, timeout: 15_000 }, (error, stdout) => (error ? reject(error) : resolve(String(stdout))));
});

/** `ps -o etime` format: [[dd-]hh:]mm:ss → seconds. */
export function elapsedSeconds(text: string): number | null {
  const match = /^\s*(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)\s*$/.exec(text);
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  return Number(days ?? 0) * 86_400 + Number(hours ?? 0) * 3_600 + Number(minutes) * 60 + Number(seconds);
}

/** When the process started (ms since 1970), or null when it can't be read. */
async function startTime(pid: number): Promise<number | null> {
  try {
    if (process.platform === 'win32') {
      const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().ToString('o')`]);
      const time = Date.parse(out.trim());
      return Number.isFinite(time) ? time : null;
    }
    const elapsed = elapsedSeconds(await run('ps', ['-o', 'etime=', '-p', String(pid)]));
    return elapsed == null ? null : Date.now() - elapsed * 1000;
  } catch { return null; }
}

/** The same process as the record: alive, and started when the record says (±15 s). */
export async function isSameProcess(record: SessionRecord, readStart: (pid: number) => Promise<number | null> = startTime): Promise<boolean> {
  if (!alive(record.pid)) return false;
  const started = await readStart(record.pid);
  return started != null && Math.abs(started - record.startedAt) <= 15_000;
}

function stopTree(pid: number): Promise<void> {
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
      const timer = setTimeout(resolve, 5000);
      const done = () => { clearTimeout(timer); resolve(); };
      killer.once('exit', done);
      killer.once('error', done);
    });
  }
  // The session leads its own process group (runner.ts spawns it with detached: ownProcessGroup).
  try { process.kill(-pid, 'SIGTERM'); } catch { try { process.kill(pid, 'SIGTERM'); } catch { /* gone */ } }
  setTimeout(() => { try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } } }, 3000).unref();
  return Promise.resolve();
}

/**
 * At server start, before any build runs again: stop the sessions an earlier server process left
 * running. Returns the builds whose session was stopped.
 */
export async function stopLeftoverSessions(readStart?: (pid: number) => Promise<number | null>): Promise<string[]> {
  const leftovers = await readEarlier();
  earlier = [];
  const stopped: string[] = [];
  for (const record of leftovers) {
    if (current.has(record.pid)) continue;
    if (!(await isSameProcess(record, readStart))) continue;
    console.warn(`[factory] stopping an AI session left running by an earlier start (process ${record.pid}${record.jobId ? `, build ${record.jobId}` : ''})`);
    await stopTree(record.pid);
    if (record.jobId) stopped.push(record.jobId);
  }
  await save();
  return stopped;
}

/** Test hook: forget what this process knows, as after a restart. */
export function resetSessionRegistry() { current.clear(); earlier = null; }
