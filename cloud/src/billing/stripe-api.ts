// A small Stripe REST client (no SDK): form-encoded bodies, Bearer key, a pinned API version.
// `fetch` is injected, so tests run against a fake Stripe and never reach the real API.
//
// The API version is pinned so that what we read back has one known shape (2024-06-20 keeps
// subscription.current_period_end, invoice.subscription and charge.invoice; the same version the
// Manahouse integration uses on this shared Stripe account). Webhook event bodies come in the
// endpoint's own version, so code that reads an event body accepts the newer shapes too.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { CloudError } from '../context';

export const STRIPE_API_VERSION = '2024-06-20';
const API = 'https://api.stripe.com';
const TIMEOUT_MS = 20_000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
/** A Stripe JSON object (read field by field; nothing in it is trusted to be a given shape). */
export type StripeObject = Record<string, any>;

/** Stripe answered with an error (4xx/5xx). `message` is Stripe's text: log it, don't show it to customers. */
export class StripeApiError extends Error {
  constructor(readonly status: number, readonly stripeCode: string | null, message: string) { super(message); }
}

/** Stripe's form encoding: a[b]=1, a[0][c]=2, booleans as true/false; undefined and null are left out. */
export function formEncode(data: unknown, prefix = ''): Array<[string, string]> {
  if (data === undefined || data === null) return [];
  if (Array.isArray(data)) return data.flatMap((value, index) => formEncode(value, `${prefix}[${index}]`));
  if (typeof data === 'object') return Object.entries(data as Record<string, unknown>).flatMap(([key, value]) => formEncode(value, prefix ? `${prefix}[${key}]` : key));
  return [[prefix, typeof data === 'boolean' ? (data ? 'true' : 'false') : String(data)]];
}

const ID = /^[A-Za-z0-9_]{3,255}$/;
/** A Stripe id that is safe to put in a URL path. */
export const isStripeId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

export interface PostOptions {
  /**
   * Stripe's Idempotency-Key: a repeat with the same key (within 24 h) gets the first answer back and
   * creates nothing new. Give a key that names the operation (a customer per account, a refund per
   * ledger entry). Left out, each call gets a fresh random key.
   */
  idempotencyKey?: string;
}

export interface StripeClient {
  get(path: string, params?: Record<string, unknown>): Promise<StripeObject>;
  post(path: string, body: Record<string, unknown>, options?: PostOptions): Promise<StripeObject>;
}

export function stripeClient(secretKey: string, fetchImpl: FetchLike = fetch): StripeClient {
  const request = async (method: 'GET' | 'POST', path: string, params?: Record<string, unknown>, options: PostOptions = {}): Promise<StripeObject> => {
    const encoded = new URLSearchParams(formEncode(params ?? {})).toString();
    const url = `${API}${path}${method === 'GET' && encoded ? `?${encoded}` : ''}`;
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Stripe-Version': STRIPE_API_VERSION,
          ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': (options.idempotencyKey || `manasites-${randomUUID()}`).slice(0, 255) } : {}),
        },
        body: method === 'POST' ? encoded : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new CloudError(502, 'STRIPE_UNREACHABLE', "We couldn't reach the payment provider. Try again in a moment.");
    }
    let body: StripeObject = {};
    try { body = await response.json() as StripeObject; } catch { body = {}; }
    if (!response.ok) {
      const error = (body.error ?? {}) as StripeObject;
      throw new StripeApiError(response.status, typeof error.code === 'string' ? error.code : null, String(error.message ?? `HTTP ${response.status}`).slice(0, 300));
    }
    return body;
  };
  return { get: (path, params) => request('GET', path, params), post: (path, body, options) => request('POST', path, body, options) };
}

export type SignatureCheck = 'ok' | 'missing' | 'stale' | 'mismatch';

/**
 * Stripe-Signature: `t=<unix seconds>,v1=<hex>[,v1=<hex>…]`. Valid when any v1 is the HMAC-SHA256 of
 * `${t}.${raw body}` under any of the secrets (two during a secret roll), and t is within
 * `toleranceSec` of `nowMs` (the injected clock). v0 and other schemes are ignored.
 */
export function verifyStripeSignature(raw: Buffer, header: string, secrets: string[], nowMs: number, toleranceSec = 300): SignatureCheck {
  const parts = header.split(',').map((part) => part.trim().split('=')).filter((pair) => pair.length === 2);
  const t = parts.find(([key]) => key === 't')?.[1] ?? '';
  const signatures = parts.filter(([key, value]) => key === 'v1' && /^[0-9a-f]{64}$/i.test(value)).map(([, value]) => Buffer.from(value, 'hex'));
  if (!/^\d{1,12}$/.test(t) || !signatures.length || !secrets.length) return 'missing';
  if (Math.abs(nowMs / 1000 - Number(t)) > toleranceSec) return 'stale';
  for (const secret of secrets) {
    const expected = createHmac('sha256', secret).update(`${t}.`).update(raw).digest();
    if (signatures.some((given) => given.length === expected.length && timingSafeEqual(given, expected))) return 'ok';
  }
  return 'mismatch';
}

/** Test helper and docs example: the header Stripe would send for this body. */
export function stripeSignatureHeader(raw: string | Buffer, secret: string, atMs: number): string {
  const t = Math.floor(atMs / 1000);
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.`).update(raw).digest('hex')}`;
}
