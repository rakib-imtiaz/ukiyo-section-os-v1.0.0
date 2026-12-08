// Manasites Engine's own names: its id and the extra fields it adds to the stream-json log.
// Since 2026-12-06 they are "manasites" and `manasites_*`. Before that they were "themebot" and
// `themebot_*`. Build logs, the usage log, saved settings and job records written before the change
// still carry the old names, so every reader goes through these helpers and accepts both.
//
// The engine itself writes only the new names (events.ts, cli.ts). Lives in engine/ because the
// server already imports from engine/src (like env-names.ts).

/** The engine id: the build-engine setting, the init line's `engine`, usage-log entries. */
export const ENGINE_ID = 'manasites';
/** Old engine ids, still read. */
export const OLD_ENGINE_IDS = ['themebot'] as const;

/** Prefix of the engine-only stream fields and system subtypes (`manasites_final`, `manasites_progress` …). */
export const FIELD_PREFIX = 'manasites_';
/** Old prefixes, still read. */
export const OLD_FIELD_PREFIXES = ['themebot_'] as const;
/** The result line's engine block (`{ status, tier, budget_usd … }`): new key first, then the old one. */
export const RESULT_KEYS = [ENGINE_ID, ...OLD_ENGINE_IDS] as const;

type Message = Record<string, unknown>;

/** True for "manasites" and the old "themebot". */
export function isEngineId(value: unknown): boolean {
  return value === ENGINE_ID || (OLD_ENGINE_IDS as readonly unknown[]).includes(value);
}

/** The engine id in its new spelling when `value` is any spelling of it; anything else unchanged. */
export function normalizeEngineId<T>(value: T): T | typeof ENGINE_ID {
  return isEngineId(value) ? ENGINE_ID : value;
}

/** The engine-only system subtype without its prefix ('progress', 'heartbeat' …), else null.
 *  Reads `manasites_progress` and the old `themebot_progress`. */
export function engineSubtype(message: Message): string | null {
  if (message.type !== 'system' || typeof message.subtype !== 'string') return null;
  for (const prefix of [FIELD_PREFIX, ...OLD_FIELD_PREFIXES]) {
    if (message.subtype.startsWith(prefix)) return message.subtype.slice(prefix.length);
  }
  return null;
}

/** One engine-only field (`final`, `part` …) of a stream line: `manasites_<name>`, else `themebot_<name>`. */
export function engineField(message: Message, name: string): unknown {
  for (const prefix of [FIELD_PREFIX, ...OLD_FIELD_PREFIXES]) {
    const value = message[`${prefix}${name}`];
    if (value !== undefined) return value;
  }
  return undefined;
}

/** An assistant line whose usage is the final count (the engine marks every reply with it). */
export const isFinalReply = (message: Message) => engineField(message, 'final') === true;

export interface EngineResultBlock { status?: string; tier?: string; budget_usd?: number; build_spent_usd?: number; unpriced_models?: string[] }

/** The result line's engine block: `manasites`, else the old `themebot`. Undefined for Claude Code. */
export function engineResult(message: Message): EngineResultBlock | undefined {
  for (const key of RESULT_KEYS) {
    const block = message[key];
    if (block && typeof block === 'object' && !Array.isArray(block)) return block as EngineResultBlock;
  }
  return undefined;
}

/** A copy of a result line with its engine block's status changed (in every spelling present). */
export function withEngineStatus(message: Message, status: string): Message {
  const out: Message = { ...message };
  for (const key of RESULT_KEYS) {
    const block = message[key];
    if (block && typeof block === 'object' && !Array.isArray(block)) out[key] = { ...(block as object), status };
  }
  return out;
}
