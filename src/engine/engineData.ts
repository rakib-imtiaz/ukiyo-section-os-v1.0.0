// The AI engine's data, shared by the rail item (EngineRailItem.tsx) and the AI engine page
// (EnginePage.tsx): one load for both, again every minute while either is on screen and when the window
// comes back into view. Desktop app only (the web app always uses Manasites' own AI engine and shows no
// keys or sign-ins). Usage is Manasites' own (from each session's final report): the provider does not
// share the plan's remaining allowance with other apps, so it is never shown as if it were known.
import { useEffect, useSyncExternalStore } from 'react';
import { isManasitesEngine } from '../factory/types';

export type EngineId = 'claude' | 'openrouter' | 'openai' | 'gemini' | 'kimi' | 'glm' | 'meta' | 'deepseek' | 'qwen' | 'mistral';
export interface Engine { id: EngineId; name: string; maker: string; available: boolean; note?: string; connected: boolean; account: string | null; plan: string | null }
export type KeyProvider = 'anthropic' | 'openrouter' | 'openai' | 'gemini' | 'kimi' | 'glm' | 'deepseek' | 'qwen' | 'mistral';
export interface KeyStatus { provider: KeyProvider; name: string; engine: EngineId; hint: string; hasKey: boolean; last4: string | null; verified: boolean | null; note: string | null; usageUsd?: number | null; limitUsd?: number | null; freeTier?: boolean | null }
export interface AccountStatus { provider: 'claude' | 'openai' | 'gemini' | 'kimi'; name: string; via: string; detected: boolean; linked: boolean; account: string | null; plan: string | null; signInHelp: string }
export interface Totals { sessions: number; tokens: number; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; costUsd: number; estUsd: number; minutes: number; turns: number }
export interface Usage { today: Totals; week: Totals; days: Array<Totals & { day: string }>; builds: Array<Totals & { jobId: string; jobName: string | null; lastAt: number }>; lastLimit: { at: number; reset: string | null } | null; trackedSince: number | null }
export interface EnginesResponse { active: EngineId; engines: Engine[]; accounts: AccountStatus[]; keys: KeyStatus[]; usage: Usage }

export interface EngineState {
  data: EnginesResponse | null;
  failed: boolean;
  /** A build is running right now (proves the AI engine is not paused). */
  building: boolean;
  /** settings.buildEngine: 'claude-code' (default) or 'manasites'. */
  buildEngine: string | null;
}

// ── Formatting ──────────────────────────────────────────────────────────────────────────────────────
export const tokens = (value: number) => (value >= 1e9 ? `${(value / 1e9).toFixed(1)}B` : value >= 1e6 ? `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M` : value >= 1e3 ? `${Math.round(value / 1e3)}k` : String(Math.round(value)));
export const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const duration = (minutesTotal: number) => { const m = Math.round(minutesTotal); return m >= 60 ? `${Math.floor(m / 60).toLocaleString('en-US')}h ${m % 60}m` : `${m}m`; };
export const ago = (at: number, now = Date.now()) => { const m = Math.round((now - at) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export const post = async (url: string, body?: unknown, method = 'POST') => {
  const response = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong.');
};

// ── What the status card and the rail say ──────────────────────────────────────────────────────────
export type EngineTone = 'ok' | 'off' | 'paused' | 'unknown';
export interface EngineSummary {
  /** The engine in use: "Claude Code" or "Manasites Engine" (the provider names stay as names). */
  name: string;
  manasites: boolean;
  tone: EngineTone;
  /** "Connected", "Not connected", "Paused: limit reached", "Status unknown". */
  word: string;
  /** The account or key in use, or what is missing. */
  detail: string;
  /** A usage limit was hit recently and nothing has run fine since. */
  limitRecent: boolean;
}

export function engineSummary(state: EngineState, now = Date.now()): EngineSummary {
  const manasites = isManasitesEngine(state.buildEngine);
  const name = manasites ? 'Manasites Engine' : 'Claude Code';
  const { data } = state;
  if (!data) return { name, manasites, tone: 'unknown', word: state.failed ? 'Status unknown' : 'Checking…', detail: state.failed ? 'Could not reach Manasites. Try again in a moment.' : '', limitRecent: false };
  const usage = data.usage;
  const limitRecent = !state.building && Boolean(usage.lastLimit && now - usage.lastLimit.at < 12 * 3_600_000 && !usage.builds.some((build) => build.lastAt > usage.lastLimit!.at));
  let connected: boolean; let detail: string;
  if (manasites) {
    const key = data.keys.find((entry) => entry.provider === 'anthropic');
    connected = Boolean(key?.hasKey && key.verified !== false);
    detail = !key?.hasKey ? 'No API key yet. Add one under Sign-in & keys.' : key.verified === false ? (key.note ?? 'The API key was not accepted.') : `API key ••••${key.last4}`;
  } else {
    const claude = data.engines.find((engine) => engine.id === 'claude');
    connected = Boolean(claude?.connected);
    detail = connected ? [claude?.account ? `Signed in as ${claude.account}` : 'Signed in', claude?.plan ? `${claude.plan} plan` : null].filter(Boolean).join(' · ') : 'Not signed in yet.';
  }
  if (limitRecent) return { name, manasites, tone: 'paused', word: 'Paused: limit reached', detail, limitRecent };
  return { name, manasites, tone: connected ? 'ok' : 'off', word: connected ? 'Connected' : 'Not connected', detail, limitRecent };
}

// ── The shared store ───────────────────────────────────────────────────────────────────────────────
const EMPTY: EngineState = { data: null, failed: false, building: false, buildEngine: null };
let state: EngineState = EMPTY;
const listeners = new Set<() => void>();
const emit = (next: Partial<EngineState>) => { state = { ...state, ...next }; listeners.forEach((listener) => listener()); };
let loading: Promise<void> | null = null;

/** Loads everything again (after a change, or to refresh). */
export function reloadEngines(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    const [engines, jobs, settings] = await Promise.allSettled([
      fetch('/api/factory/engines').then((response) => { if (!response.ok) throw new Error(); return response.json() as Promise<EnginesResponse>; }),
      fetch('/api/factory/jobs').then((response) => response.json() as Promise<{ jobs?: Array<{ running?: boolean }> } | Array<{ running?: boolean }>>),
      fetch('/api/factory/settings').then((response) => response.json() as Promise<{ settings?: { buildEngine?: string } }>),
    ]);
    emit({
      ...(engines.status === 'fulfilled' ? { data: engines.value, failed: false } : { failed: true }),
      building: jobs.status === 'fulfilled' ? (Array.isArray(jobs.value) ? jobs.value : jobs.value.jobs ?? []).some((job) => job.running) : false,
      ...(settings.status === 'fulfilled' && settings.value.settings ? { buildEngine: settings.value.settings.buildEngine ?? 'claude-code' } : {}),
    });
  })().finally(() => { loading = null; });
  return loading;
}

/** The engine the settings say (the page sets it at once after a switch, before the next load). */
export const setBuildEngine = (buildEngine: string) => emit({ buildEngine });

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
let watchers = 0;
let timer: number | undefined;
const onFocus = () => { void reloadEngines(); };

/** The shared state; loads at once and every minute while something on screen uses it. */
export function useEngines(): EngineState {
  useEffect(() => {
    watchers += 1;
    if (watchers === 1) {
      void reloadEngines();
      timer = window.setInterval(() => { if (!document.hidden) void reloadEngines(); }, 60_000);
      // Coming back to the window checks again at once, so an old notice never lingers.
      window.addEventListener('focus', onFocus);
    }
    return () => {
      watchers -= 1;
      if (watchers === 0) { window.clearInterval(timer); window.removeEventListener('focus', onFocus); }
    };
  }, []);
  return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}
