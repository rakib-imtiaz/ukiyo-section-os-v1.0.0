// OpenRouter: the engine's door to non-Anthropic models (DeepSeek, GPT, Gemini …).
//
// The rest of the engine builds Anthropic-shaped requests and reads Anthropic-shaped answers. This
// client translates one request into OpenRouter's OpenAI-style chat API (streamed), and the answer
// back into an Anthropic-shaped message, so the agent loop, the tools, the budget and the usage log
// need no second code path. Anthropic-only request fields (cache_control, thinking, betas, compaction,
// fallbacks, output_config) are simply not sent.
//
// Privacy: every request asks OpenRouter for zero-data-retention hosts that do not train on prompts
// (`provider.zdr`, `provider.data_collection: "deny"`), on top of the account's own privacy settings.
import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessage, BetaMessageParam, BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { fakeMessage, type ModelClient, type SendHooks, type ScriptedTurn } from './client';
import { envAny } from './env-names';

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
/** Hosts tried first, in order (OpenRouter slugs). Both keep no data and serve DeepSeek V4.1 Flash. */
export const DEFAULT_PROVIDERS = ['fireworks', 'google-vertex'];
/** Marks a thinking block that carries OpenRouter reasoning details (sent back on the next turn). */
const SIGNATURE_PREFIX = 'openrouter:';
const RETRY_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504, 520, 522, 524, 529]);

type ChatPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } };
interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | ChatPart[] | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  reasoning_details?: unknown[];
}
export interface ChatRequest {
  model: string;
  messages: ChatMessage[];
  max_tokens: number;
  stream: true;
  usage: { include: true };
  tools?: Array<{ type: 'function'; function: { name: string; description?: string; parameters: unknown } }>;
  provider: { order?: string[]; allow_fallbacks: boolean; data_collection: 'deny'; zdr: true; require_parameters: true };
}

export interface OpenRouterOptions {
  apiKey: string;
  /** Host order (OpenRouter provider slugs). Empty = let OpenRouter choose among allowed hosts. */
  providers?: string[];
  url?: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  timeoutMs?: number;
  /** Waits between retries (tests pass a fast one). */
  sleep?: (ms: number) => Promise<void>;
}

// ---- request: Anthropic → OpenRouter ---------------------------------------------------------

type Block = Record<string, unknown> & { type: string };

function imagePart(block: Block): ChatPart | null {
  const source = block.source as { type?: string; media_type?: string; data?: string; url?: string } | undefined;
  if (source?.type === 'base64' && source.data) return { type: 'image_url', image_url: { url: `data:${source.media_type ?? 'image/png'};base64,${source.data}` } };
  if (source?.type === 'url' && source.url) return { type: 'image_url', image_url: { url: source.url } };
  return null;
}

function systemText(system: BetaMessageStreamParams['system']): string {
  if (!system) return '';
  if (typeof system === 'string') return system;
  return system.map((block) => ('text' in block ? block.text : '')).filter(Boolean).join('\n\n');
}

/** A tool result's content as text, plus any images it carried (chat "tool" messages are text only). */
function toolResult(block: Block): { text: string; images: ChatPart[] } {
  const content = block.content as string | Block[] | undefined;
  const images: ChatPart[] = [];
  let text = '';
  if (typeof content === 'string') text = content;
  else if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const item of content) {
      if (item.type === 'text') parts.push(String(item.text ?? ''));
      else if (item.type === 'image') { const image = imagePart(item); if (image) images.push(image); }
    }
    text = parts.join('\n');
    if (images.length) text = `${text}${text ? '\n' : ''}(${images.length} image${images.length > 1 ? 's' : ''} attached in the next message)`;
  }
  if (block.is_error) text = `ERROR: ${text}`;
  return { text: text || '(no output)', images };
}

function userMessages(content: BetaMessageParam['content']): ChatMessage[] {
  if (typeof content === 'string') return [{ role: 'user', content }];
  const tools: ChatMessage[] = [];
  const parts: ChatPart[] = [];
  const toolImages: ChatPart[] = [];
  for (const raw of content as unknown as Block[]) {
    if (raw.type === 'tool_result') {
      const result = toolResult(raw);
      tools.push({ role: 'tool', tool_call_id: String(raw.tool_use_id), content: result.text });
      toolImages.push(...result.images);
    } else if (raw.type === 'text') parts.push({ type: 'text', text: String(raw.text ?? '') });
    else if (raw.type === 'image') { const image = imagePart(raw); if (image) parts.push(image); }
  }
  // Tool answers must directly follow the assistant turn that asked; screenshots and the user's own
  // words come after them in one user message.
  const after: ChatPart[] = toolImages.length ? [{ type: 'text', text: 'Images from the tool results above:' }, ...toolImages, ...parts] : parts;
  return after.length ? [...tools, { role: 'user', content: after }] : tools;
}

function assistantMessage(content: BetaMessageParam['content']): ChatMessage {
  if (typeof content === 'string') return { role: 'assistant', content };
  const texts: string[] = [];
  const calls: ToolCall[] = [];
  let details: unknown[] | undefined;
  for (const raw of content as unknown as Block[]) {
    if (raw.type === 'text') texts.push(String(raw.text ?? ''));
    else if (raw.type === 'tool_use') calls.push({ id: String(raw.id), type: 'function', function: { name: String(raw.name), arguments: JSON.stringify(raw.input ?? {}) } });
    else if (raw.type === 'thinking' && typeof raw.signature === 'string' && raw.signature.startsWith(SIGNATURE_PREFIX)) {
      try { details = JSON.parse(raw.signature.slice(SIGNATURE_PREFIX.length)) as unknown[]; } catch { /* not ours: drop */ }
    }
  }
  const message: ChatMessage = { role: 'assistant', content: texts.join('\n\n') || null };
  if (calls.length) message.tool_calls = calls;
  if (details?.length) message.reasoning_details = details;
  return message;
}

/** One Anthropic-shaped request as an OpenRouter chat request. */
export function toChatRequest(params: BetaMessageStreamParams, providers: string[] = DEFAULT_PROVIDERS): ChatRequest {
  const messages: ChatMessage[] = [];
  const system = systemText(params.system);
  if (system) messages.push({ role: 'system', content: system });
  for (const message of params.messages) {
    if (message.role === 'assistant') messages.push(assistantMessage(message.content));
    else messages.push(...userMessages(message.content));
  }
  const tools = (params.tools ?? [])
    .map((tool) => tool as unknown as Block)
    .filter((tool) => tool.input_schema)   // server tools (web search …) have no OpenRouter equivalent
    .map((tool) => ({ type: 'function' as const, function: { name: String(tool.name), description: tool.description as string | undefined, parameters: tool.input_schema } }));
  const request: ChatRequest = {
    model: params.model,
    messages,
    max_tokens: params.max_tokens,
    stream: true,
    usage: { include: true },
    provider: { allow_fallbacks: true, data_collection: 'deny', zdr: true, require_parameters: true },
  };
  if (providers.length) request.provider.order = providers;
  if (tools.length) request.tools = tools;
  return request;
}

// ---- response: OpenRouter stream → Anthropic message -------------------------------------------

interface StreamState {
  model: string | null;
  text: string;
  reasoning: string;
  details: unknown[];
  calls: Map<number, { id: string; name: string; args: string }>;
  finish: string | null;
  usage: Record<string, unknown> | null;
}

export function newStreamState(): StreamState {
  return { model: null, text: '', reasoning: '', details: [], calls: new Map(), finish: null, usage: null };
}

/** Folds one streamed chunk into the state. Returns the number of generated characters (for heartbeats). */
export function applyChunk(state: StreamState, chunk: Record<string, unknown>): number {
  if (chunk.error) {
    const error = chunk.error as { code?: number | string; message?: string };
    throw apiError(Number(error.code) || 500, error.message ?? 'OpenRouter stream error');
  }
  if (typeof chunk.model === 'string') state.model = chunk.model;
  if (chunk.usage) state.usage = chunk.usage as Record<string, unknown>;
  let chars = 0;
  for (const choice of (chunk.choices as Array<Record<string, unknown>> | undefined) ?? []) {
    const delta = (choice.delta ?? {}) as Record<string, unknown>;
    if (typeof delta.content === 'string') { state.text += delta.content; chars += delta.content.length; }
    if (typeof delta.reasoning === 'string') { state.reasoning += delta.reasoning; chars += delta.reasoning.length; }
    if (Array.isArray(delta.reasoning_details)) state.details.push(...delta.reasoning_details);
    for (const call of (delta.tool_calls as Array<Record<string, unknown>> | undefined) ?? []) {
      const index = Number(call.index ?? 0);
      const fn = (call.function ?? {}) as { name?: string; arguments?: string };
      const entry = state.calls.get(index) ?? { id: '', name: '', args: '' };
      if (typeof call.id === 'string' && call.id) entry.id = call.id;
      if (fn.name) entry.name += fn.name;
      if (fn.arguments) { entry.args += fn.arguments; chars += fn.arguments.length; }
      state.calls.set(index, entry);
    }
    if (typeof choice.finish_reason === 'string') state.finish = choice.finish_reason;
  }
  return chars;
}

let callIds = 0;
/** The finished stream as an Anthropic-shaped message (usage mapped to the cost meter's fields). */
export function toMessage(state: StreamState, requestedModel: string): BetaMessage {
  const content: Array<Record<string, unknown>> = [];
  if (state.reasoning.trim() || state.details.length) {
    content.push({ type: 'thinking', thinking: state.reasoning, signature: `${SIGNATURE_PREFIX}${JSON.stringify(state.details)}` });
  }
  if (state.text) content.push({ type: 'text', text: state.text });
  for (const [, call] of [...state.calls.entries()].sort((a, b) => a[0] - b[0])) {
    let input: unknown;
    try { input = call.args.trim() ? JSON.parse(call.args) : {}; } catch { input = { _unparsed_arguments: call.args.slice(0, 2000) }; }
    content.push({ type: 'tool_use', id: call.id || `call_or_${++callIds}`, name: call.name, input });
  }
  if (!content.length) content.push({ type: 'text', text: '' });
  const hasCalls = state.calls.size > 0;
  const stop = hasCalls ? 'tool_use'
    : state.finish === 'length' ? 'max_tokens'
      : state.finish === 'content_filter' ? 'refusal' : 'end_turn';
  const usage = state.usage ?? {};
  const details = (usage.prompt_tokens_details ?? {}) as { cached_tokens?: number; cache_write_tokens?: number };
  const prompt = Number(usage.prompt_tokens ?? 0);
  const cached = Number(details.cached_tokens ?? 0);
  const written = Number(details.cache_write_tokens ?? 0);
  const turn: ScriptedTurn = {
    content,
    stop_reason: stop,
    model: state.model ?? requestedModel,
    usage: {
      input_tokens: Math.max(0, prompt - cached - written),
      output_tokens: Number(usage.completion_tokens ?? 0),
      cache_read_input_tokens: cached,
      cache_creation_input_tokens: written,
    },
  };
  return fakeMessage(turn, requestedModel);
}

// ---- the client --------------------------------------------------------------------------------

function apiError(status: number, message: string): Error {
  const type = status === 401 ? 'authentication_error' : status === 402 ? 'billing_error' : status === 429 ? 'rate_limit_error' : status === 403 ? 'permission_error' : status >= 500 ? 'api_error' : 'invalid_request_error';
  return Anthropic.APIError.generate(status, { error: { type, message: `OpenRouter: ${message}` } }, `OpenRouter: ${message}`, new Headers());
}

async function* sseEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith('data:')) continue;   // ": OPENROUTER PROCESSING" keep-alives and blank lines
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try { yield JSON.parse(data) as Record<string, unknown>; } catch { /* a partial or odd line: skip */ }
    }
    if (done) return;
  }
}

export class OpenRouterModelClient implements ModelClient {
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  constructor(private readonly options: OpenRouterOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async send(params: BetaMessageStreamParams, hooks: SendHooks): Promise<BetaMessage> {
    const body = JSON.stringify(toChatRequest(params, this.options.providers ?? DEFAULT_PROVIDERS));
    const retries = this.options.maxRetries ?? 4;
    for (let attempt = 0; ; attempt++) {
      if (hooks.signal.aborted) throw new Anthropic.APIUserAbortError();
      const signal = AbortSignal.any([hooks.signal, AbortSignal.timeout(this.options.timeoutMs ?? 15 * 60_000)]);
      let response: Response;
      try {
        response = await this.fetchImpl(this.options.url ?? OPENROUTER_URL, {
          method: 'POST',
          signal,
          headers: { authorization: `Bearer ${this.options.apiKey}`, 'content-type': 'application/json', 'x-title': 'Manasites Engine' },
          body,
        });
      } catch (error) {
        if (hooks.signal.aborted) throw new Anthropic.APIUserAbortError();
        if (attempt < retries) { await this.sleep(backoff(attempt)); continue; }
        throw apiError(503, `network error: ${error instanceof Error ? error.message : String(error)}`);
      }
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => '');
        let message = text.slice(0, 400) || response.statusText;
        try { message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? message; } catch { /* plain text */ }
        if (RETRY_STATUS.has(response.status) && attempt < retries) { await this.sleep(backoff(attempt)); continue; }
        throw apiError(response.status, message);
      }
      const state = newStreamState();
      try {
        for await (const chunk of sseEvents(response.body)) {
          // Fold first: `hooks.onActivity?.(applyChunk(…))` would skip the fold when there is no hook.
          const chars = applyChunk(state, chunk);
          hooks.onActivity?.(chars);
        }
      } catch (error) {
        if (hooks.signal.aborted) throw new Anthropic.APIUserAbortError();
        // A host that fails mid-stream is retried like a failed request (nothing was billed to us yet
        // that we keep: the half answer is dropped).
        const status = error instanceof Anthropic.APIError ? error.status ?? 500 : 503;
        if (RETRY_STATUS.has(status) && attempt < retries) { await this.sleep(backoff(attempt)); continue; }
        if (error instanceof Anthropic.APIError) throw error;
        throw apiError(503, `stream broke: ${error instanceof Error ? error.message : String(error)}`);
      }
      return toMessage(state, params.model);
    }
  }
}

function backoff(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 500);
}

/** MANASITES_ENGINE_OPENROUTER_PROVIDERS="fireworks,google-vertex" → host order; unset → the default. */
export function providersFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = envAny('MANASITES_ENGINE_OPENROUTER_PROVIDERS', env)?.trim();
  if (!raw) return DEFAULT_PROVIDERS;
  if (raw.toLowerCase() === 'any') return [];
  return raw.split(',').map((slug) => slug.trim()).filter(Boolean);
}

export function createOpenRouterClient(apiKey: string, env: NodeJS.ProcessEnv = process.env): OpenRouterModelClient {
  return new OpenRouterModelClient({ apiKey, providers: providersFromEnv(env) });
}

