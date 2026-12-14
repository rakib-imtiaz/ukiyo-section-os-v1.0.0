// 2026-12-13 (owner's build "Axiom"): Claude Code 2.1.3xx ignored the build folder's
// .claude/settings.json allow list ("this workspace has not been trusted"), so every command and
// every write of "Getting ready" was refused and the build paused after 2 tries. The runner now
// gives the same list on the command line (--settings), which folder trust does not affect, and a
// step that ends after several refusals says it was the permissions.
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { claudePermissions, OLD_ENGINE_DETAIL, permissionRefusals, permissionStopDetail, PERMISSION_STOP_REFUSALS, SETTINGS_FLAG_REFUSED, SIGNED_OUT_DETAIL, signedOutMessage, withoutUserMcp, withPermissionArgs } from '../server/factory/runner';

const dirs: string[] = [];
afterEach(async () => { while (dirs.length) await rm(dirs.pop()!, { recursive: true, force: true }); });
const folder = async () => { const dir = await mkdtemp(path.join(tmpdir(), 'perm-')); dirs.push(dir); return dir; };

describe('the permission list goes on the command line', () => {
  it('adds --settings with the allow and deny lists', () => {
    const args = withPermissionArgs(['-p', '--model', 'opus'], { allow: ['Read', 'Bash(node:*)', 'Bash(npm run:*)'], deny: ['Bash(rm -rf:*)'] });
    expect(args.slice(0, 3)).toEqual(['-p', '--model', 'opus']);
    expect(args[3]).toBe('--settings');
    expect(JSON.parse(args[4])).toEqual({ permissions: { allow: ['Read', 'Bash(node:*)', 'Bash(npm run:*)'], deny: ['Bash(rm -rf:*)'] } });
  });

  it('adds nothing when there is no list', () => {
    expect(withPermissionArgs(['-p'], null)).toEqual(['-p']);
  });

  it("a run with no build uses its folder's own list", async () => {
    const dir = await folder();
    await mkdir(path.join(dir, '.claude'));
    await writeFile(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Read', 'Write', 7], deny: ['Bash(rm -rf:*)'] } }));
    expect(await claudePermissions({ cwd: dir, usageTag: undefined })).toEqual({ allow: ['Read', 'Write'], deny: ['Bash(rm -rf:*)'] });
  });

  it('no file or a broken file: nothing is added', async () => {
    const dir = await folder();
    expect(await claudePermissions({ cwd: dir, usageTag: undefined })).toBeNull();
    await mkdir(path.join(dir, '.claude'));
    await writeFile(path.join(dir, '.claude', 'settings.json'), '{ not json');
    expect(await claudePermissions({ cwd: dir, usageTag: undefined })).toBeNull();
  });

  it('the Claude Code launch uses it; the build file and the trust step stay for older versions', async () => {
    const runner = await readFile(path.join(__dirname, '..', 'server', 'factory', 'runner.ts'), 'utf8');
    expect(runner).toContain('launch = claudeLaunch(withoutUserMcp(withPermissionArgs(spec.args, await claudePermissions(spec))));');
    const scaffolder = await readFile(path.join(__dirname, '..', 'server', 'factory', 'scaffolder.ts'), 'utf8');
    expect(scaffolder).toContain("await writeFile(path.join(root, '.claude/settings.json')");
    expect(scaffolder).toContain('await trustWorkspace(root);');
  });
});

describe('a step that fails on permissions says so', () => {
  const refused = (text: string) => ({ type: 'tool_result', is_error: true, content: [{ type: 'text', text }] });

  it('counts only refused tool calls', () => {
    const message = { type: 'user', message: { content: [
      refused('This command requires approval'),
      refused('Permission to use Write has been denied.'),
      { type: 'tool_result', is_error: true, content: 'ENOENT: no such file' },
      { type: 'tool_result', content: 'ok' },
    ] } };
    expect(permissionRefusals(message)).toBe(2);
    expect(permissionRefusals({ type: 'assistant', message: { content: [refused('requires approval')] } })).toBe(0);
  });

  it('the message is plain, uses "AI engine" and tells the user what to do', () => {
    const text = permissionStopDetail(5);
    expect(text).toContain('refused 5 of the build');
    expect(text).toContain('Check for updates');
    expect(text).toContain('press Resume');
    expect(text).not.toMatch(/claude|qa\/reports|preflight/i);
    expect(PERMISSION_STOP_REFUSALS).toBeGreaterThanOrEqual(2);
  });

  it('the runner uses it only when no signal file was written and no engine error is known', async () => {
    const runner = await readFile(path.join(__dirname, '..', 'server', 'factory', 'runner.ts'), 'utf8');
    expect(runner).toContain('refusedCalls += permissionRefusals(message);');
    expect(runner).toMatch(/engineError \? \{ detail: `Manasites Engine: \$\{engineError\}` \} : refusedDetail \? \{ detail: refusedDetail \} : \{\}/);
  });
});

describe('an AI program too old for --settings', () => {
  it("is recognised from its error line, and other lines don't match", () => {
    expect(SETTINGS_FLAG_REFUSED.test("error: unknown option '--settings'")).toBe(true);
    expect(SETTINGS_FLAG_REFUSED.test('Error: --settings file could not be read')).toBe(true);
    expect(SETTINGS_FLAG_REFUSED.test("Ignoring 45 permissions.allow entries from .claude/settings.json")).toBe(false);
    expect(SETTINGS_FLAG_REFUSED.test('Session finished')).toBe(false);
  });

  it('the step says to update the AI engine program, in plain words', async () => {
    expect(OLD_ENGINE_DETAIL).toContain('out of date');
    expect(OLD_ENGINE_DETAIL).toContain('press Resume');
    expect(OLD_ENGINE_DETAIL).not.toMatch(/claude|--settings/i);
    const runner = await readFile(path.join(__dirname, '..', 'server', 'factory', 'runner.ts'), 'utf8');
    expect(runner).toContain('const refusedDetail = settingsRefused ? OLD_ENGINE_DETAIL :');
  });
});

// 2026-12-13 (lifecycle audit item 8): a signed-out AI engine program, and PC sleep during a step.
describe('a signed-out AI engine program says so', () => {
  it("reads the program's own error, never the Shopify errors a build reads", () => {
    expect(signedOutMessage(JSON.stringify({ type: 'result', is_error: true, result: 'Invalid API key · Please run /login' }))).toBe(true);
    expect(signedOutMessage('Not logged in · Please run /login')).toBe(true);
    expect(signedOutMessage(JSON.stringify({ type: 'result', is_error: true, result: 'OAuth token has expired. Please obtain a new token or refresh your existing token.' }))).toBe(true);
    const shopifyError = { type: 'user', message: { content: [{ type: 'tool_result', is_error: true, content: '[API] Invalid API key or access token (unrecognized login or wrong password)' }] } };
    expect(signedOutMessage(JSON.stringify(shopifyError))).toBe(false);
    expect(signedOutMessage(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'The page says: please run /login' }] } }))).toBe(false);
    expect(signedOutMessage(JSON.stringify({ type: 'result', is_error: false, result: 'Done. Not logged in pages were checked.' }))).toBe(false);
  });

  it('the message names the fix in plain words', () => {
    expect(SIGNED_OUT_DETAIL).toContain('Sign in');
    expect(SIGNED_OUT_DETAIL).not.toMatch(/claude/i);
  });

  it('time the PC spent asleep does not count toward the step limits', async () => {
    const runner = await readFile(path.join(__dirname, '..', 'server', 'factory', 'runner.ts'), 'utf8');
    expect(runner).toContain('if (gap > Math.max(30_000, watchEveryMs * 2)) { sleptMs += gap; lastActivity += gap; }');
    expect(runner).toContain('const elapsed = now - startedAt - sleptMs;');
  });
});

describe("a build session never loads the computer's own MCP connectors", () => {
  it('adds --strict-mcp-config, unless the session brings its own MCP config', () => {
    expect(withoutUserMcp(['-p', 'x'])).toEqual(['-p', 'x', '--strict-mcp-config']);
    expect(withoutUserMcp(['--mcp-config', 'a.json'])).toEqual(['--mcp-config', 'a.json']);
    expect(withoutUserMcp(['--strict-mcp-config'])).toEqual(['--strict-mcp-config']);
  });
});
