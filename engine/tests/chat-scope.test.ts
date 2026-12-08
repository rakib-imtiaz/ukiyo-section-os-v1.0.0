// Build chat (2026-12-07), the engine side: a policy can limit the file tools to some files and
// folders. A plan run reads the theme folders only (never API.txt next to them); an apply run writes
// the planned files only.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PolicyError, inScope, policyFromJson, scopeEntry } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';
import { ALL_TOOLS, runTool } from '../src/tools/index';
import type { ToolContext } from '../src/tools/types';

let workspace: string;
beforeAll(async () => {
  workspace = await mkdtemp(path.join(tmpdir(), 'chat-scope-'));
  await mkdir(path.join(workspace, 'sections'), { recursive: true });
  await mkdir(path.join(workspace, 'snippets'), { recursive: true });
  await writeFile(path.join(workspace, 'sections', 'hero.liquid'), '<h1>Hello</h1>\n');
  await writeFile(path.join(workspace, 'sections', 'footer.liquid'), '<footer>Bye</footer>\n');
  await writeFile(path.join(workspace, 'snippets', 'card.liquid'), '<div>card</div>\n');
  await writeFile(path.join(workspace, 'API.txt'), 'shpss_secret_value\n');
});
afterAll(async () => { await rm(workspace, { recursive: true, force: true }); });

const PLAN = JSON.stringify({ allow: ['Read', 'Glob', 'Grep'], deny: ['Write', 'Edit', 'Bash'], readPaths: ['sections', 'snippets'] });
const APPLY = JSON.stringify({ allow: ['Read', 'Glob', 'Grep', 'Edit', 'Write'], deny: ['Bash'], readPaths: ['sections', 'snippets'], writePaths: ['sections/hero.liquid'] });
const context = (policy: string): ToolContext => ({
  workspace, permissions: policyFromJson(policy), readState: new Map(),
  signal: new AbortController().signal, commandEnv: commandEnv(process.env), bashPath: findBash(), todos: [],
});
const tools = (policy: string) => ALL_TOOLS.filter((tool) => policyFromJson(policy).tools.has(tool.name));

describe('scope entries', () => {
  it('keeps project-relative paths and refuses anything that could leave the project', () => {
    expect(scopeEntry('sections/')).toBe('sections');
    expect(scopeEntry('./sections\\hero.liquid')).toBe('sections/hero.liquid');
    for (const bad of ['', '.', '/etc', 'C:/x', '../API.txt', 'sections/../API.txt', 'sections/*.liquid']) expect(scopeEntry(bad)).toBeNull();
  });
  it('a file is in scope under its folder or as itself, never by a shared name start', () => {
    expect(inScope(['sections'], 'sections/hero.liquid')).toBe(true);
    expect(inScope(['sections/hero.liquid'], 'sections/hero.liquid')).toBe(true);
    expect(inScope(['sections'], 'sections-old/hero.liquid')).toBe(false);
    expect(inScope(['sections/hero.liquid'], 'sections/hero.liquid.bak')).toBe(false);
    expect(inScope(null, 'API.txt')).toBe(true);
  });
  it('a policy with a path outside the project does not load', () => {
    expect(() => policyFromJson(JSON.stringify({ allow: ['Read'], deny: [], readPaths: ['../'] }))).toThrow(PolicyError);
    expect(() => policyFromJson(JSON.stringify({ allow: ['Read'], deny: [], writePaths: 'sections' }))).toThrow(PolicyError);
  });
});

describe('plan run: theme folders only, no writing', () => {
  it('reads a theme file, but not API.txt next to the theme folders', async () => {
    expect((await runTool(tools(PLAN), 'Read', { file_path: 'sections/hero.liquid' }, context(PLAN))).isError).toBeFalsy();
    const secret = await runTool(tools(PLAN), 'Read', { file_path: 'API.txt' }, context(PLAN));
    expect(secret.isError).toBe(true);
    expect(String(secret.content)).not.toContain('shpss_');
  });
  it('Grep and Glob never list or search files outside the scope', async () => {
    const grep = await runTool(tools(PLAN), 'Grep', { pattern: 'shpss_|Hello', output_mode: 'content' }, context(PLAN));
    expect(String(grep.content)).toContain('Hello');
    expect(String(grep.content)).not.toContain('shpss_');
    const glob = await runTool(tools(PLAN), 'Glob', { pattern: '**/*' }, context(PLAN));
    expect(String(glob.content)).toContain('sections/hero.liquid');
    expect(String(glob.content)).not.toContain('API.txt');
  });
  it('has no Write or Edit tool at all', async () => {
    const result = await runTool(tools(PLAN), 'Write', { file_path: 'sections/hero.liquid', content: 'x' }, context(PLAN));
    expect(result.isError).toBe(true);
    expect(await readFile(path.join(workspace, 'sections', 'hero.liquid'), 'utf8')).toBe('<h1>Hello</h1>\n');
  });
});

describe('apply run: the planned files only', () => {
  it('edits the planned file', async () => {
    const ctx = context(APPLY);
    await runTool(tools(APPLY), 'Read', { file_path: 'sections/hero.liquid' }, ctx);
    const result = await runTool(tools(APPLY), 'Edit', { file_path: 'sections/hero.liquid', old_string: 'Hello', new_string: 'Welcome' }, ctx);
    expect(result.isError).toBeFalsy();
    expect(await readFile(path.join(workspace, 'sections', 'hero.liquid'), 'utf8')).toBe('<h1>Welcome</h1>\n');
  });
  it('refuses to change or create any other file, even one it may read', async () => {
    const ctx = context(APPLY);
    await runTool(tools(APPLY), 'Read', { file_path: 'sections/footer.liquid' }, ctx);
    const edit = await runTool(tools(APPLY), 'Edit', { file_path: 'sections/footer.liquid', old_string: 'Bye', new_string: 'x' }, ctx);
    expect(edit.isError).toBe(true);
    expect(String(edit.content)).toMatch(/not in the approved plan/);
    const create = await runTool(tools(APPLY), 'Write', { file_path: 'sections/new.liquid', content: 'x' }, ctx);
    expect(create.isError).toBe(true);
    const outside = await runTool(tools(APPLY), 'Write', { file_path: 'API.txt', content: 'x' }, ctx);
    expect(outside.isError).toBe(true);
    expect(await readFile(path.join(workspace, 'sections', 'footer.liquid'), 'utf8')).toBe('<footer>Bye</footer>\n');
    expect(await readFile(path.join(workspace, 'API.txt'), 'utf8')).toBe('shpss_secret_value\n');
  });
});
