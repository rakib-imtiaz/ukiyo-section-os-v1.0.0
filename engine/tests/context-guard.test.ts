// The price-step guard (context-guard.ts): which models have a dearer rate card past a prompt size, and
// how the engine keeps every request of every model under it — in the table, in the helpers, and in the
// agent loop against the scripted fake model (no network).
import type { BetaMessageParam, BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Session } from '../src/agent';
import { ScriptedModelClient, type ScriptHandler } from '../src/client';
import { CLEARED_NOTE, clearOldToolResults, clipToFit, estimateTokens, fitResults } from '../src/context-guard';
import { CostMeter, pricePart } from '../src/cost';
import { Emitter } from '../src/events';
import { CLIENT_TRIM_AT, MODELS, OPENROUTER_MODELS, TIERS, openRouterSpec, priceStep, promptLimit, ratesFor, resolveModel, worstCaseRates, type Tier } from '../src/models';
import { DEFAULT_ALLOW, DEFAULT_DENY, permissionsFrom } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';

let tmp: string;
let workspace: string;
let bigFile: string;
beforeAll(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-engine-guard-'));
  workspace = path.join(tmp, 'ws');
  await mkdir(workspace, { recursive: true });
  bigFile = path.join(workspace, 'big.txt');
  await writeFile(bigFile, Array.from({ length: 600 }, (_, line) => `line ${line} ${'x'.repeat(90)}`).join('\n'));
});
afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

describe('which models have a price step', () => {
  it('Haiku 5.5 over 100K prompt tokens and GPT-6.1 Terra from 272K; every other model has one card', () => {
    expect(priceStep(MODELS.haiku)).toBe(100_000);
    expect(priceStep(MODELS.opus)).toBeNull();
    expect(priceStep(MODELS.sonnet)).toBeNull();
    expect(priceStep(openRouterSpec('sonnet', 'openai/gpt-6.1-terra'))).toBe(271_999);
    for (const id of ['deepseek/deepseek-v4.1-flash-1017', 'google/gemini-4-hydrogen', 'google/gemini-4-neon']) expect(priceStep(openRouterSpec('sonnet', id))).toBeNull();
  });

  it('bills GPT-6.1 Terra at 2x input / 1.5x output from 272,000 prompt tokens (dated ids too), and budgets for it', () => {
    expect(ratesFor('openai/gpt-6.1-terra', 271_999).rates).toMatchObject({ input: 1, output: 5 });
    expect(ratesFor('openai/gpt-6.1-terra', 272_000).rates).toMatchObject({ input: 2, output: 7.5, cacheRead: 0.1 });
    expect(ratesFor('openai/gpt-6.1-terra-20261101', 300_000).rates.input).toBe(2);
    // 300K prompt of which 250K cache reads: priced on the long card as one request.
    const usd = pricePart({ kind: 'message', model: 'openai/gpt-6.1-terra', input: 50_000, output: 1_000, cacheRead: 250_000, cacheWrite5m: 0, cacheWrite1h: 0 }).usd;
    expect(usd).toBeCloseTo((50_000 * 2 + 1_000 * 7.5 + 250_000 * 0.1) / 1e6, 9);
    expect(worstCaseRates(openRouterSpec('sonnet', 'openai/gpt-6.1-terra'))).toMatchObject({ input: 2, output: 7.5 });
  });
});

describe('every model stays under its step', () => {
  it('Claude models compact server-side at or below their prompt limit (below the step on Haiku)', () => {
    for (const tier of TIERS) {
      const spec = MODELS[tier];
      expect(spec.compaction, tier).toBe(true);
      expect(spec.contextTrimAt, tier).toBeNull();
      expect(spec.compactionTrigger, tier).toBeLessThanOrEqual(promptLimit(spec));
    }
    expect(promptLimit(MODELS.haiku)).toBeLessThan(100_000);
  });

  it('OpenRouter routes, which have no server compaction, clear old outputs below the step and never later than 150K', () => {
    for (const id of Object.keys(OPENROUTER_MODELS)) {
      const spec = openRouterSpec('opus', id);
      expect(spec.contextTrimAt, id).not.toBeNull();
      expect(spec.contextTrimAt!, id).toBeLessThanOrEqual(CLIENT_TRIM_AT);
      expect(spec.contextTrimAt!, id).toBeLessThanOrEqual(promptLimit(spec));
    }
  });
});

const result = (id: string, content: BetaToolResultBlockParam['content']): BetaToolResultBlockParam => ({ type: 'tool_result', tool_use_id: id, content });
const png = { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png' as const, data: 'AAAA' } };

describe('fitResults: cuts only this turn\'s new outputs', () => {
  it('leaves outputs that fit alone (same objects)', () => {
    const results = [result('a', 'short')];
    expect(fitResults(results, 1_000)).toEqual({ results, cut: 0 });
    expect(fitResults(results, 1_000).results[0]).toBe(results[0]);
  });

  it('cuts the longest output first, keeps short ones whole, and says how to read the rest', () => {
    const long = 'L'.repeat(90_000);
    const results = [result('a', 'keep me'), result('b', long), result('c', [{ type: 'text', text: 'M'.repeat(30_000) }])];
    const fitted = fitResults(results, 12_000);
    expect(estimateTokens(fitted.results)).toBeLessThanOrEqual(12_000);
    expect(fitted.results[0]).toBe(results[0]);
    expect(String(fitted.results[1].content)).toMatch(/^L+\n\n\[Output cut at \d+ of 90000 characters/);
    expect(fitted.cut).toBeGreaterThanOrEqual(1);
  });

  it('drops images only when text alone cannot make room', () => {
    const results = [result('a', [{ type: 'text', text: 'Screenshot:' }, png, png])];
    const fitted = fitResults(results, 2_000);
    expect(estimateTokens(fitted.results)).toBeLessThanOrEqual(2_000);
    expect(JSON.stringify(fitted.results)).toContain('2 image(s) or file(s) left out');
    expect(JSON.stringify(fitted.results)).toContain('Screenshot:');
  });
});

describe('clearOldToolResults: oldest first, last turns kept, pairs intact', () => {
  const conversation = (): BetaMessageParam[] => {
    const messages: BetaMessageParam[] = [{ role: 'user', content: 'Build the page.' }];
    for (let turn = 0; turn < 6; turn++) {
      messages.push({ role: 'assistant', content: [{ type: 'tool_use', id: `t${turn}`, name: 'Read', input: { file_path: 'x' } }] });
      messages.push({ role: 'user', content: [result(`t${turn}`, `${turn}:${'o'.repeat(30_000)}`)] });
    }
    return messages;
  };
  const contentOf = (message: BetaMessageParam) => (message.content as BetaToolResultBlockParam[])[0].content;

  it('clears just enough of the oldest outputs to reach the target', () => {
    const messages = conversation();
    const before = estimateTokens(messages);
    const cleared = clearOldToolResults(messages, before - 15_000);
    expect(cleared).toBe(2);
    expect(contentOf(messages[2])).toBe(CLEARED_NOTE);
    expect(contentOf(messages[4])).toBe(CLEARED_NOTE);
    expect(String(contentOf(messages[6]))).toMatch(/^2:o/);
    expect(estimateTokens(messages)).toBeLessThanOrEqual(before - 15_000);
    expect(messages[0].content).toBe('Build the page.');
    expect(messages.filter((message) => message.role === 'assistant')).toHaveLength(6);
  });

  it('never clears the last 3 tool turns, even when the target cannot be reached', () => {
    const messages = conversation();
    expect(clearOldToolResults(messages, 0)).toBe(3);
    for (const index of [8, 10, 12]) expect(String(contentOf(messages[index]))).not.toBe(CLEARED_NOTE);
  });
});

describe('the agent loop', () => {
  function setup(script: ScriptHandler, tier: Tier, env: NodeJS.ProcessEnv = {}, allow: string[] = DEFAULT_ALLOW, fetchImpl?: typeof fetch) {
    const client = new ScriptedModelClient(script);
    const lines: Array<Record<string, any>> = [];
    const emitter = new Emitter((line) => { lines.push(JSON.parse(line)); }, 'sess-guard');
    const meter = new CostMeter({ capUsd: null, ledgerPath: null, sessionId: 'sess-guard' });
    const session = new Session({
      client, workspace, tier, meter, emitter, permissions: permissionsFrom(allow, DEFAULT_DENY),
      bashPath: findBash(), commandEnv: commandEnv(), signal: new AbortController().signal, env, date: '2026-12-06', ...(fetchImpl ? { fetchImpl } : {}),
    });
    return { client, lines, session };
  }
  const read = (id: string) => ({ type: 'tool_use', id, name: 'Read', input: { file_path: bigFile } });
  const lastResults = (messages: BetaMessageParam[]) => messages[messages.length - 1].content as BetaToolResultBlockParam[];

  it('Haiku near its 100K step: the new output is cut so the next request stays under it', async () => {
    const { client, lines, session } = setup((_params, call) => (call === 0
      ? { content: [read('r1')], usage: { input_tokens: 90_000, output_tokens: 500 } }
      : { content: [{ type: 'text', text: 'done' }] }), 'haiku');
    await session.run('Read big.txt.');
    const [output] = lastResults(client.requests[1].messages);
    expect(String(output.content)).toContain('[Output cut at');
    expect(90_500 + estimateTokens([output])).toBeLessThanOrEqual(promptLimit(MODELS.haiku));
    expect(lines.some((line) => line.subtype === 'manasites_progress' && /Shortened 1 long tool output/.test(line.text))).toBe(true);
    // Customers read these notes: no model names or prices.
    expect(lines.filter((line) => line.subtype === 'manasites_progress').map((line) => line.text).join(' ')).not.toMatch(/haiku|claude|price|\$/i);
  });

  it('Sonnet at the same size (one price at any length): the output goes through whole', async () => {
    const { client, session } = setup((_params, call) => (call === 0
      ? { content: [read('r1')], usage: { input_tokens: 90_000, output_tokens: 500 } }
      : { content: [{ type: 'text', text: 'done' }] }), 'sonnet');
    await session.run('Read big.txt.');
    const [output] = lastResults(client.requests[1].messages);
    expect(String(output.content)).not.toContain('[Output cut at');
  });

  it('an OpenRouter route past 150K clears its oldest outputs and keeps the last three', async () => {
    const prompts = [20_000, 40_000, 60_000, 80_000, 100_000, 160_000];
    const { client, lines, session } = setup((_params, call) => (call < prompts.length
      ? { content: [read(`r${call}`)], usage: { input_tokens: prompts[call], output_tokens: 200 } }
      : { content: [{ type: 'text', text: 'done' }] }), 'sonnet', { MANASITES_ENGINE_ROUTE_SONNET: 'openai/gpt-6.1-terra' });
    await session.run('Read big.txt six times.');
    expect(client.requests[0].model).toBe('openai/gpt-6.1-terra');
    const final = client.requests[prompts.length].messages;
    const outputs = final.filter((message) => message.role === 'user' && Array.isArray(message.content)).map((message) => (message.content as BetaToolResultBlockParam[])[0].content);
    expect(outputs[0]).toBe(CLEARED_NOTE);
    expect(outputs.slice(-3).every((content) => content !== CLEARED_NOTE)).toBe(true);
    expect(lines.some((line) => line.subtype === 'manasites_progress' && /Cleared \d+ old tool output/.test(line.text))).toBe(true);
    // Before the clear, nothing sent was edited: request 5 still held output 0 whole.
    const earlier = client.requests[5].messages.filter((message) => message.role === 'user' && Array.isArray(message.content));
    expect((earlier[0].content as BetaToolResultBlockParam[])[0].content).not.toBe(CLEARED_NOTE);
  });

  it('a Claude session never edits sent history, however long it grows (the server compacts instead)', async () => {
    const prompts = [20_000, 60_000, 160_000, 200_000];
    const { client, session } = setup((_params, call) => (call < prompts.length
      ? { content: [read(`r${call}`)], usage: { input_tokens: prompts[call], output_tokens: 200 } }
      : { content: [{ type: 'text', text: 'done' }] }), 'sonnet');
    await session.run('Read big.txt four times.');
    for (let index = 1; index < client.requests.length; index++) {
      const before = client.requests[index - 1].messages;
      expect(client.requests[index].messages.slice(0, before.length)).toEqual(before);
    }
    expect(JSON.stringify(client.requests.at(-1))).not.toContain(CLEARED_NOTE);
  });

  it('WebFetch over a long page sends the summarizer only what fits under Haiku\'s step', async () => {
    const page = `<p>${'Lorem ipsum dolor sit amet. '.repeat(20_000)}</p>`;
    const fetchImpl = (async () => new Response(page, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })) as unknown as typeof fetch;
    const { client, session } = setup((params, call) => (call === 0
      ? { content: [{ type: 'tool_use', id: 'w1', name: 'WebFetch', input: { url: 'https://react.example.com/blog', prompt: 'Title?' } }] }
      : call === 1 ? { content: [{ type: 'text', text: 'The title is Lorem.' }] } : { content: [{ type: 'text', text: 'done' }] }), 'sonnet', {}, [...DEFAULT_ALLOW, 'WebFetch(domain:react.example.com)'], fetchImpl);
    await session.run('Fetch the blog.');
    const summary = client.requests[1];
    expect(summary.model).toBe(resolveModel('haiku', {}).id);
    expect(estimateTokens({ system: summary.system, messages: summary.messages })).toBeLessThanOrEqual(promptLimit(MODELS.haiku));
    expect(JSON.stringify(lastResults(client.requests[2].messages))).toContain('Answered from the first');
    expect(clipToFit('abc', 100_000, 10)).toEqual({ text: 'abc', clipped: false });
  });
});
