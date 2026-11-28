// Account rules every module agrees on: when an account may use Manasites, and what a client sees.
import { CloudError, iso } from './context';
import type { AccountRow } from './db';

/** Active status and not past its end date. */
export function accountUsable(account: AccountRow, now: number): boolean {
  return account.status === 'active' && (account.expires_at == null || account.expires_at > now);
}

/** Plans for the web version only: web sign-ups (src/web.ts) and credit-pack buyers (src/webhooks.ts, src/billing). */
export const WEB_ONLY_PLANS: ReadonlySet<string> = new Set(['web']);

/**
 * May this account use the desktop app? Every plan except the web-only ones: desktop subscriptions,
 * trials and accounts made by an admin ('standard'). A web account that buys a desktop plan gets
 * that plan's name, so it is let in from then on; credit packs never change the plan.
 */
export function desktopIncluded(account: AccountRow): boolean {
  return !WEB_ONLY_PLANS.has(account.plan);
}

/** The refusal for a web-only account at desktop sign-in, heartbeat and pass checks. */
export const desktopNotIncluded = () => new CloudError(403, 'DESKTOP_NOT_INCLUDED', 'Your plan covers the web version only. The desktop app needs a Desktop plan or the free trial.');

/** The account as the desktop app sees it. */
export function publicAccount(account: AccountRow) {
  return { email: account.email, plan: account.plan, seats: account.seats, expiresAt: iso(account.expires_at) };
}
