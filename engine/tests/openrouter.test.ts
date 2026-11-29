import { describe, expect, it } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { applyChunk, newStreamState, OpenRouterModelClient, providersFromEnv, toChatRequest, toMessage } from '../src/openrouter';
import { RoutingModelClient, ScriptedModelClient } from '../src/client';
import { isOpenRouterModel, ratesFor, resolveModel } from '../src/models';
import { billableParts, priceParts } from '../src/cost';
import { commandEnv } from '../src/tools/bash';

const PNG = { type: 'base64', media_type: 'image/png', data: 'AAAA' };
const params = (extra: Partial<BetaMessageStreamParams> = {}): BetaMessageStreamParams => ({
  model: 'deepseek/deepseek-v4.1-flash-1017',
  max_tokens: 1000,
  system: [{ type: 'text', text: 'You build themes.', cache_control: { type: 'ephemeral' } }],
  messages: [{ role: 'user', content: 'Start.' }],
  ...extra,
} as BetaMessageStreamParams);

function sse(chunks: unknown[]): Response {
  const body = chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('') + ': OPENROUTER PROCESSING\n\ndata: [DONE]\n\n';
  return new Response(new TextEncoder().encode(body), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}
const hooks = () => ({ signal: new AbortController().signal });

describe('OpenRouter request translation', () => {
  it('sends system text, tools as functions, and asks for zero-retention hosts that do not train', () => {
    const request = toChatRequest(params({
      tools: [
        { name: 'Read', description: 'Read a file', input_schema: { type: 'object', properties: { file_path: { type: 'string' } } } },
        { type: 'web_search_20250305', name: 'web_search' } as never,
      ],
    }), ['fireworks', 'google-vertex']);
    expect(request.messages[0]).toEqual({ role: 'system', content: 'You build themes.' });
    expect(request.tools).toEqual([{ type: 'function', function: { name: 'Read', description: 'Read a file', parameters: { type: 'object', properties: { file_path: { type: 'string' } } } } }]);
    expect(request.provider).toEqual({ order: ['fireworks', 'google-vertex'], allow_fallbacks: true, data_collection: 'deny', zdr: true, require_parameters: true });
    expect(request).toMatchObject({ stream: true, usage: { include: true }, max_tokens: 1000 });
    expect(JSON.stringify(request)).not.toContain('cache_control');
  });

  it('turns tool calls and results into chat tool messages, with screenshots in a following user message', () => {
    const request = toChatRequest(params({
      messages: [
        { role: 'user', content: 'Check the page.' },
        { role: 'assistant', content: [
          { type: 'thinking', thinking: 'look first', signature: 'openrouter:[{"type":"reasoning.text","text":"look first"}]' },
          { type: 'text', text: 'Taking a screenshot.' },
          { type: 'tool_use', id: 'call_1', name: 'Screenshot', input: { url: '/' } },
        ] },
        { role: 'user', content: [
          { type: 'tool_result', tool_use_id: 'call_1', content: [{ type: 'text', text: 'saved shot.png' }, { type: 'image', source: PNG }] },
          { type: 'text', text: 'Continue.' },
        ] },
        { role: 'assistant', content: [{ type: 'tool_use', id: 'call_2', name: 'Bash', input: { command: 'false' } }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_2', content: 'exit 1', is_error: true }] },
      ] as never,
    }));
    const [, user, assistant, tool, after, assistant2, tool2] = request.messages;
    expect(user).toEqual({ role: 'user', content: 'Check the page.' });
    expect(assistant).toEqual({
      role: 'assistant', content: 'Taking a screenshot.',
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'Screenshot', arguments: '{"url":"/"}' } }],
      reasoning_details: [{ type: 'reasoning.text', text: 'look first' }],
    });
    expect(tool).toEqual({ role: 'tool', tool_call_id: 'call_1', content: 'saved shot.png\n(1 image attached in the next message)' });
    expect(after).toEqual({ role: 'user', content: [
      { type: 'text', text: 'Images from the tool results above:' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
      { type: 'text', text: 'Continue.' },
    ] });
    expect(assistant2).toEqual({ role: 'assistant', content: null, tool_calls: [{ id: 'call_2', type: 'function', function: { name: 'Bash', arguments: '{"command":"false"}' } }] });
    expect(tool2).toEqual({ role: 'tool', tool_call_id: 'call_2', content: 'ERROR: exit 1' });
    expect(request.messages).toHaveLength(7);
  });

  it('reads the host order from the environment', () => {
    expect(providersFromEnv({})).toEqual(['fireworks', 'google-vertex']);
    expect(providersFromEnv({ MANASITES_ENGINE_OPENROUTER_PROVIDERS: 'google-vertex, together' })).toEqual(['google-vertex', 'together']);
    expect(providersFromEnv({ MANASITES_ENGINE_OPENROUTER_PROVIDERS: 'any' })).toEqual([]);
  });
});

describe('OpenRouter answer translation', () => {
  it('joins streamed tool-call pieces, keeps reasoning for the next turn and maps usage for the meter', () => {
    const state = newStreamState();
    applyChunk(state, { model: 'deepseek/deepseek-v4.1-flash-20261017', choices: [{ delta: { reasoning: 'plan ', reasoning_details: [{ type: 'reasoning.text', text: 'plan' }] } }] });
    applyChunk(state, { choices: [{ delta: { content: 'Writing the hero.' } }] });
    applyChunk(state, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_9', function: { name: 'Write', arguments: '{"file_path":"sections/' } }] } }] });
    applyChunk(state, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'hero.liquid","content":"x"}' } }] }, finish_reason: 'tool_calls' }] });
    applyChunk(state, { choices: [], usage: { prompt_tokens: 12_000, completion_tokens: 800, prompt_tokens_details: { cached_tokens: 10_000 } } });
    const message = toMessage(state, 'deepseek/deepseek-v4.1-flash-1017');
    expect(message.stop_reason).toBe('tool_use');
    expect(message.model).toBe('deepseek/deepseek-v4.1-flash-20261017');
    expect(message.content).toEqual([
      { type: 'thinking', thinking: 'plan ', signature: 'openrouter:[{"type":"reasoning.text","text":"plan"}]' },
      { type: 'text', text: 'Writing the hero.' },
      { type: 'tool_use', id: 'call_9', name: 'Write', input: { file_path: 'sections/hero.liquid', content: 'x' } },
    ]);
    expect(message.usage).toMatchObject({ input_tokens: 2000, output_tokens: 800, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 0 });
    // Priced at the DeepSeek card even under the host's dated id: 2000×0.30 + 800×1.20 + 10000×0.006 per million.
    expect(priceParts(billableParts(message.usage, message.model))).toBeCloseTo((2000 * 0.3 + 800 * 1.2 + 10_000 * 0.006) / 1e6, 10);
  });

  it('maps stop reasons and keeps a broken tool input visible to the tool check', () => {
    const cut = newStreamState();
    applyChunk(cut, { choices: [{ delta: { content: 'long…' }, finish_reason: 'length' }] });
    expect(toMessage(cut, 'x/y').stop_reason).toBe('max_tokens');
    const broken = newStreamState();
    applyChunk(broken, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'Bash', arguments: '{"command": ' } }] } }] });
    expect(toMessage(broken, 'x/y').content[0]).toMatchObject({ type: 'tool_use', input: { _unparsed_arguments: '{"command": ' } });
  });

  it('turns a mid-stream error into an API error', () => {
    expect(() => applyChunk(newStreamState(), { error: { code: 502, message: 'host down' } })).toThrow(Anthropic.APIError);
  });
});

describe('OpenRouter client', () => {
  it('streams one request with the key and returns the message', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = new OpenRouterModelClient({
      apiKey: 'sk-or-test', sleep: async () => {},
      fetchImpl: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return sse([{ choices: [{ delta: { content: 'Done.' }, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 10, completion_tokens: 2 } }]); }) as typeof fetch,
    });
    let activity = 0;
    const message = await client.send(params(), { signal: new AbortController().signal, onActivity: (chars) => { activity += chars; } });
    expect(message.content).toEqual([{ type: 'text', text: 'Done.' }]);
    expect(message.stop_reason).toBe('end_turn');
    expect(activity).toBe(5);
    expect(calls[0].url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer sk-or-test');
  });

  it('retries a rate limit, then gives up on a billing error with a plain message', async () => {
    let call = 0;
    const flaky = new OpenRouterModelClient({
      apiKey: 'k', sleep: async () => {},
      fetchImpl: (async () => (++call === 1 ? new Response('{"error":{"message":"slow down"}}', { status: 429 }) : sse([{ choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] }]))) as typeof fetch,
    });
    expect((await flaky.send(params(), hooks())).content).toEqual([{ type: 'text', text: 'ok' }]);
    expect(call).toBe(2);

    const broke = new OpenRouterModelClient({ apiKey: 'k', sleep: async () => {}, fetchImpl: (async () => new Response('{"error":{"message":"Insufficient credits"}}', { status: 402 })) as typeof fetch });
    const error = await broke.send(params(), hooks()).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Anthropic.APIError);
    expect((error as InstanceType<typeof Anthropic.APIError>).status).toBe(402);
    expect((error as Error).message).toContain('Insufficient credits');
  });

  it('stops at once when the build is stopped', async () => {
    const abort = new AbortController();
    abort.abort();
    const client = new OpenRouterModelClient({ apiKey: 'k', fetchImpl: (async () => sse([])) as typeof fetch });
    await expect(client.send(params(), { signal: abort.signal })).rejects.toBeInstanceOf(Anthropic.APIUserAbortError);
  });
});

describe('routing between Anthropic and OpenRouter', () => {
  it('sends "maker/model" ids to OpenRouter and Claude ids to Anthropic', async () => {
    const anthropic = new ScriptedModelClient([{ content: [{ type: 'text', text: 'claude' }] }]);
    const openrouter = new ScriptedModelClient([{ content: [{ type: 'text', text: 'deepseek' }] }]);
    const router = new RoutingModelClient(anthropic, openrouter);
    expect((await router.send(params(), hooks())).content[0]).toMatchObject({ text: 'deepseek' });
    expect((await router.send(params({ model: 'claude-sonnet-5-5' }), hooks())).content[0]).toMatchObject({ text: 'claude' });
    await expect(new RoutingModelClient(anthropic, null).send(params(), hooks())).rejects.toThrow(/no OpenRouter API key/);
  });

  it('routes a tier only when MANASITES_ENGINE_ROUTE_<TIER> names an OpenRouter model', () => {
    expect(resolveModel('sonnet', {}).id).toBe('claude-sonnet-5-5');
    const routed = resolveModel('sonnet', { MANASITES_ENGINE_ROUTE_SONNET: 'deepseek/deepseek-v4.1-flash-1017' });
    expect(routed).toMatchObject({ tier: 'sonnet', id: 'deepseek/deepseek-v4.1-flash-1017', thinking: 'off', effort: null, fallbacks: null, compaction: false });
    expect(routed.rates.output).toBe(1.2);
    expect(resolveModel('opus', { MANASITES_ENGINE_ROUTE_SONNET: 'deepseek/deepseek-v4.1-flash-1017' }).id).toBe('claude-opus-5-5');
    expect(resolveModel('haiku', { MANASITES_ENGINE_ROUTE_HAIKU: 'claude-opus-5-5' }).id).toBe('claude-haiku-5-5');   // not an OpenRouter id
    expect(isOpenRouterModel('claude-sonnet-5-5')).toBe(false);
    // An unknown OpenRouter model is billed at the dearest known rates, never under-counted.
    expect(ratesFor('someone/new-model').known).toBe(false);
    expect(ratesFor('someone/new-model').rates.output).toBeGreaterThanOrEqual(20);
  });

  it('never passes the OpenRouter key to the commands the AI runs', () => {
    const env = commandEnv({ PATH: '/bin', OPENROUTER_API_KEY: 'sk-or-x', MANASITES_OPENROUTER_API_KEY: 'sk-or-y', ANTHROPIC_API_KEY: 'a' });
    expect(env).toEqual({ PATH: '/bin' });
  });
});
