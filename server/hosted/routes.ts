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
//   GET  /topups, POST /topups { amountUsd, startNow, saveCard? }, POST /topups/confirm { sessionId }   Add credits
//                         (GET also says testMode, testLimitUsd, testBoughtUsd and billing for this account)
//   POST /billing-portal                   → { url }  "Manage billing": Stripe's customer portal (409 NO_BILLING
//                         when the account never paid by card)
//   GET  /auto-recharge, PUT /auto-recharge { enabled, lowUsd, targetUsd, consent, removeCard }   auto-recharge
//   GET  /quote?pages=N                    → the credit estimate on the review step (quote.ts)
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { MAX_BUDGET_USD, hostedConfig } from './config';
import { HostedCloudError, hostedCloud } from './cloud';
import { MIN_RUN_USD, accountIntakeRoot, defaultBudget, effectiveBudget, hostedSettings, saveDefaultBudget, saveHostedSettings, startingBudgetChosen } from './accounts';
import { buildSlotsView } from './build-slots';
import { clearSessionCookie, clientIp, currentAccount, forgetSession, rememberCredits, rememberOf, rememberSession, requireHostedAccount, resolveSession, sessionToken, setSessionCookie } from './session';
import type { CloudCredits } from './cloud';
import { customerView, latestRequest, openRequestCount } from './credit-requests';
import { holdFor, readCharges, readHolds, writeBudget } from './holds';
import { jobBudget, runSpentUsd } from './billing';
import { db } from '../db';
import { saveSpendLimits, spendLimitsView, usageCsv, usageDashboard, usageWindow } from './usage';
import { isSuperAdminEmail, notAvailable, roleOf } from './roles';
import { estimateFor, quoteFrom } from './quote';
import { estimateSettings, featuresOf, saveEstimateSettings } from './estimate-flow';
import { calibration, estimateFactors } from './calibration';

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

/** Credits held by this account's running builds (owner builds hold none), and how much of the
 *  hold those runs have used so far (`spentUsd`: the credits card counts only that as gone, owner 2026-12-09). */
async function holdsOf(accountId: string): Promise<{ count: number; usd: number; spentUsd: number }> {
  const entries = Object.entries(await readHolds().catch(() => ({}))).filter(([, hold]) => hold.accountId === accountId && !hold.owner);
  const spent = await Promise.all(entries.map(([jobId, hold]) => runSpentUsd(jobId, hold)));
  const cents = (value: number) => Math.round(value * 100) / 100;
  return { count: entries.length, usd: cents(entries.reduce((sum, [, hold]) => sum + hold.amountUsd, 0)), spentUsd: cents(spent.reduce((sum, value) => sum + value, 0)) };
}

const settingsView = async (accountId: string, credits: CloudCredits | undefined) => {
  const [settings, chosen, estimateMode] = await Promise.all([hostedSettings(accountId), startingBudgetChosen(accountId), estimateSettings()]);
  const build = effectiveBudget(settings.budgetUsd, credits?.availableUsd);
  return {
    /** The cost estimate's switches (estimate-flow.ts): with autoBudget the customer picks no budget. */
    estimateMode,
    ...settings, maxBudgetUsd: MAX_BUDGET_USD, markup: credits?.markup ?? null, engine: 'manasites' as const,
    /** The owner of the account chose the starting budget (Settings before 2026-12-08, or the pop-up's box). */
    budgetChosen: chosen,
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

  // Add credits (Stripe top-ups through the Cloud, cloud/src/billing/topups.ts). The Cloud binds the
  // purchase to the signed-in session, so the account can't be chosen here or in the browser.
  router.get('/topups', requireHostedAccount, handle(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    try { response.json(await hostedCloud.topupOptions(sessionToken(request))); } catch (error) { cloudAnswer(response, error); }
  }));

  router.post('/topups', requireHostedAccount, handle(async (request, response) => {
    const token = sessionToken(request);
    if (!token) { response.status(401).json({ error: 'You are signed out. Sign in again.', code: 'SIGNED_OUT' }); return; }
    const amountUsd = Number(request.body?.amountUsd);
    try { response.json(await hostedCloud.startTopup(token, amountUsd, request.body?.startNow === true, clientIp(request), request.body?.saveCard === true)); } catch (error) { cloudAnswer(response, error); }
  }));

  router.post('/topups/confirm', requireHostedAccount, handle(async (request, response) => {
    const account = currentAccount(response)!;
    const token = sessionToken(request);
    const sessionId = typeof request.body?.sessionId === 'string' ? request.body.sessionId : '';
    if (!token) { response.status(401).json({ error: 'You are signed out. Sign in again.', code: 'SIGNED_OUT' }); return; }
    try {
      const answer = await hostedCloud.confirmTopup(token, sessionId, clientIp(request));
      rememberCredits(account.id, answer.credits); // the credits pill shows the new balance at once
      response.json(answer);
    } catch (error) { cloudAnswer(response, error); }
  }));

  // "Manage billing" (Settings): Stripe's customer portal for cards, invoices and plans, back to
  // Settings. Desktop-plan subscribers reach it here too: they sign in with the email they paid with.
  router.post('/billing-portal', requireHostedAccount, handle(async (request, response) => {
    const token = sessionToken(request);
    if (!token) { response.status(401).json({ error: 'You are signed out. Sign in again.', code: 'SIGNED_OUT' }); return; }
    try { response.json(await hostedCloud.billingPortal(token, clientIp(request))); } catch (error) { cloudAnswer(response, error); }
  }));

  // Auto-recharge (Settings → Credits): the card saved with a top-up pays when free credits fall
  // below the low mark after a build (cloud/src/billing/auto-recharge.ts).
  router.get('/auto-recharge', requireHostedAccount, handle(async (request, response) => {
    const token = sessionToken(request);
    response.setHeader('Cache-Control', 'no-store');
    if (!token) { response.status(401).json({ error: 'You are signed out. Sign in again.', code: 'SIGNED_OUT' }); return; }
    try { response.json(await hostedCloud.autoRecharge(token)); } catch (error) { cloudAnswer(response, error); }
  }));

  router.put('/auto-recharge', requireHostedAccount, handle(async (request, response) => {
    const token = sessionToken(request);
    if (!token) { response.status(401).json({ error: 'You are signed out. Sign in again.', code: 'SIGNED_OUT' }); return; }
    const body = (request.body ?? {}) as Record<string, unknown>;
    const pick = {
      ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
      ...(body.lowUsd !== undefined ? { lowUsd: Number(body.lowUsd) } : {}),
      ...(body.targetUsd !== undefined ? { targetUsd: Number(body.targetUsd) } : {}),
      ...(body.consent === true ? { consent: true } : {}),
      ...(body.removeCard === true ? { removeCard: true } : {}),
    };
    try { response.json(await hostedCloud.saveAutoRecharge(token, pick, clientIp(request))); } catch (error) { cloudAnswer(response, error); }
  }));

  // The credit estimate before "Start build" (quote.ts): credits only, never AI prices.
  router.get('/quote', requireHostedAccount, handle(async (request, response) => {
    const account = currentAccount(response)!;
    // ?intake=<upload id>: the upload's own zip scan (intake.json, in this account's folder only).
    // ?pages=N: a page count only. Neither: a typical site (quote.ts TYPICAL_PAGES).
    const intake = typeof request.query.intake === 'string' && /^[0-9a-f-]{36}$/i.test(request.query.intake) ? request.query.intake : null;
    const pagesRaw = request.query.pages;
    const pages = pagesRaw === undefined || pagesRaw === '' ? null : Number(pagesRaw);
    if (pages !== null && (!Number.isFinite(pages) || pages < 1)) { response.status(400).json({ error: 'Say how many pages the website has.', code: 'BAD_REQUEST' }); return; }
    const credits = response.locals.credits as CloudCredits | undefined;
    const view = await settingsView(account.id, credits);
    // The "Cost and budget" pop-up asks about the budget it shows (?budget=), else the starting budget.
    const asked = Number(request.query.budget);
    const runBudget = Number.isFinite(asked) && asked >= 1 && asked <= MAX_BUDGET_USD ? effectiveBudget(asked, credits?.availableUsd).usd : view.buildBudgetUsd;
    const features = intake ? await featuresOf(path.join(accountIntakeRoot(account.id), intake, 'react_files')).catch(() => null) : null;
    const estimate = estimateFor({ features, pages }, credits?.markup ?? 2, await estimateFactors());
    response.setHeader('Cache-Control', 'no-store');
    response.json(quoteFrom(estimate, runBudget, view.availableUsd));
  }));

  // The welcome card on Builds, for an account on the free web plan that never bought credits:
  // its welcome credits (from its own ledger), what is free now, and where to get more (canBuy: card
  // payments are on).
  router.get('/welcome', requireHostedAccount, handle(async (_request, response) => {
    const account = currentAccount(response)!;
    response.setHeader('Cache-Control', 'no-store');
    try {
      const [answer, topups] = await Promise.all([hostedCloud.credits(account.id, 100), hostedCloud.topupOptions().catch(() => null)]);
      rememberCredits(account.id, answer.credits);
      const bought = answer.ledger.some((entry) => entry.kind === 'purchase');
      const welcome = answer.ledger.filter((entry) => entry.kind === 'signup').reduce((sum, entry) => sum + entry.amountUsd, 0);
      const paidPlan = account.plan != null && account.plan !== 'web';
      response.json({ show: !bought && !paidPlan, welcomeCreditsUsd: welcome > 0 ? Math.round(welcome * 100) / 100 : null, availableUsd: answer.credits.availableUsd, supportEmail: hostedConfig.supportEmail, canBuy: topups?.enabled === true });
    } catch (error) { cloudAnswer(response, error); }
  }));

  // A build's own budget (the "Cost and budget" pop-up on a Draft's Start, on "stopped at its budget",
  // on "could not start" and on the cost meter). While a run holds credits, that run keeps its hold:
  // the new budget applies from the next run (appliesNextRun).
  router.put('/jobs/:id/budget', requireHostedAccount, handle(async (request, response) => {
    const account = currentAccount(response)!;
    const job = await db.getFactoryJob(String(request.params.id));
    if (!job || job.account_id !== account.id) { response.status(404).json({ error: 'No such build.', code: 'NOT_FOUND' }); return; }
    const budget = Number(request.body?.budgetUsd);
    if (!Number.isFinite(budget) || budget < 1 || budget > MAX_BUDGET_USD) { response.status(422).json({ error: `A build's budget must be between $1 and $${MAX_BUDGET_USD}.`, code: 'BAD_BUDGET' }); return; }
    const running = Boolean(await holdFor(job.id));
    const charged = (await readCharges())[job.id]?.totalUsd ?? 0;
    const rounded = Math.round(budget * 100) / 100;
    if (rounded - charged < MIN_RUN_USD) {
      response.status(422).json({ error: `This build has used $${charged.toFixed(2)}. Pick at least $${(Math.ceil((charged + MIN_RUN_USD) * 100) / 100).toFixed(2)} so it can carry on.`, code: 'BUDGET_TOO_LOW', chargedUsd: charged });
      return;
    }
    await writeBudget(job.id, rounded);
    if (request.body?.rememberBudget === true) await saveHostedSettings(account.id, { budgetUsd: rounded });
    response.json({ budgetUsd: await jobBudget(job), chargedUsd: charged, leftUsd: Math.round((rounded - charged) * 100) / 100, appliesNextRun: running });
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
  //   PUT /admin/app-settings { defaultBudgetUsd: 1-500 | null, estimate: { autoBudget?, promise? } }
  //       null budget = back to MANASITES_HOSTED_BUDGET_USD; estimate = the cost estimate's switches
  //       (estimate-flow.ts: phase 3 "budget from the estimate", phase 4 "at most is a promise")
  //   GET /admin/estimates → the estimate's calibration: real ÷ estimate per build and site, alerts (calibration.ts)
  // The AI caps are saved with PUT /admin/limits. Builds at the same time is read-only here (Admin → AI engine sets it).
  const appSettings = async () => {
    const [limits, budget, slots, estimate] = await Promise.all([spendLimitsView(), defaultBudget(), buildSlotsView(), estimateSettings()]);
    return {
      limits, defaultBudgetUsd: budget.usd, defaultBudgetSource: budget.source, envDefaultBudgetUsd: hostedConfig.defaultBudgetUsd, maxBudgetUsd: MAX_BUDGET_USD,
      concurrency: slots.server.value, concurrencyFromEnv: slots.server.source === 'env', estimate,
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
    const estimate = request.body?.estimate as { autoBudget?: unknown; promise?: unknown } | undefined;
    if (estimate !== undefined) {
      const flag = (value: unknown) => (value === undefined ? undefined : value === true ? true : value === false ? false : null);
      const autoBudget = flag(estimate?.autoBudget);
      const promise = flag(estimate?.promise);
      if (autoBudget === null || promise === null) { response.status(422).json({ error: 'The estimate switches are on or off (true or false).' }); return; }
      await saveEstimateSettings({ ...(autoBudget !== undefined ? { autoBudget } : {}), ...(promise !== undefined ? { promise } : {}) });
    }
    response.json(await appSettings());
  }));
  router.get('/admin/estimates', requireHostedAccount, requireOwner, handle(async (_request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.json(await calibration());
  }));

  return router;
}
