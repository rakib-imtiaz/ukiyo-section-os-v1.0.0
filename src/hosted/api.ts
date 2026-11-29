// /api/hosted — sign-in, account, credits, settings (server/hosted/routes.ts).
export interface HostedCredits { balanceUsd: number; heldUsd: number; availableUsd: number; markup: number }
export interface HostedAccount { id: string; email: string; plan?: string }
export interface HostedSettings {
  budgetUsd: number; maxBudgetUsd: number; markup: number | null; engine: 'themebot';
  /** What one build may really use now: the budget, or the free credits when they are less (server/hosted/accounts.ts effectiveBudget). */
  availableUsd?: number | null; buildBudgetUsd?: number; budgetLimitedByCredits?: boolean; minRunUsd?: number;
}
export type SignupMode = 'open' | 'invite' | 'closed';
/** The sign-in page's "Create account" copy. mode/creditsUsd are null when the account service doesn't say. */
export interface SignupInfo { mode: SignupMode | null; creditsUsd: number | null; google: boolean; supportEmail: string | null }
/** The welcome card on Builds (new accounts on the free web plan that never bought credits). */
export interface WelcomeInfo { show: boolean; welcomeCreditsUsd: number | null; availableUsd: number; supportEmail: string | null }
export interface HostedMe {
  signedIn: boolean; demo: boolean; account?: HostedAccount; credits?: HostedCredits; settings?: HostedSettings; cloudError?: string;
  /** isOwner: a super admin (MANASITES_ADMIN_EMAILS). role: the console role, left out for customers. */
  isOwner?: boolean; role?: 'super_admin' | 'admin';
  /** Credits held by this account's running builds now. */
  holds?: { count: number; usd: number };
  /** The newest credit request and its answer. */
  creditRequest?: CreditRequest | null;
  /** Super admin only: credit requests waiting for an answer. */
  openCreditRequests?: number;
}
/** A customer's credit request (server/hosted/credit-requests.ts). */
export interface CreditRequest { id: string; amountUsd: number; note: string | null; status: 'open' | 'approved' | 'declined'; createdAt: string; decidedAt: string | null; reply: string | null; grantedUsd: number | null }
export interface LedgerEntry { id: number; amountUsd: number; kind: string; note: string | null; at: string | null }

// The owner's Usage page (server/hosted/usage.ts).
export interface UsageMoney { aiUsd: number; calls: number }
export interface UsageCharged { runs: number; aiCostUsd: number; chargedUsd: number; marginUsd: number; openHoldsUsd: number; untrackedRuns: number }
export interface UsageDashboard {
  generatedAt: string; from: string; to: string;
  limits: { dailyUsd: number | null; monthlyUsd: number | null; todayUsd: number; monthUsd: number };
  totals: { today: UsageMoney; month: UsageMoney; window: UsageMoney; allTime: UsageMoney; builds: UsageMoney; internal: UsageMoney };
  charged: UsageCharged | null; creditsIn: Record<string, number>; markup: number | null; cloudError: string | null;
  byDay: Array<{ day: string; buildsUsd: number; internalUsd: number; calls: number }>;
  builds: Array<{ jobId: string; name: string; account: string | null; status: string | null; first: string; last: string; aiUsd: number; calls: number; runs: number; chargedUsd: number | null; marginUsd: number | null; byModel: Record<string, number>; byPurpose: Record<string, number>; ownerBuild?: boolean }>;
  internal: Array<{ at: string; purpose: string; model: string; usd: number; tokens: number; session: string }>;
  byModel: Array<{ model: string; aiUsd: number; calls: number; input: number; output: number; cacheRead: number; cacheWrite: number }>;
  byAccount: Array<{ accountId: string; email: string | null } & UsageCharged>;
}

export type InviteCheck = { ok: true; plan: string; days: number; seats?: number; creditsUsd?: number } | { ok: false; reason: 'used' | 'expired' | 'revoked' | 'unknown' | 'rate_limited' };

export class HostedError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null) { super(message); }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/hosted${path}`, { headers: init?.body ? { 'Content-Type': 'application/json' } : undefined, ...init });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => ({})) as { error?: string; code?: string };
  if (!response.ok) throw new HostedError(body.error ?? `HTTP ${response.status}`, response.status, body.code ?? null);
  return body as T;
}

export const hostedApi = {
  me: (fresh = false) => request<HostedMe>(`/me${fresh ? '?fresh=1' : ''}`),
  /** inviteCode: optional; sent with both steps so a new account gets the code's plan (docs/ADMIN-CONSOLE.md). */
  startSignIn: (email: string, inviteCode?: string | null) => request<{ ok: boolean }>('/auth/start', { method: 'POST', body: JSON.stringify({ email, ...(inviteCode ? { inviteCode } : {}) }) }),
  /** remember: the "Keep me signed in on this device" box (on: a long session; off: ends when the browser closes). */
  verifySignIn: (email: string, code: string, inviteCode?: string | null, remember = true) => request<{ account: HostedAccount; credits: HostedCredits; settings: HostedSettings }>('/auth/verify', { method: 'POST', body: JSON.stringify({ email, code, remember, ...(inviteCode ? { inviteCode } : {}) }) }),
  /** The sign-in page's live check of an invite code (never says who the code is for). */
  checkInvite: (code: string) => request<InviteCheck>(`/invites/${encodeURIComponent(code)}/check`),
  signupInfo: () => request<SignupInfo>('/signup-info'),
  welcome: () => request<WelcomeInfo>('/welcome'),
  signOut: () => request<void>('/auth/signout', { method: 'POST' }),
  credits: () => request<{ credits: HostedCredits; ledger: LedgerEntry[] }>('/credits'),
  settings: () => request<HostedSettings>('/settings'),
  saveSettings: (budgetUsd: number) => request<HostedSettings>('/settings', { method: 'PUT', body: JSON.stringify({ budgetUsd }) }),
  creditRequests: () => request<{ requests: CreditRequest[]; open: boolean; maxUsd: number }>('/credit-requests'),
  requestCredits: (amountUsd: number, note: string) => request<{ request: CreditRequest }>('/credit-requests', { method: 'POST', body: JSON.stringify({ amountUsd, note }) }),
  usage: (from: string, to: string) => request<UsageDashboard>(`/admin/usage?from=${from}&to=${to}`),
  saveLimits: (dailyUsd: number | null, monthlyUsd: number | null) => request<{ limits: { dailyUsd: number | null; monthlyUsd: number | null } }>('/admin/limits', { method: 'PUT', body: JSON.stringify({ dailyUsd, monthlyUsd }) }),
};
