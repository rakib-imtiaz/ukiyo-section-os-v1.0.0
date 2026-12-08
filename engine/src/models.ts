// THE model + price table for Manasites Engine. Every model id, price and per-model API setting the
// engine uses lives here and nowhere else.
//
// Verified 2026-10-14 against the claude-api skill (models catalog cached 2026-10-06):
//   claude-opus-5-5            $4 / $20 per MTok, cache read $0.20, 5-min cache write $5, 1-hour $8.
//                              1M context, 128K output. Thinking is always on (adaptive); effort is the
//                              control, and its API default is `medium`, so it is always sent.
//   claude-sonnet-5-5          $2 / $10, cache read $0.10 (rechecked 2026-11-29: 0.05x input, not the
//                              $0.20 of Sonnet 5), writes $2.50 / $4. 1M context, 128K output.
//   claude-haiku-5-5           Two rate cards by prompt length: $0.10 / $0.50 when the prompt is 100K
//                              tokens or fewer, $0.50 / $2.50 above that; cache reads 0.1x input, writes
//                              1.25x (5 min) / 2x (1 hour). 1M context, 128K output. Adaptive thinking
//                              only, on by default (effort default `medium`); no temperature/top_p/top_k,
//                              no prefill, no server-side refusal fallback. Compaction is supported.
//                              (Rechecked 2026-10-14; it replaced claude-haiku-4-5-20251001, $1 / $5.)
// Older ids are kept for pricing only (ledgers written before the switch).
// Fallback targets (prices only — the server picks them under `fallbacks: "default"` when a request
// is declined by a safety classifier; those attempts bill at the fallback model's own rates):
//   claude-opus-5 and claude-opus-4-8 $5 / $25, cache read $0.50, writes $6.25 / $10;
//   claude-sonnet-5 $2 / $10, cache read $0.20, writes $2.50 / $4.
//
// Tier aliases are what the recipe and the runner pass (`--model opus|sonnet|haiku`, and the Agent
// tool's `model` field). Re-check this file against the skill whenever a model id changes.

import { envAny } from './env-names';

export type Tier = 'opus' | 'sonnet' | 'haiku';
export const TIERS: readonly Tier[] = ['opus', 'sonnet', 'haiku'];
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/** USD per million tokens. */
export interface Rates { input: number; output: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number }

export interface ModelSpec {
  tier: Tier | null;
  id: string;
  name: string;
  rates: Rates;
  contextWindow: number;
  maxOutput: number;
  /** max_tokens the engine asks for per request (the budget can lower it). */
  requestMaxTokens: number;
  /** 'adaptive' = send thinking {type:'adaptive'}; 'off' = send no thinking field (Haiku 4.5: none). */
  thinking: 'adaptive' | 'off';
  /** output_config.effort to send; null = the model takes no effort parameter. */
  effort: Effort | null;
  /** Server-side refusal fallback (beta). 'default' = Anthropic picks the fallback by refusal category. */
  fallbacks: 'default' | null;
  /** thinking.display "updates": short progress notes between tool calls (beta). */
  progressUpdates: boolean;
  /** Server-side compaction once the context passes compactionTrigger input tokens (beta). */
  compaction: boolean;
  compactionTrigger: number;
  /** Prompts shorter than this are silently not cached. */
  minCacheTokens: number;
  /**
   * The price step: a request whose prompt (input + cache reads + cache writes) is over `over` tokens
   * bills at `rates` instead. null = one rate card at any length. context-guard.ts keeps requests under it.
   */
  longPrompt: { over: number; rates: Rates } | null;
  /**
   * Models with no server-side compaction: once a prompt passes this many tokens, the oldest tool outputs
   * are cleared client-side (context-guard.ts). null = server compaction holds the size (Claude).
   */
  contextTrimAt: number | null;
}

export const MODELS: Record<Tier, ModelSpec> = {
  opus: {
    tier: 'opus', id: 'claude-opus-5-5', name: 'Claude Opus 5.5',
    rates: { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8 },
    contextWindow: 1_000_000, maxOutput: 128_000, requestMaxTokens: 64_000,
    // Opus is the tier for the hardest judgment work (complex pages, the fixer); the skill's floor for
    // intelligence-sensitive work is `high`. Tune with MANASITES_ENGINE_EFFORT_OPUS.
    thinking: 'adaptive', effort: 'high',
    fallbacks: 'default', progressUpdates: true, compaction: true, compactionTrigger: 150_000, minCacheTokens: 512,
    longPrompt: null, contextTrimAt: null,
  },
  sonnet: {
    tier: 'sonnet', id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5',
    rates: { input: 2, output: 10, cacheRead: 0.1, cacheWrite5m: 2.5, cacheWrite1h: 4 },
    contextWindow: 1_000_000, maxOutput: 128_000, requestMaxTokens: 64_000,
    // `medium` is the documented starting point for agentic coding and multistep tool use on Sonnet 5.5.
    thinking: 'adaptive', effort: 'medium',
    fallbacks: 'default', progressUpdates: true, compaction: true, compactionTrigger: 150_000, minCacheTokens: 512,
    longPrompt: null, contextTrimAt: null,
  },
  haiku: {
    tier: 'haiku', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5',
    rates: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite5m: 0.125, cacheWrite1h: 0.2 },
    contextWindow: 1_000_000, maxOutput: 128_000, requestMaxTokens: 64_000,
    // Haiku runs the mechanical helpers (HTTP calls, diffs, page summaries); `medium` is its API default.
    // Thinking counts toward max_tokens, so requests leave room for it. Tune with MANASITES_ENGINE_EFFORT_HAIKU.
    // No progress notes (display "updates" is not offered on Haiku) and no refusal fallback exists for it.
    thinking: 'adaptive', effort: 'medium',
    // Compact before the 100K long-prompt card: above it every Haiku token costs 5x.
    fallbacks: null, progressUpdates: false, compaction: true, compactionTrigger: 90_000, minCacheTokens: 512,
    longPrompt: { over: 100_000, rates: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite5m: 0.625, cacheWrite1h: 1 } },
    contextTrimAt: null,
  },
};

/**
 * Non-Anthropic models, reached through OpenRouter (engine/src/openrouter.ts). Their ids contain a "/"
 * ("maker/model"); a Claude id never does. Rates are the dearest zero-data-retention host we route to
 * (checked 2026-11-29 on openrouter.ai/api/v1/models + /endpoints/zdr), so the meter never under-counts.
 * OpenRouter lists no separate cache-write price for these hosts: writes are billed as input.
 * Price steps (rechecked 2026-12-06 on /models/<id>/endpoints `overrides[].min_prompt_tokens`): only
 * GPT-6.1 Terra has one. DeepSeek's peak-hour overrides on some hosts stay under the Vertex rates below.
 *   deepseek/deepseek-v4.1-flash-1017  Fireworks $0.15 / $0.60, Google Vertex $0.30 / $1.20, cached $0.006
 *   openai/gpt-6.1-terra               $1 / $5, cached $0.05, write $1.25; from 272,000 prompt tokens
 *                                      $2 / $7.50, cached $0.10, write $2.50 (every host; rechecked 2026-12-06)
 *   google/gemini-4-hydrogen           $1.50 / $7.50, cached $0.075
 *   google/gemini-4-neon               $3 / $15, cached $0.15
 * Route a tier to one with MANASITES_ENGINE_ROUTE_<TIER>=<id> (resolveModel).
 */
export const OPENROUTER_MODELS: Record<string, { name: string; rates: Rates; contextWindow: number; requestMaxTokens: number; longPrompt?: { over: number; rates: Rates } }> = {
  'deepseek/deepseek-v4.1-flash-1017': { name: 'DeepSeek V4.1 Flash', rates: { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite5m: 0.3, cacheWrite1h: 0.3 }, contextWindow: 1_048_576, requestMaxTokens: 32_000 },
  'openai/gpt-6.1-terra': {
    name: 'GPT-6.1 Terra', rates: { input: 1, output: 5, cacheRead: 0.05, cacheWrite5m: 1.25, cacheWrite1h: 1.25 }, contextWindow: 1_050_000, requestMaxTokens: 32_000,
    // OpenRouter's step is `min_prompt_tokens: 272000` (272,000 and up); `over` means "more than".
    longPrompt: { over: 271_999, rates: { input: 2, output: 7.5, cacheRead: 0.1, cacheWrite5m: 2.5, cacheWrite1h: 2.5 } },
  },
  'google/gemini-4-hydrogen': { name: 'Gemini 4 Hydrogen', rates: { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite5m: 1.5, cacheWrite1h: 1.5 }, contextWindow: 1_048_576, requestMaxTokens: 32_000 },
  'google/gemini-4-neon': { name: 'Gemini 4 Neon', rates: { input: 3, output: 15, cacheRead: 0.15, cacheWrite5m: 3, cacheWrite1h: 3 }, contextWindow: 1_048_576, requestMaxTokens: 32_000 },
};

/** True for an OpenRouter model id ("maker/model"); Claude ids have no "/". */
export function isOpenRouterModel(id: string): boolean {
  return id.includes('/');
}

/** Models the engine never asks for but can be billed for (refusal fallbacks, ids from older ledgers). */
const BILLED_ONLY: Record<string, Rates> = {
  'claude-haiku-4-5': { input: 1, output: 5, cacheRead: 0.1, cacheWrite5m: 1.25, cacheWrite1h: 2 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5, cacheWrite5m: 6.25, cacheWrite1h: 10 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite5m: 6.25, cacheWrite1h: 10 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 2.5, cacheWrite1h: 4 },
};

/** Where a declined request can be re-run under `fallbacks: "default"` (for worst-case budgeting). */
export const FALLBACK_TARGETS: Record<Tier, string[]> = {
  opus: ['claude-opus-5', 'claude-opus-4-8'],
  sonnet: ['claude-sonnet-5'],
  haiku: [],
};

/** Every rate card a model has (the long-prompt one included). */
function cardsOf(spec: ModelSpec): Rates[] {
  return spec.longPrompt ? [spec.rates, spec.longPrompt.rates] : [spec.rates];
}

/** A model this table does not know is billed at the highest rates in it — never under-counted. */
const UNKNOWN_RATES: Rates = (() => {
  const all = [...Object.values(MODELS).flatMap(cardsOf), ...Object.values(BILLED_ONLY)];
  const max = (key: keyof Rates) => Math.max(...all.map((rates) => rates[key]));
  return { input: max('input'), output: max('output'), cacheRead: max('cacheRead'), cacheWrite5m: max('cacheWrite5m'), cacheWrite1h: max('cacheWrite1h') };
})();

export const BETAS = {
  fallbacks: 'server-side-fallback-2026-07-01',
  progressUpdates: 'thinking-display-updates-2026-08-18',
  compaction: 'compact-2026-01-12',
} as const;

/**
 * Rates for a model id the API reports (exact id or a dated variant of a known one). `promptTokens` is
 * one request's input + cache reads + cache writes; it picks the long-prompt card where a model has one.
 */
export function ratesFor(modelId: string, promptTokens = 0): { rates: Rates; known: boolean } {
  const id = modelId.trim().toLowerCase();
  const card = (spec: Pick<ModelSpec, 'rates' | 'longPrompt'>) => (spec.longPrompt && promptTokens > spec.longPrompt.over ? spec.longPrompt.rates : spec.rates);
  for (const spec of Object.values(MODELS)) if (id === spec.id) return { rates: card(spec), known: true };
  if (OPENROUTER_MODELS[id]) return { rates: card({ longPrompt: null, ...OPENROUTER_MODELS[id] }), known: true };
  // OpenRouter can answer with the host's dated id ("deepseek/deepseek-v4.1-flash-20261017").
  if (isOpenRouterModel(id)) {
    const routed = Object.keys(OPENROUTER_MODELS).filter((known) => id.startsWith(known.replace(/-\d{4}$/, ''))).sort((a, b) => b.length - a.length)[0];
    return routed ? { rates: card({ longPrompt: null, ...OPENROUTER_MODELS[routed] }), known: true } : { rates: UNKNOWN_RATES, known: false };
  }
  if (BILLED_ONLY[id]) return { rates: BILLED_ONLY[id], known: true };
  // Dated snapshots of a known id (e.g. claude-opus-5-20260101) — longest known prefix wins.
  const known = [...Object.values(MODELS).map((spec) => [spec.id, card(spec)] as const), ...Object.entries(BILLED_ONLY)]
    .filter(([prefix]) => id.startsWith(`${prefix}-`)).sort((a, b) => b[0].length - a[0].length)[0];
  return known ? { rates: known[1], known: true } : { rates: UNKNOWN_RATES, known: false };
}

/** The highest rate of each kind this tier's request can be billed at (any of its cards or a fallback target). */
export function worstCaseRates(spec: ModelSpec): Rates {
  const targets = spec.fallbacks && spec.tier ? FALLBACK_TARGETS[spec.tier].map((id) => ratesFor(id).rates) : [];
  const all = [...cardsOf(spec), ...targets];
  const max = (key: keyof Rates) => Math.max(...all.map((rates) => rates[key]));
  return { input: max('input'), output: max('output'), cacheRead: max('cacheRead'), cacheWrite5m: max('cacheWrite5m'), cacheWrite1h: max('cacheWrite1h') };
}

/** Tokens kept free under a price step: room for the estimate's error and a short reply. */
export const STEP_HEADROOM = 4_000;
/** Where a model without server compaction clears old tool outputs (where Opus and Sonnet compact). */
export const CLIENT_TRIM_AT = 150_000;

/** The prompt size (tokens) above which this model bills at a dearer card; null = one card at any length. */
export function priceStep(spec: Pick<ModelSpec, 'longPrompt'>): number | null {
  return spec.longPrompt ? spec.longPrompt.over : null;
}

/** The largest prompt the engine lets one request carry: under the price step, else inside the context window. */
export function promptLimit(spec: Pick<ModelSpec, 'longPrompt' | 'contextWindow' | 'requestMaxTokens'>): number {
  const step = priceStep(spec);
  return step != null ? step - STEP_HEADROOM : spec.contextWindow - spec.requestMaxTokens - STEP_HEADROOM;
}

export function isTier(value: unknown): value is Tier {
  return typeof value === 'string' && (TIERS as readonly string[]).includes(value);
}

/** A tier alias or one of our full ids → its tier. */
export function tierOf(value: unknown): Tier | null {
  if (isTier(value)) return value;
  if (typeof value !== 'string') return null;
  const id = value.trim().toLowerCase();
  return TIERS.find((tier) => MODELS[tier].id === id) ?? null;
}

const RANK: Record<Tier, number> = { haiku: 0, sonnet: 1, opus: 2 };
/** The lower of two tiers (a sub-agent never runs above the session's tier — we pay for it). */
export function capTier(wanted: Tier, ceiling: Tier): Tier {
  return RANK[wanted] <= RANK[ceiling] ? wanted : ceiling;
}

/**
 * The spec a session or sub-agent runs with, after operator overrides:
 *   MANASITES_ENGINE_EFFORT_<TIER>=low|medium|high|xhigh|max   per-tier effort (models that take one)
 *   MANASITES_ENGINE_BETAS=off                                 no fallbacks, progress notes or compaction
 *   MANASITES_ENGINE_ROUTE_<TIER>=<maker/model>                run this tier on an OpenRouter model
 */
export function resolveModel(tier: Tier, env: NodeJS.ProcessEnv = process.env): ModelSpec {
  const route = envAny(`MANASITES_ENGINE_ROUTE_${tier.toUpperCase()}`, env)?.trim().toLowerCase();
  if (route && isOpenRouterModel(route)) return openRouterSpec(tier, route);
  const base = MODELS[tier];
  const spec: ModelSpec = { ...base, rates: { ...base.rates } };
  const effort = envAny(`MANASITES_ENGINE_EFFORT_${tier.toUpperCase()}`, env)?.trim().toLowerCase();
  if (spec.effort && effort && (EFFORTS as readonly string[]).includes(effort)) spec.effort = effort as Effort;
  if (envAny('MANASITES_ENGINE_BETAS', env)?.trim().toLowerCase() === 'off') {
    spec.fallbacks = null; spec.progressUpdates = false; spec.compaction = false;
  }
  return spec;
}

/**
 * The spec for a tier routed to an OpenRouter model. It keeps the tier (so sub-agent caps still work)
 * and drops every Anthropic-only feature: no thinking/effort fields, no refusal fallback, no progress
 * notes, no server-side compaction: the oldest tool outputs are cleared client-side instead, at
 * CLIENT_TRIM_AT or below the model's price step, whichever is lower. An id missing from
 * OPENROUTER_MODELS is billed at the dearest rates the engine knows.
 */
export function openRouterSpec(tier: Tier, id: string): ModelSpec {
  const known = OPENROUTER_MODELS[id];
  const maxTokens = known?.requestMaxTokens ?? 32_000;
  const longPrompt = known?.longPrompt ? { over: known.longPrompt.over, rates: { ...known.longPrompt.rates } } : null;
  const step = priceStep({ longPrompt });
  return {
    tier, id, name: known?.name ?? id,
    rates: { ...(known?.rates ?? UNKNOWN_RATES) },
    contextWindow: known?.contextWindow ?? 1_000_000, maxOutput: maxTokens, requestMaxTokens: maxTokens,
    thinking: 'off', effort: null, fallbacks: null, progressUpdates: false, compaction: false, compactionTrigger: Number.MAX_SAFE_INTEGER,
    minCacheTokens: 0, longPrompt,
    contextTrimAt: Math.min(CLIENT_TRIM_AT, step != null ? step - STEP_HEADROOM : Number.POSITIVE_INFINITY),
  };
}
