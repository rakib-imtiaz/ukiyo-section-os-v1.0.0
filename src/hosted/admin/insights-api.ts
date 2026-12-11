// "Builds & usage" (BuildsPage.tsx, AccountBuilds.tsx): calls to /api/hosted/admin/insights/*
// (server/hosted/admin-insights.ts). Shapes follow that file.
import { HostedError } from '../api';

export type Version = 'web' | 'desktop' | 'both';
export interface InsightRow {
  id: string; email: string; name: string | null; company: string | null; plan: string | null; usable: boolean | null; createdAt: string | null;
  version: Version;
  stores: { web: number; desktop: number | null };
  builds: { total: number; finished: number; failed: number; running: number; queued: number };
  web: { builds: number; finished: number; failed: number; running: number; queued: number; tokensIn: number; tokensOut: number; aiCostUsd: number; creditsSpentUsd: number; lastBuildAt: string | null };
  desktop: { builds: number; finished: number; failed: number; running: number; stopped: number; tokensIn: number | null; tokensOut: number | null; aiCostUsd: number | null; buildsWithUsage: number; lastBuildAt: string | null } | null;
  tokensIn: number; tokensOut: number; bestScore: number | null; paidCents: number | null; active30: number; lastBuildAt: string | null;
}
export interface InsightTotals {
  accounts: number; webStores: number; desktopStores: number; builds: number; finished: number; failed: number; running: number; queued: number;
  tokensIn: number; tokensOut: number; aiCostUsd: number; ownAiCostUsd: number; creditsSpentUsd: number; paidCents: number;
}
export interface InsightPage {
  items: InsightRow[]; total: number; offset: number; limit: number; sort: string; filter: string;
  counts: Record<string, number>; totals: InsightTotals; generatedAt: string; desktopKnown: boolean; cloudNote: string | null;
}
export interface QueueItem {
  kind: 'web' | 'desktop'; id: string; accountId: string; email: string | null; build: string; store: string | null;
  state: 'queued' | 'running'; stage: string; detail: string | null; position: number | null;
  startedAt: string | null; elapsedSec: number | null; lastSeenAt: string | null;
  aiCostUsd: number | null; tokensIn: number | null; tokensOut: number | null; ownAccount: boolean;
}
export interface QueueAnswer { generatedAt: string; items: QueueItem[]; cloudNote: string | null }
export interface DesktopBuild {
  id: string; name: string | null; store: string | null; appVersion: string | null; status: string; state: 'running' | 'stopped' | 'done' | 'failed'; detail: string | null;
  createdAt: string | null; updatedAt: string | null; stepsDone: number; openSteps: string[]; qaRounds: number; bestScore: number | null;
  tokensIn: number | null; tokensOut: number | null; cacheRead: number | null; cacheWrite: number | null; aiCostUsd: number | null;
}
export interface AccountBuildsAnswer {
  web: {
    stores: Array<{ domain: string; label: string; createdAt: string }>;
    builds: Array<{ id: string; name: string; store: string | null; status: string; statusWord: string; createdAt: string; startedAt: string | null; finishedAt: string | null; score: number | null; tokensIn: number; tokensOut: number; aiCostUsd: number; runs: number | null; creditsUsd: number | null; detail?: string | null }>;
  };
  desktop: { total: number; stores: Array<{ store: string; builds: number; lastBuildAt: string | null }>; builds: DesktopBuild[] } | null;
  cloudNote: string | null;
}
export interface InsightQuery { q?: string; filter?: string; sort?: string; limit?: number; offset?: number; /** 1 = skip the server's 15-second cache. */ fresh?: number }

const search = (params: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') query.set(key, String(value));
  const text = query.toString();
  return text ? `?${text}` : '';
};

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`/api/hosted/admin/insights${path}`);
  const body = await response.json().catch(() => ({})) as { error?: string; code?: string };
  if (!response.ok) throw new HostedError(body.error ?? `HTTP ${response.status}`, response.status, body.code ?? null);
  return body as T;
}

export const insightsApi = {
  accounts: (query: InsightQuery) => get<InsightPage>(`/accounts${search({ ...query })}`),
  queue: () => get<QueueAnswer>('/queue'),
  account: (accountId: string) => get<AccountBuildsAnswer>(`/accounts/${encodeURIComponent(accountId)}`),
};
/** The CSV of every row that matches (the server answers text/csv with a file name). */
export const insightsCsvHref = (query: InsightQuery) => `/api/hosted/admin/insights/accounts${search({ q: query.q, filter: query.filter, sort: query.sort, format: 'csv' })}`;

/** 1234567 → "1.2M", 12345 → "12.3K". */
export const tokensText = (value: number | null | undefined) => {
  if (value == null || !Number.isFinite(value)) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}K`;
  return String(Math.round(value));
};
/** AI cost: cents for small amounts ("$0.0166" stays readable), dollars above $1. */
export const aiUsdText = (usd: number | null | undefined) => (usd == null || !Number.isFinite(usd) ? '—' : usd > 0 && usd < 1 ? `$${usd.toFixed(usd < 0.1 ? 4 : 2)}` : usd.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
export const scoreText = (score: number | null | undefined) => (score == null || !Number.isFinite(score) ? '—' : `${Math.round(score * 100)}%`);
export const elapsedText = (seconds: number | null | undefined) => {
  if (seconds == null) return '—';
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
};
export const VERSION_WORD: Record<Version, string> = { web: 'Web', desktop: 'Desktop', both: 'Both' };
