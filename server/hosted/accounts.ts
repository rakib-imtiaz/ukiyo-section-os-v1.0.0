// What hosted mode keeps per account on this server: its folder (builds and uploads live under
// <workspace root>/accounts/<account>/), and its settings (today: "Budget per build").
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { db } from '../db';
import { MAX_BUDGET_USD, hostedConfig } from './config';

/** The account id as a folder/slug-safe key. */
export const accountKey = (accountId: string) => accountId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || 'account';

/** Every build and upload of this account lives under here — nothing of another account does. */
export const accountRoot = (accountId: string) => path.join(config.factory.workspaceRoot, 'accounts', accountKey(accountId));
export const accountIntakeRoot = (accountId: string) => path.join(accountRoot(accountId), '_intake');

const fold = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
export function isInside(root: string, target: string): boolean {
  const relative = path.relative(fold(path.resolve(root)), fold(path.resolve(target)));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** True when `target` (after following links) sits inside `root` (never `root` itself). A path that
 *  does not exist is false. Only the real paths count: builds stored before the server move
 *  (2026-11-29) keep /var/lib/vibeport-app/… paths, a link to /var/lib/manasites-app/…, and they
 *  must still match the new root. A link that points out of `root` still fails. */
export async function realInside(root: string, target: string): Promise<boolean> {
  try { return isInside(await realpath(root), await realpath(target)); } catch { return false; }
}

export interface HostedSettings {
  /** The most one build may charge, in credits (USD). The engine's cap is this ÷ the markup. */
  budgetUsd: number;
}

const settingKey = (accountId: string) => `hosted_account:${accountId}`;
const cleanBudget = (value: unknown, fallback: number) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.min(MAX_BUDGET_USD, Math.max(1, Math.round(amount * 100) / 100)) : fallback;
};

/**
 * The "Budget per build" of an account that never changed its own: the owner's admin Settings
 * (stored here), else MANASITES_HOSTED_BUDGET_USD (10).
 */
const DEFAULT_BUDGET_KEY = 'hosted_default_budget';
export async function defaultBudget(): Promise<{ usd: number; source: 'env' | 'admin' }> {
  const stored = await db.getSetting(DEFAULT_BUDGET_KEY).catch(() => null) as { usd?: unknown } | null;
  const amount = stored && stored.usd != null ? Number(stored.usd) : NaN;
  return Number.isFinite(amount) && amount >= 1 && amount <= MAX_BUDGET_USD
    ? { usd: Math.round(amount * 100) / 100, source: 'admin' }
    : { usd: hostedConfig.defaultBudgetUsd, source: 'env' };
}
/** null = back to MANASITES_HOSTED_BUDGET_USD. The caller checks the range (1 to MAX_BUDGET_USD). */
export async function saveDefaultBudget(usd: number | null) {
  await db.setSetting(DEFAULT_BUDGET_KEY, { usd: usd == null ? null : Math.round(usd * 100) / 100 });
  return defaultBudget();
}

export async function hostedSettings(accountId: string): Promise<HostedSettings> {
  const stored = await db.getSetting(settingKey(accountId)).catch(() => null) as Partial<HostedSettings> | null;
  return { budgetUsd: cleanBudget(stored?.budgetUsd, (await defaultBudget()).usd) };
}

/** The account saved its own starting budget (else it uses the default for new accounts). */
export async function startingBudgetChosen(accountId: string): Promise<boolean> {
  const stored = await db.getSetting(settingKey(accountId)).catch(() => null) as Partial<HostedSettings> | null;
  return stored?.budgetUsd != null;
}

export async function saveHostedSettings(accountId: string, patch: Partial<HostedSettings>): Promise<HostedSettings> {
  const current = await hostedSettings(accountId);
  const next: HostedSettings = { budgetUsd: patch.budgetUsd === undefined ? current.budgetUsd : cleanBudget(patch.budgetUsd, current.budgetUsd) };
  await db.setSetting(settingKey(accountId), next);
  return next;
}

/** The least budget (credits) a build run may start with: a few cents can't pay for one AI step. */
export const MIN_RUN_USD = 1;

/**
 * What one build may really use: the "Budget per build", but never more than the free credits.
 * With $5 free and a $10 budget, a build gets $4.99 instead of failing.
 *
 * The Cloud reports the free credits rounded to the NEAREST cent (cloud/src/credits.ts toUsd), but
 * holds against the exact balance. $44.996 free shows as $45.00, and a hold of $45.00 is refused
 * with "needs $45.00 and $45.00 is free" (TODO 2026-11-29; owner hit it 2026-12-08 on a $45 budget).
 * So one cent less than the shown figure is all that is surely free.
 */
export function effectiveBudget(budgetUsd: number, availableUsd: number | null | undefined): { usd: number; clamped: boolean } {
  if (availableUsd == null || !Number.isFinite(availableUsd)) return { usd: budgetUsd, clamped: false };
  const free = Math.max(0, Math.round(availableUsd * 100) - 1) / 100;
  return free < budgetUsd ? { usd: free, clamped: true } : { usd: budgetUsd, clamped: false };
}
