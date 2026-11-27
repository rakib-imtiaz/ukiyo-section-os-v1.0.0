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

/** True when `target` (after following links) sits inside `root`. A path that does not exist is false. */
export async function realInside(root: string, target: string): Promise<boolean> {
  if (!isInside(root, target)) return false;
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

export async function hostedSettings(accountId: string): Promise<HostedSettings> {
  const stored = await db.getSetting(settingKey(accountId)).catch(() => null) as Partial<HostedSettings> | null;
  return { budgetUsd: cleanBudget(stored?.budgetUsd, hostedConfig.defaultBudgetUsd) };
}

export async function saveHostedSettings(accountId: string, patch: Partial<HostedSettings>): Promise<HostedSettings> {
  const current = await hostedSettings(accountId);
  const next: HostedSettings = { budgetUsd: patch.budgetUsd === undefined ? current.budgetUsd : cleanBudget(patch.budgetUsd, current.budgetUsd) };
  await db.setSetting(settingKey(accountId), next);
  return next;
}
