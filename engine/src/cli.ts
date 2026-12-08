#!/usr/bin/env node
// Manasites Engine — entry point. Started by the factory runner in a build's workspace, in place of
// `claude -p`, with the same arguments plus the build's budget (see args.ts). It prints stream-json
// on stdout (events.ts) and exits 0 when the task finished, 1 otherwise.
//
// The Anthropic key arrives in ANTHROPIC_API_KEY. It is read once, removed from this process's
// environment, and never passed to the commands the Bash tool runs.
import { readFileSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Session, type AgentOutcome } from './agent';
import { parseArgs } from './args';
import { RoutingModelClient, ScriptedModelClient, createAnthropicClient, type ModelClient, type ScriptedTurn } from './client';
import { createOpenRouterClient } from './openrouter';
import { CostMeter } from './cost';
import { Emitter } from './events';
import { resolveModel } from './models';
import { loadPermissions, PolicyError, type Permissions } from './permissions';
import { expandSlashCommand } from './prompt';
import { commandEnv, findBash } from './tools/bash';
import { BrowserHub } from './tools/browser-session';
import { envAny } from './env-names';

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

const SUBTYPE: Record<AgentOutcome['status'], string> = {
  done: 'success', budget: 'error_max_budget_usd', max_turns: 'error_max_turns', refusal: 'error_refusal',
  error: 'error_during_execution', aborted: 'error_during_execution', context: 'error_during_execution', step_limit: 'error_max_turns',
};

async function main(): Promise<number> {
  const started = Date.now();
  const args = parseArgs(process.argv.slice(2));
  const sessionId = randomUUID();
  const emitter = new Emitter((line) => { process.stdout.write(line); }, sessionId);
  const fail = (text: string) => { emitter.result({ subtype: 'error_during_execution', is_error: true, result: text, duration_ms: Date.now() - started, num_turns: 0, total_cost_usd: 0 }); return 1; };

  if (args.errors.length) return fail(`Manasites Engine: ${args.errors.join('; ')}`);
  const workspace = await realpath(process.cwd());
  // SEC-10: the server's policy (--permissions) wins; MANASITES_ENGINE_REQUIRE_POLICY=1 (hosted builds)
  // stops the run when there is none. Checked before anything else runs.
  let permissions: Permissions;
  try {
    permissions = await loadPermissions(workspace, { policy: args.permissions, requirePolicy: envAny('MANASITES_ENGINE_REQUIRE_POLICY') === '1' });
  } catch (error) {
    if (error instanceof PolicyError) return fail(`Manasites Engine: ${error.message} The session did not start.`);
    throw error;
  }
  const raw = args.prompt ?? (await readStdin());
  if (!raw.trim()) return fail('Manasites Engine: no task was given (pass it after -p or on stdin).');
  const task = await expandSlashCommand(raw, workspace);

  // TEST HOOK — the automated tests (and nothing else) set MANASITES_ENGINE_FAKE_SCRIPT to a JSON list of
  // scripted model turns: the engine then plays those back and never calls the API.
  let client: ModelClient;
  const script = envAny('MANASITES_ENGINE_FAKE_SCRIPT');
  if (script) {
    client = new ScriptedModelClient(JSON.parse(readFileSync(script, 'utf8')) as ScriptedTurn[]);
  } else {
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!key && !openRouterKey) return fail('authentication_error: Manasites Engine has no Anthropic API key (ANTHROPIC_API_KEY is not set).');
    // Claude models go to Anthropic, "maker/model" ids (MANASITES_ENGINE_ROUTE_<TIER>) to OpenRouter.
    client = new RoutingModelClient(key ? createAnthropicClient(key) : null, openRouterKey ? createOpenRouterClient(openRouterKey) : null);
  }
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;
  delete process.env.OPENROUTER_API_KEY;

  const abort = new AbortController();
  // A stop signal: first record what in-flight requests were billed (synchronous appends, since the
  // process may be killed next), then stop the session.
  let signalMeter: CostMeter | null = null;
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(signal, () => { signalMeter?.flushInFlightSync(); abort.abort(); });

  // --chrome: one headless browser for the whole process, launched on the first browser tool call.
  let browser: BrowserHub | null = null;
  let browserNote: string | null = null;
  if (args.chrome) {
    const hub = new BrowserHub({ workspace });
    if (hub.available) {
      browser = hub;
      abort.signal.addEventListener('abort', () => { void hub.close(); }, { once: true });
    } else {
      browserNote = 'Browser checks are not available: Playwright was not found next to Manasites Engine — verify with the project\'s own scripts and screenshots.';
    }
  }

  // SEC-04: the meter reports every priced response on stdout (`manasites_cost`); the factory runner
  // writes the build's ledger and the usage log from those lines. --ledger and the usage-log setting
  // remain for hand runs only: the runner sets neither.
  const meter = new CostMeter({
    capUsd: args.budgetUsd, ledgerPath: args.ledger, sessionId, spentBeforeUsd: args.spentUsd,
    usageLogPath: envAny('MANASITES_ENGINE_USAGE_LOG')?.trim() || null, tags: usageTags(envAny('MANASITES_ENGINE_USAGE_TAGS')),
    onCost: (parts, usd) => emitter.cost(parts, usd),
  });
  signalMeter = meter;
  const bashPath = findBash();
  const session = new Session({
    client, workspace, tier: args.tier, meter, emitter, permissions, bashPath, commandEnv: commandEnv(process.env), signal: abort.signal,
    appendSystemPrompt: args.appendSystemPrompt ?? undefined, maxTurns: args.maxTurns ?? undefined, browser,
    ...(args.maxSessionUsd != null ? { maxSessionUsd: args.maxSessionUsd } : {}), ...(args.maxContext != null ? { maxContext: args.maxContext } : {}),
  });
  emitter.init(resolveModel(args.tier).id, workspace, session.mainToolNames(), { tier: args.tier, budget_usd: args.budgetUsd, command: task.command });
  if (browserNote) emitter.progress(browserNote, 'err');
  else if (browser) emitter.progress('Browser checks: a headless Chromium starts on the first browser tool call (React site, store and localhost only).');
  if (meter.capUsd != null) emitter.progress(`Build budget: $${(await meter.buildSpentUsd()).toFixed(2)} of $${meter.capUsd.toFixed(2)} used so far.`);

  let outcome: AgentOutcome;
  try {
    outcome = await session.run(task.text);
  } catch (error) {
    outcome = { status: 'error', text: '', turns: 0, detail: error instanceof Error ? error.message : String(error) };
  } finally {
    await browser?.close();
  }

  const totals = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  for (const model of meter.byModel.values()) {
    totals.input_tokens += model.input; totals.output_tokens += model.output; totals.cache_read_input_tokens += model.cacheRead; totals.cache_creation_input_tokens += model.cacheWrite;
  }
  const buildSpent = await meter.buildSpentUsd();
  const done = outcome.status === 'done';
  emitter.result({
    subtype: SUBTYPE[outcome.status],
    is_error: !done,
    result: done ? outcome.text : [outcome.detail, outcome.text].filter(Boolean).join('\n\n'),
    duration_ms: Date.now() - started,
    duration_api_ms: session.apiMs,
    num_turns: outcome.turns,
    total_cost_usd: meter.sessionUsd,
    usage: totals,
    modelUsage: meter.modelUsage(),
    manasites: { status: outcome.status, tier: args.tier, budget_usd: meter.capUsd, build_spent_usd: buildSpent, unpriced_models: [...meter.unpriced] },
  });
  return done ? 0 : 1;
}

main().then(
  (code) => { process.stdout.write('', () => process.exit(code)); },
  (error) => {
    process.stderr.write(`Manasites Engine crashed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exit(1);
  },
);

/** MANASITES_ENGINE_USAGE_TAGS: a JSON object of short strings the server adds to every usage-log line. */
function usageTags(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed ?? {})) if (/^[a-zA-Z]{1,20}$/.test(key) && typeof value === 'string') out[key] = value.slice(0, 200);
    return out;
  } catch { return {}; }
}
