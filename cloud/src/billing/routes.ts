// Stripe routes (wiring: cloud/src/app.ts).
//
//   GET  /v1/billing/catalog                 what can be bought now (no price ids) — the landing page
//   GET  /v1/billing/checkout/:key[?email=]  creates a Checkout Session → 303 to Stripe
//
// Credits are sold only inside the web app now (billing/topups.ts, POST /v1/web/topups), to a signed-in
// account (owner decision 5, 2026-12-05): the catalog leaves credit packs out, and their checkout links
// answer 410. Credit-pack sessions made before still apply (webhook and confirm).
//   POST /v1/billing/confirm {sessionId}     the thanks page: reads the session back, applies it once
//   POST /v1/webhooks/stripe                 Stripe events (Stripe-Signature, raw body)
//
// The catalog and confirm routes answer browsers on the landing page (CORS for STRIPE_SITE_ORIGINS).
// The checkout route is a plain link: its errors are plain text when a browser opens it.
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { CloudError, bodyOf, handle, iso, normalizeEmail, type CloudContext } from '../context';
import { toUsd } from '../credits';
import { clientKey, limitByIp } from '../rate-limit';
import { publicItem, type CatalogItem } from './catalog';
import { applyPaidSession, checkoutBy, fetchSession, handleStripeEvent, isOurStripeObject, sendTopupReceipt, STRIPE_PRODUCT_TAG, stripeCatalog, stripeTestMode, testModeRefused } from './stripe';
import { StripeApiError, isStripeId, stripeClient, verifyStripeSignature, type FetchLike, type StripeObject } from './stripe-api';

const MINUTE = 60_000;

export interface BillingOptions {
  /** Injected in tests (a fake Stripe). Default: the global fetch. */
  fetch?: FetchLike;
}

/** CORS for the landing page's own origins (STRIPE_SITE_ORIGINS). Answers the preflight itself. */
function siteCors(ctx: CloudContext) {
  return (request: Request, response: Response, next: NextFunction) => {
    const origin = request.header('origin');
    if (origin && ctx.config.stripe.siteOrigins.includes(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    response.append('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.setHeader('Access-Control-Max-Age', '600');
      response.status(204).end();
      return;
    }
    next();
  };
}

/** A browser that opened the link gets the message as plain text; API clients get the usual JSON. */
const page = (handler: (request: Request, response: Response) => Promise<void>) => async (request: Request, response: Response, next: NextFunction) => {
  try { await handler(request, response); } catch (error) {
    if (error instanceof CloudError && request.accepts(['json', 'html']) === 'html') {
      if (error.status === 429 && typeof error.details.retryAfterSec === 'number') response.setHeader('Retry-After', String(error.details.retryAfterSec));
      response.status(error.status).type('text/plain; charset=utf-8').send(error.message);
      return;
    }
    next(error);
  }
};

/** b•••@example.com — enough for the buyer to recognise, not enough to read someone's address. */
const maskEmail = (email: string) => { const [name, domain] = email.split('@'); return `${name.slice(0, 1)}•••@${domain}`; };

function checkoutParams(ctx: CloudContext, item: CatalogItem, email: string | null) {
  const metadata = { product: STRIPE_PRODUCT_TAG, catalog_key: item.key };
  const subscription = item.kind === 'subscription';
  return {
    mode: subscription ? 'subscription' : 'payment',
    line_items: [{ price: item.price, quantity: 1 }],
    client_reference_id: item.key,
    metadata,
    allow_promotion_codes: true,
    success_url: ctx.config.stripe.successUrl,
    cancel_url: ctx.config.stripe.cancelUrl,
    ...(email ? { customer_email: email } : {}),
    ...(subscription ? { subscription_data: { metadata } } : { payment_intent_data: { metadata }, customer_creation: 'always' }),
  };
}

export function billingRouter(ctx: CloudContext, options: BillingOptions = {}) {
  const router = Router();
  const client = () => {
    if (!ctx.config.stripe.secretKey) throw new CloudError(503, 'NOT_CONFIGURED', "Card checkout isn't open yet. Please try again later.");
    return stripeClient(ctx.config.stripe.secretKey, options.fetch);
  };
  const stripeFailed = (error: unknown, what: string): never => {
    if (error instanceof StripeApiError) {
      ctx.log.warn(`stripe: ${what} failed`, { status: error.status, code: error.stripeCode, message: error.message });
      throw new CloudError(502, 'STRIPE_ERROR', `The payment provider couldn't ${what}. Try again in a moment.`);
    }
    throw error;
  };

  router.use(siteCors(ctx));

  /**
   * GET /v1/billing/catalog → { enabled, testMode, items: { key: { kind, plan?, seats?, days?, creditsUsd? } } }.
   * testMode: the key is a test key (pilot, D4): the landing page keeps its prices "Coming soon"
   * unless it was opened with ?pilot=1 (site/main.js).
   */
  router.get('/catalog', limitByIp(ctx, 'billing-catalog', 300, 5 * MINUTE), handle((_request, response) => {
    const catalog = ctx.config.stripe.secretKey ? stripeCatalog(ctx).catalog : {};
    const items = Object.fromEntries(Object.values(catalog).filter((item) => item.kind !== 'credits').map((item) => [item.key, publicItem(item)]));
    response.json({ enabled: Object.keys(items).length > 0, testMode: stripeTestMode(ctx), items });
  }));

  /** GET /v1/billing/checkout/:key[?email=] → 303 to Stripe Checkout. */
  router.get('/checkout/:key', page(async (request, response) => {
    ctx.limiter.enforce(`ip:billing-checkout:${clientKey(request.ip)}`, 30, 10 * MINUTE);
    const stripe = client();
    const key = String(request.params.key ?? '').toLowerCase();
    const item = stripeCatalog(ctx).catalog[key];
    if (!item) throw new CloudError(404, 'NOT_FOUND', 'That plan or pack is not on sale. Go back to the pricing page and pick one there.');
    if (item.kind === 'credits') throw new CloudError(410, 'BUY_IN_APP', 'Credits are bought inside the Manasites web app: sign in and open Settings → Credits.');
    const email = normalizeEmail(request.query.email);
    let session: StripeObject = {};
    try { session = await stripe.post('/v1/checkout/sessions', checkoutParams(ctx, item, email)); } catch (error) { stripeFailed(error, 'start the checkout'); }
    if (typeof session.url !== 'string' || !session.url.startsWith('https://')) throw new CloudError(502, 'STRIPE_ERROR', "The payment provider couldn't start the checkout. Try again in a moment.");
    ctx.log.info('stripe checkout started', { key, session: session.id });
    response.redirect(303, session.url);
  }));

  /**
   * POST /v1/billing/confirm { sessionId } → { status: 'paid' | 'pending' | 'expired', applied, held?, kind?, key?, item?, email? }.
   * Reads the session back from Stripe and applies it like the webhook (once per session), so a
   * purchase works even before (or without) the webhook.
   */
  router.post('/confirm', limitByIp(ctx, 'billing-confirm', 60, 10 * MINUTE), express.json({ limit: '4kb' }), handle(async (request, response) => {
    const stripe = client();
    const body = bodyOf(request);
    const sessionId = body.sessionId ?? body.session_id;
    if (!isStripeId(sessionId) || !/^cs_(test|live)_/.test(sessionId)) throw new CloudError(400, 'BAD_REQUEST', 'sessionId must be a Stripe Checkout Session id (cs_…).');
    const notFound = () => new CloudError(404, 'NOT_FOUND', 'No Manasites checkout with that id.');
    let session: StripeObject = {};
    try { session = await fetchSession(stripe, sessionId); } catch (error) {
      if (error instanceof StripeApiError && error.status === 404) throw notFound();
      stripeFailed(error, 'look up the checkout');
    }
    if (!isOurStripeObject(session)) throw notFound();
    if (testModeRefused(ctx, session.livemode)) throw new CloudError(409, 'TEST_MODE', 'This was a test payment. This server does not accept test payments.');
    if (session.status === 'expired') { response.json({ status: 'expired', applied: false }); return; }
    if (session.status !== 'complete' || session.payment_status !== 'paid') { response.json({ status: 'pending', applied: false }); return; }
    const result = ctx.db.transaction(() => {
      const now = ctx.now();
      const outcome = applyPaidSession(ctx, session, 'confirm', now);
      ctx.db.audit(now, 'stripe', 'billing.stripe.confirm', outcome.account ?? null, { action: outcome.action, reason: outcome.reason ?? null, object: sessionId, livemode: session.livemode === true });
      if (outcome.held) ctx.db.audit(now, 'stripe', 'billing.conflict', outcome.account ?? null, { ...outcome.held, event: 'stripe:confirm' });
      if (outcome.testHeld) ctx.db.audit(now, 'stripe', 'billing.test_held', outcome.account ?? null, { ...outcome.testHeld, event: 'stripe:confirm' });
      return outcome;
    });
    sendTopupReceipt(ctx, result);
    const row = checkoutBy(ctx, 'session_id', sessionId);
    const account = row ? ctx.db.accountById(row.account_id) : null;
    if (!row || !account) { response.json({ status: 'paid', applied: false, reason: result.reason ?? null, ...(result.testHeld ? { testHeld: true } : {}) }); return; }
    const item = stripeCatalog(ctx).catalog[row.catalog_key];
    response.json({
      status: 'paid', applied: true, held: row.outcome === 'conflict', kind: row.kind, key: row.catalog_key,
      item: item ? publicItem(item) : null,
      creditsUsd: row.credits_micros == null ? null : toUsd(row.credits_micros),
      expiresAt: row.kind === 'credits' || row.outcome === 'conflict' ? null : iso(account.expires_at),
      email: maskEmail(account.email),
    });
  }));

  return router;
}

/** POST /v1/webhooks/stripe — mounted before the JSON parser (the signature covers the exact bytes). */
export function stripeWebhookRouter(ctx: CloudContext, options: BillingOptions = {}) {
  const router = Router();
  router.post('/stripe', limitByIp(ctx, 'stripe-webhooks', 600, MINUTE), express.raw({ type: () => true, limit: '1mb' }), handle(async (request, response) => {
    const { secretKey, webhookSecrets } = ctx.config.stripe;
    if (!secretKey || !webhookSecrets.length) throw new CloudError(503, 'NOT_CONFIGURED', 'Stripe webhooks are not configured on this server.');
    const raw = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
    const check = verifyStripeSignature(raw, request.header('stripe-signature') ?? '', webhookSecrets, ctx.now());
    if (check !== 'ok') throw new CloudError(401, 'BAD_SIGNATURE', check === 'stale' ? 'The webhook signature is too old.' : 'Invalid webhook signature.');
    let event: StripeObject;
    try { event = JSON.parse(raw.toString('utf8')) as StripeObject; } catch { throw new CloudError(400, 'BAD_REQUEST', 'The webhook body is not valid JSON.'); }
    if (!event || typeof event !== 'object' || typeof event.id !== 'string' || !event.id) throw new CloudError(400, 'BAD_REQUEST', 'The webhook body is not a Stripe event.');
    let outcome;
    try { outcome = await handleStripeEvent(ctx, stripeClient(secretKey, options.fetch), event); } catch (error) {
      if (!(error instanceof StripeApiError)) throw error;
      // Not acknowledged: Stripe sends the event again later.
      ctx.log.warn('stripe: reading an object back failed', { event: event.id, type: event.type, status: error.status, code: error.stripeCode, message: error.message });
      throw new CloudError(502, 'STRIPE_ERROR', 'Stripe could not be read back; send the event again later.');
    }
    response.json({ ok: true, action: outcome.action, account: outcome.account, reason: outcome.reason, duplicate: outcome.duplicate });
  }));
  return router;
}
