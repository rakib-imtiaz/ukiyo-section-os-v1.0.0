// Web sign-up rules, changed at runtime from the admin console (Settings → Web app). The env values
// (CLOUD_WEB_SIGNUP, CLOUD_SIGNUP_CREDITS_USD) are the defaults; a row in the `settings` table wins.
//
//   webSignup         open    any new email gets a web account at its first sign-in
//                     invite  a new web account needs a valid invite code (env CLOUD_WEB_SIGNUP=closed
//                             has always meant this, so it is read as `invite`)
//                     closed  no new web accounts, not even with an invite code; existing accounts
//                             still sign in
//   signupCreditsUsd  credits a new web account starts with (0-100 from the admin console), once per
//                     person: the email key (src/email-key.ts) is recorded in signup_grants
import type { CloudContext } from './context';
import { emailKey } from './email-key';

export const WEB_SIGNUP_MODES = ['open', 'invite', 'closed'] as const;
export type WebSignupMode = typeof WEB_SIGNUP_MODES[number];
export const MAX_SIGNUP_CREDITS_USD = 100;

export type SettingSource = 'env' | 'admin';

export const isWebSignupMode = (value: unknown): value is WebSignupMode => typeof value === 'string' && (WEB_SIGNUP_MODES as readonly string[]).includes(value);

/** The sign-up mode in force, and where it came from. */
export function webSignup(ctx: CloudContext): { mode: WebSignupMode; source: SettingSource } {
  const stored = ctx.db.getSetting('webSignup');
  return isWebSignupMode(stored) ? { mode: stored, source: 'admin' } : { mode: ctx.config.hosted.signup, source: 'env' };
}

/** Welcome credits for a new web account (USD), and where the amount came from. */
export function signupCredits(ctx: CloudContext): { usd: number; source: SettingSource } {
  const stored = ctx.db.getSetting('signupCreditsUsd');
  const amount = stored == null || stored === '' ? NaN : Number(stored);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_SIGNUP_CREDITS_USD
    ? { usd: Math.round(amount * 100) / 100, source: 'admin' }
    : { usd: ctx.config.hosted.signupCreditsUsd, source: 'env' };
}

/**
 * Welcome credits go to a person once (migration 8): true when this account's email key had none
 * yet, and records it. Plain SQL, safe inside the sign-in transaction. Called by addCredits for
 * every `signup` entry (src/credits.ts), so both ways into a new account (open sign-up, invite code)
 * follow it.
 */
export function claimSignupGrant(ctx: CloudContext, accountId: string): boolean {
  const account = ctx.db.accountById(accountId);
  if (!account) return false;
  const result = ctx.db.sql.prepare('INSERT INTO signup_grants (email_key, account_id, at) VALUES (?, ?, ?) ON CONFLICT (email_key) DO NOTHING')
    .run(emailKey(account.email), accountId, ctx.now());
  if (Number(result.changes) > 0) return true;
  ctx.db.audit(ctx.now(), 'system', 'credits.signup_skipped', accountId, { reason: 'already_granted_to_this_email' });
  return false;
}
