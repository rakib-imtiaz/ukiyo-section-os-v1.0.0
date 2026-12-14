// 2026-12-13 (lifecycle audit item 3): AI sessions a crashed server left running are stopped at the
// next start, and only when the process is really the recorded one (its start time matches).
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { config } from '../server/config';
import { elapsedSeconds, forgetSession, isSameProcess, recordSession, resetSessionRegistry, stopLeftoverSessions } from '../server/factory/session-registry';

const children: Array<ReturnType<typeof spawn>> = [];
afterEach(() => { for (const child of children.splice(0)) { try { child.kill(); } catch { /* gone */ } } resetSessionRegistry(); });
const sleeper = () => { const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true }); children.push(child); return child; };
const exited = (child: ReturnType<typeof spawn>) => new Promise<void>((resolve) => { if (child.exitCode !== null || child.signalCode !== null) resolve(); else child.once('exit', () => resolve()); });
const listed = async () => JSON.parse(await readFile(path.join(config.factory.workspaceRoot, '.factory', 'sessions.json'), 'utf8')) as Array<{ pid: number }>;

describe('AI sessions left running after a crash', () => {
  it('reads the ps elapsed time format', () => {
    expect(elapsedSeconds(' 05:07')).toBe(307);
    expect(elapsedSeconds('01:02:03')).toBe(3723);
    expect(elapsedSeconds('2-00:00:01')).toBe(172801);
    expect(elapsedSeconds('garbage')).toBeNull();
  });

  it('a session is listed while it runs and taken off when it ends', async () => {
    const child = sleeper();
    recordSession(child.pid, 'job-a');
    await new Promise((done) => setTimeout(done, 50));
    expect((await listed()).map((entry) => entry.pid)).toContain(child.pid);
    forgetSession(child.pid);
    await new Promise((done) => setTimeout(done, 50));
    expect((await listed()).map((entry) => entry.pid)).not.toContain(child.pid);
  });

  it('after a restart, a leftover session whose start time matches is stopped', async () => {
    const child = sleeper();
    recordSession(child.pid, 'job-left');
    await new Promise((done) => setTimeout(done, 50));
    resetSessionRegistry();   // the "crash": this process forgets; the list on disk stays
    const stopped = await stopLeftoverSessions(async () => Date.now());
    expect(stopped).toEqual(['job-left']);
    await exited(child);
    expect(child.exitCode !== null || child.signalCode !== null).toBe(true);
    expect(await listed()).toEqual([]);
  }, 20_000);

  it('a process whose start time does not match (its id reused by another program) is left alone', async () => {
    const child = sleeper();
    expect(await isSameProcess({ pid: child.pid!, jobId: null, startedAt: Date.now() - 3_600_000 }, async () => Date.now())).toBe(false);
    expect(await isSameProcess({ pid: child.pid!, jobId: null, startedAt: Date.now() }, async () => null)).toBe(false);
    expect(child.exitCode).toBeNull();
  });

  it('reads the real start time of a running process', async () => {
    const child = sleeper();
    expect(await isSameProcess({ pid: child.pid!, jobId: null, startedAt: Date.now() })).toBe(true);
  }, 20_000);
});
