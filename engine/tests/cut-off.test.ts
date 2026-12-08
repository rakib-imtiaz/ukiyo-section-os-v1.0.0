// Requests cut off after the API started answering are billed, so the engine records them (kind
// `cut_off`) from the usage the stream reported: network drops, a stop, a tool input the SDK could
// not parse. T4 (2026-12-01) found a few dozen such server-key calls missing from our usage log.
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Session } from '../src/agent';
import { ScriptedModelClient, type ScriptedTurn } from '../src/client';
import { CostMeter, ledgerTotal } from '../src/cost';
import { Emitter } from '../src/events';
import { DEFAULT_ALLOW, DEFAULT_DENY, permissionsFrom } from '../src/permissions';
import { commandEnv, findBash } from '../src/tools/bash';

let tmp: string;
let workspace: string;
beforeAll(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'tb-engine-cutoff-'));
  workspace = path.join(tmp, 'ws');
  await mkdir(workspace, { recursive: true });
});
afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

function setup(script: ScriptedTurn[], name: string) {
  const ledger = path.join(tmp, `${name}.jsonl`);
  const meter = new CostMeter({ capUsd: 10, ledgerPath: ledger, sessionId: `sess-${name}` });
  const session = new Session({
    client: new ScriptedModelClient(script), workspace, tier: 'sonnet', meter, emitter: new Emitter(() => {}, `sess-${name}`),
    permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), bashPath: findBash(), commandEnv: commandEnv(),
    signal: new AbortController().signal, env: {}, date: '2026-12-01',
  });
  return { ledger, meter, session };
}
const say = (text: string) => ({ type: 'text', text });
const started = { input_tokens: 2, output_tokens: 1, cache_read_input_tokens: 30_000, cache_creation_input_tokens: 800 };
const startedUsd = (2 * 2 + 1 * 10 + 30_000 * 0.1 + 800 * 2.5) / 1e6;
async function kinds(ledger: string) {
  return (await readFile(ledger, 'utf8')).trim().split('\n').map((line) => JSON.parse(line).kind as string);
}

describe('cut-off requests', () => {
  it('records a request whose stream dropped after it started', async () => {
    const { ledger, meter, session } = setup([{ content: [], usage: started, failAfterStart: 'network' }], 'network');
    expect((await session.run('Go.')).status).toBe('error');
    expect(await kinds(ledger)).toEqual(['cut_off']);
    // Output: the fake streamed "[]" (2 characters) → at least 1 token, as reported.
    expect(await ledgerTotal(ledger)).toBeCloseTo(startedUsd, 9);
    expect(meter.sessionUsd).toBeCloseTo(startedUsd, 9);
  });

  it('records the malformed-tool-input attempt it re-issues, then the answer', async () => {
    const { ledger, session } = setup([
      { content: [say('x'.repeat(4000))], usage: { ...started, output_tokens: 1200 }, failAfterStart: 'bad_json' },
      { content: [say('ok')], usage: { input_tokens: 5, output_tokens: 10 } },
    ], 'bad-json');
    expect((await session.run('Go.')).status).toBe('done');
    expect(await kinds(ledger)).toEqual(['cut_off', 'message']);
    expect(await ledgerTotal(ledger)).toBeCloseTo((2 * 2 + 1200 * 10 + 30_000 * 0.1 + 800 * 2.5 + 5 * 2 + 10 * 10) / 1e6, 9);
  });

  it('records a request stopped mid-answer, and nothing for one that never started', async () => {
    const { ledger, session } = setup([{ content: [], usage: started, failAfterStart: 'abort' }], 'abort');
    expect((await session.run('Go.')).status).toBe('aborted');
    expect(await kinds(ledger)).toEqual(['cut_off']);

    const abort = new AbortController();
    const meter = new CostMeter({ capUsd: 10, sessionId: 'never' });
    const session2 = new Session({
      client: new ScriptedModelClient([{ content: [say('slow')], delayMs: 5000 }]), workspace, tier: 'sonnet', meter, emitter: new Emitter(() => {}, 'never'),
      permissions: permissionsFrom(DEFAULT_ALLOW, DEFAULT_DENY), bashPath: findBash(), commandEnv: commandEnv(), signal: abort.signal, env: {}, date: '2026-12-01',
    });
    setTimeout(() => abort.abort(), 50);
    expect((await session2.run('Go.')).status).toBe('aborted');
    expect(meter.sessionUsd).toBe(0);
  });
});

describe('wrap-up notice before a step limit (plan B2)', () => {
  it('asks the step to finish near its turn, cost or context limit, and stays quiet otherwise', async () => {
    const { wrapUpNotice } = await import('../src/agent');
    expect(wrapUpNotice({ turns: 10, maxTurns: 36, sessionUsd: 0.1, maxSessionUsd: 1, context: 20_000, maxContext: 100_000 })).toBeNull();
    expect(wrapUpNotice({ turns: 33, maxTurns: 36, sessionUsd: 0.1, maxSessionUsd: 1, context: 20_000, maxContext: 100_000 })).toMatch(/3 turn\(s\) left.*Push the files/);
    expect(wrapUpNotice({ turns: 10, maxTurns: 36, sessionUsd: 0.9, maxSessionUsd: 1, context: 20_000, maxContext: 100_000 })).toMatch(/cost limit/);
    expect(wrapUpNotice({ turns: 10, maxTurns: 36, sessionUsd: 0.1, maxSessionUsd: 1, context: 90_000, maxContext: 100_000 })).toMatch(/context limit/);
    expect(wrapUpNotice({ turns: 10, maxTurns: 1500, sessionUsd: 5, context: 500_000 })).toBeNull();
  });
});
