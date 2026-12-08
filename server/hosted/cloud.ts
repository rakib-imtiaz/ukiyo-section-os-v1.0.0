// The hosted server's line to Manasites Cloud's /v1/web routes (cloud/src/web.ts): sign-in codes, web
// sessions and credits. Every call carries the service token; the browser's address rides along so
// the Cloud rate-limits per person, not per app server.
import { hostedConfig } from './config';

export class HostedCloudError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: Record<string, unknown> = {}) { super(message); }
}

export interface CloudCredits { balanceUsd: number; heldUsd: number; availableUsd: number; markup: number }
export interface CloudWebAccount { id: string; email: string; plan: string; usable: boolean }
export interface CloudHold { ref: string; amountUsd: number; status: 'open' | 'settled' | 'released' | 'expired'; chargedUsd: number | null; createdAt: string | null; settledAt: string | null }
/**
 * testMode: the Cloud uses a Stripe test key (no real money). testLimitUsd: test credits one account
 * may buy; testBoughtUsd and billing ("Manage billing" is possible) come only with a session.
 */
export interface CloudTopupOptions { enabled: boolean; presetsUsd: number[]; minUsd: number; maxUsd: number; currency: 'usd'; testMode?: boolean; testLimitUsd?: number; testBoughtUsd?: number; billing?: boolean }
/** test: a Stripe test-mode entry (no real money). */
export interface CloudLedgerEntry { id: number; amountUsd: number; kind: string; note: string | null; at: string | null; test?: boolean }
export interface CloudAutoRecharge {
  available: boolean; enabled: boolean; lowUsd: number; targetUsd: number;
  card: { brand: string | null; last4: string | null; country: string | null } | null;
  cardSupported: boolean; offReason: string | null; consentVersion: string;
  limits: { perDay: number; monthlyUsd: number; maxPerPaymentUsd: number };
  testMode: boolean;
  lastAttempt: { status: 'pending' | 'succeeded' | 'failed'; amountUsd: number; at: string | null; error: string | null } | null;
}

export interface CloudUsageTotals { runs: number; aiCostUsd: number; chargedUsd: number; marginUsd: number; openHoldsUsd: number; untrackedRuns: number }
export interface CloudUsageReport {
  from: string; to: string; markup: number; totals: CloudUsageTotals; creditsIn: Record<string, number>;
  byDay: Array<{ day: string } & CloudUsageTotals>;
  byAccount: Array<{ accountId: string; email: string | null } & CloudUsageTotals>;
  runs: Array<{ at: string; accountId: string; email: string | null; ref: string; build: string | null; status: string; heldUsd: number; aiCostUsd: number | null; chargedUsd: number; marginUsd: number | null }>;
}

interface CallOptions { body?: unknown; session?: string; clientIp?: string | null }

async function call<T>(method: 'GET' | 'POST' | 'PUT', route: string, options: CallOptions = {}): Promise<T> {
  if (!hostedConfig.cloudUrl || !hostedConfig.serviceToken) throw new HostedCloudError(503, 'NOT_CONFIGURED', 'Hosted mode is not configured (Manasites Cloud address or service token missing).');
  let response: Response;
  try {
    response = await fetch(`${hostedConfig.cloudUrl}/v1/web${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${hostedConfig.serviceToken}`,
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        // Both spellings: a Cloud from before the rename reads only X-ThemeBot-* (2026-11-29 sign-out).
        ...(options.session ? { 'X-Manasites-Session': options.session, 'X-ThemeBot-Session': options.session } : {}),
        ...(options.clientIp ? { 'X-Manasites-Client-IP': options.clientIp, 'X-ThemeBot-Client-IP': options.clientIp } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HostedCloudError(503, 'OFFLINE', "Manasites can't reach its account service right now. Try again in a moment.");
  }
  const data = await response.json().catch(() => null) as ({ code?: string; message?: string } & Record<string, unknown>) | null;
  if (!response.ok) {
    const { code, message, ...details } = data ?? {};
    throw new HostedCloudError(response.status, typeof code === 'string' ? code : 'ERROR', typeof message === 'string' ? message : `Manasites Cloud answered ${response.status}.`, details);
  }
  if (!data || typeof data !== 'object') throw new HostedCloudError(503, 'OFFLINE', "The account service's answer didn't arrive in full. Try again.");
  return data as T;
}

export type InviteCheck = { ok: true; plan: string; days: number; seats?: number; creditsUsd?: number } | { ok: false; reason: 'used' | 'expired' | 'revoked' | 'unknown' | 'rate_limited' } | { ok?: undefined; error: string; code: string };

/**
 * The Cloud's public invite check (GET /v1/invites/:code/check, not under /v1/web). The browser's
 * address rides along so the Cloud can rate-limit per person. Never throws: a Cloud that can't be
 * reached (or doesn't have the route yet) answers { error, code } with no `ok`.
 */
async function checkInvite(code: string, clientIp: string | null): Promise<InviteCheck> {
  if (!hostedConfig.cloudUrl) return { error: 'Invite codes can’t be checked right now.', code: 'NOT_CONFIGURED' };
  try {
    const response = await fetch(`${hostedConfig.cloudUrl}/v1/invites/${encodeURIComponent(code)}/check`, {
      headers: { ...(hostedConfig.serviceToken ? { Authorization: `Bearer ${hostedConfig.serviceToken}` } : {}), ...(clientIp ? { 'X-Manasites-Client-IP': clientIp, 'X-ThemeBot-Client-IP': clientIp } : {}) },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) return { ok: false, reason: 'rate_limited' };
    const data = await response.json().catch(() => null) as Record<string, unknown> | null;
    // What the code gives, never its label (who it is for).
    if (data && data.ok === true) {
      return { ok: true, plan: String(data.plan ?? ''), days: Number(data.days) || 0, ...(Number.isFinite(Number(data.seats)) ? { seats: Number(data.seats) } : {}), ...(Number(data.creditsUsd) > 0 ? { creditsUsd: Number(data.creditsUsd) } : {}) };
    }
    if (data && data.ok === false) {
      const reason = ['used', 'expired', 'revoked', 'unknown'].includes(String(data.reason)) ? data.reason as 'used' | 'expired' | 'revoked' | 'unknown' : 'unknown';
      return { ok: false, reason };
    }
    return { error: 'Invite codes can’t be checked right now.', code: response.status === 404 ? 'NOT_READY' : 'ERROR' };
  } catch {
    return { error: 'Invite codes can’t be checked right now.', code: 'OFFLINE' };
  }
}

export type SignupMode = 'open' | 'invite' | 'closed';
export interface SignupInfo { mode: SignupMode; creditsUsd: number }
const SIGNUP_MODES: SignupMode[] = ['open', 'invite', 'closed'];
let signupCache: { at: number; info: SignupInfo } | null = null;
const SIGNUP_CACHE_MS = 30_000;

/**
 * The sign-up mode and the welcome credits, for the sign-in page (cached 30 s). From the Cloud's
 * GET /v1/web/signup; a Cloud without that route yet answers through its admin settings when this
 * server has the admin token. null when neither answers (the page then shows neutral copy).
 */
async function signupInfo(): Promise<SignupInfo | null> {
  if (signupCache && Date.now() - signupCache.at < SIGNUP_CACHE_MS) return signupCache.info;
  const clean = (data: Record<string, unknown> | null, modeKey: string, creditsKey: string): SignupInfo | null => {
    const mode = String(data?.[modeKey] ?? '') as SignupMode;
    const credits = Number(data?.[creditsKey]);
    return SIGNUP_MODES.includes(mode) && Number.isFinite(credits) && credits >= 0 ? { mode, creditsUsd: Math.round(credits * 100) / 100 } : null;
  };
  let info: SignupInfo | null = null;
  try { info = clean(await call<Record<string, unknown>>('GET', '/signup'), 'mode', 'creditsUsd'); }
  catch (error) {
    if (error instanceof HostedCloudError && error.status === 404 && hostedConfig.adminToken && hostedConfig.cloudUrl) {
      try {
        const response = await fetch(`${hostedConfig.cloudUrl}/v1/admin/settings`, { headers: { Authorization: `Bearer ${hostedConfig.adminToken}` }, signal: AbortSignal.timeout(10_000) });
        if (response.ok) info = clean(await response.json() as Record<string, unknown>, 'webSignup', 'signupCreditsUsd');
      } catch { /* unknown */ }
    }
  }
  if (info) signupCache = { at: Date.now(), info };
  return info;
}
/** Tests and admin saves: forget the cached sign-up info. */
export function forgetSignupInfo() { signupCache = null; }

const accountPath = (accountId: string) => `/accounts/${encodeURIComponent(accountId)}`;

export const hostedCloud = {
  /** inviteCode: optional (docs/ADMIN-CONSOLE.md "redeeming a code"); left out of the body when null. */
  startSignIn: (email: string, clientIp: string | null, inviteCode: string | null = null) => call<{ ok: boolean; expiresInSec: number }>('POST', '/auth/start', { body: { email, ...(inviteCode ? { inviteCode } : {}) }, clientIp }),
  /** remember: true = long session (CLOUD_WEB_REMEMBER_DAYS, renewed while used), false = 1 day,
   *  undefined = the Cloud's usual length. An older Cloud ignores it (expiresAt says what it gave). */
  verifySignIn: (email: string, code: string, clientIp: string | null, userAgent: string | null, inviteCode: string | null = null, remember?: boolean) =>
    call<{ sessionToken: string; expiresAt: string; account: CloudWebAccount; credits: CloudCredits; remember?: boolean }>('POST', '/auth/verify', { body: { email, code, userAgent, ...(inviteCode ? { inviteCode } : {}), ...(remember === undefined ? {} : { remember }) }, clientIp }),
  checkInvite,
  signupInfo,
  /** Sign-in with an address Google verified (google.ts checked the ID token). Same sign-up rules as the code. */
  verifiedEmailSignIn: (email: string, clientIp: string | null, userAgent: string | null, inviteCode: string | null = null, remember?: boolean) =>
    call<{ sessionToken: string; expiresAt: string; account: CloudWebAccount; credits: CloudCredits; created?: boolean; remember?: boolean }>('POST', '/auth/verified-email', { body: { email, provider: 'google', userAgent, ...(inviteCode ? { inviteCode } : {}), ...(remember === undefined ? {} : { remember }) }, clientIp }),
  /** renewed: the Cloud just extended this remembered session (sliding renewal); set the cookie again. */
  session: (token: string, clientIp: string | null) => call<{ account: CloudWebAccount; credits: CloudCredits; expiresAt: string; remember?: boolean; renewed?: boolean }>('GET', '/session', { session: token, clientIp }),
  signOut: (token: string) => call<{ ok: boolean }>('POST', '/signout', { session: token }),
  credits: (accountId: string, limit = 50) => call<{ credits: CloudCredits; ledger: CloudLedgerEntry[] }>('GET', `${accountPath(accountId)}/credits?limit=${limit}`),
  hold: (accountId: string, ref: string, amountUsd: number, note: string | null) => call<{ hold: CloudHold; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/hold`, { body: { ref, amountUsd, note } }),
  /** waive 'platform_failure': the run failed on our side, nothing is charged (cloud/src/credits.ts). */
  settle: (accountId: string, ref: string, engineUsd: number, waive: 'platform_failure' | null = null) => call<{ hold: CloudHold; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/settle`, { body: { ref, engineUsd, ...(waive ? { waive } : {}) } }),
  /** Every build run's AI cost, charge and margin in the window (UTC days, `to` inclusive). */
  usage: (from: string, to: string) => call<CloudUsageReport>('GET', `/usage?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  // In-app credit top-ups (cloud/src/billing/topups.ts): the session names the account that buys.
  /** With a session token: also testBoughtUsd and billing for that account. */
  topupOptions: (token?: string | null) => call<CloudTopupOptions>('GET', '/topups', token ? { session: token } : {}),
  startTopup: (token: string, amountUsd: number, startNow: boolean, clientIp: string | null, saveCard = false) => call<{ url: string; sessionId: string }>('POST', '/topups', { body: { amountUsd, startNow, ...(saveCard ? { saveCard: true } : {}) }, session: token, clientIp }),
  /** "Manage billing": a Stripe customer portal link for the signed-in account (409 NO_BILLING without a Stripe customer). */
  billingPortal: (token: string, clientIp: string | null) => call<{ url: string }>('POST', '/billing-portal', { body: {}, session: token, clientIp }),
  autoRecharge: (token: string) => call<CloudAutoRecharge>('GET', '/auto-recharge', { session: token }),
  saveAutoRecharge: (token: string, body: { enabled?: boolean; lowUsd?: number; targetUsd?: number; consent?: boolean; removeCard?: boolean }, clientIp: string | null) => call<CloudAutoRecharge>('PUT', '/auto-recharge', { body, session: token, clientIp }),
  confirmTopup: (token: string, sessionId: string, clientIp: string | null) => call<{ status: 'paid' | 'pending' | 'expired'; applied: boolean; creditsUsd: number | null; credits: CloudCredits }>('POST', '/topups/confirm', { body: { sessionId }, session: token, clientIp }),
  release: (accountId: string, ref: string) => call<{ hold: CloudHold | null; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/release`, { body: { ref } }),
};
