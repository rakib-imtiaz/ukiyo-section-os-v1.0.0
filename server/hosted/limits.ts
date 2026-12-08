// SEC-16 (2026-12-06): limits for the free operations of the web version: link previews and
// project uploads. They cost no credits, but each one uses the server (a browser, a build of the
// project, disk). Without limits, one account (also one with $0 credits) could fill the server.
//
// Per account:
//   - one preview at a time, and one upload at a time;
//   - a count per day (UTC): MANASITES_PREVIEWS_PER_DAY (default 30) and MANASITES_UPLOADS_PER_DAY
//     (default 20). 0 = no daily count.
// The counts are kept in memory: a restart of the web app starts the day's count again. That is good
// enough for a guard against floods; the credit holds stay the guard for paid work.
// The desktop app has no accounts, so no limits.
import { envAny } from '../../engine/src/env-names';

export const DEFAULT_PREVIEWS_PER_DAY = 30;
export const DEFAULT_UPLOADS_PER_DAY = 20;

function perDay(name: string, fallback: number): number | null {
  const raw = envAny(name)?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) return fallback;
  return value === 0 ? null : value;
}

export const previewsPerDay = () => perDay('MANASITES_PREVIEWS_PER_DAY', DEFAULT_PREVIEWS_PER_DAY);
export const uploadsPerDay = () => perDay('MANASITES_UPLOADS_PER_DAY', DEFAULT_UPLOADS_PER_DAY);

const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

type Kind = 'preview' | 'upload';
const counts = new Map<string, { day: string; count: number }>();
const uploadsInFlight = new Set<string>();

function used(kind: Kind, accountId: string, now = Date.now()): number {
  const entry = counts.get(`${kind}:${accountId}`);
  return entry && entry.day === today(now) ? entry.count : 0;
}

function count(kind: Kind, accountId: string, now = Date.now()) {
  const key = `${kind}:${accountId}`;
  const day = today(now);
  const entry = counts.get(key);
  counts.set(key, { day, count: entry && entry.day === day ? entry.count + 1 : 1 });
}

/** A refusal in plain words (HTTP 429), or null when the operation may start. */
export interface LimitRefusal { status: 429; error: string }

/**
 * May this account start a preview now? `running`: does it have a preview that is still going
 * (intake.ts). On yes, the preview is counted for today.
 */
export function claimPreview(accountId: string, running: boolean, now = Date.now()): LimitRefusal | null {
  if (running) return { status: 429, error: 'A preview is already running for your account. Wait for it to finish, then try again.' };
  const limit = previewsPerDay();
  if (limit != null && used('preview', accountId, now) >= limit) return { status: 429, error: `You have reached today's limit of ${limit} previews. You can preview again tomorrow (UTC).` };
  count('preview', accountId, now);
  return null;
}

/**
 * May this account start an upload now? On yes, the upload is counted for today and holds the
 * account's upload slot until `release()`.
 */
export function claimUpload(accountId: string, now = Date.now()): { refusal: LimitRefusal } | { release: () => void } {
  if (uploadsInFlight.has(accountId)) return { refusal: { status: 429, error: 'An upload is already in progress for your account. Wait for it to finish, then try again.' } };
  const limit = uploadsPerDay();
  if (limit != null && used('upload', accountId, now) >= limit) return { refusal: { status: 429, error: `You have reached today's limit of ${limit} uploads. You can upload again tomorrow (UTC).` } };
  count('upload', accountId, now);
  uploadsInFlight.add(accountId);
  let released = false;
  return { release: () => { if (!released) { released = true; uploadsInFlight.delete(accountId); } } };
}

/** Test hook: forget every count. */
export function resetLimits(): void { counts.clear(); uploadsInFlight.clear(); }
