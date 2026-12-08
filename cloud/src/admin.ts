// Operator API (Authorization: Bearer ADMIN_TOKEN): accounts and their devices, comp/test
// accounts, revoke/restore, freeing a seat, billing conflicts (another purchase under an account's
// email, held by the webhook), and settings (minimum app version, variant seats, the Stripe catalog,
// web sign-up mode and welcome credits). GET /settings never returns a secret: Stripe, mail and the
// tokens appear only as words (test/live/missing, set/missing).
// The admin console routes (customers, purchases, invites, downloads, activity) are in
// src/admin-console.ts. X-Admin-Email (the owner signed in to the web app) is the actor: it must be
// a valid email of at most 200 characters, and writes record it as `by` in the audit detail.
import { Router, type NextFunction, type Request, type Response } from 'express';
import { actorOf, readDownloads, registerConsoleRoutes } from './admin-console';
import { accountUsable, desktopIncluded } from './accounts';
import { CloudError, bodyOf, handle, iso, normalizeEmail, type CloudContext } from './context';
import type { AccountPatch, AccountRow } from './db';
import { ACTIVE_WINDOW_MS, HEARTBEAT_INTERVAL_MS, deviceActive, minAppVersion, signOutDevice } from './devices';
import { requireAdmin } from './middleware';
import { PASS_TTL_SEC } from './passes';
import { limitByIp } from './rate-limit';
import { recordSecurityEvent } from './security/events';
import { isVersion } from './version';
import { accountsWithConflicts, conflictView, openConflicts, productAllowlist, resolveConflict } from './webhooks';
import { autoRechargeView, heldTestPayments, keyMode, mergeCatalogs, parseCatalog, refundTopup, stripeCatalog, stripeClient, stripeTestMode, testCleanup, topupPurchases, type FetchLike } from './billing';
import { addCredits, creditLedger, creditMarkup, creditSummary, disputedPayment, testCreditsNetMicros, toUsd, usageCsv, usageReport, usageWindow, variantCredits } from './credits';
import { MAX_SIGNUP_CREDITS_USD, isWebSignupMode, signupCredits, webSignup, WEB_SIGNUP_MODES } from './signup';

export function adminAccount(ctx: CloudContext, account: AccountRow) {
  const now = ctx.now();
  return {
    id: account.id, email: account.email, plan: account.plan, seats: account.seats,
    status: account.status, usable: accountUsable(account, now), desktop: desktopIncluded(account), expiresAt: iso(account.expires_at), source: account.source,
    lemonSqueezy: { customerId: account.ls_customer_id, subscriptionId: account.ls_subscription_id, orderId: account.ls_order_id, variantId: account.ls_variant_id, status: account.ls_status },
    /** sessionId: the checkout the plan came from (a one-time license follows it); paidThrough: last paid period end. */
    stripe: { customerId: account.stripe_customer_id, subscriptionId: account.stripe_subscription_id, sessionId: account.stripe_session_id, priceId: account.stripe_price_id, status: account.stripe_status, paidThrough: iso(account.stripe_period_end) },
    /** Other purchases under this email that still give access but the account doesn't follow. */
    billingConflicts: openConflicts(ctx, account, now).map(conflictView),
    /** Hosted-mode credits (USD): balance, what running builds hold, what is free; testUsd: test-mode credits on it (Stripe test pilot). */
    credits: { ...creditSummary(ctx, account.id), testUsd: toUsd(testCreditsNetMicros(ctx, account.id)) },
    /** Auto-recharge: on/off, the low mark, the refill target and the saved card (brand, last 4, country). */
    autoRecharge: autoRechargeView(ctx, account.id),
    createdAt: iso(account.created_at), updatedAt: iso(account.updated_at),
    devices: ctx.db.devicesForAccount(account.id).map((device) => ({
      id: device.id, name: device.name, platform: device.platform, appVersion: device.app_version,
      active: deviceActive(device, now), signedOut: device.signed_out_at != null,
      lastSeen: iso(device.last_seen_at || null), createdAt: iso(device.created_at), passesIssued: device.passes_issued,
    })),
  };
}

function parseExpiry(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const parsed = Date.parse(String(value));
  if (!Number.isFinite(parsed)) throw new CloudError(400, 'BAD_REQUEST', 'expiresAt must be an ISO date or null.');
  return parsed;
}

function parseSeats(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  const seats = Number(value);
  if (!Number.isInteger(seats) || seats < 1 || seats > 1000) throw new CloudError(400, 'BAD_REQUEST', 'seats must be a whole number from 1 to 1000.');
  return seats;
}

/** X-Admin-Email → response.locals.adminBy (absent: 'admin'; present but not an email: 400). */
function adminActor(request: Request, response: Response, next: NextFunction) {
  const raw = request.header('x-admin-email');
  if (raw === undefined) { next(); return; }
  const email = raw.length <= 200 ? normalizeEmail(raw) : null;
  if (!email || email.length > 200) { next(new CloudError(400, 'BAD_REQUEST', 'X-Admin-Email must be a valid email address of at most 200 characters.')); return; }
  response.locals.adminBy = email;
  next();
}

export function adminRouter(ctx: CloudContext, options: { stripeFetch?: FetchLike } = {}) {
  const router = Router();
  router.use(limitByIp(ctx, 'admin', 120, 60_000), requireAdmin(ctx), adminActor);

  const accountOr404 = (id: string) => {
    const account = ctx.db.accountById(id);
    if (!account) throw new CloudError(404, 'NOT_FOUND', 'No such account.');
    return account;
  };

  /** GET /v1/admin/accounts[?email=] → { accounts: [...] } with each account's devices. */
  router.get('/accounts', handle((request, response) => {
    const email = typeof request.query.email === 'string' ? normalizeEmail(request.query.email) : null;
    const rows = email ? [ctx.db.accountByEmail(email)].filter((row): row is AccountRow => row != null) : ctx.db.listAccounts();
    response.json({ accounts: rows.map((row) => adminAccount(ctx, row)) });
  }));

  /** POST /v1/admin/accounts { email, plan?, seats?, expiresAt? } — creates, or updates by email. */
  router.post('/accounts', handle((request, response) => {
    const body = bodyOf(request);
    const email = normalizeEmail(body.email);
    if (!email) throw new CloudError(400, 'BAD_REQUEST', 'A valid email is required.');
    const plan = body.plan === undefined ? undefined : String(body.plan).trim().slice(0, 60);
    if (plan === '') throw new CloudError(400, 'BAD_REQUEST', 'plan cannot be empty.');
    const patch: AccountPatch = { plan, seats: parseSeats(body.seats), expires_at: parseExpiry(body.expiresAt) };
    const now = ctx.now();
    const existing = ctx.db.accountByEmail(email);
    const account = existing
      ? ctx.db.updateAccount(existing.id, patch, now)
      : ctx.db.createAccount(email, { source: 'admin', status: 'active', ...patch }, now);
    ctx.db.audit(now, 'admin', existing ? 'account.updated' : 'account.created', account.id, { plan: account.plan, seats: account.seats, expiresAt: iso(account.expires_at), by: actorOf(response) });
    response.status(existing ? 200 : 201).json({ account: adminAccount(ctx, account) });
  }));

  /** Revoked accounts are refused at the next heartbeat (devices stay signed in for a restore). */
  router.post('/accounts/:id/revoke', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const now = ctx.now();
    const updated = ctx.db.updateAccount(account.id, { status: 'inactive', revoked_at: now, revoked_by: actorOf(response) }, now);
    ctx.db.audit(now, 'admin', 'account.revoked', account.id, { by: actorOf(response) });
    response.json({ account: adminAccount(ctx, updated) });
  }));

  router.post('/accounts/:id/restore', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const now = ctx.now();
    const updated = ctx.db.updateAccount(account.id, { status: 'active', revoked_at: null, revoked_by: null }, now);
    ctx.db.audit(now, 'admin', 'account.restored', account.id, { by: actorOf(response) });
    response.json({ account: adminAccount(ctx, updated) });
  }));

  /** GET /v1/admin/billing-conflicts → { accounts: [...] } — accounts with a held purchase to decide on. */
  router.get('/billing-conflicts', handle((_request, response) => {
    response.json({ accounts: accountsWithConflicts(ctx).map((row) => adminAccount(ctx, row)) });
  }));

  /**
   * POST /v1/admin/accounts/:id/billing-conflicts { source: "subscription:<id>" | "order:<id>", action: "adopt" | "dismiss" }
   * adopt: the account follows that purchase from now on (its last recorded state). dismiss: keep the
   * account as it is and stop listing that purchase.
   */
  router.post('/accounts/:id/billing-conflicts', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const body = bodyOf(request);
    if (typeof body.source !== 'string' || !/^(subscription|order):.+$/.test(body.source)) throw new CloudError(400, 'BAD_REQUEST', 'source must look like "subscription:<id>" or "order:<id>".');
    if (body.action !== 'adopt' && body.action !== 'dismiss') throw new CloudError(400, 'BAD_REQUEST', 'action must be "adopt" or "dismiss".');
    response.json({ account: adminAccount(ctx, resolveConflict(ctx, account, body.source, body.action)) });
  }));

  /** GET /v1/admin/accounts/:id/credits → { credits, ledger } (hosted mode). */
  router.get('/accounts/:id/credits', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    response.json({ credits: creditSummary(ctx, account.id), ledger: creditLedger(ctx, account.id, Number(request.query.limit) || 100) });
  }));

  /**
   * POST /v1/admin/accounts/:id/credits { amountUsd, note?, ref? } — grants credits (negative = takes
   * them back, e.g. a goodwill grant made by mistake). Up to $10,000 per call. With a ref (1-120 of
   * A-Z a-z 0-9 : . _ -; the web app sends `credit-request:<id>`) the grant is applied once: a repeat
   * (a retried approve) changes nothing and answers duplicate: true.
   */
  router.post('/accounts/:id/credits', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const body = bodyOf(request);
    const amount = Number(body.amountUsd);
    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 10_000) throw new CloudError(400, 'BAD_REQUEST', 'amountUsd must be a non-zero number of dollars, at most 10000.');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : null;
    if (body.ref !== undefined && body.ref !== null && (typeof body.ref !== 'string' || !/^[A-Za-z0-9:._-]{1,120}$/.test(body.ref))) throw new CloudError(400, 'BAD_REQUEST', 'ref must be 1-120 letters, digits or :._-');
    const ref = typeof body.ref === 'string' ? `admin:${body.ref}` : null;
    const now = ctx.now();
    const applied = addCredits(ctx, account.id, amount, { kind: amount > 0 ? 'grant' : 'adjust', ref, note: note || (amount > 0 ? 'Credits added by Manasites' : 'Credits adjusted by Manasites') });
    if (applied) ctx.db.audit(now, 'admin', 'credits.granted', account.id, { amountUsd: Math.round(amount * 100) / 100, note, ref, by: actorOf(response) });
    response.json({ credits: creditSummary(ctx, account.id), ledger: creditLedger(ctx, account.id, 20), duplicate: !applied });
  }));

  /** GET /v1/admin/accounts/:id/topups → { purchases: [{ sessionId, creditsUsd, takenBackUsd, refundableUsd, status, at }], paused } */
  router.get('/accounts/:id/topups', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    response.json({ purchases: topupPurchases(ctx, account.id), paused: disputedPayment(ctx, account.id) != null });
  }));

  /**
   * POST /v1/admin/accounts/:id/topups/:session/refund { amountUsd? } — refunds unused credits of one
   * credit purchase to the card (all that is refundable, or amountUsd of credits). billing/topups.ts.
   */
  router.post('/accounts/:id/topups/:session/refund', handle(async (request, response) => {
    const account = accountOr404(String(request.params.id));
    if (!ctx.config.stripe.secretKey) throw new CloudError(503, 'NOT_CONFIGURED', 'Stripe is not configured on this server.');
    const raw = bodyOf(request).amountUsd;
    const requested = raw === undefined || raw === null || raw === '' ? null : Number(raw);
    response.json(await refundTopup(ctx, stripeClient(ctx.config.stripe.secretKey, options.stripeFetch), account.id, String(request.params.session), requested, actorOf(response)));
  }));

  /**
   * GET /v1/admin/billing/test-held → { testMode, held: [{ session, email, item, reason, at, accountId, applied }] }:
   * test-mode payments not applied (D1 test credit limit, D4 no account for the email), newest first.
   */
  router.get('/billing/test-held', handle((_request, response) => {
    response.json({ testMode: stripeTestMode(ctx), held: heldTestPayments(ctx) });
  }));

  /**
   * POST /v1/admin/billing/test-cleanup { dryRun?: true, confirm?, sendEmails? } — the go-live clean-up
   * of the Stripe test pilot (D3, billing/test-cleanup.ts). dryRun (the default) only reports what
   * would change, with a draft email per pilot. dryRun: false needs confirm: "remove test data".
   */
  router.post('/billing/test-cleanup', handle(async (request, response) => {
    response.json(await testCleanup(ctx, bodyOf(request), actorOf(response)));
  }));

  /**
   * POST /v1/admin/accounts/:id/clear-dispute — ends the pause a disputed card payment put on the
   * account's top-ups and new builds (after a lost dispute the owner decides). The credits stay taken back.
   */
  router.post('/accounts/:id/clear-dispute', handle((request, response) => {
    const account = accountOr404(String(request.params.id));
    const now = ctx.now();
    const cleared = Number(ctx.db.sql.prepare("UPDATE stripe_checkouts SET reversed_reason = 'disputed, cleared by admin' WHERE account_id = ? AND reversed_reason = 'disputed'").run(account.id).changes);
    if (cleared) ctx.db.audit(now, 'admin', 'credits.dispute_cleared', account.id, { payments: cleared, by: actorOf(response) });
    response.json({ cleared, paused: disputedPayment(ctx, account.id) != null });
  }));

  /**
   * GET /v1/admin/usage?from=YYYY-MM-DD&to=YYYY-MM-DD[&format=csv]: every build run in the window
   * (UTC days, `to` inclusive; default this month so far) with its real AI cost, what it charged and
   * the margin, plus totals by day and by account and the credits added. CSV: one row per run.
   */
  router.get('/usage', handle((request, response) => {
    const { from, to } = usageWindow(request.query as Record<string, unknown>, ctx.now());
    const report = usageReport(ctx, from, to);
    if (request.query.format === 'csv') { response.setHeader('Content-Type', 'text/csv; charset=utf-8'); response.send(usageCsv(report)); return; }
    response.json(report);
  }));

  /** Signs a device out (frees its seat now); that computer must sign in again. */
  router.post('/devices/:id/release', handle((request, response) => {
    const device = ctx.db.deviceById(String(request.params.id));
    if (!device) throw new CloudError(404, 'NOT_FOUND', 'No such device.');
    signOutDevice(ctx, device, 'admin', actorOf(response));
    recordSecurityEvent(ctx, { kind: 'admin_release', accountId: device.account_id, deviceId: device.id, ip: request.ip, fingerprintHash: device.fingerprint_hash });
    response.json({ ok: true });
  }));

  const settings = () => {
    let variantSeats: Record<string, number> = {};
    try { variantSeats = JSON.parse(ctx.db.getSetting('variantSeats') ?? '{}') as Record<string, number>; } catch { variantSeats = {}; }
    const source = (key: string) => (ctx.db.getSetting(key) == null ? 'env' : 'admin');
    const signup = webSignup(ctx);
    const welcome = signupCredits(ctx);
    const s = ctx.config.stripe;
    const mode = s.secretKey ? keyMode(s.secretKey) : null;
    return {
      // ---- the admin console's Settings page (everything it shows; no secret values) ----
      minAppVersionSource: source('minAppVersion'), envMinAppVersion: ctx.config.minAppVersion,
      creditMarkupSource: source('creditMarkup'), envCreditMarkup: ctx.config.hosted.markup,
      webSignup: signup.mode, webSignupSource: signup.source, envWebSignup: ctx.config.hosted.signup,
      signupCreditsUsd: welcome.usd, signupCreditsSource: welcome.source, envSignupCreditsUsd: ctx.config.hosted.signupCreditsUsd,
      downloads: readDownloads(ctx),
      /** The Stripe catalog in force, one row per key (price ids are not secret). */
      catalog: Object.values(stripeCatalog(ctx).catalog).sort((a, b) => a.key.localeCompare(b.key)).map((item) => ({
        key: item.key, kind: item.kind, plan: item.plan ?? null, seats: item.seats ?? null, days: item.days ?? null, creditsUsd: item.creditsUsd ?? null, priceId: item.price,
      })),
      /** Words only: is a key there and which mode, is the webhook secret there. */
      stripeStatus: {
        secretKey: !s.secretKey ? 'missing' : mode ?? 'invalid',
        webhookSecret: s.webhookSecrets.length > 0 ? 'set' : 'missing',
        allowTestMode: !ctx.config.production || s.allowTestMode,
      },
      /** The sender address as configured (MAIL_FROM); sending: 'email' with a Resend key, else 'console' (dev). */
      mail: { from: ctx.config.mail.from, sending: ctx.config.mail.resendApiKey ? 'email' : 'console' },
      /** Fixed in code (read-only on the page). */
      timings: { heartbeatMinutes: HEARTBEAT_INTERVAL_MS / 60_000, passMinutes: PASS_TTL_SEC / 60, seatReleaseMinutes: ACTIVE_WINDOW_MS / 60_000 },
      // ---- older fields (the command-line admin and tests use them) ----
      minAppVersion: minAppVersion(ctx), variantSeats, defaultSeats: ctx.config.lemonSqueezy.defaultSeats, envVariantSeats: ctx.config.lemonSqueezy.variantSeats,
      // Which purchases grant access (configured: false in production = none do).
      productAllowlist: productAllowlist(ctx), allowTestMode: !ctx.config.production || ctx.config.lemonSqueezy.allowTestMode,
      // Hosted mode: what a build charges (engine cost × markup) and the credit packs (variant → USD).
      creditMarkup: creditMarkup(ctx), variantCredits: variantCredits(ctx), envVariantCredits: ctx.config.lemonSqueezy.variantCredits,
      // Stripe (no secrets): is checkout on, which key mode, the catalog in force (env + stripeCatalog).
      stripe: (() => {
        const merged = stripeCatalog(ctx);
        return {
          configured: Boolean(s.secretKey), keyMode: s.secretKey ? keyMode(s.secretKey) : null, webhook: s.webhookSecrets.length > 0,
          allowTestMode: !ctx.config.production || s.allowTestMode, successUrl: s.successUrl, cancelUrl: s.cancelUrl, siteOrigins: s.siteOrigins,
          catalog: merged.catalog, envCatalog: s.catalog, catalogErrors: [...s.catalogErrors, ...merged.errors],
        };
      })(),
    };
  };

  router.get('/settings', handle((_request, response) => { response.json(settings()); }));

  /**
   * POST /v1/admin/settings { minAppVersion?, variantSeats?: { "<variantId>": seats }, creditMarkup?, variantCredits?, stripeCatalog?,
   * webSignup?: "open"|"invite"|"closed"|null, signupCreditsUsd?: 0-100|null }. null = back to the env value.
   * The two sign-up fields are checked before anything is saved.
   */
  router.post('/settings', handle((request, response) => {
    const body = bodyOf(request);
    const now = ctx.now();
    if (body.webSignup !== undefined && body.webSignup !== null && !isWebSignupMode(body.webSignup)) {
      throw new CloudError(400, 'BAD_REQUEST', `webSignup must be one of ${WEB_SIGNUP_MODES.join(', ')} (or null for the server default).`);
    }
    let welcome: number | null | undefined;
    if (body.signupCreditsUsd !== undefined) {
      const raw = body.signupCreditsUsd;
      const amount = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
      if (raw !== null && (!Number.isFinite(amount) || amount < 0 || amount > MAX_SIGNUP_CREDITS_USD)) {
        throw new CloudError(400, 'BAD_REQUEST', `signupCreditsUsd must be a number of dollars from 0 to ${MAX_SIGNUP_CREDITS_USD} (or null for the server default).`);
      }
      welcome = raw === null ? null : Math.round(amount * 100) / 100;
    }
    const clearSetting = (key: string) => ctx.db.sql.prepare('DELETE FROM settings WHERE key = ?').run(key);
    if (body.minAppVersion !== undefined) {
      if (!isVersion(body.minAppVersion)) throw new CloudError(400, 'BAD_REQUEST', 'minAppVersion must look like 1.2.3.');
      ctx.db.setSetting('minAppVersion', body.minAppVersion, now);
    }
    if (body.variantSeats !== undefined) {
      const raw = body.variantSeats;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new CloudError(400, 'BAD_REQUEST', 'variantSeats must be an object like {"12345": 3}.');
      const clean: Record<string, number> = {};
      for (const [variant, seats] of Object.entries(raw)) clean[variant] = parseSeats(seats) as number;
      ctx.db.setSetting('variantSeats', JSON.stringify(clean), now);
    }
    if (body.creditMarkup !== undefined) {
      const markup = Number(body.creditMarkup);
      if (!Number.isFinite(markup) || markup < 1 || markup > 20) throw new CloudError(400, 'BAD_REQUEST', 'creditMarkup must be a number from 1 to 20.');
      ctx.db.setSetting('creditMarkup', String(markup), now);
    }
    if (body.variantCredits !== undefined) {
      const raw = body.variantCredits;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new CloudError(400, 'BAD_REQUEST', 'variantCredits must be an object like {"12345": 25}.');
      const clean: Record<string, number> = {};
      for (const [variant, usd] of Object.entries(raw)) {
        const amount = Number(usd);
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) throw new CloudError(400, 'BAD_REQUEST', `variantCredits["${variant}"] must be a positive number of dollars.`);
        clean[variant] = Math.round(amount * 100) / 100;
      }
      ctx.db.setSetting('variantCredits', JSON.stringify(clean), now);
    }
    if (body.stripeCatalog !== undefined) {
      // Same format as STRIPE_CATALOG; wins per key, null removes an env key, {} clears the override.
      if (body.stripeCatalog === null || typeof body.stripeCatalog !== 'object' || Array.isArray(body.stripeCatalog)) throw new CloudError(400, 'BAD_REQUEST', 'stripeCatalog must be an object like {"starter":{"price":"price_…","credits":100}}.');
      const parsed = parseCatalog(body.stripeCatalog);
      const merged = mergeCatalogs(ctx.config.stripe.catalog, body.stripeCatalog);
      const errors = [...parsed.errors, ...merged.errors.filter((error) => !error.startsWith('admin stripeCatalog'))];
      if (errors.length) throw new CloudError(400, 'BAD_REQUEST', `stripeCatalog: ${errors.join('; ')}`, { errors });
      ctx.db.setSetting('stripeCatalog', JSON.stringify(body.stripeCatalog), now);
    }
    if (body.webSignup !== undefined) {
      if (body.webSignup === null) clearSetting('webSignup'); else ctx.db.setSetting('webSignup', String(body.webSignup), now);
    }
    if (welcome !== undefined) {
      if (welcome === null) clearSetting('signupCreditsUsd'); else ctx.db.setSetting('signupCreditsUsd', String(welcome), now);
    }
    ctx.db.audit(now, 'admin', 'settings.updated', null, {
      minAppVersion: body.minAppVersion ?? null, variantSeats: body.variantSeats ?? null, creditMarkup: body.creditMarkup ?? null, variantCredits: body.variantCredits ?? null, stripeCatalog: body.stripeCatalog ?? null,
      ...(body.webSignup !== undefined ? { webSignup: body.webSignup === null ? 'default' : body.webSignup } : {}),
      ...(welcome !== undefined ? { signupCreditsUsd: welcome === null ? 'default' : welcome } : {}),
      by: actorOf(response),
    });
    response.json(settings());
  }));

  /** GET /v1/admin/audit[?account=&limit=] — newest first. */
  router.get('/audit', handle((request, response) => {
    const limit = Math.min(500, Math.max(1, Number(request.query.limit) || 100));
    const accountId = typeof request.query.account === 'string' ? request.query.account : null;
    const rows = (accountId
      ? ctx.db.sql.prepare('SELECT * FROM audit WHERE account_id = ? ORDER BY id DESC LIMIT ?').all(accountId, limit)
      : ctx.db.sql.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT ?').all(limit)) as Array<{ id: number; at: number; actor: string; action: string; account_id: string | null; detail: string | null }>;
    response.json({ entries: rows.map((row) => ({ id: row.id, at: iso(row.at), actor: row.actor, action: row.action, account: row.account_id, detail: row.detail ? JSON.parse(row.detail) as unknown : null })) });
  }));

  registerConsoleRoutes(router, ctx);

  return router;
}
