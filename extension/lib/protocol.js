// The message protocol between the Manasites web app and the extension, and the sender checks.
// Documented in extension/README.md. The web-app side lives in src/hosted/extensionConnect.ts.
import { DEFAULT_APP_NAME } from './scopes.js';

/** The ONLY pages that may talk to the extension (must match manifest externally_connectable). */
export const ALLOWED_ORIGINS = Object.freeze(['https://app.manasites.com', 'https://app.getvibeport.com', 'http://127.0.0.1:5187']);

/** Name of the long-lived port the web app opens for a connect run with progress events. A wire id
 *  shared with src/hosted/extensionConnect.ts: "manasites-connect" since 2026-12-06. */
export const PORT_NAME = 'manasites-connect';
/** Port names this extension answers: the new one, and the old "vibeport-connect" that web app pages
 *  from before 2026-12-06 (an open tab, a cached page) still open. */
export const PORT_NAMES = Object.freeze([PORT_NAME, 'vibeport-connect']);
/** Is this a port name this extension answers? */
export const isOurPortName = (name) => typeof name === 'string' && PORT_NAMES.includes(name);

export const ERROR_CODES = Object.freeze({
  NOT_SIGNED_IN: 'NOT_SIGNED_IN',         // nobody signed in to Shopify in this browser (waited, gave up)
  STORE_NOT_IN_ORG: 'STORE_NOT_IN_ORG',   // the signed-in account / its organization doesn't own the store
  NO_PLAN: 'NO_PLAN',                     // "Install" is disabled: the store has no active plan
  SELECTOR_CHANGED: 'SELECTOR_CHANGED',   // a page didn't look as expected (Shopify changed its UI)
  SHOPIFY_ERROR: 'SHOPIFY_ERROR',         // Shopify showed an error message (in `message`)
  CANCELLED: 'CANCELLED',                 // the page cancelled, went away, or the Shopify tab was closed
  TIMEOUT: 'TIMEOUT',                     // a step or the whole run took too long
  BUSY: 'BUSY',                           // another connect run is already in progress
  BAD_REQUEST: 'BAD_REQUEST',             // malformed message / invalid store address
  FORBIDDEN: 'FORBIDDEN',                 // the sender is not an allowed page
  INTERNAL: 'INTERNAL',                   // unexpected extension error
});

const SHOP_RE = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;
const APP_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

/** Origin of a URL string, or null. */
function originOf(url) {
  if (typeof url !== 'string' || !url) return null;
  try { return new URL(url).origin; } catch { return null; }
}

/** Is this chrome.runtime.MessageSender an allowed page? Checks sender.origin AND sender.url (both
 *  must be allowed when present, and at least one must be present), top frame only, and never
 *  another extension. Defence in depth on top of manifest externally_connectable. */
export function isAllowedSender(sender) {
  if (!sender || typeof sender !== 'object') return false;
  const fromOrigin = typeof sender.origin === 'string' && sender.origin ? sender.origin : null;
  const fromUrl = originOf(sender.url);
  if (!fromOrigin && !fromUrl) return false;
  if (fromOrigin && !ALLOWED_ORIGINS.includes(fromOrigin)) return false;
  if (fromUrl && !ALLOWED_ORIGINS.includes(fromUrl)) return false;
  if (fromOrigin && fromUrl && fromOrigin !== fromUrl) return false;
  // Only the page itself, not something framed inside it.
  if (sender.frameId !== undefined && sender.frameId !== 0) return false;
  // Another extension's page would carry a chrome-extension:// origin and has already failed above.
  return true;
}

/** acme, acme.myshopify.com, https://acme.myshopify.com/admin, admin.shopify.com/store/acme → acme.myshopify.com */
export function normalizeShop(input) {
  if (typeof input !== 'string') return null;
  const stripped = input.trim().replace(/^https?:\/\//i, '');
  const admin = stripped.match(/^admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/i);
  const host = admin ? `${admin[1]}.myshopify.com` : stripped.replace(/[/?#].*$/, '');
  const lower = host.toLowerCase();
  const full = /^[a-z0-9][a-z0-9-]*$/.test(lower) ? `${lower}.myshopify.com` : lower;
  return SHOP_RE.test(full) && full.length <= 120 ? full : null;
}

export function normalizeAppName(input) {
  if (input === undefined || input === null || input === '') return DEFAULT_APP_NAME;
  if (typeof input !== 'string') return null;
  const name = input.trim().replace(/\s+/g, ' ');
  return name.length >= 1 && name.length <= 30 && APP_NAME_RE.test(name) ? name : null;
}

export const errorResult = (code, message, extra = {}) => ({ ok: false, code, message: String(message ?? code), ...extra });

/** Validate an incoming message. Returns { ok:true, value } or { ok:false, error }. */
export function validateRequest(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return { ok: false, error: errorResult(ERROR_CODES.BAD_REQUEST, 'Expected a message object.') };
  }
  switch (message.type) {
    case 'ping':
      return { ok: true, value: { type: 'ping' } };
    case 'cancel':
      return { ok: true, value: { type: 'cancel' } };
    case 'connect': {
      const shop = normalizeShop(message.shop);
      if (!shop) return { ok: false, error: errorResult(ERROR_CODES.BAD_REQUEST, 'The store address should look like your-store.myshopify.com.') };
      const appName = normalizeAppName(message.appName);
      if (!appName) return { ok: false, error: errorResult(ERROR_CODES.BAD_REQUEST, 'The app name must be 1–30 letters, digits, spaces, dots, dashes or underscores.') };
      return { ok: true, value: { type: 'connect', shop, appName } };
    }
    default:
      return { ok: false, error: errorResult(ERROR_CODES.BAD_REQUEST, 'Unknown message type.') };
  }
}

/** The single success answer. Built in one place so nothing else ever carries the secret. */
export function successResult({ clientId, clientSecret, shop }) {
  return { ok: true, clientId, clientSecret, shop };
}

/** A typed failure thrown inside the flow. */
export class FlowError extends Error {
  constructor(code, message, step = null) {
    super(message);
    this.name = 'FlowError';
    this.code = code;
    this.step = step;
  }
}
