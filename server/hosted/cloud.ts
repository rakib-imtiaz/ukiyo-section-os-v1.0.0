// The hosted server's line to ThemeBot Cloud's /v1/web routes (cloud/src/web.ts): sign-in codes, web
// sessions and credits. Every call carries the service token; the browser's address rides along so
// the Cloud rate-limits per person, not per app server.
import { hostedConfig } from './config';

export class HostedCloudError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: Record<string, unknown> = {}) { super(message); }
}

export interface CloudCredits { balanceUsd: number; heldUsd: number; availableUsd: number; markup: number }
export interface CloudWebAccount { id: string; email: string; plan: string; usable: boolean }
export interface CloudHold { ref: string; amountUsd: number; status: 'open' | 'settled' | 'released' | 'expired'; chargedUsd: number | null; createdAt: string | null; settledAt: string | null }
export interface CloudLedgerEntry { id: number; amountUsd: number; kind: string; note: string | null; at: string | null }

export interface CloudUsageTotals { runs: number; aiCostUsd: number; chargedUsd: number; marginUsd: number; openHoldsUsd: number; untrackedRuns: number }
export interface CloudUsageReport {
  from: string; to: string; markup: number; totals: CloudUsageTotals; creditsIn: Record<string, number>;
  byDay: Array<{ day: string } & CloudUsageTotals>;
  byAccount: Array<{ accountId: string; email: string | null } & CloudUsageTotals>;
  runs: Array<{ at: string; accountId: string; email: string | null; ref: string; build: string | null; status: string; heldUsd: number; aiCostUsd: number | null; chargedUsd: number; marginUsd: number | null }>;
}

interface CallOptions { body?: unknown; session?: string; clientIp?: string | null }

async function call<T>(method: 'GET' | 'POST', route: string, options: CallOptions = {}): Promise<T> {
  if (!hostedConfig.cloudUrl || !hostedConfig.serviceToken) throw new HostedCloudError(503, 'NOT_CONFIGURED', 'Hosted mode is not configured (ThemeBot Cloud address or service token missing).');
  let response: Response;
  try {
    response = await fetch(`${hostedConfig.cloudUrl}/v1/web${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${hostedConfig.serviceToken}`,
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.session ? { 'X-ThemeBot-Session': options.session } : {}),
        ...(options.clientIp ? { 'X-ThemeBot-Client-IP': options.clientIp } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HostedCloudError(503, 'OFFLINE', "Vibeport can't reach its account service right now. Try again in a moment.");
  }
  const data = await response.json().catch(() => null) as ({ code?: string; message?: string } & Record<string, unknown>) | null;
  if (!response.ok) {
    const { code, message, ...details } = data ?? {};
    throw new HostedCloudError(response.status, typeof code === 'string' ? code : 'ERROR', typeof message === 'string' ? message : `ThemeBot Cloud answered ${response.status}.`, details);
  }
  if (!data || typeof data !== 'object') throw new HostedCloudError(503, 'OFFLINE', "The account service's answer didn't arrive in full. Try again.");
  return data as T;
}

const accountPath = (accountId: string) => `/accounts/${encodeURIComponent(accountId)}`;

export const hostedCloud = {
  startSignIn: (email: string, clientIp: string | null) => call<{ ok: boolean; expiresInSec: number }>('POST', '/auth/start', { body: { email }, clientIp }),
  verifySignIn: (email: string, code: string, clientIp: string | null, userAgent: string | null) =>
    call<{ sessionToken: string; expiresAt: string; account: CloudWebAccount; credits: CloudCredits }>('POST', '/auth/verify', { body: { email, code, userAgent }, clientIp }),
  session: (token: string, clientIp: string | null) => call<{ account: CloudWebAccount; credits: CloudCredits; expiresAt: string }>('GET', '/session', { session: token, clientIp }),
  signOut: (token: string) => call<{ ok: boolean }>('POST', '/signout', { session: token }),
  credits: (accountId: string, limit = 50) => call<{ credits: CloudCredits; ledger: CloudLedgerEntry[] }>('GET', `${accountPath(accountId)}/credits?limit=${limit}`),
  hold: (accountId: string, ref: string, amountUsd: number, note: string | null) => call<{ hold: CloudHold; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/hold`, { body: { ref, amountUsd, note } }),
  settle: (accountId: string, ref: string, engineUsd: number) => call<{ hold: CloudHold; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/settle`, { body: { ref, engineUsd } }),
  /** Every build run's AI cost, charge and margin in the window (UTC days, `to` inclusive). */
  usage: (from: string, to: string) => call<CloudUsageReport>('GET', `/usage?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  release: (accountId: string, ref: string) => call<{ hold: CloudHold | null; credits: CloudCredits }>('POST', `${accountPath(accountId)}/credits/release`, { body: { ref } }),
};
