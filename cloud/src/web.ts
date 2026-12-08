// Hosted mode: the routes the hosted Manasites web app server calls on behalf of its browsers.
// Accounts stay here (one source of truth); the web app keeps only an opaque session token in an
// httpOnly cookie and asks this API who it belongs to.
//
// Every call carries the service token (Authorization: Bearer HOSTED_SERVICE_TOKEN) — only our
// web app server can create sessions or move credits. It also forwards the browser's address in
// X-Manasites-Client-IP (rate limits count per browser, not per app server) and, where a signed-in
// person is needed, their session in X-Manasites-Session. Older app servers send X-ThemeBot-*;
// both spellings are read (our-headers.ts).
//
//   POST /v1/web/auth/start   { email, inviteCode? }    → { ok, expiresInSec, invite? }   (same answer for any email;
//        400 BAD_EMAIL_DOMAIN when the domain can't take mail: src/email-domain.ts)
//   POST /v1/web/auth/verify  { email, code, userAgent?, inviteCode?, remember? } → { sessionToken, expiresAt, remember, account, credits, invite? }
//        remember ("Keep me signed in on this device"): true = CLOUD_WEB_REMEMBER_DAYS (180), renewed while
//        used; false = 1 day; left out (older web apps) = CLOUD_WEB_SESSION_DAYS (30), never renewed
//        Sign-up mode (src/signup.ts): open = any new email; invite = a new account needs a valid
//        inviteCode (src/invites.ts); closed = no new accounts, and invite codes are refused at start
//        (400 INVITE_INVALID { reason: 'signup_closed' }). A bad code → 400 INVITE_INVALID { reason }
//   POST /v1/web/auth/verified-email { email, provider: 'google', userAgent?, inviteCode?, remember? } → same as verify
//        (the app server has verified the address with Google; same sign-up rules; 403 INVITE_REQUIRED /
//        SIGNUP_CLOSED for a new address the mode doesn't let in)
//   GET  /v1/web/signup                                  → { mode, creditsUsd }   (the sign-in page's copy)
//   GET  /v1/web/session                                 → { account, credits, expiresAt, remember, renewed }
//        Sliding renewal: a remembered session with less than half its life left gets a new expiry
//        (now + CLOUD_WEB_REMEMBER_DAYS), at most once a day; renewed: true tells the web app to set
//        its cookie again. An older web app ignores both fields (its cookie keeps its first expiry).
//   POST /v1/web/signout                                 → { ok }
//   GET  /v1/web/accounts/:id/credits                    → { credits, ledger }
//   POST /v1/web/accounts/:id/credits/hold    { ref, amountUsd, note? } → { hold, credits }  (402 INSUFFICIENT_CREDITS)
//   POST /v1/web/accounts/:id/credits/settle  { ref, engineUsd, waive? } → { hold, credits, autoRecharge }
//        waive: 'platform_failure' = the build failed on Manasites' side, nothing is charged (phase 2).
//        After the settle, auto-recharge may start a card payment (billing/auto-recharge.ts).
//   POST /v1/web/accounts/:id/credits/release { ref }                  → { hold, credits }
//   GET  /v1/web/topups                                  → { enabled, presetsUsd, minUsd, maxUsd, currency, testMode,
//        testLimitUsd?, testBoughtUsd?, billing? }   (with a session: that account's test credits and
//        whether "Manage billing" works)
//   POST /v1/web/topups          { amountUsd, startNow, saveCard? } → { url, sessionId }   (X-Manasites-Session: the
//        signed-in account buys; startNow must be true (the "make the credits usable now" box);
//        400 BAD_AMOUNT / START_NOW_NEEDED, 403 ACCOUNT_PAUSED, 409 TEST_LIMIT, 503 NOT_CONFIGURED; billing/topups.ts)
//   POST /v1/web/topups/confirm  { sessionId }           → { status, applied, creditsUsd, credits }
//        (the buyer is back from Stripe; only the account that started the top-up may confirm it)
//   POST /v1/web/billing-portal                          → { url }   ("Manage billing": a Stripe customer
//        portal session, back to Settings; 409 NO_BILLING without a Stripe customer)
//   GET  /v1/web/auto-recharge                           → the auto-recharge settings and saved card
//   PUT  /v1/web/auto-recharge   { enabled, lowUsd, targetUsd, consent } | { removeCard: true } → the same
//
// Mounted before the app-wide per-IP limiter (which would count every customer as the app
// server's one address) and parses its own small JSON bodies after the service check.
import { isIP } from 'node:net';
import express, { Router, type Express, type NextFunction, type Request, type Response } from 'express';
import { accountUsable } from './accounts';
import { checkSignInCode, parseCode, sendSignInCode, CODE_TTL_MS } from './auth';
import { CloudError, bodyOf, handle, iso, normalizeEmail, type CloudContext } from './context';
import { addCredits, creditLedger, creditSummary, holdView, placeHold, releaseHold, settleHold, usageReport, usageWindow } from './credits';
import { hashSecret, newId, secureEqual } from './crypto';
import { randomBytes } from 'node:crypto';
import type { AccountRow } from './db';
import { alreadyRedeemed, invalidInvite, inviteByCode, normalizeCode, openInvite, redeemInvite, type InviteRow } from './invites';
import { clientKey, limitByIp } from './rate-limit';
import { signupCredits, webSignup } from './signup';
import { ourHeader } from './our-headers';
import { autoRechargeView, billingPortal, confirmTopup, maybeAutoRecharge, saveAutoRecharge, startTopup, stripeClient, topupAmount, topupOptions, type FetchLike } from './billing';
import { WAIVE_REASONS, type WaiveReason } from './credits';

/** An inviteCode field that is there at all (an empty string counts as none). */
const hasInviteCode = (value: unknown) => value !== undefined && value !== null && value !== '';

const WINDOW_MS = 15 * 60_000;

interface WebSessionRow { id: string; token_hash: string; account_id: string; created_at: number; expires_at: number; last_seen_at: number; revoked_at: number | null; user_agent: string | null; remember: number; renewed_at: number | null }

const DAY_MS = 24 * 60 * 60_000;

/** The sign-in body's remember field: true, false, or undefined (an older web app didn't send it). */
export function rememberOf(value: unknown): boolean | undefined {
  return value === true ? true : value === false ? false : undefined;
}

/** How long a new web session lives: remembered, not remembered (1 day), or the old default. */
export function sessionLifetimeMs(ctx: CloudContext, remember: boolean | undefined): number {
  if (remember === true) return ctx.config.hosted.rememberDays * DAY_MS;
  if (remember === false) return DAY_MS;
  return ctx.config.hosted.sessionDays * DAY_MS;
}

/**
 * Sliding renewal of a remembered session that is in use: when less than half of its life is left,
 * it gets a full life again (now + remember days). At most once a day (or once per half life, if
 * that is shorter). Returns the new expiry, or null when nothing changed.
 */
export function renewSession(ctx: CloudContext, session: WebSessionRow, now: number): number | null {
  if (!session.remember) return null;
  const life = ctx.config.hosted.rememberDays * DAY_MS;
  if (session.expires_at - now >= life / 2) return null;
  if (now - (session.renewed_at ?? session.created_at) < Math.min(DAY_MS, life / 2)) return null;
  const expiresAt = now + life;
  ctx.db.sql.prepare('UPDATE web_sessions SET expires_at = ?, renewed_at = ? WHERE id = ?').run(expiresAt, now, session.id);
  return expiresAt;
}

const newSessionToken = () => `tbw_${randomBytes(32).toString('base64url')}`;
const sessionHash = (ctx: CloudContext, token: string) => hashSecret(ctx.config.pepper, 'web-session', token);

/** The account as the web app sees it. */
export function webAccount(account: AccountRow, now: number) {
  return { id: account.id, email: account.email, plan: account.plan, usable: accountUsable(account, now) };
}

/** The browser's address the web app forwarded (a valid IP), else the caller's own. */
function clientIp(request: Request): string {
  const forwarded = ourHeader(request, 'client-ip');
  return isIP(forwarded) ? forwarded : request.ip ?? 'unknown';
}

function limitByClient(ctx: CloudContext, name: string, limit: number, windowMs: number) {
  return (request: Request, _response: Response, next: NextFunction) => {
    try { ctx.limiter.enforce(`client:${name}:${clientKey(clientIp(request))}`, limit, windowMs); next(); } catch (error) { next(error); }
  };
}

function requireService(ctx: CloudContext) {
  return (request: Request, _response: Response, next: NextFunction) => {
    const expected = ctx.config.hosted.serviceToken;
    if (!expected) { next(new CloudError(503, 'NOT_CONFIGURED', 'Hosted mode is not configured on this server.')); return; }
    const header = request.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token || !secureEqual(token, expected)) {
      try { ctx.limiter.enforce(`ip:web-service-fail:${clientKey(request.ip)}`, 20, WINDOW_MS); } catch (error) { next(error); return; }
      next(new CloudError(401, 'UNAUTHORIZED', 'Service token missing or wrong.'));
      return;
    }
    next();
  };
}

const SIGNED_OUT = () => new CloudError(401, 'SIGNED_OUT', 'You are signed out. Sign in again.');

/** The signed-in person behind X-Manasites-Session: an unexpired, unrevoked session of a usable account. */
function requireWebSession(ctx: CloudContext, request: Request): { session: WebSessionRow; account: AccountRow; renewed: boolean } {
  const token = ourHeader(request, 'session');
  if (!/^tbw_[A-Za-z0-9_-]{20,100}$/.test(token)) throw SIGNED_OUT();
  const now = ctx.now();
  const session = ctx.db.sql.prepare('SELECT * FROM web_sessions WHERE token_hash = ?').get(sessionHash(ctx, token)) as WebSessionRow | undefined;
  if (!session || session.revoked_at != null || session.expires_at <= now) throw SIGNED_OUT();
  const account = ctx.db.accountById(session.account_id);
  if (!account) throw SIGNED_OUT();
  if (!accountUsable(account, now)) throw new CloudError(403, 'ACCOUNT_INACTIVE', 'This Manasites account is not active.');
  if (now - session.last_seen_at > 5 * 60_000) ctx.db.sql.prepare('UPDATE web_sessions SET last_seen_at = ? WHERE id = ?').run(now, session.id);
  const renewedTo = renewSession(ctx, session, now);
  return { session: renewedTo == null ? session : { ...session, expires_at: renewedTo, renewed_at: now }, account, renewed: renewedTo != null };
}

/** Credit routes name the account in the path; it must exist (the service token is the authority). */
function accountParam(ctx: CloudContext, request: Request): AccountRow {
  const account = ctx.db.accountById(String(request.params.id));
  if (!account) throw new CloudError(404, 'NOT_FOUND', 'No such account.');
  return account;
}

function refOf(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9:._-]{1,120}$/.test(value)) throw new CloudError(400, 'BAD_REQUEST', 'ref must be 1-120 letters, digits or :._-');
  return value;
}

interface SignInInvite { invite: InviteRow | null; ignored: boolean }

/** An invite code sent with a sign-in (optional). One this account already redeemed is ignored (a
 *  second sign-in from the same invite link just signs in); a bad one throws INVITE_INVALID. */
function inviteForSignIn(ctx: CloudContext, email: string, raw: unknown): SignInInvite {
  if (!hasInviteCode(raw)) return { invite: null, ignored: false };
  const known = ctx.db.accountByEmail(email);
  const normalized = normalizeCode(raw);
  const found = normalized ? inviteByCode(ctx, normalized) : null;
  if (found && known && alreadyRedeemed(ctx, found.id, known.id)) return { invite: null, ignored: true };
  return { invite: openInvite(ctx, raw), ignored: false };
}

/**
 * The second half of every web sign-in, once the address is proven (email code or Google): applies
 * the sign-up mode, creates the account (welcome credits, once per person) or redeems the invite,
 * and starts the web session.
 */
function completeSignIn(ctx: CloudContext, request: Request, email: string, { invite, ignored }: SignInInvite, rawUserAgent: unknown, proof: { method: 'email' | 'google'; loginCodeId: number | null }, remember?: boolean) {
  const existing = ctx.db.accountByEmail(email);
  // Checked after the proof (so only the address's owner learns it): a code never switches back on
  // an account an admin revoked on purpose.
  if (invite && existing?.revoked_at != null) throw invalidInvite('account_revoked');
  const mode = webSignup(ctx).mode;
  // Closed since start: the invite can't create an account now.
  if (invite && mode === 'closed') throw invalidInvite('signup_closed');
  if (!existing && !invite && mode !== 'open') {
    if (proof.method === 'email') throw new CloudError(400, 'INVALID_CODE', 'That code has expired. Ask for a new one.', { expired: true });
    throw new CloudError(403, mode === 'invite' ? 'INVITE_REQUIRED' : 'SIGNUP_CLOSED', mode === 'invite' ? 'New accounts need an invite code right now.' : 'Sign-ups are closed right now. Ask for an invite.', { mode });
  }
  const now = ctx.now();
  if (existing && !invite && !accountUsable(existing, now)) throw new CloudError(403, 'ACCOUNT_INACTIVE', 'This Manasites account is not active.');
  const userAgent = typeof rawUserAgent === 'string' ? rawUserAgent.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) : null;
  const token = newSessionToken();
  const expiresAt = now + sessionLifetimeMs(ctx, remember);
  let created = false;
  const account = ctx.db.transaction(() => {
    let target = existing;
    if (invite) {
      const redeemed = redeemInvite(ctx, invite, email, existing, now);
      target = redeemed.account;
      created = redeemed.created;
    } else if (!target) {
      target = ctx.db.createAccount(email, { plan: 'web', seats: 1, status: 'active', source: 'web' }, now);
      created = true;
      ctx.db.audit(now, 'user', 'account.created', target.id, { source: 'web', method: proof.method });
      const welcome = signupCredits(ctx).usd;
      if (welcome > 0) addCredits(ctx, target.id, welcome, { kind: 'signup', ref: `signup:${target.id}`, note: 'Welcome credits' });
    }
    ctx.db.sql.prepare('INSERT INTO web_sessions (id, token_hash, account_id, created_at, expires_at, last_seen_at, user_agent, remember) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(newId('ws'), sessionHash(ctx, token), target.id, now, expiresAt, now, userAgent, remember === true ? 1 : 0);
    if (proof.loginCodeId != null) ctx.db.sql.prepare('UPDATE login_codes SET used_at = ? WHERE id = ?').run(now, proof.loginCodeId);
    ctx.db.audit(now, 'user', 'auth.web_signed_in', target.id, { ip: clientIp(request), method: proof.method });
    return target;
  });
  const inviteResult = invite ? { applied: true, plan: account.plan, days: invite.days, accessUntil: iso(account.expires_at) } : ignored ? { applied: false, reason: 'already_redeemed' } : undefined;
  return { sessionToken: token, expiresAt: iso(expiresAt), remember: remember === true, account: webAccount(account, now), credits: creditSummary(ctx, account.id), created, ...(inviteResult ? { invite: inviteResult } : {}) };
}

export function registerWebRoutes(app: Express, ctx: CloudContext, options: { stripeFetch?: FetchLike } = {}) {
  const router = Router();
  // The transport itself (all web traffic comes from a handful of app servers): a generous cap.
  router.use(limitByIp(ctx, 'web-transport', 20_000, 5 * 60_000), requireService(ctx));
  router.use(express.json({ limit: '16kb' }));
  router.use(limitByClient(ctx, 'web', 1200, 5 * 60_000));

  router.post('/auth/start', limitByClient(ctx, 'web-auth-start', 20, WINDOW_MS), handle(async (request, response) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    if (!email) throw new CloudError(400, 'BAD_REQUEST', 'Enter a valid email address.');
    // A valid invite code lets a new email (even with sign-up closed) or an account without access
    // get a code; a bad one is refused here, before any email is sent (INVITE_INVALID + reason).
    // Sign-up closed: no code works (refused whatever the email, so it says nothing about accounts).
    const mode = webSignup(ctx).mode;
    if (hasInviteCode(body.inviteCode) && mode === 'closed') throw invalidInvite('signup_closed');
    const invite = hasInviteCode(body.inviteCode) ? openInvite(ctx, body.inviteCode) : null;
    await sendSignInCode(ctx, email, clientIp(request), invite ? { allowNew: true, allowInactive: true } : { allowNew: mode === 'open' });
    response.json({ ok: true, expiresInSec: CODE_TTL_MS / 1000, ...(invite ? { invite: { plan: invite.plan, days: invite.days } } : {}) });
  }));

  router.post('/auth/verify', limitByClient(ctx, 'web-auth-verify', 30, WINDOW_MS), handle((request, response) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    if (!email) throw new CloudError(400, 'BAD_REQUEST', 'Enter a valid email address.');
    const code = parseCode(body.code);
    ctx.limiter.enforce(`email:auth-verify:${email}`, 20, WINDOW_MS);
    // The invite code is checked before the sign-in code is spent.
    const invite = inviteForSignIn(ctx, email, body.inviteCode);
    const row = checkSignInCode(ctx, email, code);
    response.json(completeSignIn(ctx, request, email, invite, body.userAgent, { method: 'email', loginCodeId: row.id }, rememberOf(body.remember)));
  }));

  // Sign-in with an address another provider has verified (Google, on the web app server: it checks
  // the ID token's aud/iss/exp/email_verified/nonce before calling). The same sign-up rules as the
  // email code: an existing account signs in; a new one follows the sign-up mode (open, invite with
  // a valid code, closed). Only our app server can call it (service token).
  router.post('/auth/verified-email', limitByClient(ctx, 'web-auth-verified', 30, WINDOW_MS), handle((request, response) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    if (!email) throw new CloudError(400, 'BAD_REQUEST', 'Enter a valid email address.');
    if (body.provider !== 'google') throw new CloudError(400, 'BAD_REQUEST', 'provider must be google.');
    const invite = inviteForSignIn(ctx, email, body.inviteCode);
    response.json(completeSignIn(ctx, request, email, invite, body.userAgent, { method: 'google', loginCodeId: null }, rememberOf(body.remember)));
  }));

  // What the sign-in page needs to show the right sign-up path: the mode and the welcome credits.
  router.get('/signup', handle((_request, response) => {
    response.json({ mode: webSignup(ctx).mode, creditsUsd: signupCredits(ctx).usd });
  }));

  router.get('/session', handle((request, response) => {
    const { session, account, renewed } = requireWebSession(ctx, request);
    response.json({ account: webAccount(account, ctx.now()), credits: creditSummary(ctx, account.id), expiresAt: iso(session.expires_at), remember: Boolean(session.remember), renewed });
  }));

  router.post('/signout', handle((request, response) => {
    const token = ourHeader(request, 'session');
    if (token) {
      const now = ctx.now();
      const session = ctx.db.sql.prepare('SELECT * FROM web_sessions WHERE token_hash = ?').get(sessionHash(ctx, token)) as WebSessionRow | undefined;
      if (session && session.revoked_at == null) {
        ctx.db.sql.prepare('UPDATE web_sessions SET revoked_at = ? WHERE id = ?').run(now, session.id);
        ctx.db.audit(now, 'user', 'auth.web_signed_out', session.account_id, {});
      }
    }
    response.json({ ok: true });
  }));

  router.get('/accounts/:id/credits', handle((request, response) => {
    const account = accountParam(ctx, request);
    response.json({ credits: creditSummary(ctx, account.id), ledger: creditLedger(ctx, account.id, Number(request.query.limit) || 50) });
  }));

  router.post('/accounts/:id/credits/hold', handle((request, response) => {
    const account = accountParam(ctx, request);
    if (!accountUsable(account, ctx.now())) throw new CloudError(403, 'ACCOUNT_INACTIVE', 'This Manasites account is not active.');
    const body = bodyOf(request);
    const hold = placeHold(ctx, account.id, refOf(body.ref), Number(body.amountUsd), typeof body.note === 'string' ? body.note : null);
    response.json({ hold: holdView(hold), credits: creditSummary(ctx, account.id) });
  }));

  router.post('/accounts/:id/credits/settle', handle(async (request, response) => {
    const account = accountParam(ctx, request);
    const body = bodyOf(request);
    if (body.waive != null && !(WAIVE_REASONS as readonly unknown[]).includes(body.waive)) throw new CloudError(400, 'BAD_REQUEST', `waive must be one of: ${WAIVE_REASONS.join(', ')}.`);
    const hold = settleHold(ctx, account.id, refOf(body.ref), Number(body.engineUsd), (body.waive as WaiveReason | undefined) ?? null);
    // The build used credits: a saved card may top them up now (never fails the settle).
    const autoRecharge = await maybeAutoRecharge(ctx, ctx.config.stripe.secretKey ? stripeClient(ctx.config.stripe.secretKey, options.stripeFetch) : null, account.id);
    response.json({ hold: holdView(hold), credits: creditSummary(ctx, account.id), autoRecharge });
  }));

  router.post('/accounts/:id/credits/release', handle((request, response) => {
    const account = accountParam(ctx, request);
    const hold = releaseHold(ctx, account.id, refOf(bodyOf(request).ref));
    response.json({ hold: hold ? holdView(hold) : null, credits: creditSummary(ctx, account.id) });
  }));

  // In-app credit top-ups (billing/topups.ts). The account is always the signed-in one.
  const stripe = () => {
    if (!ctx.config.stripe.secretKey) throw new CloudError(503, 'NOT_CONFIGURED', "Card payments aren't open yet. Please try again later.");
    return stripeClient(ctx.config.stripe.secretKey, options.stripeFetch);
  };

  /** With a web session: also that account's test credits and whether "Manage billing" works. */
  router.get('/topups', handle((request, response) => {
    let account: AccountRow | null = null;
    if (ourHeader(request, 'session')) { try { account = requireWebSession(ctx, request).account; } catch { account = null; } }
    response.json(topupOptions(ctx, account));
  }));

  router.post('/topups', limitByClient(ctx, 'web-topup', 20, WINDOW_MS), handle(async (request, response) => {
    const { account } = requireWebSession(ctx, request);
    const body = bodyOf(request);
    const amountUsd = topupAmount(ctx, body.amountUsd);
    response.json(await startTopup(ctx, stripe(), account, amountUsd, body.startNow, body.saveCard));
  }));

  router.post('/billing-portal', limitByClient(ctx, 'web-portal', 30, WINDOW_MS), handle(async (request, response) => {
    const { account } = requireWebSession(ctx, request);
    response.json(await billingPortal(ctx, stripe(), account));
  }));

  router.get('/auto-recharge', handle((request, response) => {
    const { account } = requireWebSession(ctx, request);
    response.json(autoRechargeView(ctx, account.id));
  }));

  router.put('/auto-recharge', limitByClient(ctx, 'web-auto-recharge', 30, WINDOW_MS), handle((request, response) => {
    const { account } = requireWebSession(ctx, request);
    response.json(saveAutoRecharge(ctx, account, bodyOf(request)));
  }));

  router.post('/topups/confirm', limitByClient(ctx, 'web-topup-confirm', 60, WINDOW_MS), handle(async (request, response) => {
    const { account } = requireWebSession(ctx, request);
    const body = bodyOf(request);
    const answer = await confirmTopup(ctx, stripe(), account, body.sessionId ?? body.session_id);
    response.json({ ...answer, credits: creditSummary(ctx, account.id) });
  }));

  /** The owner's usage dashboard on the app server: every build run's AI cost, charge and margin. */
  router.get('/usage', handle((request, response) => {
    const { from, to } = usageWindow(request.query as Record<string, unknown>, ctx.now());
    response.json(usageReport(ctx, from, to));
  }));

  app.use('/v1/web', router);
}
