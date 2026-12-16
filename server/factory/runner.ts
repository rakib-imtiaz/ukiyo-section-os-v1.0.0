import { spawn, type ChildProcess } from 'node:child_process';
import { engineCommand, providerKey, recordLimit, recordUsage } from './engines';
import { noteBusy } from './build-speed';
import { createWriteStream, type WriteStream } from 'node:fs';
import { access, appendFile, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync, realpathSync } from 'node:fs';
import { config } from '../config';
import type { FactoryJobRecord } from '../db';
import { BOT_MODELS, type BotModel, type BuildEngine, type RunResult } from './types';
import { DEFAULT_ENGINE_BUDGET_USD, envBuildEngine, envEngineBudget, getFactorySettings } from './settings';
import { claudeEnv } from '../claude-connect';
import { killTree, ownProcessGroup } from '../platform/proc';
import { forgetSession, recordSession } from './session-registry';
import { resourcePath } from '../runtime-paths';
import { ledgerTotal } from '../../engine/src/cost';
import { hostedEngineCap } from '../hosted/holds';
import { hostedEngineKey, hostedEngineSpawn, testPageRoute } from '../hosted/ai-engine';
import { openLiveSession } from './live-status';
import { sessionUsage } from './session-usage';
import { envAny, isSettingName, settingSuffix } from '../../engine/src/env-names';
import { mintKeyEnv } from './mint-keys';
import { recordLedgerHigh } from './ledger-guard';
import { engineResult, engineSubtype, isEngineId, isFinalReply, withEngineStatus } from '../../engine/src/engine-names';
import { appendLedgerLines, appendUsageLines, costParts, ledgerLines, readableLedgerPath, watchBuildSpend } from './build-ledger';
import { jobRedactor, scrubSecrets } from './redact';
import { db } from '../db';
import { serverPermissionPolicy } from './scaffolder';

// SEC-11: the pattern layer moved to redact.ts (with more prefixes); callers still import it from here.
export { scrubSecrets };
// Narrowly scoped so ordinary prose like "respects rate limits" does not false-positive:
// require an explicit limit/quota-exceeded phrasing.
// A PLAN limit: the person's AI plan is used up until a set time. Claude Code says "You've hit your
// session limit · resets 3:45pm" (also "weekly limit", "Opus limit"; older versions "Usage limit
// reached"). The build stops and goes on by itself when the plan opens again (scheduler.ts).
const USAGE_LIMIT_PATTERNS = [/usage limit (reached|exceeded|hit)/i, /\blimit reached\b/i, /\bhit your (?:session|weekly|usage|opus|sonnet|fable|5-hour|daily)? ?limit\b/i, /rate[_ ]limit (reached|exceeded|hit)/i, /quota exceeded/i];
/** The AI engine is BUSY, not the plan (2026-12-15, build speed research): 429 rate_limit_error =
 *  too many requests per minute, 529 overloaded_error = the service is overloaded for everyone.
 *  Claude Code already retried by itself. Before, these stopped the build as a plan limit and it
 *  waited for a manual Resume; now the step waits a few minutes and runs again (convergence.ts). */
const BUSY_PATTERNS = [/too many requests/i, /overloaded_error/i, /\brate_limit_error\b/i, /repeated 529/i, /request rejected \(429\)/i, /\b529\b[^\n]{0,40}overloaded/i];
/** The AI provider ACCOUNT is out of room: its spending limit, or no credit left. Every build then
 *  stops at its first AI call until the limit is raised or credit is added. Seen 2026-11-29 (HTTP 400):
 *  "You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC."
 *  It matched none of the patterns above, so each step was tried twice and the build said "Check qa/reports". */
const ACCOUNT_LIMIT_PATTERNS = [/reached your specified API usage limits?/i, /credit balance is too low/i, /insufficient credits/i, /\bbilling_error\b/i];

/** The stop line for a session that hit a limit: `text` is what the AI program said, `resetsAt` when
 *  its plan window opens again (rate_limit_event). Scheduler and customer-text.ts read these openings. */
/** When Claude Code's own limit line says the plan opens again ("… · resets 3:45pm", "resets Mon
 *  12:00am", "resets 9pm (Asia/Dhaka)"), as epoch ms in this computer's time; null when it doesn't say. */
export function resetTimeFromText(text: string | null, now = Date.now()): number | null {
  const match = /\bresets\s+(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text ?? '');
  if (!match) return null;
  const hour = Number(match[2]) % 12 + (match[4].toLowerCase() === 'pm' ? 12 : 0);
  const at = new Date(now);
  at.setHours(hour, Number(match[3] ?? 0), 0, 0);
  if (match[1]) {
    const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(match[1].toLowerCase());
    at.setDate(at.getDate() + ((day - at.getDay() + 7) % 7));
    if (at.getTime() <= now) at.setDate(at.getDate() + 7);
  } else if (at.getTime() <= now) at.setDate(at.getDate() + 1);
  return at.getTime();
}

export function limitDetail(text: string | null, resetsAt: number | null): string {
  resetsAt ??= text && !ACCOUNT_LIMIT_PATTERNS.some((pattern) => pattern.test(text)) ? resetTimeFromText(text) : null;
  if (resetsAt) return `AI plan limit reached — resets at ${new Date(resetsAt).toISOString()}`;
  if (text && ACCOUNT_LIMIT_PATTERNS.some((pattern) => pattern.test(text))) {
    const when = /regain access on (\d{4}-\d{2}-\d{2})(?: at (\d{2}:\d{2}) UTC)?/i.exec(text);
    const opens = when ? ` — it opens again on ${when[1]}${when[2] ? ` at ${when[2]} UTC` : ''}` : '';
    return `AI engine spending limit reached${opens}. Raise the limit or add credit with the AI provider, then press Resume.`;
  }
  return 'CLI output mentioned a usage/rate limit';
}

/** The stop line for a session that ended because the AI engine was busy (429 / 529). */
export const BUSY_DETAIL = 'AI engine busy (too many requests or overloaded)';

/** A plan limit, or only "busy"? Busy patterns never count as a plan limit. */
export function limitKind(text: string): 'plan' | 'busy' | null {
  if ([...USAGE_LIMIT_PATTERNS, ...ACCOUNT_LIMIT_PATTERNS].some((pattern) => pattern.test(text))) return 'plan';
  return BUSY_PATTERNS.some((pattern) => pattern.test(text)) ? 'busy' : null;
}

/** Claude Code's `system/api_retry` event for a 429 or a 529: it waits and asks again by itself. */
export function busyRetryEvent(message: Record<string, unknown>): boolean {
  if (message.type !== 'system' || message.subtype !== 'api_retry') return false;
  const status = Number(message.error_status);
  return status === 429 || status === 529 || /rate_limit|overloaded/i.test(String(message.error ?? ''));
}

/** Only the AI program's OWN errors count as a usage limit — never the pages, files and command
 *  output the build reads (those are full of "429"s and the word "limit"). In stream-json that means
 *  error results and top-level error fields; plain (non-JSON) lines are the program's own messages. */
function limitMessage(line: string): { text: string; kind: 'plan' | 'busy' } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let candidate: string | null = null;
  if (trimmed.startsWith('{')) {
    try {
      const message = JSON.parse(trimmed) as { type?: string; subtype?: string; is_error?: boolean; result?: unknown; error?: unknown };
      // Claude Code's own retry notes (system/api_retry) are not a stop: it asks again by itself.
      if (message.type === 'system') candidate = null;
      else if (message.type === 'result' && message.is_error) candidate = String(message.result ?? '');
      else if (typeof message.error === 'string') candidate = message.error;
      else if (message.error && typeof message.error === 'object') candidate = JSON.stringify(message.error);
    } catch { candidate = null; }   // a JSON line split across chunks — ignored, the next full line decides
  } else {
    candidate = trimmed;
  }
  const kind = candidate ? limitKind(candidate) : null;
  return candidate && kind ? { text: candidate, kind } : null;
}

/** 2026-12-13 (lifecycle audit): the AI engine program on this computer is signed out. Before, the step
 *  only said it "ended without writing…". Read from the program's OWN errors only (like limitMessage):
 *  the pages and command output a build reads are full of "Invalid API key" lines from Shopify. */
const SIGNED_OUT_PATTERNS = [/please run \/login/i, /\bnot logged in\b/i, /oauth token has expired/i, /invalid api key\s*·/i, /\bauthentication_error\b/i, /invalid x-api-key/i];
export function signedOutMessage(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  let candidate: string | null = null;
  if (trimmed.startsWith('{')) {
    try {
      const message = JSON.parse(trimmed) as { type?: string; is_error?: boolean; result?: unknown; error?: unknown };
      if (message.type === 'result' && message.is_error) candidate = String(message.result ?? '');
      else if (typeof message.error === 'string') candidate = message.error;
      else if (message.error && typeof message.error === 'object') candidate = JSON.stringify(message.error);
    } catch { candidate = null; }
  } else {
    candidate = trimmed;
  }
  return Boolean(candidate && SIGNED_OUT_PATTERNS.some((pattern) => pattern.test(candidate!)));
}
export const SIGNED_OUT_DETAIL = 'The AI engine program on this computer is signed out, so this step could not run. Sign in to it again (AI engine → Engines), then press Resume.';

// SECURITY: never spread process.env into spawned child processes. The Claude CLI is an
// LLM-driven process running semi-trusted instructions; inheriting the app's environment
// hands it (and anything it spawns) APP_ENCRYPTION_KEY, SESSION_SECRET, API_KEY_PEPPER,
// DATABASE_URL, and Shopify secrets. Build a minimal allowlisted env instead: the OS/tooling
// basics a Windows/macOS/Linux CLI needs, plus CLAUDE_*/ANTHROPIC_* so CLI auth/config still works.
const SPAWN_ENV_EXACT = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'COMSPEC', 'WINDIR',
  'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'HOME',
  'APPDATA', 'LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMDATA',
  'NUMBER_OF_PROCESSORS', 'OS', 'USERNAME', 'USERDOMAIN',
  // macOS / Linux: temp dir, user, locale, and the display/session a visible browser needs.
  'TMPDIR', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'TERM',
  'DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'DBUS_SESSION_BUS_ADDRESS',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY',
  'PLAYWRIGHT_BROWSERS_PATH', // non-secret; QA breaks on machines that relocate the browser cache without it
]);
const SPAWN_ENV_PREFIXES = ['PROCESSOR_', 'CLAUDE_', 'ANTHROPIC_', 'LC_', 'XDG_'];
// Defense in depth: even if an allow rule ever matches one of these (e.g. a future
// CLAUDE_-prefixed secret), they must NEVER reach a child process.
const SPAWN_ENV_NEVER = new Set([
  'APP_ENCRYPTION_KEY', 'SESSION_SECRET', 'API_KEY_PEPPER', 'DATABASE_URL',
  'SHOPIFY_API_SECRET', 'SHOPIFY_ADMIN_ACCESS_TOKEN',
]);

/** Minimal allowlisted environment for factory child processes (+ per-spawn extras). */
export function buildSpawnEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value == null) continue;
    const upper = key.toUpperCase();
    if (SPAWN_ENV_NEVER.has(upper)) continue;
    if (SPAWN_ENV_EXACT.has(upper) || SPAWN_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix))) env[key] = value;
  }
  for (const [key, value] of Object.entries(extra)) {
    if (!SPAWN_ENV_NEVER.has(key.toUpperCase())) env[key] = value;
  }
  return env;
}

async function fileExists(target: string) { return access(target).then(() => true, () => false); }

/** Delete stale completion signal files so a re-run isn't instantly re-settled by a prior run's file. */
export async function clearSignalFiles(paths: string[]) {
  await Promise.all(paths.map((target) => rm(target, { force: true }).catch(() => {})));
}

export interface RunTimeouts { inactivityMs?: number; wallClockMs?: number; }

export interface RunHandle {
  result: Promise<RunResult>;
  /** Stops the session's process tree; resolves once it has been told to stop (see killTree). A kill
   *  that arrives before the process exists stops it from starting at all. */
  kill: (reason?: string) => Promise<void>;
  logPath: string;
  /** The Claude Code session id, once the stream has reported it (for transcript cleanup). */
  sessionId: () => string | null;
}

interface RunSpec {
  cwd: string;
  args: string[];
  logPath: string;
  /** Absolute signal-file path -> outcome it maps to. First found wins. */
  signals: Record<string, RunResult['outcome']>;
  inactivityMs: number;
  wallClockMs: number;
  scrub: boolean;
  /** Stream-json runs: readable activity events are appended here (one JSON object per line). */
  eventsPath?: string;
  /** Who this session belongs to, for the usage tracker. */
  usageTag?: { jobId: string; jobName: string; kind: string; model: string; tags?: Record<string, string> };
  /** The prompt, written to the CLI's stdin (`claude -p` with no prompt argument reads stdin). */
  stdin?: string;
  /** false: never write the CLI's raw output to the log (Cloud recipe builds — the raw stream can
   *  quote the prompt). The log then holds only the readable events and the CLI's own errors. */
  rawLog?: boolean;
  /** Prefixed to every readable event (which page a concurrent step is working on). */
  eventPrefix?: string;
  /** Where the session's id is saved as soon as the stream reports it, so an interrupted build can
   *  carry on in the same session (`--resume`) instead of starting over. */
  sessionFile?: string;
  /** 'page': a web build's page step; it runs on the build's test route if the owner set one
   *  (hosted/ai-engine.ts testPageRoute). */
  routeKind?: 'page';
  /** A build chat run (chat.ts, 2026-12-07): Manasites Engine (desktop: the engine setting decides, see
   *  chatEngineSelection), with the chat's own permission
   *  policy (read-only for a plan; only the planned files for an apply), its own spend record
   *  (`ledgerKey`, never the build's ledger, so a build's charge never counts chat spend) and its own
   *  cap in engine dollars. `fakeScript`: a scripted model for tests and the local demo (no AI call). */
  chat?: { policy: { allow: string[]; deny: string[]; readPaths?: string[]; writePaths?: string[] }; ledgerKey: string; capUsd: number; fakeScript?: string };
}

// TEST HOOK — only for the automated tests' fake Claude CLI (tests/fixtures/fake-claude.mjs).
// Windows can't spawn a .mjs (or a .cmd shim) with shell:false, so when MANASITES_FAKE_CLAUDE=1 is
// set AND the configured Claude path is a .mjs file, that script runs on this Node instead.
// Nothing sets this variable outside the test suite.
function claudeLaunch(args: string[]): { command: string; args: string[] } {
  const command = engineCommand('claude');
  if (envAny('MANASITES_FAKE_CLAUDE') === '1' && /\.mjs$/i.test(command)) return { command: process.execPath, args: [command, ...args] };
  return { command, args };
}

// --- Manasites Engine -----------------------------------------------------------------------------
// Opt-in replacement for the Claude Code CLI (factory setting `buildEngine: 'manasites'`, or
// MANASITES_BUILD_ENGINE=manasites; the old id "themebot" still works): our own agent on the Claude API
// (engine/), paid with Manasites' key. Its stream fields are `manasites_*` (`themebot_*` in logs from
// before 2026-12-06): read them only through engine/src/engine-names.ts.
// It takes the same arguments, prints the same stream-json and ends on the same signal files, so
// everything below treats both engines alike. On top: the build's budget cap (--max-budget-usd, shared
// by every session of the build through its ledger) and the 'budget' outcome when it is reached.

/**
 * The engine of a build chat run. Web app, and a scripted test model: always Manasites Engine. Desktop
 * app (2026-12-16): the owner's own AI engine, as the build setting says: Manasites Engine with their
 * key, or Claude Code on their own plan with the chat's permission list (chatClaudePermissions).
 */
async function chatEngineSelection(chat: NonNullable<RunSpec['chat']>): Promise<{ engine: BuildEngine; budgetUsd: number }> {
  if (config.hosted || chat.fakeScript) return { engine: 'manasites', budgetUsd: chat.capUsd };
  const engine = await getFactorySettings().then((settings) => settings.buildEngine).catch(() => envBuildEngine() ?? 'claude-code');
  return { engine, budgetUsd: chat.capUsd };
}

/** Build folders a chat run may never write to (Claude Code merges the folder's own broad list on
 *  older versions; a deny rule wins over any allow rule). */
const CHAT_NO_WRITE = ['.claude', 'qa', 'factory', 'react_files', 'references', 'seed', 'chat-input'];

/** v2 (2026-12-16): the only tools a desktop chat run on Claude Code has at all (`--tools`), on top of
 *  the permission list: a plan reads, an apply also edits. */
export const chatToolArgs = (policy: NonNullable<RunSpec['chat']>['policy']): string[] =>
  ['--tools', (policy.writePaths?.length ? ['Read', 'Glob', 'Grep', 'Edit', 'Write'] : ['Read', 'Glob', 'Grep']).join(',')];

/**
 * The chat's permission policy as a Claude Code permission list: the read tools, Edit and Write for the
 * planned files only (`./sections/hero.liquid`), and no shell, sub-agents, web or notebooks. A plan
 * run (no write paths) denies Edit and Write. chat.ts also puts back any theme file outside the plan.
 */
export function chatClaudePermissions(policy: NonNullable<RunSpec['chat']>['policy']): { allow: string[]; deny: string[] } {
  // Plain file names only: a name with brackets, spaces or wildcards could widen the rule, so it gets no write rule.
  const writes = (policy.writePaths ?? []).map((file) => file.replace(/\\/g, '/').replace(/^\.?\/+/, ''))
    .filter((file) => /^[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/.test(file) && !file.includes('..')).map((file) => `./${file}`);
  const allow: string[] = [];
  for (const tool of policy.allow) {
    if (tool === 'Edit' || tool === 'Write') allow.push(...writes.map((file) => `${tool}(${file})`));
    else allow.push(tool);
  }
  // v2: the request's pictures (chat-input/<plan>/). Plain `Read` already allows them (step 0, check b);
  // the narrow rule keeps them readable when a later list names its read paths.
  for (const folder of policy.readPaths ?? []) {
    if (/^chat-input\/[A-Za-z0-9_-]+$/.test(folder) && policy.allow.includes('Read')) allow.push(`Read(./${folder}/**)`);
  }
  const deny = new Set([...policy.deny, 'Bash', 'Agent', 'Task', 'WebFetch', 'WebSearch', 'NotebookEdit']);
  if (!writes.length) { deny.add('Edit'); deny.add('Write'); }
  else for (const dir of CHAT_NO_WRITE) { deny.add(`Edit(./${dir}/**)`); deny.add(`Write(./${dir}/**)`); }
  return { allow: [...new Set(allow)], deny: [...deny] };
}

/** Which engine runs sessions now, and the per-build cap. Any failure reading settings → Claude Code.
 *  Hosted mode: always Manasites Engine, capped by the build run's credit hold (server/hosted/holds.ts). */
async function buildEngineSelection(jobId?: string): Promise<{ engine: BuildEngine; budgetUsd: number }> {
  if (config.hosted) return { engine: 'manasites', budgetUsd: await hostedEngineCap(jobId).catch(() => 0) };
  try {
    const settings = await getFactorySettings();
    return { engine: settings.buildEngine, budgetUsd: settings.engineBudgetUsd };
  } catch {
    return { engine: envBuildEngine() ?? 'claude-code', budgetUsd: envEngineBudget() ?? DEFAULT_ENGINE_BUDGET_USD };
  }
}

/** One build's spend ledger, to read. It lives outside the workspace, so nothing a build does to its
 *  own folder (a Rebuild, a cleanup) can reset what the build has spent. Since SEC-04 (2026-12-06) the
 *  runner writes it from the engine's cost events, and hosted mode keeps it in the data folder
 *  (build-ledger.ts). */
export function engineLedgerPath(jobId: string): string {
  return readableLedgerPath(jobId);
}

/** The server-wide AI usage log: every priced AI response of every Manasites Engine session (builds,
 *  fix rounds, store setup, anything else), tagged with what it was for. Read by the usage dashboard
 *  and the spend limits (server/hosted/usage.ts). MANASITES_ENGINE_USAGE_LOG moves it. */
export function aiUsageLogPath(): string {
  return envAny('MANASITES_ENGINE_USAGE_LOG')?.trim() || path.join(config.factory.workspaceRoot, '.factory', 'ai-usage.jsonl');
}

/** How to start Manasites Engine: the bundled engine.mjs in the desktop app, else its source via tsx. */
export function engineLaunch(args: string[]): { command: string; args: string[] } {
  const bundled = resourcePath('engine', 'engine.mjs');
  if (existsSync(bundled)) return { command: process.execPath, args: [bundled, ...args] };
  // The session's cwd is the workspace, which has no node_modules: give tsx by absolute URL.
  const loader = pathToFileURL(resourcePath('node_modules', 'tsx', 'dist', 'loader.mjs')).href;
  return { command: process.execPath, args: ['--import', loader, resourcePath('engine', 'src', 'cli.ts'), ...args] };
}

/** The Anthropic key the engine bills to: MANASITES_ENGINE_API_KEY, else the Anthropic key saved in
 *  Settings → AI engines, else the API key connected for Claude. */
async function engineApiKey(): Promise<string | null> {
  // Hosted mode bills Manasites' own key only: the one the owner saved in Admin → AI engine, else
  // MANASITES_ENGINE_API_KEY. Never a key saved in the desktop's operator screens.
  if (config.hosted) return hostedEngineKey('anthropic').catch(() => envAny('MANASITES_ENGINE_API_KEY')?.trim() || null);
  const fromEnv = envAny('MANASITES_ENGINE_API_KEY')?.trim();
  if (fromEnv) return fromEnv;
  const saved = await providerKey('anthropic').catch(() => null);
  if (saved) return saved;
  return (await claudeEnv().catch(() => ({} as Record<string, string>))).ANTHROPIC_API_KEY ?? null;
}

/** Engine tuning knobs from the server's env (MANASITES_ENGINE_EFFORT_*, _BETAS, _BASH) — never the key. */
function engineEnv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // Any spelling (MANASITES_/THEMEBOT_/VIBEPORT_ENGINE_*) goes to the engine under the new name,
    // with the value envAny picks (the new name wins).
    const suffix = value == null ? null : settingSuffix(key);
    if (!suffix || !/^ENGINE_/i.test(suffix) || /API_KEY/i.test(suffix)) continue;
    // SEC-04/SEC-10: the engine never gets a file to bill to, nor a policy from the env: the runner
    // writes the usage log, and passes the policy itself.
    if (/^ENGINE_(USAGE_LOG|USAGE_TAGS|REQUIRE_POLICY)$/i.test(suffix)) continue;
    const name = `MANASITES_${suffix.toUpperCase()}`;
    const effective = envAny(name);
    if (effective != null) out[name] = effective;
  }
  return out;
}

// --- Sessions of one build side by side -------------------------------------------------------
// The engine checks the build's ledger against its cap before every AI request. Two sessions that
// check at the same moment can each send one more request, so together they passed the cap by two
// requests (2026-11-29, step builds with 2 pages at once). A session that starts while others of
// the same build run gets a lower cap: one reserve per other session. Then the build passes its cap
// by one request at most, as a single session does.

/** What a session holds back for each other running session of its build: about one large request. */
export const sessionReserveUsd = (cap: number) => Math.min(1, Math.max(0.2, cap * 0.04));

/** The cap a new session gets when `othersRunning` sessions of the same build are running. */
export function sessionBudget(cap: number, othersRunning: number): number {
  if (othersRunning <= 0) return cap;
  return Math.max(0, Math.round((cap - othersRunning * sessionReserveUsd(cap)) * 100) / 100);
}

interface SessionSlot { others: number; release: () => void }
const sessionsByJob = new Map<string, number>();
/** Counts a session of this build as running until release() (safe to call twice). */
export function holdSessionSlot(jobId: string): SessionSlot {
  const others = sessionsByJob.get(jobId) ?? 0;
  sessionsByJob.set(jobId, others + 1);
  let released = false;
  return {
    others,
    release: () => {
      if (released) return;
      released = true;
      const left = (sessionsByJob.get(jobId) ?? 1) - 1;
      if (left > 0) sessionsByJob.set(jobId, left); else sessionsByJob.delete(jobId);
    },
  };
}

const budgetText = (spent: number, cap: number) => `Build budget reached: $${spent.toFixed(2)} of the $${cap.toFixed(2)} cap is spent. Raise "Budget per build" on the AI engine page, then press Resume.`;

// --- Live activity -----------------------------------------------------------------------------
// Builds run with --output-format stream-json so (a) the build panel can show what the session is
// doing right now, and (b) the inactivity watchdog sees real progress — plain `-p` prints nothing
// until the very end, which made long builds look "stalled".
export type BuildEventKind = 'step' | 'cmd' | 'net' | 'out' | 'ok' | 'err' | 'info';
export interface BuildEvent { at: number; kind: BuildEventKind; text: string }
const STREAM_ARGS = ['--output-format', 'stream-json', '--verbose'];

// The project folder can have two spellings (macOS: /var/… is a link to /private/var/…), and the CLI
// reports the real one. Strip either, so the activity shows project-relative paths.
const realFolder = new Map<string, string>();
const realOf = (dir: string) => {
  if (!realFolder.has(dir)) { let real = dir; try { real = realpathSync(dir); } catch { /* not there (yet) */ } realFolder.set(dir, real); }
  return realFolder.get(dir)!;
};
const shortPath = (value: unknown, cwd: string) => {
  let rel = String(value ?? '').replace(/\\/g, '/');
  for (const base of new Set([cwd, realOf(cwd)])) rel = rel.replace(base.replace(/\\/g, '/').replace(/\/$/, '') + '/', '');
  return rel.length > 90 ? `…${rel.slice(-88)}` : rel;
};

/** The CLI's wording when a command is not on the workspace's permission list (headless runs can't ask). */
export const PERMISSION_REFUSAL = /requires? (explicit )?approval|Permission to use \w+ has been denied|haven't granted it yet|requested permissions to (use|edit|write|read)/i;

/** How many of a stream message's tool results the AI program refused for permissions. */
export function permissionRefusals(message: Record<string, unknown>): number {
  if (message.type !== 'user') return 0;
  const content = ((message.message as { content?: unknown[] } | undefined)?.content ?? []) as Array<Record<string, unknown>>;
  let count = 0;
  for (const block of content) {
    if (block.type !== 'tool_result' || !block.is_error) continue;
    const text = Array.isArray(block.content) ? (block.content as Array<{ text?: string }>).map((part) => part.text ?? '').join(' ') : String(block.content ?? '');
    if (PERMISSION_REFUSAL.test(text)) count += 1;
  }
  return count;
}

/** A step that ended without its signal file after this many refused commands failed on permissions. */
export const PERMISSION_STOP_REFUSALS = 3;
/** An AI program too old for `--settings` (or one that can't read it) says so on its error output. */
export const SETTINGS_FLAG_REFUSED = /unknown option[^\n]*--(settings|tools)\b|--settings[^\n]*(unknown|invalid|not (a )?valid|could not|cannot|failed)/i;
export const OLD_ENGINE_DETAIL = 'The AI engine program on this computer is out of date, so the build could not start safely. Update it (AI engine → Engines), then press Resume.';
export const permissionStopDetail = (refused: number) =>
  `The AI engine refused ${refused} of the build's commands, so this step could not finish. Update Manasites (Help → Check for updates), then press Resume. If it happens again, contact Manasites support.`;

/**
 * The build's permission list for a Claude Code session, given on the command line (`--settings`).
 * 2026-12-13: Claude Code 2.1.3xx ignores a folder's .claude/settings.json allow list until a person
 * has trusted the folder (or the git project around it), and a headless build can't answer that
 * question: every command and every write was refused ("Getting ready" failed twice in 45 s). A list
 * given by the caller is not affected by folder trust. The file stays for older Claude Code versions.
 * Builds use the server-made list (SEC-10: a build can't widen it by editing its own file); a run
 * with no build uses its folder's file.
 */
export async function claudePermissions(spec: Pick<RunSpec, 'cwd' | 'usageTag'> & Pick<Partial<RunSpec>, 'chat'>): Promise<{ allow: string[]; deny: string[] } | null> {
  // A desktop build chat run gets the chat's own narrow list, never the build's.
  if (spec.chat) return chatClaudePermissions(spec.chat.policy);
  const job = spec.usageTag ? await db.getFactoryJob(spec.usageTag.jobId).catch(() => null) : null;
  if (job) {
    try {
      const extra = job.account_id ? [] : (await getFactorySettings()).extraAllow ?? [];
      return await serverPermissionPolicy(job, extra);
    } catch { /* fall back to the folder's own list */ }
  }
  try {
    const parsed = JSON.parse(await readFile(path.join(spec.cwd, '.claude', 'settings.json'), 'utf8')) as { permissions?: { allow?: unknown; deny?: unknown } };
    const list = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : []);
    const allow = list(parsed.permissions?.allow);
    const deny = list(parsed.permissions?.deny);
    return allow.length || deny.length ? { allow, deny } : null;
  } catch {
    return null;
  }
}

/** Claude Code's arguments with the permission list added (nothing added when there is no list). */
export function withPermissionArgs(args: string[], permissions: { allow: string[]; deny: string[] } | null): string[] {
  return permissions ? [...args, '--settings', JSON.stringify({ permissions })] : args;
}

/** 2026-12-13: a build session loads no MCP servers from the computer's own AI engine setup (the user's
 *  mail, store, browser and other connectors). They were refused when used, but they cost tokens, and
 *  a build once tried the user's own browser tools and stopped as BLOCKED. A session that brings its
 *  own MCP config (--mcp-config) keeps it. */
export function withoutUserMcp(args: string[]): string[] {
  return args.includes('--mcp-config') || args.includes('--strict-mcp-config') ? args : [...args, '--strict-mcp-config'];
}

/** Turn one stream-json object into zero or more readable events (never the raw payloads). */
export function describeStreamEvent(message: Record<string, unknown>, cwd: string): Array<Omit<BuildEvent, 'at'>> {
  const out: Array<Omit<BuildEvent, 'at'>> = [];
  const type = message.type;
  // Online, customers see "AI engine", never a model name (it is in the owner's Usage page).
  if (type === 'system' && message.subtype === 'init') out.push({ kind: 'step', text: config.hosted ? 'Session started (AI engine)' : isEngineId(message.engine) ? `Session started (Manasites Engine · ${String(message.model ?? 'claude')})` : `Session started (${String(message.model ?? 'claude')})` });
  // Manasites Engine's own notes (progress between tool calls, helpers starting, budget). Claude Code never sends these.
  if (engineSubtype(message) === 'progress' && typeof message.text === 'string' && message.text.trim()) {
    const kind = message.kind === 'step' || message.kind === 'err' ? message.kind : 'info';
    out.push({ kind, text: message.text.trim().replace(/\s+/g, ' ').slice(0, 220) });
  }
  if (type === 'assistant') {
    const content = ((message.message as { content?: unknown[] } | undefined)?.content ?? []) as Array<Record<string, unknown>>;
    for (const block of content) {
      if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
        out.push({ kind: 'info', text: block.text.trim().replace(/\s+/g, ' ').slice(0, 220) });
      } else if (block.type === 'tool_use') {
        const name = String(block.name ?? 'tool');
        const input = (block.input ?? {}) as Record<string, unknown>;
        if (name === 'Write') out.push({ kind: 'cmd', text: `Writing ${shortPath(input.file_path, cwd)}` });
        else if (name === 'Edit' || name === 'MultiEdit') out.push({ kind: 'cmd', text: `Editing ${shortPath(input.file_path, cwd)}` });
        else if (name === 'Read') out.push({ kind: 'cmd', text: `Reading ${shortPath(input.file_path, cwd)}` });
        else if (name === 'Bash') out.push({ kind: 'cmd', text: `$ ${String(input.command ?? '').replace(/\s+/g, ' ').slice(0, 160)}` });
        else if (name === 'Glob' || name === 'Grep') out.push({ kind: 'cmd', text: `Searching ${String(input.pattern ?? '').slice(0, 80)}` });
        else if (name === 'TodoWrite') {
          const todos = (input.todos ?? []) as Array<{ content?: string; status?: string }>;
          const active = todos.find((todo) => todo.status === 'in_progress');
          const done = todos.filter((todo) => todo.status === 'completed').length;
          if (active?.content) out.push({ kind: 'step', text: `${active.content} (${done}/${todos.length} done)` });
        } else if (name === 'WebFetch') out.push({ kind: 'net', text: `Fetching ${String(input.url ?? '').slice(0, 120)}` });
        else if (name === 'Task' || name === 'Agent') out.push({ kind: 'step', text: `Helper started: ${String(input.description ?? '').slice(0, 100)}` });
        else if (/navigate/i.test(name)) out.push({ kind: 'net', text: `Browser → ${String(input.url ?? '').slice(0, 120)}` });
        else out.push({ kind: 'cmd', text: name.replace(/^mcp__[^_]+__/, '').replace(/_/g, ' ') });
      }
    }
  }
  if (type === 'user') {
    const content = ((message.message as { content?: unknown[] } | undefined)?.content ?? []) as Array<Record<string, unknown>>;
    for (const block of content) if (block.type === 'tool_result' && block.is_error) {
      const text = Array.isArray(block.content) ? (block.content as Array<{ text?: string }>).map((part) => part.text ?? '').join(' ') : String(block.content ?? '');
      // A refused command is not a failure of the build: say so plainly instead of showing the CLI's permission text.
      if (PERMISSION_REFUSAL.test(text)) out.push({ kind: 'err', text: 'A command was outside the build\'s allowed list, so it was skipped. The AI engine carries on another way.' });
      else out.push({ kind: 'err', text: text.replace(/\s+/g, ' ').slice(0, 200) || 'A step failed' });
    }
  }
  if (type === 'result') {
    const budget = engineResult(message)?.status === 'budget';
    out.push({ kind: message.is_error ? 'err' : 'ok', text: !message.is_error ? 'Session finished' : budget ? 'Session stopped at the build budget' : 'Session ended with an error' });
  }
  return out;
}

/** Signal outcomes that mean "the session did its job". */
const SUCCESS_SIGNALS = new Set<RunResult['outcome']>(['sentinel', 'final']);

/**
 * The factory stops a session once its completion file appears. The engine then ends with
 * `error_during_execution` (status "aborted"), which read as a failed session on the Usage page and
 * in the logs (2026-11-29). When `stoppedAfterSignal`, such a result message becomes a success
 * (`stopped_after_finish: true` keeps the trace). Any other message comes back unchanged.
 */
export function finishedResult(message: Record<string, unknown>, stoppedAfterSignal: boolean): Record<string, unknown> {
  if (!stoppedAfterSignal || message.type !== 'result' || !message.is_error) return message;
  const status = engineResult(message)?.status;
  if (message.subtype !== 'error_during_execution' && status !== 'aborted') return message;
  if (status === 'budget') return message;
  return { ...withEngineStatus(message, 'success'), is_error: false, subtype: 'success', stopped_after_finish: true };
}

/** The session's last line, once the run's outcome is known: a session that wrote its completion
 *  file did its work, even when the engine stopped right after (budget) — that is not an error. */
export function finalSessionLine(line: Omit<BuildEvent, 'at'>, outcome: RunResult['outcome']): Omit<BuildEvent, 'at'> {
  return line.kind === 'err' && (outcome === 'final' || outcome === 'sentinel') ? { kind: 'ok', text: 'Session finished' } : line;
}


function run(spec: RunSpec): RunHandle {
  let child: ChildProcess;
  let log: WriteStream;
  let killedReason: string | null = null;
  let usageLimitSeen = false;
  let refusedCalls = 0;                  // tool calls the AI program refused for permissions
  let settingsRefused = false;           // the AI program rejected --settings (too old)
  let signedOut = false;                 // the AI program is signed out (its own error says so)
  let limitText: string | null = null;   // what the AI program said when it hit the limit
  let busySeen = false;                  // the AI engine said it is busy (429 / 529), not the plan
  let sessionId: string | null = null;
  // Manasites Engine sessions only: set from its final result message.
  let useEngine = false;
  let program = config.factory.claudePath;
  let budgetStop: string | null = null;
  let engineError: string | null = null;
  let engineResultSeen = false;
  // Set when the factory stops the session because its completion signal file appeared: the session
  // then ends with "error_during_execution / aborted", but it did its job (see finishedResult).
  let stoppedAfterSignal = false;
  const rawLog = spec.rawLog !== false;
  // SEC-11: the build's own secret values (redact.ts jobRedactor) are hidden too, once the run knows them.
  let clean = (value: string) => (spec.scrub ? scrubSecrets(value) : value);
  // SEC-04: the runner's own record of the engine's spend (build-ledger.ts).
  let ledgerWrites: Promise<unknown> = Promise.resolve();
  let spendWatch: ReturnType<typeof watchBuildSpend> | null = null;
  let usageTags: Record<string, string> = {};

  // `child` doesn't exist until the awaits below are done: a kill in that window (pause, cancel, quit
  // right as a session starts) is remembered, and the session then never starts. One sweep of the
  // tree per session, however many callers ask (pause = abort listener + kill hook).
  let killing: Promise<void> | null = null;
  const kill = (reason = 'killed') => {
    killedReason = reason;
    if (!child) return Promise.resolve();
    killing ??= killTree(child);
    return killing;
  };

  const result = (async (): Promise<RunResult> => {
    await mkdir(path.dirname(spec.logPath), { recursive: true });
    log = createWriteStream(spec.logPath, { flags: 'a' });
    // Never let a late write-after-end or disk error become an uncaught exception mid-fleet.
    let logClosed = false;
    log.on('error', () => {});
    const writeLog = (text: string) => { if (!logClosed) { try { log.write(text); } catch { /* stream ended */ } } };
    // Which engine runs this session: Claude Code unless the factory settings opted into Manasites Engine.
    const selection = spec.chat ? await chatEngineSelection(spec.chat) : await buildEngineSelection(spec.usageTag?.jobId);
    useEngine = selection.engine === 'manasites';
    // The spend record this run writes and checks: the build's ledger, or the chat's own (spec.chat).
    const ledgerId = spec.chat?.ledgerKey ?? spec.usageTag?.jobId ?? null;
    if (spec.scrub && spec.usageTag) {
      const redact = await jobRedactor(spec.usageTag.jobId).catch(() => null);
      if (redact) clean = redact;
    }
    program = useEngine ? 'Manasites Engine' : config.factory.claudePath;
    writeLog(`\n[factory ${new Date().toISOString()}] spawn ${program} ${spec.args.join(' ')}${spec.stdin !== undefined ? ' (prompt on stdin)' : ''}\n`);
    const stopBeforeStart = (outcome: RunResult['outcome'], detail: string): RunResult => {
      writeLog(`[factory ${new Date().toISOString()}] ${detail}\n`);
      logClosed = true; log.end();
      return { outcome, exitCode: null, detail };
    };

    let sessionSlot: SessionSlot | null = null;
    try {
      let env: NodeJS.ProcessEnv;
      let launch: { command: string; args: string[] };
      if (useEngine) {
        const ledger = ledgerId ? engineLedgerPath(ledgerId) : null;
        // SEC-04: the build's spend is the higher of its ledger file and the highest total the server
        // has seen for it (ledger-guard.ts). A cut or emptied ledger cannot give the build more budget.
        const fileSpent = await ledgerTotal(ledger);
        const spent = ledgerId ? Math.max(fileSpent, await recordLedgerHigh(ledgerId, fileSpent)) : fileSpent;
        // A chat run's cap is its own: what the chat spent before plus this run's cap. Plus 1e-9 of
        // slack: the engine sizes a request to fill the room left exactly, and float error can put that
        // size a few 1e-17 dollars over it ("Build budget reached … could cost up to $0.25" at the first
        // step; about 0.4% of Sonnet steps, 1% of Opus steps; e2e check 2026-12-16). No shown amount
        // changes. The engine's own fix belongs in engine/src/agent.ts plan().
        if (spec.chat) selection.budgetUsd = Math.round((spent + spec.chat.capUsd) * 1e6) / 1e6 + 1e-9;
        if (spent >= selection.budgetUsd) return stopBeforeStart('budget', budgetText(spent, selection.budgetUsd));
        // SEC-10: hosted builds get the permission policy from the server (scaffolder.ts), never from
        // the workspace's .claude/settings.json. No policy: no session.
        let policy: string | null = spec.chat ? JSON.stringify(spec.chat.policy) : null;
        if (config.hosted && !spec.chat) {
          try {
            const job = spec.usageTag ? await db.getFactoryJob(spec.usageTag.jobId) : null;
            policy = JSON.stringify(await serverPermissionPolicy(job));
          } catch (error) {
            return stopBeforeStart('spawn_error', `The build's permission policy could not be made, so the session did not start: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        // TEST HOOK: a scripted fake model (engine/src/cli.ts) needs no key.
        const scripted = Boolean(envAny('MANASITES_ENGINE_FAKE_SCRIPT')) || Boolean(spec.chat?.fakeScript);
        const key = scripted ? null : await engineApiKey();
        if (!scripted && !key) return stopBeforeStart('spawn_error', 'Manasites Engine needs an Anthropic API key: add one on the AI engine page (Sign-in & keys), or set MANASITES_ENGINE_API_KEY.');
        const tags = spec.usageTag ? { ...(spec.usageTag.tags ?? {}), job: spec.usageTag.jobId, jobName: spec.usageTag.jobName.slice(0, 120), purpose: spec.usageTag.kind } : { purpose: 'internal' };
        // OpenRouter (non-Claude models): only when a tier is routed there (MANASITES_ENGINE_ROUTE_<TIER>).
        // Hosted mode: Admin → AI engine's routes, efforts, host order and key win over the env.
        const hostedAi = config.hosted ? await hostedEngineSpawn().catch(() => null) : null;
        // A per-build test route (owner test builds only): this page step's Opus and Sonnet tiers run on
        // that OpenRouter model; its Haiku helpers stay on Claude.
        const testRoute = spec.routeKind === 'page' && spec.usageTag && !scripted ? await testPageRoute(spec.usageTag.jobId).catch(() => null) : null;
        // "haiku" = the page step runs on Claude Haiku (same key); any other value is an OpenRouter model.
        const routed = testRoute && testRoute !== 'haiku' ? testRoute : null;
        const routeEnv: Record<string, string> = routed ? { MANASITES_ENGINE_ROUTE_OPUS: routed, MANASITES_ENGINE_ROUTE_SONNET: routed } : {};
        const openRouterKey = scripted ? undefined
          : routed ? await hostedEngineKey('openrouter') ?? undefined
          : hostedAi ? hostedAi.openRouterKey ?? undefined
          : Object.keys(process.env).some((name) => isSettingName(name, 'ENGINE_ROUTE_')) ? envAny("MANASITES_OPENROUTER_API_KEY")?.trim() : undefined;
        if (testRoute) writeLog(`[factory ${new Date().toISOString()}] test route: this page step runs on ${testRoute}\n`);
        // FACTORY_MINT_KEY: the run's token-mint key for the workspace scripts the session runs (SEC-01).
        // SEC-04: no usage log and no ledger for the engine. It reports its spend on stdout
        // (`manasites_cost`), and the runner writes both records below.
        env = buildSpawnEnv({ ...engineEnv(), ...(hostedAi?.env ?? {}), ...routeEnv, ...(key ?{ ANTHROPIC_API_KEY: key } : {}), ...(openRouterKey ? { OPENROUTER_API_KEY: openRouterKey } : {}), CLAUDE_FACTORY_JOB: '1', ...(config.hosted || spec.chat ? { MANASITES_ENGINE_REQUIRE_POLICY: '1' } : {}), ...(spec.chat?.fakeScript ? { MANASITES_ENGINE_FAKE_SCRIPT: spec.chat.fakeScript } : {}), ...(spec.chat ? {} : mintKeyEnv(spec.usageTag?.jobId)) });
        usageTags = tags;
        // Sessions of one build running side by side (web step builds run 2 pages at once) each hold
        // back a reserve for the others, so together they pass the cap by one request at most.
        sessionSlot = ledgerId ? holdSessionSlot(ledgerId) : null;
        const sessionCap = sessionSlot ? sessionBudget(selection.budgetUsd, sessionSlot.others) : selection.budgetUsd;
        // The runner stops every session of the build once the build's total reaches its cap: the
        // engine no longer sees what other sessions of the build spend (build-ledger.ts).
        if (ledgerId) spendWatch = watchBuildSpend(ledgerId, spent, selection.budgetUsd, (total) => { budgetStop = spec.chat ? `This request reached its cost limit ($${spec.chat.capUsd.toFixed(2)} of AI).` : budgetText(total, selection.budgetUsd); void kill('budget'); });
        // A routed page step gets more turns: DeepSeek works in many short turns (2026-12-01 test: Home hit
        // the 36-turn Sonnet limit twice while checking its own work, at about $0.0025 a turn).
        const args = testRoute === 'haiku' ? withModel(spec.args, 'haiku') : routed ? withMaxTurns(spec.args, ROUTED_PAGE_TURNS) : spec.args;
        // --max-budget-usd: the build's cap; --spent-usd: what the build had spent before this session.
        launch = engineLaunch([...args, '--max-budget-usd', String(sessionCap), '--spent-usd', String(Math.ceil(spent * 1_000_000) / 1_000_000), ...(policy ? ['--permissions', policy] : [])]);
      } else {
        // claudeEnv(): an API key the user connected in the app (otherwise the CLI's own sign-in).
        env = buildSpawnEnv({ ...(await claudeEnv()), CLAUDE_FACTORY_JOB: '1', ...(spec.chat ? {} : mintKeyEnv(spec.usageTag?.jobId)) });
        // The permission list goes on the command line too: newer Claude Code ignores the folder's
        // file in a folder nobody trusted by hand (claudePermissions).
        // A desktop chat run also limits its tools (`--tools`); an AI program too old for it says so
        // like for --settings (OLD_ENGINE_DETAIL).
        if (spec.chat) spec = { ...spec, args: [...spec.args, ...chatToolArgs(spec.chat.policy)] };
        launch = claudeLaunch(withoutUserMcp(withPermissionArgs(spec.args, await claudePermissions(spec))));
      }
      if (killedReason) {
        sessionSlot?.release();
        spendWatch?.release();
        writeLog(`[factory ${new Date().toISOString()}] stopped before the session started\n`);
        logClosed = true; log.end();
        return { outcome: 'killed', exitCode: null, detail: 'stopped before the session started' };
      }
      child = spawn(launch.command, launch.args, { cwd: spec.cwd, shell: false, windowsHide: true, detached: ownProcessGroup, env });
      // Kept on disk while it runs, so a crashed server stops it at its next start (session-registry.ts).
      const sessionPid = child.pid;
      recordSession(sessionPid, spec.usageTag?.jobId ?? null);
      child.on('close', () => forgetSession(sessionPid));
      child.on('close', () => sessionSlot?.release());
      child.on('close', () => spendWatch?.release());
    } catch (error) {
      sessionSlot?.release();
      spendWatch?.release();
      logClosed = true; log.end();
      return { outcome: 'spawn_error', exitCode: null, detail: error instanceof Error ? error.message : 'spawn failed' };
    }
    // The prompt goes in on stdin and never touches the disk. (A CLI that dies at once makes the
    // write fail with EPIPE — the 'error'/'exit' handlers below report that run.)
    if (spec.stdin !== undefined) {
      child.stdin?.on('error', () => {});
      child.stdin?.end(spec.stdin, 'utf8');
    }

    let lastActivity = Date.now();
    // Checked line by line (chunks can end mid-line), per stream.
    const pending: Record<'out' | 'err', string> = { out: '', err: '' };
    const onData = (stream: 'out' | 'err') => (chunk: Buffer) => {
      lastActivity = Date.now();
      const text = chunk.toString('utf8');
      const lines = (pending[stream] + text).split('\n');
      pending[stream] = lines.pop() ?? '';
      if (!useEngine && !settingsRefused && lines.some((line) => SETTINGS_FLAG_REFUSED.test(line))) settingsRefused = true;
      if (!useEngine && !signedOut && lines.some(signedOutMessage)) signedOut = true;
      if (!usageLimitSeen) {
        for (const line of lines) {
          const hit = limitMessage(line);
          if (!hit) continue;
          // Busy: the build runs one page fewer for a while (build-speed.ts); never the plan's limit.
          if (hit.kind === 'busy') { if (!busySeen && spec.usageTag?.jobId) noteBusy(spec.usageTag.jobId); busySeen = true; continue; }
          void recordLimit(hit.text); usageLimitSeen = true; limitText = hit.text; break;
        }
      }
      // SEC-11: whole lines only, so a secret split across two chunks is still found and hidden.
      if (rawLog) { if (lines.length) writeLog(clean(`${lines.join('\n')}\n`)); }
      // Summarized log: only the CLI's own error lines here (stdout becomes readable events below).
      else if (stream === 'err') for (const line of lines) if (line.trim()) writeLog(`[cli] ${clean(line.trim()).slice(0, 300)}\n`);
    };
    child.stdout?.on('data', onData('out'));
    child.stderr?.on('data', onData('err'));
    // The last line of each stream may have no line break.
    child.on('close', () => { if (rawLog) for (const stream of ['out', 'err'] as const) if (pending[stream]) { writeLog(clean(pending[stream])); pending[stream] = ''; } });
    // SEC-04: the engine's cost reports (`manasites_cost`) become the build's ledger lines and the
    // usage-log lines here, priced again by the runner. Read for every engine session, also without
    // an events file.
    const closed = new Promise<void>((resolve) => child.on('close', () => resolve()));
    if (useEngine) {
      let costBuffer = '';
      child.stdout?.on('data', (chunk: Buffer) => {
        costBuffer += chunk.toString('utf8');
        let index: number;
        while ((index = costBuffer.indexOf('\n')) >= 0) {
          const line = costBuffer.slice(0, index).trim(); costBuffer = costBuffer.slice(index + 1);
          if (!line.startsWith('{') || !line.includes('_cost"')) continue;
          let message: Record<string, unknown>;
          try { message = JSON.parse(line) as Record<string, unknown>; } catch { continue; }
          if (engineSubtype(message) !== 'cost') continue;
          const session = typeof message.session_id === 'string' ? message.session_id : sessionId ?? 'unknown';
          const { usd, lines } = ledgerLines(costParts(message), session);
          if (!lines.length) continue;
          if (ledgerId) {
            const jobId = ledgerId;
            ledgerWrites = Promise.all([ledgerWrites, appendLedgerLines(jobId, lines).catch((error: unknown) => writeLog(`[factory] could not write the build ledger: ${error instanceof Error ? error.message : String(error)}\n`))]);
          }
          ledgerWrites = Promise.all([ledgerWrites, appendUsageLines(aiUsageLogPath(), lines, usageTags)]);
          spendWatch?.add(usd);
        }
      });
    }
    // The build panel's "what is it doing now" (live-status.ts) reads every stream-json message below.
    const live = spec.usageTag && !spec.chat ? openLiveSession(spec.usageTag.jobId) : null;
    child.on('close', () => live?.close());
    // When the AI plan said no (rate_limit_event "rejected"): when its window opens again.
    let limitResetsAt: number | null = null;

    // Live usage. Every AI reply carries its token counts, so keep a running total per model and
    // save what's new every 2 minutes and when the session ends. A paused, cancelled or restarted
    // session then still counts; the final "result" message only adds whatever is left over.
    type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number };
    const replyUsage = new Map<string, { model: string } & Tokens>();   // latest usage per reply id
    const savedByModel = new Map<string, Tokens>();
    let resultSeen = false;
    let sessionResult: Record<string, unknown> | null = null; // the final `result` message, for RunResult.usage
    const zero = (): Tokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
    const saveUsage = (current: Map<string, Tokens>, extra: Record<string, unknown> = {}) => {
      if (!spec.usageTag) return;
      const modelUsage: Record<string, Record<string, number>> = {};
      const sum = zero();
      for (const [model, total] of current) {
        const before = savedByModel.get(model) ?? zero();
        const delta = { input: Math.max(0, total.input - before.input), output: Math.max(0, total.output - before.output), cacheRead: Math.max(0, total.cacheRead - before.cacheRead), cacheWrite: Math.max(0, total.cacheWrite - before.cacheWrite) };
        if (!delta.input && !delta.output && !delta.cacheRead && !delta.cacheWrite) continue;
        modelUsage[model] = { inputTokens: delta.input, outputTokens: delta.output, cacheReadInputTokens: delta.cacheRead, cacheCreationInputTokens: delta.cacheWrite };
        for (const key of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) sum[key] += delta[key];
        savedByModel.set(model, { ...total });
      }
      if (!Object.keys(modelUsage).length && !extra.duration_ms) return;
      void recordUsage({
        session_id: sessionId, modelUsage,
        usage: { input_tokens: sum.input, output_tokens: sum.output, cache_read_input_tokens: sum.cacheRead, cache_creation_input_tokens: sum.cacheWrite },
        ...extra,
      }, useEngine ? { ...spec.usageTag, engine: 'manasites' } : spec.usageTag);
    };
    const replyTotals = () => {
      const byModel = new Map<string, Tokens>();
      for (const reply of replyUsage.values()) {
        const total = byModel.get(reply.model) ?? zero();
        for (const key of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) total[key] += reply[key];
        byModel.set(reply.model, total);
      }
      return byModel;
    };
    const usageTimer = setInterval(() => { if (!resultSeen) saveUsage(replyTotals(), { partial: true }); }, 120_000);
    child.on('close', () => { clearInterval(usageTimer); if (!resultSeen) saveUsage(replyTotals(), { partial: true, is_error: !stoppedAfterSignal }); });

    let finishEvents = (_outcome: RunResult['outcome']) => {};
    // Stream-json → readable events file (line-buffered; bad lines are skipped, never fatal).
    if (spec.eventsPath) {
      const events = createWriteStream(spec.eventsPath, { flags: 'a' });
      events.on('error', () => {});
      const writeEvent = (entry: Omit<BuildEvent, 'at'>) => {
        const text = spec.eventPrefix ? `${spec.eventPrefix} ${clean(entry.text)}` : clean(entry.text);
        try { events.write(JSON.stringify({ at: Date.now(), kind: entry.kind, text }) + '\n'); } catch { /* ended */ }
        if (!rawLog) writeLog(`[${new Date().toISOString().slice(11, 19)}] ${entry.kind.padEnd(4)} ${text}\n`);
      };
      // The "result" line waits for the outcome (see finalSessionLine), then the file is closed.
      let held: Array<Omit<BuildEvent, 'at'>> = [];
      finishEvents = (outcome) => {
        for (const entry of held) writeEvent(finalSessionLine(entry, outcome));
        held = [];
        try { events.end(); } catch { /* already ended */ }
      };
      let buffer = '';
      child.stdout?.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        let index: number;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).trim(); buffer = buffer.slice(index + 1);
          if (!line.startsWith('{')) continue;
          try {
            const message = finishedResult(JSON.parse(line) as Record<string, unknown>, stoppedAfterSignal);
            live?.feed(message);
            refusedCalls += permissionRefusals(message);
            if (typeof message.session_id === 'string' && message.session_id !== sessionId) {
              sessionId = message.session_id;
              if (spec.sessionFile) void writeFile(spec.sessionFile, JSON.stringify({ sessionId, at: new Date().toISOString() })).catch(() => {});
            }
            if (busyRetryEvent(message) && spec.usageTag?.jobId) noteBusy(spec.usageTag.jobId);
            if (message.type === 'rate_limit_event') {
              const info = (message.rate_limit_info ?? {}) as { status?: string; resetsAt?: number };
              if (info.status === 'rejected') {
                limitResetsAt = Number(info.resetsAt) ? Number(info.resetsAt) * 1000 : limitResetsAt;
                if (!usageLimitSeen) { usageLimitSeen = true; void recordLimit('AI plan usage limit reached'); }
              }
            }
            if (message.type === 'assistant') {
              const reply = message.message as { id?: string; model?: string; usage?: Record<string, number>; content?: unknown[] } | undefined;
              if (reply?.id && reply.usage) {
                // Streamed replies arrive one content block at a time and only carry a starting output
                // count (the real total comes with "result"), so estimate output from what was written
                // (~4 characters per token) and keep whichever is larger.
                // (Manasites Engine prints each reply once, complete, with its final count: taken as is.)
                const previous = replyUsage.get(reply.id);
                const written = Math.round(JSON.stringify(reply.content ?? []).length / 4);
                const output = isFinalReply(message) ? Number(reply.usage.output_tokens ?? 0) : Math.max(Number(reply.usage.output_tokens ?? 0), (previous?.output ?? 0) + written);
                replyUsage.set(reply.id, { model: reply.model ?? 'unknown', input: Number(reply.usage.input_tokens ?? 0), output, cacheRead: Number(reply.usage.cache_read_input_tokens ?? 0), cacheWrite: Number(reply.usage.cache_creation_input_tokens ?? 0) });
              }
            }
            if (message.type === 'result') sessionResult = message;
            if (message.type === 'result' && spec.usageTag) {
              // The result's per-model totals are the truth; save only what the running totals missed.
              resultSeen = true;
              const final = new Map<string, Tokens>();
              for (const [model, m] of Object.entries((message.modelUsage ?? {}) as Record<string, Record<string, number>>)) {
                final.set(model, { input: Number(m.inputTokens ?? 0), output: Number(m.outputTokens ?? 0), cacheRead: Number(m.cacheReadInputTokens ?? 0), cacheWrite: Number(m.cacheCreationInputTokens ?? 0) });
              }
              const nothingSavedYet = savedByModel.size === 0;
              saveUsage(final.size ? final : replyTotals(), {
                duration_ms: message.duration_ms, duration_api_ms: message.duration_api_ms, num_turns: message.num_turns,
                is_error: message.is_error, subtype: message.subtype,
                // The reported cost covers the whole session — only usable when nothing was saved before.
                ...(nothingSavedYet ? { total_cost_usd: message.total_cost_usd } : {}),
              });
            }
            if (message.type === 'result' && useEngine) {
              engineResultSeen = true;
              const status = engineResult(message)?.status;
              if (status === 'budget') budgetStop = clean(String(message.result ?? 'Build budget reached.')).split('\n')[0].slice(0, 300);
              else if (message.is_error) engineError = clean(String(message.result ?? '')).replace(/\s+/g, ' ').trim().slice(0, 300) || null;
            }
            const described = describeStreamEvent(message, spec.cwd);
            if (message.type === 'result') held.push(...described);
            else for (const entry of described) writeEvent(entry);
          } catch { /* partial / non-JSON line */ }
        }
      });
    }

    const startedAt = Date.now();
    const signalPaths = Object.keys(spec.signals);

    const findSignal = async () => {
      for (const signalPath of signalPaths) if (await fileExists(signalPath)) return signalPath;
      return null;
    };

    const outcome = await new Promise<RunResult>((resolve) => {
      let settled = false;
      const settle = (value: RunResult) => { if (!settled) { settled = true; clearInterval(poller); clearInterval(watchdog); resolve(value); } };

      // ENOENT / EACCES (e.g. claude.exe missing or moved) arrives as an async 'error'
      // event, NOT a throw and NOT an 'exit' — settle fast with an actionable detail
      // instead of hanging until the inactivity watchdog fires.
      child.on('error', (error) => {
        const failedSpawn = (error as NodeJS.ErrnoException).code === 'ENOENT' || (error as NodeJS.ErrnoException).code === 'EACCES';
        writeLog(`\n[factory] process error: ${error.message}\n`);
        if (failedSpawn) settle({ outcome: 'spawn_error', exitCode: null, detail: `Cannot launch ${program}: ${error.message}` });
      });

      const poller = setInterval(() => {
        void (async () => {
          const found = await findSignal();
          if (found) { stoppedAfterSignal = SUCCESS_SIGNALS.has(spec.signals[found]); killTree(child); settle({ outcome: spec.signals[found], exitCode: child.exitCode, signalFile: found }); }
        })();
      }, 5_000);

      // Checked every minute (more often only for limits under 4 minutes — the settings allow none,
      // the tests use them).
      const watchEveryMs = Math.max(250, Math.min(60_000, Math.floor(Math.min(spec.wallClockMs, spec.inactivityMs) / 4)));
      // 2026-12-13 (lifecycle audit): while the PC sleeps the timers stop but the clock runs on, so a
      // step was stopped for "no activity" or its time cap the moment the PC woke. Time asleep (a gap
      // between two checks well over the check interval) no longer counts toward either limit.
      let lastWatch = Date.now();
      let sleptMs = 0;
      const watchdog = setInterval(() => {
        const now = Date.now();
        const gap = now - lastWatch - watchEveryMs;
        if (gap > Math.max(30_000, watchEveryMs * 2)) { sleptMs += gap; lastActivity += gap; }
        lastWatch = now;
        const elapsed = now - startedAt - sleptMs;
        if (elapsed > spec.wallClockMs) { kill('timeout'); settle({ outcome: 'timeout', exitCode: child.exitCode, detail: `wall-clock cap ${Math.round(spec.wallClockMs / 60000)}m exceeded` }); return; }
        if (Date.now() - lastActivity > spec.inactivityMs) { kill('inactivity'); settle({ outcome: 'inactivity', exitCode: child.exitCode, detail: `no CLI activity for ${Math.round(spec.inactivityMs / 60000)}m` }); }
      }, watchEveryMs);

      child.on('exit', (code) => {
        void (async () => {
          // Grace window: the CLI may have written the signal file just before exiting. (A run we
          // killed gets one look — it won't write anything more. So does a Manasites Engine session that
          // printed its result: its tool calls, signal files included, finished before that. A run with
          // no signal files, like a build chat run, has nothing to wait for.)
          const looks = killedReason || engineResultSeen || !signalPaths.length ? 1 : 4;
          for (let attempt = 0; attempt < looks; attempt++) {
            const found = await findSignal();
            if (found) { settle({ outcome: spec.signals[found], exitCode: code, signalFile: found }); return; }
            if (attempt < looks - 1) await new Promise((wait) => setTimeout(wait, 4_000));
          }
          if (killedReason === 'budget' && budgetStop) { settle({ outcome: 'budget', exitCode: code, detail: budgetStop }); return; }
          if (killedReason) { settle({ outcome: killedReason === 'timeout' ? 'timeout' : killedReason === 'inactivity' ? 'inactivity' : 'killed', exitCode: code }); return; }
          if (budgetStop) { settle({ outcome: 'budget', exitCode: code, detail: `${budgetStop} Raise "Budget per build" on the AI engine page, then press Resume.` }); return; }
          if (usageLimitSeen) { settle({ outcome: 'usage_limit', exitCode: code, detail: limitDetail(limitText, limitResetsAt) }); return; }
          if (busySeen) { settle({ outcome: 'ai_busy', exitCode: code, detail: BUSY_DETAIL }); return; }
          // No signal file and the AI program refused several commands: say it was the permissions, not
          // "ended without writing …" (which a customer can't act on).
          const refusedDetail = settingsRefused ? OLD_ENGINE_DETAIL : signedOut ? SIGNED_OUT_DETAIL : refusedCalls >= PERMISSION_STOP_REFUSALS ? permissionStopDetail(refusedCalls) : null;
          settle({ outcome: 'exit', exitCode: code, ...(engineError ? { detail: `Manasites Engine: ${engineError}` } : refusedDetail ? { detail: refusedDetail } : {}) });
        })();
      });
    });

    // Let any final buffered stdout flush, then stop writing before we end the stream.
    await new Promise((wait) => setTimeout(wait, 250));
    if (useEngine) {
      // SEC-04: the engine's last cost lines (a stop signal flushes the requests in flight) arrive
      // before its stdout closes; the ledger has every line before the run reports its outcome.
      await Promise.race([closed, new Promise((wait) => setTimeout(wait, 5_000))]);
      await ledgerWrites.catch(() => {});
      if (ledgerId) {
        const jobId = ledgerId;
        await ledgerTotal(engineLedgerPath(jobId)).then((total) => recordLedgerHigh(jobId, total)).catch(() => {});
      }
    }
    finishEvents(outcome.outcome);
    writeLog(`\n[factory ${new Date().toISOString()}] outcome=${outcome.outcome} exit=${outcome.exitCode ?? 'n/a'}${outcome.detail ? ` detail=${outcome.detail}` : ''}\n`);
    logClosed = true;
    log.end();
    const usage = sessionUsage(sessionResult, replyTotals(), sessionId);
    // A chat run's answer (the plan) is the engine's final text.
    const final = sessionResult as Record<string, unknown> | null;   // set in the stdout handler
    const answer = spec.chat && final && !final.is_error && typeof final.result === 'string' ? { resultText: final.result } : {};
    return usage ? { ...outcome, ...answer, usage } : { ...outcome, ...answer };
  })();

  return { result, kill, logPath: spec.logPath, sessionId: () => sessionId };
}

/** Absolute clone signal-file paths (contract blockers to clear before a re-run). */
export function cloneBlockerSignals(job: FactoryJobRecord) {
  const reports = path.join(job.workspace_path, 'qa', 'reports');
  return [path.join(reports, 'BLOCKED.md'), path.join(reports, 'ABORTED.md')];
}

/** Spawn the initial headless clone-theme run. Completion = final.md | BLOCKED.md | ABORTED.md. */
/** A Rebuild leaves qa/state/already-built.json: tell the session to verify those pages, not rewrite
 *  them, so a rebuild only spends AI time on what is actually missing. */
function rebuildNote(job: FactoryJobRecord): string[] {
  const file = path.join(job.workspace_path, 'qa', 'state', 'already-built.json');
  if (!existsSync(file)) return [];
  return ['--append-system-prompt', `THIS IS A REBUILD. Before building anything, read ${file}. Every page under "pages" already has its template and all planned sections on disk from an earlier run: do not rewrite those files. Check each of them quickly (renders, no missing section, pushed to the dev theme) and fix only real problems. Spend your effort on "still_to_build" and on anything the checks find broken. Reuse existing snippets, assets and settings instead of recreating them.`];
}

/** Where the build session's id is kept (inside factory/logs, so a Rebuild moves it aside with the logs). */
export function cloneSessionFile(job: Pick<FactoryJobRecord, 'workspace_path'>): string {
  return path.join(job.workspace_path, 'factory', 'logs', 'clone-session.json');
}

/** What an interrupted build session is told when it carries on (`--resume`). */
export const RESUME_NOTE = 'This /clone-theme run was interrupted (the app restarted, or the session was stopped). Nothing is wrong with the work so far. Carry on from exactly where you stopped: check qa/state/progress.json, the reports in qa/reports/ and what is already on the dev theme, and do not redo finished pages or checks. A background job you were waiting on may have ended with the interruption: run it again only if its result is missing. The headless rules (job.json) still apply. Finish by writing qa/reports/final.md.';

/** The CLI arguments of the build session: a fresh /clone-theme run, or (resume) the same session carrying on. */
export function cloneArgs(job: FactoryJobRecord, model: BotModel, resume?: { sessionId: string; note?: string }): string[] {
  // qa_engine 'chrome': give the session the Claude-in-Chrome tools so it can verify its work
  // in the user's own, already-signed-in Chrome (the one-time extension setup in the wizard).
  const chrome = job.qa_engine === 'chrome' ? ['--chrome'] : [];
  if (resume) return ['-p', resume.note ?? RESUME_NOTE, '--resume', resume.sessionId, '--model', model, ...chrome, ...STREAM_ARGS];
  return ['-p', '/clone-theme', '--model', model, ...chrome, ...rebuildNote(job), ...STREAM_ARGS];
}

export function spawnClone(job: FactoryJobRecord, scrub = true, timeouts: RunTimeouts = {}, model: BotModel = 'opus', resume?: { sessionId: string; note?: string }): RunHandle {
  const reports = path.join(job.workspace_path, 'qa', 'reports');
  return run({
    cwd: job.workspace_path,
    args: cloneArgs(job, model, resume),
    sessionFile: cloneSessionFile(job),
    logPath: path.join(job.workspace_path, 'factory', 'logs', 'clone-0.log'),
    eventsPath: path.join(job.workspace_path, 'factory', 'logs', 'clone-0.events.jsonl'),
    usageTag: { jobId: job.id, jobName: job.name, kind: 'build', model },
    signals: {
      [path.join(reports, 'final.md')]: 'final',
      [path.join(reports, 'BLOCKED.md')]: 'blocked',
      [path.join(reports, 'ABORTED.md')]: 'aborted',
    },
    inactivityMs: timeouts.inactivityMs ?? config.factory.inactivityTimeoutMin * 60_000,
    wallClockMs: timeouts.wallClockMs ?? config.factory.cloneTimeoutMin * 60_000,
    scrub,
  });
}

/**
 * Spawn a fix session for one iteration. Completion = fix-complete-<iter>.md sentinel.
 * Without `cloudPrompt` the session reads factory/fix-prompt-<iter>.md (rendered from the local
 * template). With it (Manasites Cloud builds) the prompt goes in on stdin and nothing of it touches
 * the disk: no prompt file, no raw log, no saved session.
 */
export function spawnFix(job: FactoryJobRecord, iteration: number, scrub = true, timeouts: RunTimeouts = {}, model: BotModel = 'opus', cloudPrompt?: string): RunHandle {
  const promptPath = path.join(job.workspace_path, 'factory', `fix-prompt-${iteration}.md`);
  const chrome = job.qa_engine === 'chrome' ? ['--chrome'] : [];
  return run({
    cwd: job.workspace_path,
    args: cloudPrompt !== undefined
      ? ['-p', '--model', model, ...chrome, '--no-session-persistence', ...STREAM_ARGS]
      : ['-p', `You are an autonomous fix session. Read the file at ${promptPath} and execute it exactly. Never wait for user input.`, '--model', model, ...chrome, ...STREAM_ARGS],
    ...(cloudPrompt !== undefined ? { stdin: cloudPrompt, rawLog: false } : {}),
    logPath: path.join(job.workspace_path, 'factory', 'logs', `fix-${iteration}.log`),
    eventsPath: path.join(job.workspace_path, 'factory', 'logs', `fix-${iteration}.events.jsonl`),
    usageTag: { jobId: job.id, jobName: job.name, kind: `fix ${iteration}`, model },
    signals: { [path.join(job.workspace_path, 'qa', 'reports', `fix-complete-${iteration}.md`)]: 'sentinel' },
    inactivityMs: timeouts.inactivityMs ?? config.factory.inactivityTimeoutMin * 60_000,
    wallClockMs: timeouts.wallClockMs ?? config.factory.fixTimeoutMin * 60_000,
    scrub,
  });
}

/** One short step of a web build's fix round (fix-steps.ts): one page, a few small pages, or the shared parts. */
export interface FixStepSpawn {
  id: string; kind: 'pattern' | 'pages' | 'shared' | 'all'; iteration: number; prompt: string; signal: string; maxTurns: number; label: string;
  /** The step's own spend cap and context cap (Manasites Engine; web builds only). Reached: the step ends, the build goes on. */
  capUsd?: number; maxContext?: number;
}

/**
 * Spawn one fix step: the prompt on stdin, a turn limit, the step's signal file as completion. Its
 * events go into the round's fix-<iter> log (prefixed with the step's label, so the build panel shows
 * which part each line is about). Every AI call is tagged with the step and round in the usage log.
 */
export function spawnFixStep(job: FactoryJobRecord, step: FixStepSpawn, model: BotModel, scrub = true, timeouts: RunTimeouts = {}): RunHandle {
  const signal = stepSignalPath(job.workspace_path, step.signal);
  if (!signal) throw new Error(`Invalid signal file for fix step ${step.id}.`);
  return run({
    cwd: job.workspace_path,
    args: [
      '-p', '--model', model, '--max-turns', String(step.maxTurns),
      // Engine-only limits (fix steps run only in web builds, always on Manasites Engine).
      ...(step.capUsd ? ['--max-session-usd', String(step.capUsd)] : []), ...(step.maxContext ? ['--max-context', String(step.maxContext)] : []),
      ...(job.qa_engine === 'chrome' ? ['--chrome'] : []), '--no-session-persistence', ...STREAM_ARGS,
    ],
    stdin: step.prompt,
    rawLog: false,
    eventPrefix: `[${step.label}]`,
    logPath: path.join(job.workspace_path, 'factory', 'logs', `fix-${step.iteration}.log`),
    eventsPath: path.join(job.workspace_path, 'factory', 'logs', `fix-${step.iteration}.events.jsonl`),
    usageTag: { jobId: job.id, jobName: job.name, kind: `fix:${step.kind}`, model, tags: { step: step.id.slice(0, 100), round: String(step.iteration) } },
    // Only the step's own signal: steps run side by side, and a shared BLOCKED.md would stop them all.
    signals: { [signal]: 'sentinel' },
    inactivityMs: timeouts.inactivityMs ?? config.factory.inactivityTimeoutMin * 60_000,
    wallClockMs: timeouts.wallClockMs ?? config.factory.fixTimeoutMin * 60_000,
    scrub,
  });
}

// --- Build chat runs (chat.ts, 2026-12-07) -----------------------------------------------------------

export interface ChatRunSpawn {
  /** The request's run id ("<request>-plan" / "<request>-apply"): names the log files. */
  id: string;
  kind: 'plan' | 'apply';
  prompt: string;
  model: BotModel;
  maxTurns: number;
  policy: { allow: string[]; deny: string[]; readPaths?: string[]; writePaths?: string[] };
  /** This run's cap in engine dollars. */
  capUsd: number;
  /** The chat's own spend record (never the build's ledger). */
  ledgerKey: string;
  /** Where the run's log and readable events go (the chat's own folder, outside the workspace). */
  logDir: string;
  wallClockMs: number;
  /** A scripted model for tests and the local demo. */
  fakeScript?: string;
}

/** One build chat run: Manasites Engine in the build's folder, with the chat's own policy, cap and
 *  spend record. It ends when the engine exits; its answer comes back in RunResult.resultText. */
export function spawnChatRun(job: FactoryJobRecord, spec: ChatRunSpawn): RunHandle {
  return run({
    cwd: job.workspace_path,
    args: ['-p', '--model', spec.model, '--max-turns', String(spec.maxTurns), '--no-session-persistence', ...STREAM_ARGS],
    stdin: spec.prompt,
    rawLog: false,
    logPath: path.join(spec.logDir, `${spec.id}.log`),
    eventsPath: path.join(spec.logDir, `${spec.id}.events.jsonl`),
    usageTag: { jobId: job.id, jobName: job.name, kind: `chat:${spec.kind}`, model: spec.model, tags: { chat: spec.id.slice(0, 100) } },
    signals: {},
    inactivityMs: Math.min(spec.wallClockMs, 5 * 60_000),
    wallClockMs: spec.wallClockMs,
    scrub: true,
    chat: { policy: spec.policy, ledgerKey: spec.ledgerKey, capUsd: spec.capUsd, ...(spec.fakeScript ? { fakeScript: spec.fakeScript } : {}) },
  });
}

// --- Manasites Cloud build steps ------------------------------------------------------------------

/** One step as Manasites Cloud hands it out (POST /v1/builds/:id/next). */
export interface CloudStep {
  id: string;
  kind: string;
  title: string;
  prompt: string;
  model: string;
  /** Workspace-relative file the step writes when done (factory/steps/<id>.done). */
  signal: string;
  parallelGroup?: string;
  page?: { route: string; slug: string; name: string };
  attempt?: number;
}

const SIGNAL_PATH = /^(factory\/steps\/[a-z0-9][a-z0-9._-]{0,90}\.done|qa\/reports\/fix-complete-\d{1,4}\.md)$/;

/** The signal file of a Cloud step, inside this workspace — or null when the Cloud sent something odd. */
export function stepSignalPath(workspace: string, signal: string): string | null {
  if (!SIGNAL_PATH.test(signal)) return null;
  return path.join(workspace, ...signal.split('/'));
}

const MODEL_RANK: Record<BotModel, number> = { haiku: 0, sonnet: 1, opus: 2 };
/** The step's model, never above the tier the user picked for builds (their usage, their choice). */
export function effectiveModel(stepModel: unknown, userModel: BotModel): BotModel {
  if (!BOT_MODELS.includes(stepModel as BotModel)) return userModel;
  return MODEL_RANK[stepModel as BotModel] <= MODEL_RANK[userModel] ? stepModel as BotModel : userModel;
}

/**
 * The activity-log line for a step whose model the user's setting lowered (null when it wasn't), e.g.
 * "Using Sonnet for all steps (your setting) — complex pages normally use Opus."
 */
export function modelCapNote(stepModel: unknown, userModel: BotModel, what: string): string | null {
  if (!BOT_MODELS.includes(stepModel as BotModel) || MODEL_RANK[stepModel as BotModel] <= MODEL_RANK[userModel]) return null;
  const name = (model: string) => model.charAt(0).toUpperCase() + model.slice(1);
  return `Using ${name(userModel)} for all steps (your setting) — ${what} normally use ${name(String(stepModel))}.`;
}

/** One line from Manasites itself in a session's activity (the build panel) and its readable log
 *  (`log` = 'clone-0' for the build, 'fix-<n>' for a fix round). Never fails the build. */
export async function noteActivity(workspace: string, text: string, log = 'clone-0', kind: BuildEventKind = 'info') {
  const logs = path.join(workspace, 'factory', 'logs');
  const at = Date.now();
  await mkdir(logs, { recursive: true }).catch(() => {});
  await appendFile(path.join(logs, `${log}.events.jsonl`), `${JSON.stringify({ at, kind, text })}\n`).catch(() => {});
  await appendFile(path.join(logs, `${log}.log`), `[${new Date(at).toISOString().slice(11, 19)}] ${kind.padEnd(4)} ${text}\n`).catch(() => {});
}

/**
 * Run one Cloud build step: `claude -p` with the step's prompt on stdin. Completion = the step's
 * signal file, or BLOCKED.md / ABORTED.md. Logs are summarized (clone-0.log + clone-0.events.jsonl,
 * shared by concurrent steps, each line prefixed with the page it is about).
 */
/**
 * Turn limits of web build steps (cost plan C7.3): a runaway step ends instead of spending on (one
 * verify step cost $1.57 with no limit). The longest good page step on 2026-11-29 made 24 calls; the
 * limits leave half again as much room. Desktop builds (the customer's own AI) keep no limit.
 */
export function buildStepTurns(step: Pick<CloudStep, 'kind'>): string[] {
  if (!config.hosted) return [];
  const turns = step.kind === 'page' ? 36 : step.kind === 'final' ? 20 : 30;
  return ['--max-turns', String(turns)];
}

/** Turn limit of a page step that runs on a per-build test route (an OpenRouter model). */
export const ROUTED_PAGE_TURNS = 90;

/** The args with their `--max-turns` value set to `turns` (added when missing). */
export function withMaxTurns(args: string[], turns: number): string[] {
  const at = args.indexOf('--max-turns');
  if (at === -1) return [...args, '--max-turns', String(turns)];
  return [...args.slice(0, at + 1), String(turns), ...args.slice(at + 2)];
}

/** The args with their `--model` value set to `model` (added when missing). */
export function withModel(args: string[], model: string): string[] {
  const at = args.indexOf('--model');
  if (at === -1) return [...args, '--model', model];
  return [...args.slice(0, at + 1), model, ...args.slice(at + 2)];
}

/** `capUsd`: this step's own AI limit (--max-session-usd), on top of the build's budget. Web builds
 *  only: they always run on Manasites Engine (the flag is the engine's own). */
export function spawnStep(job: FactoryJobRecord, step: CloudStep, model: BotModel, scrub = true, timeouts: RunTimeouts = {}, capUsd: number | null = null): RunHandle {
  const reports = path.join(job.workspace_path, 'qa', 'reports');
  const signal = stepSignalPath(job.workspace_path, step.signal);
  if (!signal) throw new Error(`Manasites Cloud sent an invalid signal file for step ${step.id}.`);
  return run({
    cwd: job.workspace_path,
    args: ['-p', '--model', model, ...buildStepTurns(step), ...(capUsd != null && capUsd > 0 ? ['--max-session-usd', String(capUsd)] : []), ...(job.qa_engine === 'chrome' ? ['--chrome'] : []), '--no-session-persistence', ...STREAM_ARGS],
    stdin: step.prompt,
    rawLog: false,
    ...(step.kind === 'page' ? { routeKind: 'page' as const } : {}),
    eventPrefix: step.page ? `[${step.page.name}]` : undefined,
    logPath: path.join(job.workspace_path, 'factory', 'logs', 'clone-0.log'),
    eventsPath: path.join(job.workspace_path, 'factory', 'logs', 'clone-0.events.jsonl'),
    // Purpose per step kind ("build:page", "build:verify", …): the Usage page sums the cost of each kind.
    // The step id rides along, so cost per page can be read from the usage log (cost plan, missing logging).
    usageTag: { jobId: job.id, jobName: job.name, kind: `build:${/^[a-z-]{1,20}$/.test(step.kind) ? step.kind : 'step'}`, model, tags: { step: step.id.slice(0, 100) } },
    signals: {
      [signal]: 'sentinel',
      [path.join(reports, 'BLOCKED.md')]: 'blocked',
      [path.join(reports, 'ABORTED.md')]: 'aborted',
    },
    inactivityMs: timeouts.inactivityMs ?? config.factory.inactivityTimeoutMin * 60_000,
    wallClockMs: timeouts.wallClockMs ?? config.factory.cloneTimeoutMin * 60_000,
    scrub,
  });
}

// --- Claude Code transcripts -------------------------------------------------------------------
// Claude Code keeps each session's transcript (prompt included) under
// <CLAUDE_CONFIG_DIR or ~/.claude>/projects/<slug>/, where <slug> is the session's working folder
// with every character that isn't a letter or digit replaced by '-' (C:\builds\wild_sacred →
// C--builds-wild-sacred); a slug longer than 200 characters is cut to 200 and given a hash of the
// full path as a suffix. Cloud builds run with --no-session-persistence, and still clean up after
// every step in case a CLI version writes one anyway. Only THIS workspace's folder is ever touched.

/** Where Claude Code keeps transcripts (the same CLAUDE_CONFIG_DIR the CLI inherits from us). */
export function claudeProjectsDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(env.CLAUDE_CONFIG_DIR?.trim() || path.join(homedir(), '.claude'), 'projects');
}

/** Claude Code's slug for a working folder (before any shortening). */
export function transcriptSlug(folder: string): string {
  return folder.replace(/[^a-zA-Z0-9]/g, '-');
}

const MAX_SLUG = 200;
/** The suffix Claude Code gives a shortened slug: the full path's 32-bit "×31" string hash, made
 *  positive, in base 36 (as in the CLI: `(h << 5) - h + charCode | 0`, `Math.abs(h).toString(36)`). */
function slugHash(folder: string): string {
  let hash = 0;
  for (let index = 0; index < folder.length; index += 1) hash = ((hash << 5) - hash + folder.charCodeAt(index)) | 0;
  return Math.abs(hash).toString(36);
}

/** Claude Code's transcript folder name for a working folder, shortened (with its hash) past 200. */
export function transcriptFolderName(folder: string): string {
  const slug = transcriptSlug(folder);
  return slug.length <= MAX_SLUG ? slug : `${slug.slice(0, MAX_SLUG)}-${slugHash(folder)}`;
}

/** The spellings the CLI may have seen this folder under: as given, its real path, and (Windows) either drive-letter case. */
async function folderSpellings(workspace: string): Promise<string[]> {
  const spellings = new Set([path.resolve(workspace)]);
  try { spellings.add(await realpath(workspace)); } catch { /* gone */ }
  if (process.platform === 'win32') {
    for (const spelling of [...spellings]) {
      if (/^[a-zA-Z]:/.test(spelling)) { spellings.add(spelling.charAt(0).toUpperCase() + spelling.slice(1)); spellings.add(spelling.charAt(0).toLowerCase() + spelling.slice(1)); }
    }
  }
  return [...spellings];
}

/**
 * The build session an interrupted build can carry on in: its saved id (cloneSessionFile), when
 * Claude Code still has that session's transcript for this workspace. Null → start a fresh session.
 */
export async function resumableCloneSession(job: Pick<FactoryJobRecord, 'workspace_path'>, env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  let id: string | null = null;
  try { id = (JSON.parse(await readFile(cloneSessionFile(job), 'utf8')) as { sessionId?: string }).sessionId ?? null; } catch { return null; }
  if (!id || !/^[A-Za-z0-9-]{8,80}$/.test(id)) return null;
  const projects = claudeProjectsDir(env);
  for (const folder of await folderSpellings(job.workspace_path)) {
    if (existsSync(path.join(projects, transcriptFolderName(folder), `${id}.jsonl`))) return id;
  }
  return null;
}

/** Forget the saved build session (it could not be resumed, or the build finished). */
export async function forgetCloneSession(job: Pick<FactoryJobRecord, 'workspace_path'>) {
  await rm(cloneSessionFile(job), { force: true }).catch(() => {});
}

/**
 * Deletes Claude Code's transcripts for this workspace: just the given sessions' files (while other
 * steps of the same build are still running in it), or the whole folder. Returns what it removed.
 * A shortened (over 200 characters) folder name only counts when its hash is this folder's — never
 * another folder whose path merely starts the same way.
 */
export async function removeWorkspaceTranscripts(workspace: string, options: { sessionIds?: string[]; env?: NodeJS.ProcessEnv } = {}): Promise<string[]> {
  const projects = claudeProjectsDir(options.env);
  const fold = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
  const wanted = new Set((await folderSpellings(workspace)).filter((folder) => transcriptSlug(folder).replace(/-/g, '').length >= 3).map((folder) => fold(transcriptFolderName(folder))));
  let names: string[] = [];
  try { names = await readdir(projects); } catch { return []; }
  const removed: string[] = [];
  for (const name of names.filter((entry) => wanted.has(fold(entry)))) {
    const folder = path.join(projects, name);
    if (path.dirname(folder) !== projects) continue;
    const targets = options.sessionIds
      ? options.sessionIds.filter((id) => /^[A-Za-z0-9-]{8,80}$/.test(id)).flatMap((id) => [path.join(folder, `${id}.jsonl`), path.join(folder, id)])
      : [folder];
    for (const target of targets) {
      if (!existsSync(target)) continue;
      await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).then(() => removed.push(target), () => {});
    }
  }
  return removed;
}
