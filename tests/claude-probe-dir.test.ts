// 2026-12-15: the installed app said "Your Claude CLI sign-in stopped working (expired?): spawn …claude.exe
// ENOENT" while the build ran fine. Cause: the sign-in check runs in %TEMP%\sectionos-probe, a Temp
// clean-up removed that folder, and the app made it only once per start. On Windows a spawn in a missing
// folder fails with ENOENT. The folder is now made again before every check.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../server/config';
import { probeDirForTest, runQuickClaude } from '../server/claude-connect';

const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR, claude: config.factory.claudePath };
let temp = '';

beforeAll(() => {
  // Own Temp folder: the real %TEMP%\sectionos-probe belongs to the installed app.
  temp = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-dir-test-'));
  process.env.TEMP = temp; process.env.TMP = temp; process.env.TMPDIR = temp;
  config.factory.claudePath = process.execPath; // node stands in for the AI engine program
});

afterAll(() => {
  for (const key of ['TEMP', 'TMP', 'TMPDIR'] as const) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  config.factory.claudePath = saved.claude;
  fs.rmSync(temp, { recursive: true, force: true });
});

describe('the sign-in check folder', () => {
  it('a program started in a missing folder fails (the cause of the false "sign-in stopped working")', async () => {
    const gone = path.join(temp, 'not-there');
    const result = await runQuickClaude({ args: ['-e', 'process.stdout.write("hi")'], cwd: gone, timeoutMs: 20_000 });
    expect(result.ok).toBe(false);
    expect(result.stderr).toMatch(/ENOENT/);
  });

  it('is made again after a Temp clean-up removed it, and the check runs in it', async () => {
    const first = await probeDirForTest();
    expect(first).toBe(path.join(temp, 'sectionos-probe'));
    fs.rmSync(first, { recursive: true, force: true });
    expect(fs.existsSync(first)).toBe(false);
    const again = await probeDirForTest();
    expect(fs.existsSync(again)).toBe(true);
    const result = await runQuickClaude({ args: ['-e', 'process.stdout.write(process.cwd())'], cwd: again, timeoutMs: 20_000 });
    expect(result.ok).toBe(true);
    expect(path.resolve(result.stdout.trim())).toBe(path.resolve(again));
  });
});
