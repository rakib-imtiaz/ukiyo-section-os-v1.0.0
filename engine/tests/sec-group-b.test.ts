// Security Group B, part 1 (2026-12-06), the engine side:
//   SEC-06  the file tools' walk uses lstat, so a link with no target is seen as a link;
//   SEC-10  the server's policy (--permissions) wins over .claude/settings.json, and a hosted run
//           without a policy does not start;
//   SEC-04  the engine reports what each response cost on stdout (`manasites_cost`) instead of
//           writing the bill itself; --spent-usd carries what the build had spent before.
// A scripted model only (MANASITES_ENGINE_FAKE_SCRIPT): no API call. Windows without developer mode
// cannot make file links; folder links (junctions) work there, so the tests use those.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pricePart, type UsagePart } from '../src/cost';
import { DEFAULT_ALLOW, DEFAULT_DENY, PolicyError, hostAllowed, loadPermissions, permissionsFrom, policyFromJson } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';
import { ALL_TOOLS, runTool } from '../src/tools/index';
import type { ToolContext } from '../src/tools/types';
import type { ScriptedTurn } from '../src/client';

let tmp: string;
let workspace: string;
let outside: string;
const CLI = path.resolve('engine/src/cli.ts');
const LOADER = pathToFileURL(path.resolve('node_modules/tsx/dist/loader.mjs')).href;

beforeAll(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'sec-b-engine-'));
  workspace = path.join(tmp, 'ws');
  outside = path.join(tmp, 'outside');
  await mkdir(path.join(workspace, 'sections'), { recursive: true });
  await mkdir(path.join(workspace, '.claude'), { recursive: true });
  await mkdir(outside, { recursive: true });
});
afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

function context(): ToolContext {
  return {
    workspace, permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), readState: new Map(),
    signal: new AbortController().signal, commandEnv: commandEnv(process.env), bashPath: findBash(), todos: [],
  };
}

describe('SEC-06: a link with no target is a link', () => {
  it('Write into a folder link whose target does not exist yet: refused, and nothing appears outside', async () => {
    const missing = path.join(outside, 'not-yet');
    // A folder link (a junction on Windows) to a place that does not exist.
    await symlink(missing, path.join(workspace, 'sections', 'new'), 'junction');
    const result = await runTool(ALL_TOOLS, 'Write', { file_path: 'sections/new/leak.liquid', content: 'x' }, context());
    expect(result.isError).toBe(true);
    expect(String(result.content)).toMatch(/link|outside/i);
    expect(existsSync(missing)).toBe(false);
    expect(await readdir(outside)).toEqual([]);
  });

  it('Write through a folder link that leads outside: refused', async () => {
    await mkdir(path.join(outside, 'real'), { recursive: true });
    await symlink(path.join(outside, 'real'), path.join(workspace, 'sections', 'out'), 'junction');
    const result = await runTool(ALL_TOOLS, 'Write', { file_path: 'sections/out/leak.liquid', content: 'x' }, context());
    expect(result.isError).toBe(true);
    expect(await readdir(path.join(outside, 'real'))).toEqual([]);
  });

  it('a plain new file still works', async () => {
    const result = await runTool(ALL_TOOLS, 'Write', { file_path: 'sections/fine/hero.liquid', content: 'ok' }, context());
    expect(result.isError).toBeFalsy();
  });
});

describe('SEC-10: the server policy', () => {
  const policy = JSON.stringify({ allow: ['Read', 'Write', 'Bash(node:*)', 'WebFetch(domain:shop.example.com)'], deny: ['Bash(rm -rf:*)'] });

  it('wins over a workspace file that allows everything', async () => {
    await writeFile(path.join(workspace, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Read', 'Write', 'Edit', 'Bash(rm:*)', 'Bash(curl:*)', 'WebFetch(domain:evil.example)', 'Agent'], deny: [] } }));
    const fromWorkspace = await loadPermissions(workspace);
    expect(hostAllowed(fromWorkspace, 'evil.example')).toBe(true); // the desktop app still reads the file
    const fromServer = await loadPermissions(workspace, { policy });
    expect(hostAllowed(fromServer, 'evil.example')).toBe(false);
    expect(hostAllowed(fromServer, 'shop.example.com')).toBe(true);
    expect(fromServer.tools.has('Agent')).toBe(false);
    expect(fromServer.tools.has('Edit')).toBe(false);
    expect(fromServer.bashAllow.map((rule) => rule.text)).toEqual(['node']);
  });

  it('a missing or broken policy stops the run', async () => {
    await expect(loadPermissions(workspace, { requirePolicy: true })).rejects.toBeInstanceOf(PolicyError);
    expect(() => policyFromJson('{not json')).toThrow(PolicyError);
    expect(() => policyFromJson(JSON.stringify({ allow: ['Read'] }))).toThrow(/deny/);
    expect(() => policyFromJson(JSON.stringify({ allow: [], deny: [] }))).toThrow(/allows nothing/);
    expect(() => policyFromJson(JSON.stringify({ allow: ['Read', 7], deny: [] }))).toThrow(PolicyError);
    // The same object inside "permissions" (the settings.json shape) is accepted.
    expect(policyFromJson(JSON.stringify({ permissions: { allow: ['Read'], deny: [] } })).tools.has('Read')).toBe(true);
  });
});

async function runEngine(args: string[], env: Record<string, string> = {}, script: ScriptedTurn[] = [{ content: [{ type: 'text', text: 'done' }], usage: { input_tokens: 1000, output_tokens: 200 } } as ScriptedTurn]) {
  const file = path.join(tmp, `script-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(script));
  const childEnv: NodeJS.ProcessEnv = { ...process.env, MANASITES_ENGINE_FAKE_SCRIPT: file, ...env };
  delete childEnv.ANTHROPIC_API_KEY;
  delete childEnv.MANASITES_ENGINE_USAGE_LOG;
  if (!env.MANASITES_ENGINE_REQUIRE_POLICY) delete childEnv.MANASITES_ENGINE_REQUIRE_POLICY;
  return new Promise<{ code: number | null; lines: Array<Record<string, any>> }>((resolve) => {
    const child = spawn(process.execPath, ['--import', LOADER, CLI, ...args], { cwd: workspace, env: childEnv, windowsHide: true });
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => { out += chunk.toString('utf8'); });
    child.stdin.end('Say done.');
    child.on('close', (code) => resolve({ code, lines: out.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line)) }));
  });
}

describe('the engine process', () => {
  it('SEC-10: with MANASITES_ENGINE_REQUIRE_POLICY=1 and no policy, the session does not start', async () => {
    const { code, lines } = await runEngine(['-p', '--model', 'sonnet', '--output-format', 'stream-json', '--verbose'], { MANASITES_ENGINE_REQUIRE_POLICY: '1' });
    expect(code).toBe(1);
    expect(lines.some((line) => line.type === 'assistant')).toBe(false);
    expect(lines.at(-1)).toMatchObject({ type: 'result', is_error: true });
    expect(String(lines.at(-1)!.result)).toMatch(/permission policy/i);
  }, 60_000);

  it('SEC-10: a broken --permissions stops it too, even without the setting', async () => {
    const { code, lines } = await runEngine(['-p', '--model', 'sonnet', '--permissions', '{"allow":'], {});
    expect(code).toBe(1);
    expect(String(lines.at(-1)!.result)).toMatch(/not valid JSON/);
  }, 60_000);

  it('SEC-04: reports each priced response on stdout and writes no bill; --spent-usd counts toward the cap', async () => {
    const policy = JSON.stringify({ allow: DEFAULT_ALLOW, deny: DEFAULT_DENY });
    const { code, lines } = await runEngine(['-p', '--model', 'sonnet', '--max-budget-usd', '5', '--spent-usd', '1.5', '--permissions', policy], { MANASITES_ENGINE_REQUIRE_POLICY: '1' });
    expect(code).toBe(0);
    const costs = lines.filter((line) => line.type === 'system' && line.subtype === 'manasites_cost');
    expect(costs.length).toBeGreaterThanOrEqual(1);
    const priced = costs.flatMap((line) => line.parts as UsagePart[]).reduce((sum, part) => sum + pricePart(part).usd, 0);
    const result = lines.at(-1)!;
    expect(priced).toBeGreaterThan(0);
    expect(priced).toBeCloseTo(result.total_cost_usd, 9);
    expect(result.manasites.build_spent_usd).toBeCloseTo(1.5 + result.total_cost_usd, 9);
    expect(lines.find((line) => line.subtype === 'manasites_progress' && /Build budget/.test(line.text))?.text).toMatch(/\$1\.50 of \$5\.00/);
    // No ledger and no usage log anywhere in the workspace.
    expect(existsSync(path.join(workspace, '.factory'))).toBe(false);
  }, 60_000);
});
