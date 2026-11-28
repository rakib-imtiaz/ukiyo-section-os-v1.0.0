// What one AI session used, as the desktop app sends it with a Cloud step result (the owner's
// Builds & usage page): the final result's per-model totals and its own cost when there is one,
// else the running totals priced at list prices (marked estimated).
import { describe, expect, it } from 'vitest';
import { estimateUsd } from '../server/factory/engines';
import { sessionUsage, type ModelTokens } from '../server/factory/session-usage';

const running = (entries: Array<[string, ModelTokens]>) => new Map(entries);

describe('sessionUsage', () => {
  it("takes the result's per-model totals and its own cost", () => {
    const result = { type: 'result', total_cost_usd: 0.4321, modelUsage: {
      'claude-sonnet-5-5': { inputTokens: 1000, outputTokens: 500, cacheReadInputTokens: 20000, cacheCreationInputTokens: 3000 },
      'claude-haiku-5-5': { inputTokens: 200, outputTokens: 50 },
    } };
    const usage = sessionUsage(result, running([['claude-sonnet-5-5', { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }]]), 'abc-123');
    expect(usage).toEqual({ session: 'abc-123', model: 'claude-sonnet-5-5', input: 1200, output: 550, cacheRead: 20000, cacheWrite: 3000, costUsd: 0.4321, estimated: false });
  });

  it('without a result (the signal file ended the session) it uses the running totals and estimates the cost', () => {
    const tokens = { input: 1500, output: 200, cacheRead: 5500, cacheWrite: 4000 };
    const usage = sessionUsage(null, running([['claude-sonnet-5-5', tokens]]), 'sess_1');
    expect(usage).toMatchObject({ ...tokens, estimated: true, model: 'claude-sonnet-5-5' });
    expect(usage!.costUsd).toBeCloseTo(estimateUsd('claude-sonnet-5-5', tokens)!, 6);
    // A result with empty modelUsage (the CLI's error path) falls back the same way.
    expect(sessionUsage({ type: 'result', modelUsage: {} }, running([['claude-sonnet-5-5', tokens]]), null)).toMatchObject({ input: 1500, session: null });
  });

  it('is null when nothing was used, and never passes on an odd session id', () => {
    expect(sessionUsage(null, new Map(), 'x')).toBeNull();
    expect(sessionUsage(null, running([['unknown-model', { input: 5, output: 1, cacheRead: 0, cacheWrite: 0 }]]), '../../etc')).toMatchObject({ session: null, costUsd: null, estimated: true });
  });
});
