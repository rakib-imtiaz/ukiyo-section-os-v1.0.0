// Manasites Cloud — configuration, read once from the environment.
//
// Dev needs nothing set: the signing key, the hashing pepper and the admin token are generated on
// first start and kept in the data folder (cloud/.data, gitignored), and login codes are printed to
// the console instead of emailed. Production refuses to start without a real signing key and mail
// settings, and never prints codes or tokens.
import { createPrivateKey, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCatalog, type Catalog } from './billing/catalog';

export interface CloudConfig {
  production: boolean;
  /** Check an email's domain can take mail before sending a sign-in code (src/email-domain.ts).
   *  CLOUD_EMAIL_DOMAIN_CHECK=1|0; default on in production only. */
  emailDomainCheck: boolean;
  host: string;
  port: number;
  dataDir: string;
  /** SQLite file (':memory:' in some tests). */
  dbFile: string;
  /** Ed25519 private key that signs passes. Its public half ships inside the desktop app. */
  signingKey: KeyObject;
  /** Secret mixed into every stored hash (login codes, refresh tokens, device fingerprints). */
  pepper: string;
  mail: { resendApiKey: string; from: string };
  /**
   * variantSeats + productIds (+ the admin variantSeats setting) are the Manasites product allowlist:
   * only those purchases grant access. Empty in production = purchases grant nothing (a startup
   * warning, not a refusal: the admin setting can fill it at runtime). allowTestMode: production
   * applies test-mode events only when LEMONSQUEEZY_ALLOW_TEST_MODE=1 (dev always does).
   */
  lemonSqueezy: { webhookSecret: string; storeId: number | null; variantSeats: Record<string, number>; productIds: string[]; defaultSeats: number; allowTestMode: boolean; variantCredits: Record<string, number> };
  /**
   * Stripe (src/billing). secretKey: STRIPE_SECRET_KEY (empty = card checkout off). webhookSecrets:
   * STRIPE_WEBHOOK_SECRET, comma-separated during a secret roll (empty = the webhook answers 503).
   * catalog: STRIPE_CATALOG (format in billing/catalog.ts; the admin stripeCatalog setting wins per
   * key); catalogErrors: entries left out, printed at start. allowTestMode: production applies
   * test-mode payments only with STRIPE_ALLOW_TEST_MODE=1 (dev always does). successUrl/cancelUrl:
   * where Checkout sends the buyer back. siteOrigins: pages allowed to call the billing API from a
   * browser (CORS; default: the origins of those two URLs).
   */
  stripe: { secretKey: string; webhookSecrets: string[]; catalog: Catalog; catalogErrors: string[]; allowTestMode: boolean; successUrl: string; cancelUrl: string; siteOrigins: string[] };
  /**
   * Hosted mode (the Manasites web app run as a service, src/web.ts). serviceToken: the secret the
   * hosted app server presents on /v1/web/* (empty = those routes answer 503). signup: 'open' lets
   * any email create an account at its first web sign-in; 'invite' (env `invite`, or `closed` as it
   * always was) only with a valid invite code. The admin webSignup setting wins (src/signup.ts) and
   * may also be 'closed' (no new accounts at all). signupCreditsUsd: what a new web account starts
   * with (the admin signupCreditsUsd setting wins). markup: engine cost × markup is what a
   * build charges (the admin creditMarkup setting wins). sessionDays: web session lifetime when the web app
   * doesn't say (older web apps). rememberDays: a remembered ("Keep me signed in") session, renewed while used.
   */
  hosted: { serviceToken: string; signup: 'open' | 'invite'; signupCreditsUsd: number; markup: number; sessionDays: number; rememberDays: number };
  /** Empty = admin API off. */
  adminToken: string;
  /** The web app's address (CLOUD_APP_URL): invite links point to its sign-in (src/invites.ts). */
  appUrl: string;
  /** Fallback when the admin hasn't set one (settings table wins). */
  minAppVersion: string;
  /** Express 'trust proxy' — set when the Cloud runs behind a load balancer, so rate limits see real client IPs. */
  trustProxy: boolean | number | string;
}

const cloudDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function value(env: NodeJS.ProcessEnv, name: string, fallback = '') {
  return env[name]?.trim() || fallback;
}

/** A small secret kept in the data folder, generated on first use. */
function persisted(dataDir: string, file: string, generate: () => string): string {
  const target = path.join(dataDir, file);
  try {
    if (existsSync(target)) {
      const existing = readFileSync(target, 'utf8').trim();
      if (existing) return existing;
    }
  } catch { /* unreadable — regenerate below */ }
  const fresh = generate();
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  writeFileSync(target, `${fresh}\n`, { mode: 0o600 });
  return fresh;
}

function loadSigningKey(env: NodeJS.ProcessEnv, dataDir: string, production: boolean): KeyObject {
  // Env vars often carry PEMs with literal "\n" — accept both forms.
  const configured = value(env, 'CLOUD_SIGNING_KEY').replace(/\\n/g, '\n');
  const keyFile = path.join(dataDir, 'signing-key.pem');
  let pem = configured;
  if (!pem && existsSync(keyFile)) pem = readFileSync(keyFile, 'utf8');
  if (!pem) {
    if (production) throw new Error('CLOUD_SIGNING_KEY is required in production (Ed25519 private key, PEM).');
    pem = persisted(dataDir, 'signing-key.pem', () => generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString().trim());
  }
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('CLOUD_SIGNING_KEY must be an Ed25519 private key.');
  return key;
}

/** "12345:3,67890:10" → { '12345': 3, '67890': 10 } */
export function parseVariantSeats(raw: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of raw.split(',')) {
    const [variant, seats] = part.split(':').map((piece) => piece.trim());
    const count = Number(seats);
    if (variant && Number.isInteger(count) && count > 0) out[variant] = count;
  }
  return out;
}

/** "12345:25,67890:100.5" → { '12345': 25, '67890': 100.5 } (credit packs, USD). */
export function parseVariantCredits(raw: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of raw.split(',')) {
    const [variant, usd] = part.split(':').map((piece) => piece.trim());
    const amount = Number(usd);
    if (variant && Number.isFinite(amount) && amount > 0 && amount <= 100_000) out[variant] = Math.round(amount * 100) / 100;
  }
  return out;
}

/** "123, 456 789" → ['123', '456', '789'] */
export function parseIdList(raw: string): string[] {
  return [...new Set(raw.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean))];
}

/** The URL as given if it is http(s), else null. */
function httpUrl(raw: string): string | null {
  try { const url = new URL(raw); return url.protocol === 'https:' || url.protocol === 'http:' ? raw : null; } catch { return null; }
}

/**
 * Stripe settings. Production sends buyers back to manasites.com (renamed from getvibeport.com on
 * 2026-11-26; getvibeport.com redirects there); dev to the local landing page
 * (npm run site:dev), so a local test purchase returns to the page that knows the local Cloud.
 */
function loadStripe(env: NodeJS.ProcessEnv, production: boolean): CloudConfig['stripe'] {
  const site = production ? 'https://manasites.com' : 'http://127.0.0.1:5199';
  const parsed = parseCatalog(value(env, 'STRIPE_CATALOG'));
  const catalogErrors = parsed.errors.map((error) => `STRIPE_CATALOG ${error}`);
  const url = (name: string, fallback: string) => {
    const given = value(env, name);
    if (given && !httpUrl(given)) catalogErrors.push(`${name} is not an http(s) URL; using ${fallback}`);
    return (given && httpUrl(given)) || fallback;
  };
  const successUrl = url('STRIPE_SUCCESS_URL', `${site}/thanks.html?session_id={CHECKOUT_SESSION_ID}`);
  const cancelUrl = url('STRIPE_CANCEL_URL', `${site}/#pricing`);
  let siteOrigins = parseIdList(value(env, 'STRIPE_SITE_ORIGINS')).filter((origin) => httpUrl(origin)).map((origin) => new URL(origin).origin);
  if (!siteOrigins.length) {
    siteOrigins = [new URL(successUrl).origin, new URL(cancelUrl).origin];
    // The landing page also answers on www. (same site).
    if (siteOrigins.includes('https://manasites.com')) siteOrigins.push('https://www.manasites.com');
    // Local preview: the same page opened as localhost or 127.0.0.1.
    if (!production) siteOrigins.push(...siteOrigins.map((origin) => origin.replace('//127.0.0.1', '//localhost')), ...siteOrigins.map((origin) => origin.replace('//localhost', '//127.0.0.1')));
  }
  return {
    secretKey: value(env, 'STRIPE_SECRET_KEY'),
    webhookSecrets: parseIdList(value(env, 'STRIPE_WEBHOOK_SECRET')),
    catalog: parsed.catalog,
    catalogErrors,
    allowTestMode: ['1', 'true'].includes(value(env, 'STRIPE_ALLOW_TEST_MODE').toLowerCase()),
    successUrl,
    cancelUrl,
    siteOrigins: [...new Set(siteOrigins)],
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): CloudConfig {
  const production = env.NODE_ENV === 'production';
  const dataDir = path.resolve(value(env, 'CLOUD_DATA_DIR', path.join(cloudDir, '.data')));
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });

  const resendApiKey = value(env, 'RESEND_API_KEY');
  const from = value(env, 'MAIL_FROM', 'Manasites <login@manasites.local>');
  if (production && (!resendApiKey || !value(env, 'MAIL_FROM'))) throw new Error('RESEND_API_KEY and MAIL_FROM are required in production (login codes are emailed).');

  let adminToken = value(env, 'ADMIN_TOKEN');
  if (production && adminToken && adminToken.length < 24) throw new Error('ADMIN_TOKEN must be at least 24 characters.');
  if (!adminToken && !production) adminToken = persisted(dataDir, 'admin-token', () => `tba_${randomBytes(24).toString('base64url')}`);

  const serviceToken = value(env, 'HOSTED_SERVICE_TOKEN');
  if (production && serviceToken && serviceToken.length < 32) throw new Error('HOSTED_SERVICE_TOKEN must be at least 32 characters.');
  const number = (name: string, fallback: number, min: number, max: number) => {
    const parsed = Number(value(env, name, String(fallback)));
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  };

  const trustRaw = value(env, 'CLOUD_TRUST_PROXY', 'false');
  const trustProxy = trustRaw === 'true' ? true : trustRaw === 'false' ? false : /^\d+$/.test(trustRaw) ? Number(trustRaw) : trustRaw;

  const domainCheck = value(env, 'CLOUD_EMAIL_DOMAIN_CHECK').toLowerCase();
  return {
    production,
    emailDomainCheck: domainCheck === '1' || domainCheck === 'true' || (domainCheck === '' && production),
    host: value(env, 'CLOUD_HOST', '127.0.0.1'),
    port: Number(value(env, 'CLOUD_PORT', '8800')),
    dataDir,
    dbFile: value(env, 'CLOUD_DB_FILE', path.join(dataDir, 'cloud.sqlite')),
    signingKey: loadSigningKey(env, dataDir, production),
    pepper: value(env, 'CLOUD_PEPPER') || persisted(dataDir, 'pepper', () => randomBytes(32).toString('base64url')),
    mail: { resendApiKey, from },
    lemonSqueezy: {
      webhookSecret: value(env, 'LEMONSQUEEZY_WEBHOOK_SECRET'),
      storeId: Number(value(env, 'LEMONSQUEEZY_STORE_ID')) || null,
      variantSeats: parseVariantSeats(value(env, 'LEMONSQUEEZY_VARIANT_SEATS')),
      productIds: parseIdList(value(env, 'LEMONSQUEEZY_PRODUCT_IDS')),
      defaultSeats: Math.max(1, Number(value(env, 'LEMONSQUEEZY_DEFAULT_SEATS', '3')) || 3),
      allowTestMode: ['1', 'true'].includes(value(env, 'LEMONSQUEEZY_ALLOW_TEST_MODE').toLowerCase()),
      variantCredits: parseVariantCredits(value(env, 'LEMONSQUEEZY_VARIANT_CREDITS')),
    },
    stripe: loadStripe(env, production),
    hosted: {
      serviceToken,
      // `closed` has always let invite codes create accounts, so it reads as `invite`.
      signup: ['invite', 'closed'].includes(value(env, 'CLOUD_WEB_SIGNUP', 'open').toLowerCase()) ? 'invite' : 'open',
      signupCreditsUsd: Math.round(number('CLOUD_SIGNUP_CREDITS_USD', 0, 0, 1000) * 100) / 100,
      markup: number('CLOUD_CREDIT_MARKUP', 2, 1, 20),
      sessionDays: Math.round(number('CLOUD_WEB_SESSION_DAYS', 30, 1, 365)),
      // "Keep me signed in on this device": a remembered session lasts this long and is renewed
      // while used (src/web.ts). An unticked box gets a 1-day session.
      rememberDays: Math.round(number('CLOUD_WEB_REMEMBER_DAYS', 180, 1, 365)),
    },
    adminToken,
    appUrl: value(env, 'CLOUD_APP_URL', 'https://app.manasites.com').replace(/\/+$/, ''),
    minAppVersion: value(env, 'MIN_APP_VERSION', '0.0.0'),
    trustProxy,
  };
}
