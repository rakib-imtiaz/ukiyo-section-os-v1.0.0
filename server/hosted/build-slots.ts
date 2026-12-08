// Builds at the same time, in hosted mode (owner decision 2026-11-29).
//
// A queued build starts only when all three are true:
//   1. its account runs fewer builds than its number (plan: Solo 1, Studio 2, Agency 3, web credits 1;
//      super admin (owner) accounts 3; admins use their plan's number, roles.ts),
//   2. the server runs fewer builds than its number (default 3: there are 3 build stores),
//   3. a build store is free (download builds only; build-stores.ts bindBuildStore leases one).
// Otherwise it waits in the queue, and its card says why in plain words.
//
// Credits: a build holds its credits when it STARTS (beforeLaunch → billing.ts placeRunHold), not
// when it is queued, so a waiting build holds nothing. If the hold is refused at that moment (credits
// used up by then), the build leaves the queue with the reason; "Check" runs hold nothing.
//
// The numbers are set on Admin → AI engine and saved in the app database (one settings row, like the
// other admin AI settings). The server number falls back to FACTORY_CONCURRENCY, then to 3.
import { db, type FactoryJobRecord } from '../db';
import type { LaunchAnswer, LaunchPolicy, WaitReason } from '../factory/scheduler';
import type { RunMode } from '../factory/convergence';
import { auditAi } from './ai-engine';
import { billingAnswer, placeRunHold } from './billing';
import { accountPlan, isOwnerAccount } from './owners';

export const PLAN_SLOTS = [
  { id: 'desktop_solo', label: 'Solo', defaultValue: 1 },
  { id: 'desktop_studio', label: 'Studio', defaultValue: 2 },
  { id: 'desktop_agency', label: 'Agency', defaultValue: 3 },
  { id: 'web', label: 'Web (credits)', defaultValue: 1 },
  { id: 'owner', label: 'Owner (super admins)', defaultValue: 3 },
] as const;
export type SlotPlan = typeof PLAN_SLOTS[number]['id'];
export const SLOT_PLANS: readonly SlotPlan[] = PLAN_SLOTS.map((plan) => plan.id);
export const DEFAULT_SERVER_SLOTS = 3;
export const MAX_SLOTS = 10;
const ENV_NAME = 'FACTORY_CONCURRENCY';
const KEY = 'hosted_build_slots';

interface Stored { server: number | null; plans: Partial<Record<SlotPlan, number>> }

const validCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_SLOTS;

/** FACTORY_CONCURRENCY when it is set to a whole number (capped at MAX_SLOTS). */
export function envServerSlots(env: NodeJS.ProcessEnv = process.env): number | null {
  const raw = env[ENV_NAME]?.trim();
  const value = raw ? Number(raw) : NaN;
  return Number.isInteger(value) && value >= 1 ? Math.min(value, MAX_SLOTS) : null;
}

async function readStored(): Promise<Stored> {
  const raw = await db.getSetting(KEY).catch(() => null) as Partial<Stored> | null;
  const plans: Stored['plans'] = {};
  if (raw?.plans && typeof raw.plans === 'object') for (const plan of SLOT_PLANS) if (validCount(raw.plans[plan])) plans[plan] = raw.plans[plan];
  return { server: validCount(raw?.server) ? raw!.server! : null, plans };
}

let chain: Promise<unknown> = Promise.resolve();
function update(change: (stored: Stored) => void): Promise<Stored> {
  const next = chain.then(async () => {
    const stored = await readStored();
    change(stored);
    await db.setSetting(KEY, stored);
    return stored;
  });
  chain = next.catch(() => {});
  return next;
}

/** Which row of the plan table an account's Cloud plan uses ('web', empty or unknown → web). */
export function slotPlanOf(plan: string | null | undefined): Exclude<SlotPlan, 'owner'> {
  const value = String(plan ?? '').trim().toLowerCase();
  return value === 'desktop_solo' || value === 'desktop_studio' || value === 'desktop_agency' ? value : 'web';
}

/** Everything Admin → AI engine shows about builds at the same time. */
export async function buildSlotsView() {
  const stored = await readStored();
  const env = envServerSlots();
  const serverDefault = env ?? DEFAULT_SERVER_SLOTS;
  return {
    server: { value: stored.server ?? serverDefault, defaultValue: serverDefault, source: stored.server != null ? 'admin' as const : env != null ? 'env' as const : 'default' as const, envName: ENV_NAME },
    plans: PLAN_SLOTS.map((plan) => ({ id: plan.id, label: plan.label, value: stored.plans[plan.id] ?? plan.defaultValue, defaultValue: plan.defaultValue, source: stored.plans[plan.id] != null ? 'admin' as const : 'default' as const })),
    max: MAX_SLOTS,
  };
}

/** Builds the whole server runs at the same time. */
export async function serverSlots(): Promise<number> {
  return (await readStored()).server ?? envServerSlots() ?? DEFAULT_SERVER_SLOTS;
}

/** Builds this account may run at the same time. */
export async function accountSlots(accountId: string): Promise<{ limit: number; owner: boolean }> {
  const stored = await readStored();
  const owner = await isOwnerAccount(accountId);
  const plan: SlotPlan = owner ? 'owner' : slotPlanOf(await accountPlan(accountId));
  return { limit: stored.plans[plan] ?? PLAN_SLOTS.find((entry) => entry.id === plan)!.defaultValue, owner };
}

/** PUT /admin/ai/slots body: a number 1–10 sets it here, null goes back to the default. */
export interface SlotsChange { server?: number | null; plans?: Partial<Record<SlotPlan, number | null>> }

export function slotsProblem(change: SlotsChange): string | null {
  const bad = `Builds at the same time must be a whole number from 1 to ${MAX_SLOTS}.`;
  if (change.server !== undefined && change.server !== null && !validCount(change.server)) return bad;
  if (change.plans !== undefined) {
    if (!change.plans || typeof change.plans !== 'object' || Array.isArray(change.plans)) return 'plans must be an object.';
    for (const [plan, value] of Object.entries(change.plans)) {
      if (!(SLOT_PLANS as readonly string[]).includes(plan)) return `Unknown plan “${plan}”.`;
      if (value !== null && !validCount(value)) return bad;
    }
  }
  return null;
}

export async function saveSlots(change: SlotsChange, by: string | null): Promise<void> {
  const notes: string[] = [];
  await update((stored) => {
    if (change.server !== undefined && change.server !== stored.server) {
      stored.server = change.server;
      notes.push(`Builds at the same time (server) → ${change.server ?? 'default'}`);
    }
    for (const [plan, value] of Object.entries(change.plans ?? {}) as Array<[SlotPlan, number | null]>) {
      if ((stored.plans[plan] ?? null) === value) continue;
      if (value === null) delete stored.plans[plan]; else stored.plans[plan] = value;
      notes.push(`${PLAN_SLOTS.find((entry) => entry.id === plan)!.label} builds at the same time → ${value ?? 'default'}`);
    }
  });
  if (notes.length) await auditAi(by, 'slots.saved', notes.join('; '));
}

const ordinal = (count: number) => {
  const tens = count % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : count % 10 === 1 ? 'st' : count % 10 === 2 ? 'nd' : count % 10 === 3 ? 'rd' : 'th';
  return `${count}${suffix}`;
};

/** The line a waiting build's card shows (src/factory/types.ts plainDetail keeps it as it is). */
export function waitText(wait: WaitReason): string {
  if (wait.kind === 'paused') return 'Waiting — the AI engine is paused for now. This build starts by itself when it is back.';
  if (wait.kind === 'account') {
    const who = wait.owner ? 'your account runs' : 'your plan runs';
    return `Waiting — ${who} ${wait.limit} build${wait.limit === 1 ? '' : 's'} at a time. It starts when ${wait.limit === 1 ? 'your other build ends' : 'one of your other builds ends'}.`;
  }
  return `Waiting for a free build slot (${wait.position === 1 ? 'next in line' : `${ordinal(wait.position)} in line`}). It starts by itself.`;
}

/**
 * A build's run is about to start (its slot is claimed): hold its credits now. Refused (402: not
 * enough credits, budget used, AI spend cap) → the build leaves the queue and its line says why.
 * The account service can't be reached (5xx) → it stays queued and is tried again in a minute.
 */
export async function holdAtLaunch(job: FactoryJobRecord, mode: RunMode | undefined, hold: (job: FactoryJobRecord) => Promise<unknown> = placeRunHold): Promise<LaunchAnswer> {
  if (!job.account_id || mode?.kind === 'check') return 'go';
  try { await hold(job); return 'go'; }
  catch (error) {
    const answer = billingAnswer(error);
    if (answer.status >= 500) return 'later';
    const message = String(answer.payload.error ?? 'Not enough credits to start this build.');
    // Where it goes: a hand-started fix run keeps the build's last result; a build that never ran
    // goes back to draft (Start); anything else waits for you (Resume).
    const status = mode ? 'checked' : job.started_at ? 'blocked' : 'draft';
    // "Could not start: " marks the refusal: the build panel shows it as an error with what to do,
    // the card says "Couldn't start" (src/factory/panelModel.ts startRefusal).
    const moved = await db.updateFactoryJob(job.id, { status, status_detail: mode ? `Fix rounds not started — ${message}` : `Could not start: ${message}` });
    if (moved) await db.syncCloneProjectFromJob(moved).catch(() => {});
    return 'refused';
  }
}

export const hostedLaunchPolicy: LaunchPolicy = {
  describeWaits: true,
  serverSlots: () => serverSlots(),
  accountLimit: (job) => (job.account_id ? accountSlots(job.account_id) : Promise.resolve(null)),
  beforeLaunch: (job, mode) => holdAtLaunch(job, mode),
  waitText,
};
