// /api/hosted — sign-in, account, credits, settings (server/hosted/routes.ts).
export interface HostedCredits { balanceUsd: number; heldUsd: number; availableUsd: number; markup: number }
export interface HostedAccount { id: string; email: string; plan?: string }
export interface HostedSettings {
  budgetUsd: number; maxBudgetUsd: number; markup: number | null; engine: 'manasites';
  /** What one build may really use now: the budget, or the free credits when they are less (server/hosted/accounts.ts effectiveBudget). */
  availableUsd?: number | null; buildBudgetUsd?: number; budgetLimitedByCredits?: boolean; minRunUsd?: number;
  /** The account chose its own starting budget (the pop-up then starts on it, not on the recommended amount). */
  budgetChosen?: boolean;
  /** The cost estimate's switches: autoBudget = the build holds its "at most", no budget question. */
  estimateMode?: { autoBudget: boolean; promise: boolean };
}

/** The upload's id in a web upload's path (…/<id>/react_files), for its zip scan. */
export function intakeIdOf(reactFilesPath: string | null | undefined): string | null {
  return reactFilesPath?.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})[\\/]react_files[\\/]?$/i)?.[1] ?? null;
}
export type SignupMode = 'open' | 'invite' | 'closed';
/** The sign-in page's "Create account" copy. mode/creditsUsd are null when the account service doesn't say. */
export interface SignupInfo { mode: SignupMode | null; creditsUsd: number | null; google: boolean; supportEmail: string | null }
/** The welcome card on Builds (new accounts on the free web plan that never bought credits). */
export interface WelcomeInfo { show: boolean; welcomeCreditsUsd: number | null; availableUsd: number; supportEmail: string | null; canBuy?: boolean }
/** Add credits (Stripe top-ups): whole dollars, a preset or any amount from minUsd to maxUsd. enabled: false = card payments are off. */
/**
 * testMode: Stripe test mode (no real money; the test card works). testLimitUsd: test credits one account
 * may buy; testBoughtUsd: what this account bought of them. billing: "Manage billing" can open (the
 * account paid by card before).
 */
export interface TopupOptions { enabled: boolean; presetsUsd: number[]; minUsd: number; maxUsd: number; currency: 'usd'; testMode?: boolean; testLimitUsd?: number; testBoughtUsd?: number; billing?: boolean }
/** Auto-recharge (Settings → Credits): the card saved with a top-up pays when free credits fall below lowUsd. */
export interface AutoRecharge {
  available: boolean; enabled: boolean; lowUsd: number; targetUsd: number;
  card: { brand: string | null; last4: string | null; country: string | null } | null;
  /** false: the saved card can't be charged automatically (cards issued in India). */
  cardSupported: boolean; offReason: string | null; consentVersion: string;
  limits: { perDay: number; monthlyUsd: number; maxPerPaymentUsd: number };
  testMode: boolean;
  lastAttempt: { status: 'pending' | 'succeeded' | 'failed'; amountUsd: number; at: string | null; error: string | null } | null;
}
/** The cost estimate (server/hosted/estimate.ts): credits only, never AI prices. */
export interface PublicEstimate {
  stage: 'upload' | 'typical' | 'plan';
  pages: number;
  /** false: the pages could not be counted (a typical site). */
  sure: boolean;
  aboutUsd: number; atMostUsd: number;
  fixRound: { aboutUsd: number; atMostUsd: number };
  facts?: { templates?: number; three?: boolean; dataPages?: number; sections?: number };
}
/** The credit estimate on the review step (server/hosted/quote.ts): lowUsd = "about", highUsd = "at most". */
export interface BuildQuote { pages: number; lowUsd: number; highUsd: number; runBudgetUsd: number; availableUsd: number | null; aboveBudget: boolean; shortOfCredits: boolean; typical?: { fromPages: number; toPages: number }; estimate?: PublicEstimate }
export interface TopupConfirmation { status: 'paid' | 'pending' | 'expired'; applied: boolean; creditsUsd: number | null; credits: HostedCredits }
export interface HostedMe {
  signedIn: boolean; demo: boolean; account?: HostedAccount; credits?: HostedCredits; settings?: HostedSettings; cloudError?: string;
  /** isOwner: a super admin (MANASITES_ADMIN_EMAILS). role: the console role, left out for customers. */
  isOwner?: boolean; role?: 'super_admin' | 'admin';
  /** Credits held by this account's running builds now. */
  /** spentUsd: what the running builds have used of their hold so far (older servers: missing). */
  holds?: { count: number; usd: number; spentUsd?: number };
  /** The newest credit request and its answer. */
  creditRequest?: CreditRequest | null;
  /** Super admin only: credit requests waiting for an answer. */
  openCreditRequests?: number;
}
/** A customer's credit request (server/hosted/credit-requests.ts). */
export interface CreditRequest { id: string; amountUsd: number; note: string | null; status: 'open' | 'approved' | 'declined'; createdAt: string; decidedAt: string | null; reply: string | null; grantedUsd: number | null }
/** test: a Stripe test-mode entry (no real money). */
export interface LedgerEntry { id: number; amountUsd: number; kind: string; note: string | null; at: string | null; test?: boolean }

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
  topupOptions: () => request<TopupOptions>('/topups'),
  /** → the Stripe Checkout URL; the browser goes there. */
  /** startNow: the buyer ticked "make these credits usable now" (required). */
  /** saveCard: the buyer ticked "Save this card for auto-recharge" (optional). */
  startTopup: (amountUsd: number, startNow: boolean, saveCard = false) => request<{ url: string; sessionId: string }>('/topups', { method: 'POST', body: JSON.stringify({ amountUsd, startNow, ...(saveCard ? { saveCard: true } : {}) }) }),
  confirmTopup: (sessionId: string) => request<TopupConfirmation>('/topups/confirm', { method: 'POST', body: JSON.stringify({ sessionId }) }),
  /** "Manage billing": → Stripe's customer portal URL; the browser goes there. */
  billingPortal: () => request<{ url: string }>('/billing-portal', { method: 'POST', body: JSON.stringify({}) }),
  autoRecharge: () => request<AutoRecharge>('/auto-recharge'),
  saveAutoRecharge: (body: { enabled?: boolean; lowUsd?: number; targetUsd?: number; consent?: boolean; removeCard?: boolean }) => request<AutoRecharge>('/auto-recharge', { method: 'PUT', body: JSON.stringify(body) }),
  /** `intake`: the upload's id (its zip scan); pages 0 or less and no upload: a typical site. */
  quote: (pages: number, budgetUsd?: number, intake?: string | null) => request<BuildQuote>(`/quote?${new URLSearchParams({ ...(pages > 0 ? { pages: String(pages) } : {}), ...(budgetUsd ? { budget: String(budgetUsd) } : {}), ...(intake ? { intake } : {}) }).toString()}`),
  /** A build's own budget ("Cost and budget" pop-up). While it runs, the new budget applies from the next run. */
  setJobBudget: (jobId: string, budgetUsd: number, rememberBudget = false) => request<{ budgetUsd: number; chargedUsd: number; leftUsd: number; appliesNextRun: boolean }>(`/jobs/${encodeURIComponent(jobId)}/budget`, { method: 'PUT', body: JSON.stringify({ budgetUsd, rememberBudget }) }),
  usage: (from: string, to: string) => request<UsageDashboard>(`/admin/usage?from=${from}&to=${to}`),
  saveLimits: (dailyUsd: number | null, monthlyUsd: number | null) => request<{ limits: { dailyUsd: number | null; monthlyUsd: number | null } }>('/admin/limits', { method: 'PUT', body: JSON.stringify({ dailyUsd, monthlyUsd }) }),
};
