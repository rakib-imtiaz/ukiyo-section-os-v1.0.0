// Browser sessions in hosted mode. The cookie (tb_session: httpOnly, SameSite=Lax, Secure in
// production) holds only the opaque Manasites Cloud web-session token; the Cloud says whose it is.
// Answers are cached for 15 seconds, so a sign-out or a revoked account takes effect within that.
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { parseCookies } from '../security';
import { hostedConfig } from './config';
import { HostedCloudError, hostedCloud, type CloudCredits } from './cloud';
import { noteAccount } from './owners';

/** plan: the Cloud's plan ('web' = the free web plan); left out by older cached entries. */
export interface HostedAccount { id: string; email: string; plan?: string }
interface CachedSession { account: HostedAccount; credits: CloudCredits; at: number }

const CACHE_MS = 15_000;
const MAX_CACHED = 10_000;
const cache = new Map<string, CachedSession>();

/** The browser's address (Express resolves X-Forwarded-For per `trust proxy`). */
export function clientIp(request: Request): string | null {
  return request.ip ?? request.socket.remoteAddress ?? null;
}

export function sessionToken(request: Request): string | null {
  const token = parseCookies(request)[hostedConfig.cookieName];
  return typeof token === 'string' && /^tbw_[A-Za-z0-9_-]{20,100}$/.test(token) ? token : null;
}

const secureCookies = () => config.production || config.appUrl.startsWith('https://');

/**
 * The session cookie. remember (the sign-in page's "Keep me signed in on this device", default on):
 * the cookie lives until the Cloud session ends. remember false: a browser-session cookie (no
 * maxAge), gone when the browser closes; the Cloud session behind it is short (1 day) as well.
 */
export function setSessionCookie(response: Response, token: string, expiresAt: string | null, remember = true) {
  const until = expiresAt ? Date.parse(expiresAt) : NaN;
  response.cookie(hostedConfig.cookieName, token, {
    httpOnly: true, secure: secureCookies(), sameSite: 'lax', path: '/',
    ...(remember ? { maxAge: Number.isFinite(until) ? Math.max(60_000, until - Date.now()) : 30 * 24 * 60 * 60_000 } : {}),
  });
}

/** The sign-in body's remember field: true / false, or undefined when an older page didn't send it. */
export function rememberOf(value: unknown): boolean | undefined {
  return value === true || value === 'true' || value === 1 ? true : value === false || value === 'false' || value === 0 ? false : undefined;
}

export function clearSessionCookie(response: Response) {
  response.clearCookie(hostedConfig.cookieName, { httpOnly: true, secure: secureCookies(), sameSite: 'lax', path: '/' });
}

export function forgetSession(token: string | null) { if (token) cache.delete(token); }

/** Remembers what the Cloud just said about a session (sign-in answers, credit changes). */
export function rememberSession(token: string, account: HostedAccount, credits: CloudCredits) {
  noteAccount(account);
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string);
  cache.set(token, { account, credits, at: Date.now() });
}

/** Updates the cached balance of every cached session of this account (after a hold or a charge). */
export function rememberCredits(accountId: string, credits: CloudCredits) {
  for (const entry of cache.values()) if (entry.account.id === accountId) entry.credits = credits;
}

/**
 * Who is signed in on this request, or null. Throws HostedCloudError when the Cloud can't be reached.
 * Sliding renewal: when the Cloud says it extended a remembered session (renewed: true, at most once
 * a day), the cookie on `response` gets the new expiry. Every caller that has a response passes it.
 */
export async function resolveSession(request: Request, fresh = false, response?: Response): Promise<CachedSession | null> {
  const token = sessionToken(request);
  if (!token) return null;
  const cached = cache.get(token);
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached;
  try {
    const answer = await hostedCloud.session(token, clientIp(request));
    if (answer.renewed && response && !response.headersSent) setSessionCookie(response, token, answer.expiresAt, true);
    const entry = { account: { id: answer.account.id, email: answer.account.email, plan: answer.account.plan }, credits: answer.credits, at: Date.now() };
    rememberSession(token, entry.account, entry.credits);
    return entry;
  } catch (error) {
    if (error instanceof HostedCloudError && (error.status === 401 || error.status === 403)) { cache.delete(token); return null; }
    throw error;
  }
}

/** The signed-in account for routes behind requireHostedAccount. */
export function currentAccount(response: Response): HostedAccount | null {
  return (response.locals.account as HostedAccount | undefined) ?? null;
}

/** 401 unless someone is signed in; puts the account on response.locals (and keys rate limits by it). */
export async function requireHostedAccount(request: Request, response: Response, next: NextFunction) {
  let session: CachedSession | null;
  try { session = await resolveSession(request, false, response); }
  catch (error) {
    response.status(503).json({ error: error instanceof Error ? error.message : 'Manasites can’t reach its account service right now.', code: 'CLOUD_UNAVAILABLE' });
    return;
  }
  if (!session) { response.status(401).json({ error: 'Sign in to continue.', code: 'SIGNIN_REQUIRED' }); return; }
  response.locals.account = session.account;
  response.locals.credits = session.credits;
  response.locals.apiKeyId = `account:${session.account.id}`; // server/security.ts rateLimit keys by this
  next();
}

/** True when the request carries this app's session cookie (any value). */
function hasSessionCookie(request: Request): boolean {
  const header = request.headers.cookie;
  if (!header) return false;
  return header.split(';').some((part) => part.split('=')[0]?.trim() === hostedConfig.cookieName);
}

const hostOf = (value: string) => { try { return new URL(value).host.toLowerCase(); } catch { return null; } };

/**
 * Cookies ride along with cross-site form posts only when SameSite allows it (Lax doesn't for POST);
 * on top, a browser request that changes something must come from this app's own origin.
 *
 * SEC-17 (2026-12-06), for every method but GET, HEAD and OPTIONS:
 *   - an `Origin` header must name this app (the request's host, the app address or
 *     MANASITES_HOSTED_ORIGINS); "null" and anything that is not an http(s) address are refused;
 *   - `Sec-Fetch-Site: cross-site` is refused, unless the origin is one of MANASITES_HOSTED_ORIGINS;
 *   - with the session cookie, an `Origin` header is required (every current browser sends one on
 *     such requests). Without the cookie and without `Origin` (the build scripts' token mint, curl),
 *     the request goes on: it acts for no account.
 */
export function requireSameOrigin(request: Request, response: Response, next: NextFunction) {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') { next(); return; }
  const refuse = () => { response.status(403).json({ error: 'Cross-site request refused.', code: 'BAD_ORIGIN' }); };
  const origin = request.headers.origin;
  const fetchSite = String(request.headers['sec-fetch-site'] ?? '').trim().toLowerCase();
  const extra = new Set(hostedConfig.extraOrigins.map(hostOf).filter((host): host is string => Boolean(host)));
  if (origin === undefined || origin === '') {
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') { refuse(); return; }
    if (hasSessionCookie(request)) { refuse(); return; }
    next();
    return;
  }
  if (origin.trim().toLowerCase() === 'null' || !/^https?:\/\//i.test(origin)) { refuse(); return; }
  const host = hostOf(origin);
  if (!host) { refuse(); return; }
  const allowed = new Set<string>([String(request.headers.host ?? '').toLowerCase(), ...extra]);
  const appHost = hostOf(config.appUrl);
  if (appHost) allowed.add(appHost);
  if (!allowed.has(host)) { refuse(); return; }
  if (fetchSite === 'cross-site' && !extra.has(host)) { refuse(); return; }
  next();
}
