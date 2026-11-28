// What one AI session used, for the owner's "Builds & usage" page: the desktop app sends it with the
// step result (convergence.ts → Cloud POST /v1/builds/:id/result `usage`). On the desktop app the AI
// runs on the customer's own account, so this is THEIR spend, shown as such — never our cost.
// Truth order: the session's final `result` message (per-model totals and its own total_cost_usd);
// without one (the step's signal file ended the session first) the running totals of every reply,
// priced at list prices (estimated).
import { estimateUsd } from './engines';
import type { SessionUsage } from './types';

export interface ModelTokens { input: number; output: number; cacheRead: number; cacheWrite: number }

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };

/** Per-model totals from a stream-json `result` message's modelUsage (empty when it has none). */
export function resultModelTokens(result: Record<string, unknown> | null): Map<string, ModelTokens> {
  const byModel = new Map<string, ModelTokens>();
  const models = result?.modelUsage;
  if (!models || typeof models !== 'object') return byModel;
  for (const [model, raw] of Object.entries(models as Record<string, Record<string, unknown>>)) {
    byModel.set(model, { input: num(raw?.inputTokens), output: num(raw?.outputTokens), cacheRead: num(raw?.cacheReadInputTokens), cacheWrite: num(raw?.cacheCreationInputTokens) });
  }
  return byModel;
}

/**
 * The session's usage: the result's per-model totals when it has them, else `running` (the totals
 * kept while the session ran). Cost: the result's total_cost_usd, else an estimate from the tokens.
 * null when nothing was used (a session that never reached the AI).
 */
export function sessionUsage(result: Record<string, unknown> | null, running: Map<string, ModelTokens>, session: string | null): SessionUsage | null {
  const fromResult = resultModelTokens(result);
  const byModel = fromResult.size ? fromResult : running;
  const sum: ModelTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let estimate = 0; let priced = false; let main: string | null = null; let mainOutput = -1;
  for (const [model, tokens] of byModel) {
    for (const key of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) sum[key] += tokens[key];
    const usd = estimateUsd(model, tokens);
    if (usd != null) { estimate += usd; priced = true; }
    if (tokens.output > mainOutput) { main = model; mainOutput = tokens.output; }
  }
  const reported = typeof result?.total_cost_usd === 'number' && Number.isFinite(result.total_cost_usd) && result.total_cost_usd >= 0 ? result.total_cost_usd : null;
  if (!sum.input && !sum.output && !sum.cacheRead && !sum.cacheWrite && reported == null) return null;
  return {
    session: session && /^[A-Za-z0-9_.:-]{1,100}$/.test(session) ? session : null,
    model: main,
    ...sum,
    costUsd: reported ?? (priced ? Math.round(estimate * 1_000_000) / 1_000_000 : null),
    estimated: reported == null,
  };
}
