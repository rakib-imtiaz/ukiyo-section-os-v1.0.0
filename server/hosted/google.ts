// "Continue with Google" for the hosted web app: OpenID Connect authorization-code flow, run on this
// server (the browser never sees a Google token).
//
//   GET /api/hosted/auth/google/start?invite=MS-…   → 302 to Google (state + nonce + PKCE S256)
//   GET /api/hosted/auth/google/callback?code&state → code → token (Google's token endpoint, with
//       the client secret and the PKCE verifier) → ID token checks → the Cloud signs the verified
//       address in (POST /v1/web/auth/verified-email, the same sign-up rules as the email code) →
//       session cookie → 302 to /#builds. Any failure → 302 to /#signin?google=<reason>.
//
// The ID token comes straight from Google's token endpoint over TLS, as the answer to our own
// authenticated request, so its signature is not checked again (OpenID Connect Core 3.1.3.7, item 6).
// Its claims are: iss is Google, aud is our client id, exp is in the future, email_verified is true,
// and nonce is the one this browser's start made.
//
// The state lives in an httpOnly cookie (tb_google, 10 minutes, SameSite=Lax so Google's redirect
// brings it back) and in this server's memory with the verifier and nonce; the callback needs both.
// Without GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET both routes answer 404.
import { createHash, randomBytes } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { config } from '../config';
import { parseCookies } from '../security';
import { HostedCloudError, hostedCloud } from './cloud';
import { hostedConfig } from './config';
import { inviteCodeOf } from './routes';
import { clientIp, forgetSession, rememberSession, sessionToken, setSessionCookie } from './session';

const STATE_COOKIE = 'tb_google';
const STATE_TTL_MS = 10 * 60_000;
const MAX_PENDING = 5_000;
const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

interface Pending { verifier: string; nonce: string; invite: string | null; at: number }
const pending = new Map<string, Pending>();

const b64url = (buffer: Buffer) => buffer.toString('base64url');
const sha256 = (text: string) => createHash('sha256').update(text).digest();
const secureCookies = () => config.production || config.appUrl.startsWith('https://');

function prune(now: number) {
  for (const [state, entry] of pending) if (now - entry.at > STATE_TTL_MS) pending.delete(state);
  while (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value as string);
}

/** Why a Google sign-in didn't work, as the sign-in page names it (#signin?google=<reason>). */
export type GoogleFailure = 'cancelled' | 'expired' | 'failed' | 'invite' | 'closed' | 'inactive' | 'unavailable' | 'invite_invalid';

/** The claims of an ID token, without checking its signature (see the file comment). null = not a JWT. */
export function decodeIdToken(token: unknown): Record<string, unknown> | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as unknown;
    return claims && typeof claims === 'object' && !Array.isArray(claims) ? claims as Record<string, unknown> : null;
  } catch { return null; }
}

/** The verified address in an ID token, or null when a check fails. */
export function verifiedEmail(claims: Record<string, unknown> | null, expected: { clientId: string; nonce: string; now?: number }): string | null {
  if (!claims) return null;
  const now = Math.floor((expected.now ?? Date.now()) / 1000);
  const audience = claims.aud;
  const audOk = typeof audience === 'string' ? audience === expected.clientId : Array.isArray(audience) && audience.includes(expected.clientId);
  if (!audOk) return null;
  if (!GOOGLE_ISSUERS.has(String(claims.iss))) return null;
  if (typeof claims.exp !== 'number' || claims.exp <= now - 60) return null; // a minute of clock drift
  if (claims.email_verified !== true && claims.email_verified !== 'true') return null;
  if (claims.nonce !== expected.nonce) return null;
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

const back = (response: Response, reason: GoogleFailure) => {
  response.clearCookie(STATE_COOKIE, { httpOnly: true, secure: secureCookies(), sameSite: 'lax', path: '/api/hosted/auth/google' });
  response.redirect(302, `/#signin?google=${reason}`);
};

/** The Cloud's refusal → the reason the sign-in page shows. */
function failureOf(error: unknown): GoogleFailure {
  if (!(error instanceof HostedCloudError)) return 'failed';
  if (error.code === 'INVITE_REQUIRED') return 'invite';
  if (error.code === 'SIGNUP_CLOSED') return 'closed';
  if (error.code === 'ACCOUNT_INACTIVE') return 'inactive';
  if (error.code === 'INVITE_INVALID') return error.details.reason === 'signup_closed' ? 'closed' : 'invite_invalid';
  if (error.code === 'OFFLINE' || error.code === 'NOT_CONFIGURED' || error.status === 503) return 'unavailable';
  return 'failed';
}

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);

export function createGoogleRouter() {
  const router = Router();
  // Not set up: the routes don't exist.
  router.use((_request, response, next) => {
    if (!hostedConfig.google.enabled) { response.status(404).json({ error: 'Not available.' }); return; }
    next();
  });

  router.get('/start', (request, response) => {
    const google = hostedConfig.google;
    const now = Date.now();
    prune(now);
    const state = b64url(randomBytes(32));
    const verifier = b64url(randomBytes(48));
    const nonce = b64url(randomBytes(24));
    pending.set(state, { verifier, nonce, invite: inviteCodeOf(request.query.invite), at: now });
    response.cookie(STATE_COOKIE, state, { httpOnly: true, secure: secureCookies(), sameSite: 'lax', path: '/api/hosted/auth/google', maxAge: STATE_TTL_MS });
    const params = new URLSearchParams({
      client_id: google.clientId, redirect_uri: google.redirectUri, response_type: 'code', scope: 'openid email',
      state, nonce, code_challenge: b64url(sha256(verifier)), code_challenge_method: 'S256', prompt: 'select_account',
    });
    response.setHeader('Cache-Control', 'no-store');
    response.redirect(302, `${google.authUrl}?${params.toString()}`);
  });

  router.get('/callback', handle(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const state = typeof request.query.state === 'string' ? request.query.state : '';
    const cookieState = parseCookies(request)[STATE_COOKIE];
    const entry = state ? pending.get(state) : undefined;
    if (state) pending.delete(state); // one use, whatever happens next
    if (request.query.error) { back(response, request.query.error === 'access_denied' ? 'cancelled' : 'failed'); return; }
    if (!state || !entry || cookieState !== state || Date.now() - entry.at > STATE_TTL_MS) { back(response, 'expired'); return; }
    const code = typeof request.query.code === 'string' ? request.query.code : '';
    if (!code || code.length > 2048) { back(response, 'failed'); return; }

    const google = hostedConfig.google;
    let tokens: Record<string, unknown> | null = null;
    try {
      const answer = await fetch(google.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ code, client_id: google.clientId, client_secret: google.clientSecret, redirect_uri: google.redirectUri, grant_type: 'authorization_code', code_verifier: entry.verifier }).toString(),
        signal: AbortSignal.timeout(10_000),
      });
      tokens = answer.ok ? await answer.json().catch(() => null) as Record<string, unknown> | null : null;
    } catch { tokens = null; }
    const email = verifiedEmail(decodeIdToken(tokens?.id_token), { clientId: google.clientId, nonce: entry.nonce });
    if (!email) { back(response, 'failed'); return; }

    try {
      // Google sign-in has no "Keep me signed in" box: it is remembered (the box's default).
      const answer = await hostedCloud.verifiedEmailSignIn(email, clientIp(request), String(request.headers['user-agent'] ?? '').slice(0, 200) || null, entry.invite, true);
      forgetSession(sessionToken(request));
      setSessionCookie(response, answer.sessionToken, answer.expiresAt, true);
      rememberSession(answer.sessionToken, { id: answer.account.id, email: answer.account.email, plan: answer.account.plan }, answer.credits);
      response.clearCookie(STATE_COOKIE, { httpOnly: true, secure: secureCookies(), sameSite: 'lax', path: '/api/hosted/auth/google' });
      response.redirect(302, '/#builds');
    } catch (error) { back(response, failureOf(error)); }
  }));

  return router;
}
