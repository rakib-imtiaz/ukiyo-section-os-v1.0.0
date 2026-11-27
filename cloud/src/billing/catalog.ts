// The Stripe catalog: what each Checkout key sells. Nothing is hard-coded: prices change in Stripe,
// and the price ids arrive as configuration.
//
// Format (STRIPE_CATALOG, JSON; the admin `stripeCatalog` setting has the same format and wins per key):
//
//   {
//     "solo-monthly":   { "price": "price_…", "plan": "desktop_solo",   "seats": 1 },             subscription
//     "studio-yearly":  { "price": "price_…", "plan": "desktop_studio", "seats": 3 },             subscription
//     "agency-license": { "price": "price_…", "plan": "desktop_studio", "seats": 3, "days": 365 }, one-time license
//     "starter":        { "price": "price_…", "credits": 100 }                                    one-time credit pack (USD)
//   }
//
// - A plan entry without `days` is a subscription (Checkout mode `subscription`); Stripe decides its
//   end date. With `days` it is a one-time license (mode `payment`) that runs for that many days.
// - A `credits` entry is a credit pack (mode `payment`). It never changes plan, seats or dates.
// - The catalog is also the allowlist: only these price ids grant anything. The Stripe account is
//   shared with other products, so every other price is "not ours".
// - In the admin setting, a key set to null removes that key of STRIPE_CATALOG.
import { WEB_ONLY_PLANS } from '../accounts';

export type CatalogKind = 'subscription' | 'license' | 'credits';

export interface CatalogItem {
  key: string;
  price: string;
  kind: CatalogKind;
  /** subscription and license */
  plan?: string;
  seats?: number;
  /** license only: how long one purchase runs */
  days?: number;
  /** credits only: USD of web credits one purchase adds */
  creditsUsd?: number;
}

export type Catalog = Record<string, CatalogItem>;

const KEY = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const PRICE = /^price_[A-Za-z0-9_]{1,250}$/;
const PLAN = /^[a-z0-9][a-z0-9_-]{0,59}$/;

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** One entry → an item, or the reason it is refused. */
function parseItem(key: string, raw: unknown): CatalogItem | string {
  if (!KEY.test(key)) return `"${key}": a key has 1-40 lowercase letters, digits, - or _`;
  if (!isObject(raw)) return `"${key}": must be an object like {"price":"price_…","credits":100}`;
  const price = typeof raw.price === 'string' ? raw.price.trim() : '';
  if (!PRICE.test(price)) return `"${key}": price must be a Stripe price id (price_…)`;
  if (raw.credits !== undefined) {
    if (raw.plan !== undefined || raw.seats !== undefined || raw.days !== undefined) return `"${key}": a credit pack has no plan, seats or days`;
    const usd = Number(raw.credits);
    if (!Number.isFinite(usd) || usd <= 0 || usd > 100_000) return `"${key}": credits must be a positive number of dollars (at most 100000)`;
    return { key, price, kind: 'credits', creditsUsd: Math.round(usd * 100) / 100 };
  }
  const plan = typeof raw.plan === 'string' ? raw.plan.trim() : '';
  if (!PLAN.test(plan)) return `"${key}": needs "credits", or a "plan" (lowercase letters, digits, - or _)`;
  if (WEB_ONLY_PLANS.has(plan)) return `"${key}": plan "${plan}" is web-only; sell web access as a credit pack`;
  const seats = Number(raw.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > 1000) return `"${key}": seats must be a whole number from 1 to 1000`;
  if (raw.days === undefined) return { key, price, kind: 'subscription', plan, seats };
  const days = Number(raw.days);
  if (!Number.isInteger(days) || days < 1 || days > 3650) return `"${key}": days must be a whole number from 1 to 3650`;
  return { key, price, kind: 'license', plan, seats, days };
}

/**
 * Parses a catalog (STRIPE_CATALOG text, or the admin setting's object). Bad entries are left out
 * and reported, so one typo doesn't stop the others. `removed` lists keys set to null (admin only).
 */
export function parseCatalog(raw: unknown): { catalog: Catalog; removed: string[]; errors: string[] } {
  const catalog: Catalog = {};
  const removed: string[] = [];
  const errors: string[] = [];
  let value = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return { catalog, removed, errors };
    try { value = JSON.parse(raw) as unknown; } catch { return { catalog, removed, errors: ['not valid JSON'] }; }
  }
  if (!isObject(value)) return { catalog, removed, errors: ['must be a JSON object of key → entry'] };
  for (const [key, entry] of Object.entries(value)) {
    if (entry === null) { removed.push(key); continue; }
    const item = parseItem(key, entry);
    if (typeof item === 'string') errors.push(item); else catalog[key] = item;
  }
  return { catalog, removed, errors };
}

/** Env catalog + admin setting (admin wins per key; null removes). Duplicate prices are reported. */
export function mergeCatalogs(env: Catalog, stored: unknown): { catalog: Catalog; errors: string[] } {
  const admin = stored == null ? { catalog: {}, removed: [], errors: [] } : parseCatalog(stored);
  const catalog: Catalog = { ...env, ...admin.catalog };
  for (const key of admin.removed) delete catalog[key];
  const errors = admin.errors.map((error) => `admin stripeCatalog ${error}`);
  const seen = new Map<string, string>();
  for (const item of Object.values(catalog)) {
    const other = seen.get(item.price);
    if (other) errors.push(`"${other}" and "${item.key}" use the same price ${item.price}; a price may sell one thing only`);
    else seen.set(item.price, item.key);
  }
  return { catalog, errors };
}

/** What the landing page may know about an item (no price ids). */
export function publicItem(item: CatalogItem) {
  return item.kind === 'credits'
    ? { kind: item.kind, creditsUsd: item.creditsUsd }
    : { kind: item.kind, plan: item.plan, seats: item.seats, ...(item.days ? { days: item.days } : {}) };
}
