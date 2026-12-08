// SEC-11 (2026-12-06): hide a build's secrets in everything the server shows or stores.
//
// Two layers:
//   1. redactForJob / jobRedactor: replace the known secret VALUES of one build: the run's mint key,
//      the storefront password, the Shopify app secret and the store tokens the server minted for
//      it. A value has no fixed shape (a password is any text), so a pattern cannot find it; the
//      server knows the values, so it replaces them.
//   2. scrubSecrets: patterns for secrets with a known prefix or a known name (Shopify, AI, Stripe,
//      GitHub … tokens), for anything the first layer does not know.
// Outputs that use them: the session logs and activity (runner.ts), and the code, report, activity,
// log and live-status answers of the build panel (routes.ts).
import { db, type FactoryJobRecord } from '../db';
import { decrypt } from '../security';
import { runMintKey } from './mint-keys';

/** What a hidden value turns into. */
export const HIDDEN = '[hidden]';
/** Shorter values are never replaced (they would match ordinary words and numbers). */
export const MIN_SECRET_LENGTH = 4;
/** Values shorter than this are replaced only as a whole word (not inside a longer word or number). */
const WHOLE_WORD_BELOW = 8;

// ---- layer 2: known shapes ----------------------------------------------------------------------

/** Secrets with a known prefix: the first 6 characters stay (enough to tell which kind it was). */
const SECRET_PATTERNS: RegExp[] = [
  /shpat_[a-zA-Z0-9]+/g, /shpss_[a-zA-Z0-9]+/g, /shpca_[a-zA-Z0-9]+/g, /shppa_[a-zA-Z0-9]+/g, /shpua_[a-zA-Z0-9]+/g, /shprt_[a-zA-Z0-9]+/g,
  /vso_live_[a-zA-Z0-9]+/g,
  /sk-ant-[\w-]+/g, /sk-or-[\w-]+/g, /sk-proj-[\w-]+/g,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]+/g, /\bwhsec_[A-Za-z0-9]+/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, /\bAKIA[0-9A-Z]{16}\b/g, /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\btbw_[A-Za-z0-9_-]{20,100}/g,
];
/** Secrets after a known name: the name stays, the value goes. */
const NAMED_PATTERNS: Array<[RegExp, string]> = [
  [/(x-shopify-access-token|x-factory-mint-key)(["']?\s*[:=,]\s*["']?)([^\s"',}]{8,})/gi, `$1$2${HIDDEN}`],
  [/\b(FACTORY_MINT_KEY|ANTHROPIC_API_KEY|OPENROUTER_API_KEY|SESSION_SECRET|APP_ENCRYPTION_KEY|API_KEY_PEPPER|DATABASE_URL)(["']?\s*[:=]\s*["']?)([^\s"']{8,})/g, `$1$2${HIDDEN}`],
  [/(\bBearer\s+)([A-Za-z0-9._~+/=-]{16,})/g, `$1${HIDDEN}`],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, `[private key ${HIDDEN}]`],
];

/** Layer 2: hides secrets with a known prefix or after a known name. */
export function scrubSecrets(text: string): string {
  let out = SECRET_PATTERNS.reduce((value, pattern) => value.replace(pattern, (match) => `${match.slice(0, 6)}***`), text);
  for (const [pattern, replacement] of NAMED_PATTERNS) out = out.replace(pattern, replacement);
  return out;
}

// ---- layer 1: the values of one build -------------------------------------------------------------

/** Store tokens the server minted for each build (mint route, theme sync), with their end time. */
const minted = new Map<string, Array<{ value: string; until: number }>>();
const TOKEN_MEMORY_MS = 25 * 60 * 60 * 1000;

/** Remembers a store token the server handed out for this build, so its outputs can hide it. */
export function rememberJobToken(jobId: string, token: string, now = Date.now()): void {
  if (!token || token.length < MIN_SECRET_LENGTH) return;
  const kept = (minted.get(jobId) ?? []).filter((entry) => entry.until > now && entry.value !== token);
  kept.push({ value: token, until: now + TOKEN_MEMORY_MS });
  minted.set(jobId, kept.slice(-50));
}

/** Test hook: forget every remembered token. */
export function clearJobTokens(): void { minted.clear(); }

function liveValues(jobId: string, now = Date.now()): string[] {
  const values = (minted.get(jobId) ?? []).filter((entry) => entry.until > now).map((entry) => entry.value);
  const key = runMintKey(jobId, now);
  return key ? [...values, key] : values;
}

function openCipher(cipher: string | null | undefined): string | null {
  if (!cipher) return null;
  try { return decrypt(cipher); } catch { return null; }
}

/** The secret values stored with the build: storefront password and the Shopify app secret. */
function storedValues(job: Pick<FactoryJobRecord, 'storefront_password_cipher' | 'client_secret_cipher'>): string[] {
  return [openCipher(job.storefront_password_cipher), openCipher(job.client_secret_cipher)].filter((value): value is string => Boolean(value));
}

/** Every secret value of this build the server knows right now. */
export function jobSecretValues(job: Pick<FactoryJobRecord, 'id' | 'storefront_password_cipher' | 'client_secret_cipher'>): string[] {
  return [...storedValues(job), ...liveValues(job.id)];
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const compiled = new Map<string, RegExp[]>();

function patternsFor(values: Iterable<string>): RegExp[] {
  const variants = new Set<string>();
  for (const raw of values) {
    const value = String(raw ?? '');
    if (value.length < MIN_SECRET_LENGTH) continue;
    variants.add(value);
    // The same value as it appears in a URL and inside a JSON string.
    const encoded = encodeURIComponent(value);
    if (encoded !== value) variants.add(encoded);
    const json = JSON.stringify(value).slice(1, -1);
    if (json !== value) variants.add(json);
  }
  const sorted = [...variants].sort((a, b) => b.length - a.length);
  const key = sorted.join('\u0000');
  const cached = compiled.get(key);
  if (cached) return cached;
  const patterns = sorted.map((value) => (value.length >= WHOLE_WORD_BELOW
    ? new RegExp(escapeRegExp(value), 'g')
    : new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(value)}(?![A-Za-z0-9])`, 'g')));
  if (compiled.size > 500) compiled.clear();
  compiled.set(key, patterns);
  return patterns;
}

/** Replaces each of `values` in `text` (longest first). Short values only as whole words. */
export function redactValues(text: string, values: Iterable<string>): string {
  let out = text;
  for (const pattern of patternsFor(values)) out = out.replace(pattern, HIDDEN);
  return out;
}

type JobLike = Pick<FactoryJobRecord, 'id' | 'storefront_password_cipher' | 'client_secret_cipher'>;

/**
 * A redactor for one build: both layers. The stored values are read once; the run's mint key and the
 * minted tokens are looked up at each call (they change per run).
 */
export async function jobRedactor(jobOrId: JobLike | string): Promise<(text: string) => string> {
  const job = typeof jobOrId === 'string' ? await db.getFactoryJob(jobOrId).catch(() => null) : jobOrId;
  const jobId = typeof jobOrId === 'string' ? jobOrId : jobOrId.id;
  const fixed = job ? storedValues(job) : [];
  return (text: string) => scrubSecrets(redactValues(text, [...fixed, ...liveValues(jobId)]));
}

/** A copy of `value` with `redact` applied to every string in it (for JSON answers like the live status). */
export function redactStrings<T>(value: T, redact: (text: string) => string, depth = 0): T {
  if (typeof value === 'string') return redact(value) as T;
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((entry) => redactStrings(entry, redact, depth + 1)) as T;
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) out[key] = redactStrings(entry, redact, depth + 1);
  return out as T;
}

/** `text` with this build's known secret values hidden, then the pattern layer. */
export function redactForJob(job: JobLike, text: string): string {
  return scrubSecrets(redactValues(text, jobSecretValues(job)));
}
