// /api/hosted — sign-in, account, credits and settings for the hosted web app.
//
//   GET  /me              { signedIn, account, credits, settings, demo, holds: { count, usd }, creditRequest,
//                         isOwner (super admin), role ('super_admin' | 'admin', only for console users),
//                         openCreditRequests (super admin only) }   (signedIn: false, never 401)
//   GET  /signup-info     { mode, creditsUsd, google, supportEmail }  public: the sign-in page's "Create account"
//                         copy (mode/creditsUsd null when the account service doesn't say)
//   GET  /welcome         { show, welcomeCreditsUsd, availableUsd, supportEmail }  the new-user card on Builds
//   POST /auth/start      { email, inviteCode? }        → a 6-digit code is emailed (dev: printed by the Cloud)
//   POST /auth/verify     { email, code, inviteCode?, remember? }  → sets the session cookie; { account, credits, settings }
//                         remember (the "Keep me signed in on this device" box): true = long session + lasting
//                         cookie; false = 1-day session + browser-session cookie; left out = the Cloud's default
//   GET  /invites/:code/check              → { ok, plan, days } or { ok: false, reason } (the Cloud's public check)
//   POST /auth/signout                     → ends the session (Cloud + cookie)
//   GET  /credits                          → { credits, ledger }
//   GET  /settings, PUT /settings { budgetUsd }   "Budget per build" (credits); the engine is fixed. Also
//                         availableUsd and buildBudgetUsd: what one build may really use (never more than is free)
//   GET  /admin/usage, /admin/usage.csv, PUT /admin/limits   the owner's Usage page (see below)
//   GET  /admin/app-settings, PUT /admin/app-settings { defaultBudgetUsd }   the admin Settings page's web-app part
import { Router, type NextFunction, type Request, type Response } from 'express';
import { MAX_BUDGET_USD, hostedConfig } from './config';
import { HostedCloudError, hostedCloud } from './cloud';
import { MIN_RUN_USD, defaultBudget, effectiveBudget, hostedSettings, saveDefaultBudget, saveHostedSettings } from './accounts';
import { buildSlotsView } from './build-slots';
import { clearSessionCookie, clientIp, currentAccount, forgetSession, rememberCredits, rememberOf, rememberSession, requireHostedAccount, resolveSession, sessionToken, setSessionCookie } from './session';
import type { CloudCredits } from './cloud';
import { customerView, latestRequest, openRequestCount } from './credit-requests';
import { readHolds } from './holds';
import { saveSpendLimits, spendLimitsView, usageCsv, usageDashboard, usageWindow } from './usage';
import { isSuperAdminEmail, notAvailable, roleOf } from './roles';

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);

/** A Cloud refusal, as the browser should see it (a wrong service token is our fault: 503). */
function cloudAnswer(response: Response, error: unknown) {
  if (error instanceof HostedCloudError) {
    const status = error.status === 401 && error.code === 'UNAUTHORIZED' ? 503 : error.status;
    response.status(status).json({ error: error.message, code: error.code, ...error.details });
    return;
  }
  response.status(500).json({ error: error instanceof Error ? error.message : 'Something went wrong.' });
}

/** Super admin pages (MANASITES_ADMIN_EMAILS only): anyone else, admins too, gets the unknown-route
 *  answer, as if the page didn't exist (roles.ts). Goes after requireHostedAccount. */
export function requireOwner(_request: Request, response: Response, next: NextFunction) {
  if (!isSuperAdminEmail(currentAccount(response)?.email)) { notAvailable(response); return; }
  next();
}

/** An invite code as typed ("ms-abcd efgh"), or null when it can't be one. The Cloud normalizes it. */
export function inviteCodeOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  return code && code.length <= 32 && /^[A-Za-z0-9 -]+$/.test(code) ? code : null;
}

/** Credits held by this account's running builds (owner builds hold none). */
async function holdsOf(accountId: string): Promise<{ count: number; usd: number }> {
  const holds = Object.values(await readHolds().catch(() => ({}))).filter((hold) => hold.accountId === accountId && !hold.owner);
  return { count: holds.length, usd: Math.round(holds.reduce((sum, hold) => sum + hold.amountUsd, 0) * 100) / 100 };
}

const settingsView = async (accountId: string, credits: CloudCredits | undefined) => {
  const settings = await hostedSettings(accountId);
  const build = effectiveBudget(settings.budgetUsd, credits?.availableUsd);
  return {
    ...settings, maxBudgetUsd: MAX_BUDGET_USD, markup: credits?.markup ?? null, engine: 'themebot' as const,
    /** What one build may really use now: the budget, or the free credits when they are less. */
    availableUsd: credits?.availableUsd ?? null, buildBudgetUsd: build.usd, budgetLimitedByCredits: build.clamped, minRunUsd: MIN_RUN_USD,
  };
};

export function createHostedRouter() {
  const router = Router();

  router.get('/me', handle(async (request, response) => {
    let session;
    try { session = await resolveSession(request, request.query.fresh === '1', response); }
    // cloudError = "the account service didn't answer", not "signed out": the app keeps a signed-in user in.
    catch (error) { response.json({ signedIn: false, demo: hostedConfig.demo, cloudError: error instanceof Error ? error.message : 'Manasites can’t reach its account service.' }); return; }
    if (!session) { response.json({ signedIn: false, demo: hostedConfig.demo }); return; }
    const role = await roleOf(session.account.email);
    const isOwner = role === 'super_admin';
    const [settings, holds, latest, openRequests] = await Promise.all([
      settingsView(session.account.id, session.credits), holdsOf(session.account.id), latestRequest(session.account.id).catch(() => null),
      isOwner ? openRequestCount().catch(() => 0) : Promise.resolve(undefined),
    ]);
    response.json({
      signedIn: true, demo: hostedConfig.demo, account: session.account, credits: session.credits, settings, isOwner, ...(role ? { role } : {}),
      // The credits button: what running builds hold now, and the answer to the newest credit request.
      holds, creditRequest: latest ? customerView(latest) : null, ...(openRequests !== undefined ? { openCreditRequests: openRequests } : {}),
    });
  }));

  // The sign-in page's "Create an account": which sign-up mode is on and what a new account gets.
  // Public (no session), cached 30 s. Starting credit always comes from the account service.
  router.get('/signup-info', handle(async (_request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const info = await hostedCloud.signupInfo().catch(() => null);
    response.json({ mode: info?.mode ?? null, creditsUsd: info?.creditsUsd ?? null, google: hostedConfig.google.enabled, supportEmail: hostedConfig.supportEmail });
  }));

  router.post('/auth/start', handle(async (request, response) => {
    const email = String(request.body?.email ?? '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) { response.status(422).json({ error: 'Enter a valid email address.', code: 'BAD_REQUEST' }); return; }
    const inviteCode = inviteCodeOf(request.body?.inviteCode);
    try { await hostedCloud.startSignIn(email, clientIp(request), inviteCode); response.json({ ok: true }); }
    catch (error) { cloudAnswer(response, error); }
  }));

  router.post('/auth/verify', handle(async (request, response) => {
    const email = String(request.body?.email ?? '').trim();
    const code = String(request.body?.code ?? '').replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) { response.status(400).json({ error: 'The code is the 6 digits from the email.', code: 'INVALID_CODE' }); return; }
    try {
      const remember = rememberOf(request.body?.remember);
      const answer = await hostedCloud.verifySignIn(email, code, clientIp(request), String(request.headers['user-agent'] ?? '').slice(0, 200) || null, inviteCodeOf(request.body?.inviteCode), remember);
      forgetSession(sessionToken(request)); // signing in as someone else replaces the old session here
      setSessionCookie(response, answer.sessionToken, answer.expiresAt, remember !== false);
      const account = { id: answer.account.id, email: answer.account.email, plan: answer.account.plan };
      rememberSession(answer.sessionToken, account, answer.credits);
      response.json({ account, credits: answer.credits, settings: await settingsView(account.id, answer.credits) });
    } catch (error) { cloudAnswer(response, error); }
  }));

  // The sign-in page checks an invite code as it is typed. The browser may only talk to this app
  // (CSP connect-src 'self'), so the check goes through here to the Cloud's public route.
  router.get('/invites/:code/check', handle(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const code = inviteCodeOf(String(request.params.code ?? ''));
    if (!code) { response.json({ ok: false, reason: 'unknown' }); return; }
    const answer = await hostedCloud.checkInvite(code, clientIp(request));
    response.status(answer.ok === undefined ? 503 : 200).json(answer);
  }));

  router.post('/auth/signout', handle(async (request, response) => {
    const token = sessionToken(request);
    if (token) await hostedCloud.signOut(token).catch(() => { /* the cookie goes anyway */ });
    forgetSession(token);
    clearSessionCookie(response);
    response.status(204).end();
  }));

  router.get('/credits', requireHostedAccount, handle(async (_request, response) => {
    const account = currentAccount(response)!;
    try {
      const answer = await hostedCloud.credits(account.id, 30);
      rememberCredits(account.id, answer.credits);
      response.json(answer);
    } catch (error) { cloudAnswer(response, error); }
  }));

  // The welcome card on Builds, for an account on the free web plan that never bought credits:
  // its welcome credits (from its own ledger), what is free now, and where to ask for more.
  router.get('/welcome', requireHostedAccount, handle(async (_request, response) => {
    const account = currentAccount(response)!;
    response.setHeader('Cache-Control', 'no-store');
    try {
      const answer = await hostedCloud.credits(account.id, 100);
      rememberCredits(account.id, answer.credits);
      const bought = answer.ledger.some((entry) => entry.kind === 'purchase');
      const welcome = answer.ledger.filter((entry) => entry.kind === 'signup').reduce((sum, entry) => sum + entry.amountUsd, 0);
      const paidPlan = account.plan != null && account.plan !== 'web';
      response.json({ show: !bought && !paidPlan, welcomeCreditsUsd: welcome > 0 ? Math.round(welcome * 100) / 100 : null, availableUsd: answer.credits.availableUsd, supportEmail: hostedConfig.supportEmail });
    } catch (error) { cloudAnswer(response, error); }
  }));

  router.get('/settings', requireHostedAccount, handle(async (_request, response) => {
    const account = currentAccount(response)!;
    response.json(await settingsView(account.id, response.locals.credits as CloudCredits | undefined));
  }));

  router.put('/settings', requireHostedAccount, handle(async (request, response) => {
    const account = currentAccount(response)!;
    const budget = Number(request.body?.budgetUsd);
    if (!Number.isFinite(budget) || budget < 1 || budget > MAX_BUDGET_USD) { response.status(422).json({ error: `Budget per build must be between $1 and $${MAX_BUDGET_USD}.` }); return; }
    await saveHostedSettings(account.id, { budgetUsd: budget });
    response.json(await settingsView(account.id, response.locals.credits as CloudCredits | undefined));
  }));

  // ---- the owner's Usage page (MANASITES_ADMIN_EMAILS only) -------------------------------------
  //   GET /admin/usage?from=&to=   everything the page shows (usage.ts usageDashboard)
  //   GET /admin/usage.csv         every AI call in the window, one row per priced response
  //   PUT /admin/limits            { dailyUsd, monthlyUsd } (null = no limit)
  router.get('/admin/usage', requireHostedAccount, requireOwner, handle(async (request, response) => {
    const window = usageWindow(request.query as Record<string, unknown>);
    if (!window) { response.status(422).json({ error: 'from and to must be dates like 2026-10-20, at most 400 days apart.' }); return; }
    response.setHeader('Cache-Control', 'no-store');
    response.json(await usageDashboard(window.from, window.to));
  }));
  router.get('/admin/usage.csv', requireHostedAccount, requireOwner, handle(async (request, response) => {
    const window = usageWindow(request.query as Record<string, unknown>);
    if (!window) { response.status(422).json({ error: 'from and to must be dates like 2026-10-20.' }); return; }
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="ai-usage-${new Date(window.from).toISOString().slice(0, 10)}.csv"`);
    response.send(await usageCsv(window.from, window.to));
  }));
  router.put('/admin/limits', requireHostedAccount, requireOwner, handle(async (request, response) => {
    response.json({ limits: await saveSpendLimits({ dailyUsd: request.body?.dailyUsd, monthlyUsd: request.body?.monthlyUsd }) });
  }));

  // ---- the admin Settings page, web-app part (MANASITES_ADMIN_EMAILS only) ----------------------
  //   GET /admin/app-settings → { limits: { dailyUsd, monthlyUsd, source, env }, defaultBudgetUsd,
  //       defaultBudgetSource, envDefaultBudgetUsd, maxBudgetUsd, concurrency, concurrencyFromEnv }
  //       (concurrency: builds the server runs at the same time, set on Admin → AI engine; build-slots.ts)
  //   PUT /admin/app-settings { defaultBudgetUsd: 1-500 | null }   null = back to MANASITES_HOSTED_BUDGET_USD
  // The AI caps are saved with PUT /admin/limits. Builds at the same time is read-only here (Admin → AI engine sets it).
  const appSettings = async () => {
    const [limits, budget, slots] = await Promise.all([spendLimitsView(), defaultBudget(), buildSlotsView()]);
    return {
      limits, defaultBudgetUsd: budget.usd, defaultBudgetSource: budget.source, envDefaultBudgetUsd: hostedConfig.defaultBudgetUsd, maxBudgetUsd: MAX_BUDGET_USD,
      concurrency: slots.server.value, concurrencyFromEnv: slots.server.source === 'env',
    };
  };
  router.get('/admin/app-settings', requireHostedAccount, requireOwner, handle(async (_request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.json(await appSettings());
  }));
  router.put('/admin/app-settings', requireHostedAccount, requireOwner, handle(async (request, response) => {
    const raw = request.body?.defaultBudgetUsd;
    if (raw !== undefined) {
      const amount = raw === null ? null : Number(raw);
      if (amount !== null && (raw === '' || typeof raw === 'boolean' || !Number.isFinite(amount) || amount < 1 || amount > MAX_BUDGET_USD)) {
        response.status(422).json({ error: `Default budget per build must be between $1 and $${MAX_BUDGET_USD}.` });
        return;
      }
      await saveDefaultBudget(amount);
    }
    response.json(await appSettings());
  }));

  return router;
}
