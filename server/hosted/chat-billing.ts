// Credits for the build chat (server/factory/chat.ts, 2026-12-07).
//
// Every AI run of the chat (a plan, an apply) holds credits of its own, with its own reference
// (`chat-<build>-<request>-plan` / `-apply`), from the account's FREE credits, never from the build's
// "Budget per build": a finished build that used its budget can still be changed by chat. The run
// settles at once when it ends, so the reply can show what it cost. The engine may spend
// hold ÷ markup. A run that fails on our side before or during its AI work is waived.
//
// Owner accounts (owners.ts) hold nothing and are charged nothing, as for builds. The server-wide AI
// caps (usage.ts) still apply to everyone.
import type { FactoryJobRecord } from '../db';
import { BillingError, heldAmount } from './billing';
import { HostedCloudError, hostedCloud } from './cloud';
import { isOwnerAccount } from './owners';
import { rememberCredits } from './session';
import { assertSpendAllowed } from './usage';

export interface ChatHold {
  ref: string;
  accountId: string;
  /** Owner account: no Cloud hold, nothing charged. */
  owner: boolean;
  markup: number;
  /** Credits held in the Cloud (0 for an owner). */
  amountUsd: number;
  /** What the engine may spend on this run, in AI dollars. */
  engineCapUsd: number;
}

/** Below this many free credits a chat run does not start (one small AI request costs about this). */
export const CHAT_MIN_CREDITS_USD = 0.1;
const DEFAULT_MARKUP = 3;
const round2 = (value: number) => Math.round(value * 100) / 100;

/** The markup an account pays now (×3 when the Cloud does not say). */
export async function chatMarkup(accountId: string): Promise<number> {
  const answer = await hostedCloud.credits(accountId, 1).catch(() => null);
  const markup = answer?.credits.markup;
  return typeof markup === 'number' && markup > 0 ? markup : DEFAULT_MARKUP;
}

/**
 * Holds the credits for one chat run. `engineCapUsd`: the most this run may spend on AI. A customer
 * with fewer free credits than cap × markup gets a smaller cap (what is free); under
 * CHAT_MIN_CREDITS_USD the run is refused (402 INSUFFICIENT_CREDITS).
 */
export async function placeChatHold(job: FactoryJobRecord, ref: string, engineCapUsd: number): Promise<ChatHold> {
  const accountId = job.account_id;
  if (!accountId) throw new BillingError(500, 'NO_ACCOUNT', 'This build does not belong to an account.');
  await assertSpendAllowed({ accountId });
  if (await isOwnerAccount(accountId)) return { ref, accountId, owner: true, markup: await chatMarkup(accountId), amountUsd: 0, engineCapUsd };
  const { credits } = await hostedCloud.credits(accountId, 1);
  const markup = credits.markup > 0 ? credits.markup : DEFAULT_MARKUP;
  // One cent below what is free: the Cloud refuses a hold that equals the free credits (TODO bug 2).
  const free = round2(credits.availableUsd - 0.01);
  const wanted = round2(engineCapUsd * markup);
  const amount = Math.min(wanted, free);
  if (amount < CHAT_MIN_CREDITS_USD) {
    throw new BillingError(402, 'INSUFFICIENT_CREDITS',
      `This request needs up to $${wanted.toFixed(2)} of credits and $${Math.max(0, credits.availableUsd).toFixed(2)} is free. Press the credits button at the top to add credits.`,
      { neededUsd: wanted, availableUsd: credits.availableUsd });
  }
  const answer = await hostedCloud.hold(accountId, ref, amount, `Build chat: ${job.name}`.slice(0, 120));
  rememberCredits(accountId, answer.credits);
  const amountUsd = heldAmount(amount, answer.hold?.amountUsd);
  return { ref, accountId, owner: false, markup, amountUsd, engineCapUsd: Math.floor((amountUsd / markup) * 1e4) / 1e4 };
}

/** Charges what the run cost (engine dollars × markup, never more than the hold) and frees the rest.
 *  `waive`: the run failed on our side; nothing is charged. Returns the credits charged. */
export async function settleChatHold(hold: ChatHold, engineUsd: number, waive = false): Promise<number> {
  if (hold.owner) return 0;
  try {
    const answer = await hostedCloud.settle(hold.accountId, hold.ref, Math.round(Math.max(0, engineUsd) * 1e6) / 1e6, waive ? 'platform_failure' : null);
    rememberCredits(hold.accountId, answer.credits);
    return answer.hold.chargedUsd ?? 0;
  } catch (error) {
    // The Cloud no longer knows this hold: nothing to charge.
    if (error instanceof HostedCloudError && error.status === 404) return 0;
    throw error;
  }
}
