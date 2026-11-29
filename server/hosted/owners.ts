// Which accounts belong to the owner (MANASITES_ADMIN_EMAILS), by account id. Billing only sees a
// build's account id, so every signed-in session tells this file whose id is whose. The email is
// checked against MANASITES_ADMIN_EMAILS each time, so removing an email there ends the skip at once.
//
// Owner builds skip the credit check (billing.ts): they hold no credits and are charged nothing. Each
// one is remembered here, so the Usage page can label it "owner build — no credits used".
import { db } from '../db';
import { hostedConfig } from './config';

const ACCOUNTS_KEY = 'hosted_owner_accounts';
const BUILDS_KEY = 'hosted_owner_builds';

const known = new Map<string, string>();
let loaded: Promise<void> | null = null;

const isAdmin = (email: string | null | undefined) => Boolean(email) && hostedConfig.adminEmails.includes(String(email).trim().toLowerCase());

async function load() {
  loaded ??= (async () => {
    const stored = await db.getSetting(ACCOUNTS_KEY).catch(() => null) as Record<string, string> | null;
    if (stored && typeof stored === 'object') for (const [id, email] of Object.entries(stored)) if (!known.has(id)) known.set(id, String(email));
  })();
  return loaded;
}

// Each account's Cloud plan, by account id, for "builds at the same time" (build-slots.ts): the
// scheduler only sees a build's account id. Kept from the sessions it sees, like the owner ids.
const PLANS_KEY = 'hosted_account_plans';
const plans = new Map<string, string>();
let plansLoaded: Promise<void> | null = null;
async function loadPlans() {
  plansLoaded ??= (async () => {
    const stored = await db.getSetting(PLANS_KEY).catch(() => null) as Record<string, string> | null;
    if (stored && typeof stored === 'object') for (const [id, plan] of Object.entries(stored)) if (!plans.has(id)) plans.set(id, String(plan));
  })();
  return plansLoaded;
}
function notePlan(account: { id: string; plan?: string }) {
  if (account.plan === undefined || plans.get(account.id) === account.plan) return;
  plans.set(account.id, account.plan);
  void loadPlans().then(() => db.setSetting(PLANS_KEY, Object.fromEntries(plans))).catch(() => {});
}

/** The account's plan as last seen in a session ('web', 'desktop_studio', …), or null when unknown. */
export async function accountPlan(accountId: string | null | undefined): Promise<string | null> {
  if (!accountId) return null;
  await loadPlans();
  return plans.get(accountId) ?? null;
}

/** A session was seen: remember an owner's account id and every account's plan (persisted, so
 *  builds resumed after a restart know too). */
export function noteAccount(account: { id: string; email: string; plan?: string }) {
  notePlan(account);
  if (!isAdmin(account.email) || known.get(account.id) === account.email) return;
  known.set(account.id, account.email);
  void load().then(() => db.setSetting(ACCOUNTS_KEY, Object.fromEntries(known))).catch(() => {});
}

/** True when this account id is one of the owner's (and its email is still in MANASITES_ADMIN_EMAILS). */
export async function isOwnerAccount(accountId: string | null | undefined): Promise<boolean> {
  if (!accountId) return false;
  await load();
  return isAdmin(known.get(accountId));
}

/** Builds that ran as owner builds (job ids). */
export async function ownerBuilds(): Promise<Set<string>> {
  const stored = await db.getSetting(BUILDS_KEY).catch(() => null);
  return new Set(Array.isArray(stored) ? stored.map(String) : []);
}

let chain: Promise<unknown> = Promise.resolve();
export function markOwnerBuild(jobId: string): Promise<void> {
  const next = chain.then(async () => {
    const builds = await ownerBuilds();
    if (builds.has(jobId)) return;
    builds.add(jobId);
    await db.setSetting(BUILDS_KEY, [...builds].slice(-5000));
  });
  chain = next.catch(() => {});
  return next;
}
