// Keeps every request small enough to bill at its model's normal rates, for every model the engine runs.
//
// Two models bill a whole request at a dearer rate card once its prompt (input + cache reads + cache
// writes) passes a size (checked 2026-12-06):
//   Claude Haiku 5.5    over 100,000 prompt tokens: 5x every token kind ($0.50 / $2.50 instead of $0.10 / $0.50)
//   GPT-6.1 Terra       from 272,000 prompt tokens: 2x input, 1.5x output ($2 / $7.50 instead of $1 / $5)
// Claude Opus 5.5, Sonnet 5.5 (and Fable 5.2), Gemini 4 Hydrogen / Neon and DeepSeek V4.1 Flash bill one
// rate at any length. Sources: Anthropic pricing page, "Long context pricing"; openrouter.ai
// /api/v1/models/<id>/endpoints, `overrides[].min_prompt_tokens` (the same on every host).
//
// What holds a session under its step (models.ts priceStep / promptLimit):
//   1. Claude models compact server-side below the step (compactionTrigger; a test holds this).
//   2. One turn's NEW tool outputs are cut, largest first, so the next prompt stays under promptLimit
//      (fitResults). Nothing already sent changes, so the prompt cache and thinking blocks stay valid.
//   3. Models with no server-side compaction (OpenRouter routes) clear their OLDEST tool outputs once the
//      prompt passes contextTrimAt (clearOldToolResults). This edits sent history, which is safe there:
//      no preserved-thinking check, only one prompt-cache rewrite per clear. Claude history is never edited.
// Every model gets 2 and every model without server compaction gets 3, so no session grows without bound.
import type { BetaMessageParam, BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';

const IMAGE_TOKENS = 5000;           // generous: high-resolution vision on the newest models
export const CHARS_PER_TOKEN = 3;    // conservative (code and JSON tokenize densely)
/** A cut output keeps at least this many characters (its start usually says what it is). */
const FLOOR_CHARS = 600;
/** After a clear, the prompt is at most this share of contextTrimAt, so clears stay rare. */
export const TRIM_TO = 0.6;
/** Old tool results that stay whole: the last few turns are what the model is working on. */
const KEEP_TURNS = 3;
export const CLEARED_NOTE = '[Older tool output cleared to keep this conversation small. Run the tool again if you need it.]';

/** Rough upper estimate of tokens in request content (images counted flat, not by their base64). */
export function estimateTokens(value: unknown): number {
  let images = 0;
  const text = JSON.stringify(value, (key, entry) => {
    if (entry && typeof entry === 'object' && (entry as { type?: unknown }).type === 'image') { images++; return null; }
    return entry;
  }) ?? '';
  return Math.ceil(text.length / CHARS_PER_TOKEN) + images * IMAGE_TOKENS;
}

type Content = BetaToolResultBlockParam['content'];
type Block = Exclude<Content, string | undefined>[number];

/** A result's text (all text blocks joined) and its other blocks (images, documents). */
function split(content: Content): { text: string; other: Block[] } {
  if (content == null) return { text: '', other: [] };
  if (typeof content === 'string') return { text: content, other: [] };
  const texts: string[] = [];
  const other: Block[] = [];
  for (const block of content) {
    if (block.type === 'text') texts.push(block.text); else other.push(block);
  }
  return { text: texts.join('\n'), other };
}

function rebuild(original: Content, text: string, other: Block[]): Content {
  if (typeof original === 'string' || original == null) return text;
  return [...(text ? [{ type: 'text' as const, text }] : []), ...other];
}

function cutText(text: string, keep: number): string {
  if (text.length <= keep) return text;
  return `${text.slice(0, keep)}\n\n[Output cut at ${keep} of ${text.length} characters to keep the next request small. If you need more, read a smaller part (offset/limit, a narrower command or selector).]`;
}

/** The largest length L such that the lengths, each capped at L, add up to at most `budget`. */
function waterLevel(lengths: number[], budget: number): number {
  const sorted = [...lengths].sort((a, b) => a - b);
  let rest = budget;
  for (let index = 0; index < sorted.length; index++) {
    const share = Math.floor(rest / (sorted.length - index));
    if (sorted[index] > share) return share;
    rest -= sorted[index];
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * One turn's tool results, cut so they estimate at most `room` tokens: the longest texts first (each
 * keeps its start and a note on how to read the rest), then — only if text alone cannot make room —
 * images, newest result first. Results that already fit come back unchanged (same objects).
 */
export function fitResults(results: BetaToolResultBlockParam[], room: number): { results: BetaToolResultBlockParam[]; cut: number } {
  const total = estimateTokens(results);
  if (total <= room) return { results, cut: 0 };
  const items = results.map((result) => ({ result, ...split(result.content) }));
  const lengths = items.map((item) => item.text.length);
  const textTotal = lengths.reduce((sum, length) => sum + length, 0);
  // JSON escaping makes text weigh a little more than its length: take 10% extra off.
  let budget = Math.max(0, textTotal - Math.ceil((total - Math.max(0, room)) * CHARS_PER_TOKEN * 1.1));
  let out = results;
  for (let round = 0; round < 12; round++) {
    const level = Math.max(FLOOR_CHARS, waterLevel(lengths, budget));
    out = items.map((item) => (item.text.length > level ? { ...item.result, content: rebuild(item.result.content, cutText(item.text, level), item.other) } : item.result));
    if (estimateTokens(out) <= room || level === FLOOR_CHARS) break;
    budget = Math.floor(budget * 0.8);
  }
  for (let index = out.length - 1; index >= 0 && estimateTokens(out) > room; index--) {
    const { text, other } = split(out[index].content);
    if (!other.length) continue;
    const note = `[${other.length} image(s) or file(s) left out to keep the next request small. Look at fewer at a time.]`;
    out = out.map((result, at) => (at === index ? { ...result, content: rebuild(result.content, text ? `${text}\n\n${note}` : note, []) } : result));
  }
  return { results: out, cut: out.filter((result, index) => result !== results[index]).length };
}

/**
 * Clears old tool outputs, oldest first, until the conversation (plus `fixedTokens` for the system
 * prompt and tools) estimates at most `target` tokens. The last KEEP_TURNS tool-result turns are never
 * touched, and every block stays (each tool_use keeps its tool_result): only the content changes.
 * Edits `messages` in place; returns how many outputs it cleared. For models without server-side
 * compaction only (see the header).
 */
export function clearOldToolResults(messages: BetaMessageParam[], target: number, fixedTokens = 0): number {
  const turns = messages.filter((message) => message.role === 'user' && Array.isArray(message.content) && message.content.some((block) => block.type === 'tool_result'));
  const clearable = turns.slice(0, Math.max(0, turns.length - KEEP_TURNS));
  let estimate = fixedTokens + estimateTokens(messages);
  const clearedSize = estimateTokens(CLEARED_NOTE);
  let cleared = 0;
  for (const message of clearable) {
    if (estimate <= target) break;
    for (const block of message.content as Array<{ type: string; content?: Content }>) {
      if (estimate <= target) break;
      if (block.type !== 'tool_result' || block.content === CLEARED_NOTE) continue;
      const saved = estimateTokens(block.content ?? '') - clearedSize;
      if (saved <= 0) continue;
      block.content = CLEARED_NOTE;
      estimate -= saved;
      cleared++;
    }
  }
  return cleared;
}

/** The start of `text` that keeps a request of `fixedTokens` + text under `limit` tokens (whole text if it fits). */
export function clipToFit(text: string, limit: number, fixedTokens: number): { text: string; clipped: boolean } {
  const room = Math.max(0, Math.floor((limit - fixedTokens) * CHARS_PER_TOKEN * 0.9));
  return text.length <= room ? { text, clipped: false } : { text: text.slice(0, room), clipped: true };
}
