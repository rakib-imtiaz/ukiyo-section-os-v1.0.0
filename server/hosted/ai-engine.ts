// Admin → AI engine (hosted mode, owner only): the AI keys and "who does what", saved in the app
// database instead of the server's env file, so the owner never needs SSH to change them.
//
// Keys (Anthropic, OpenRouter) are stored encrypted with APP_ENCRYPTION_KEY (security.ts encrypt) and
// shown only masked ("sk-or-…a1b2"). The engine uses the admin-saved key first and the server's env
// key as the fallback (MANASITES_ENGINE_API_KEY, MANASITES_OPENROUTER_API_KEY). Every change adds a
// line to the audit list (never the key, not even its last characters).
//
// Who does what maps onto the knobs the engine already reads, so a change takes effect at the next
// session that starts (normally the next build):
//   Orchestrator tier  → cloneModel  (was MANASITES_BUILD_MODEL)      server/factory/settings.ts
//   Fix rounds tier    → fixModel    (was MANASITES_FIX_MODEL)        server/factory/settings.ts
//   Model per tier     → MANASITES_ENGINE_ROUTE_<TIER> (an OpenRouter model) or the tier's Claude model
//   Effort per tier    → MANASITES_ENGINE_EFFORT_<TIER>               engine/src/models.ts resolveModel
//   OpenRouter hosts   → MANASITES_ENGINE_OPENROUTER_PROVIDERS        engine/src/openrouter.ts
// Admin values win over the env; the env (then the built-in default) applies to anything not set here.
import { config } from '../config';
import { db } from '../db';
import { decrypt, encrypt } from '../security';
import { MODELS, OPENROUTER_MODELS, TIERS, type Effort, type Tier } from '../../engine/src/models';
import { DEFAULT_PROVIDERS } from '../../engine/src/openrouter';
import { BOT_MODELS, type BotModel } from '../factory/types';
import { envAny } from '../../engine/src/env-names';

export type AiProvider = 'anthropic' | 'openrouter';
export const AI_PROVIDERS: readonly AiProvider[] = ['anthropic', 'openrouter'];
const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
/** Hosts we checked keep no data (OpenRouter's zero-data-retention list, 2026-11-29). */
export const ZDR_HOSTS: readonly string[] = DEFAULT_PROVIDERS;

const PROVIDER = {
  anthropic: { name: 'Anthropic', prefix: 'sk-ant-', env: 'MANASITES_ENGINE_API_KEY' },
  openrouter: { name: 'OpenRouter', prefix: 'sk-or-', env: 'MANASITES_OPENROUTER_API_KEY' },
} as const;

interface StoredKey { enc: string; savedAt: string; savedBy: string | null }
interface TierChoice { model: string; effort: Effort | null }
interface Stored {
  keys: Partial<Record<AiProvider, StoredKey>>;
  orchestrator?: BotModel | null;
  fixes?: BotModel | null;
  tiers: Partial<Record<Tier, TierChoice>>;
  /** null = not set here (env / default). [] = any zero-retention host. */
  providers?: string[] | null;
}

const KEY = 'hosted_ai_engine';
const AUDIT_KEY = 'hosted_ai_engine_audit';

async function readStored(): Promise<Stored> {
  const raw = await db.getSetting(KEY).catch(() => null) as Partial<Stored> | null;
  return { keys: raw?.keys && typeof raw.keys === 'object' ? raw.keys : {}, orchestrator: raw?.orchestrator ?? null, fixes: raw?.fixes ?? null, tiers: raw?.tiers && typeof raw.tiers === 'object' ? raw.tiers : {}, providers: Array.isArray(raw?.providers) ? raw.providers : null };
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

// ---- audit ----------------------------------------------------------------------------------------

export interface AuditLine { at: string; by: string | null; action: string; detail: string }

/** One line per change: in the page's history, the app's audit table, and the server log. Never a key. */
export async function auditAi(by: string | null, action: string, detail: string) {
  const line: AuditLine = { at: new Date().toISOString(), by, action, detail: detail.slice(0, 300) };
  const list = await db.getSetting(AUDIT_KEY).catch(() => null);
  await db.setSetting(AUDIT_KEY, [line, ...(Array.isArray(list) ? list as AuditLine[] : [])].slice(0, 100));
  await db.audit(null, `ai_engine.${action}`, by ?? 'owner', { detail: line.detail }).catch(() => {});
  console.info(`[audit] ai-engine ${action} by ${by ?? 'owner'}: ${line.detail}`);
}
export async function aiAudit(): Promise<AuditLine[]> {
  const list = await db.getSetting(AUDIT_KEY).catch(() => null);
  return Array.isArray(list) ? list as AuditLine[] : [];
}

// ---- keys -----------------------------------------------------------------------------------------

/** "sk-or-…a1b2": the prefix and the last 4 characters, never more. */
export function maskKey(key: string): string {
  const prefix = /^(sk-(?:ant|or)-(?:[a-z0-9]{2,6}-)?)/i.exec(key)?.[1] ?? key.slice(0, 3);
  return `${prefix}…${key.slice(-4)}`;
}

const envKey = (provider: AiProvider) => envAny(PROVIDER[provider].env)?.trim() || null;

async function adminKey(provider: AiProvider): Promise<string | null> {
  const stored = (await readStored()).keys[provider];
  if (!stored?.enc) return null;
  try { return decrypt(stored.enc); } catch { return null; }
}

/** The key the engine bills to: the one saved in Admin → AI engine, else the server's env key. */
export async function hostedEngineKey(provider: AiProvider): Promise<string | null> {
  return (await adminKey(provider).catch(() => null)) ?? envKey(provider);
}

/** Why a pasted key can't be one (null = it looks right). */
export function keyProblem(provider: AiProvider, key: string): string | null {
  const spec = PROVIDER[provider];
  if (key.length < 20 || key.length > 400 || /\s/.test(key)) return 'That key looks incomplete. Paste the whole key, with no spaces.';
  if (!key.startsWith(spec.prefix)) return `That does not look like an ${spec.name} key (it starts with ${spec.prefix}).`;
  return null;
}

export interface KeyCheck { ok: boolean | null; message: string; limitUsd?: number | null; usageUsd?: number | null; remainingUsd?: number | null }

// Tests and local demos point the checks at a stand-in; production always calls the real hosts.
const checkUrl = (provider: AiProvider) => {
  const override = !config.production ? process.env[provider === 'anthropic' ? 'MANASITES_AI_CHECK_ANTHROPIC_URL' : 'MANASITES_AI_CHECK_OPENROUTER_URL']?.trim() : '';
  return override || (provider === 'anthropic' ? 'https://api.anthropic.com/v1/models' : 'https://openrouter.ai/api/v1/key');
};

/** A live check that costs nothing: Anthropic lists models; OpenRouter tells the key's limit and use. */
export async function checkKey(provider: AiProvider, key: string): Promise<KeyCheck> {
  const name = PROVIDER[provider].name;
  let response: Response;
  try {
    response = await fetch(checkUrl(provider), {
      headers: provider === 'anthropic' ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
  } catch { return { ok: null, message: `Could not reach ${name} to check the key. Try again in a moment.` }; }
  if (response.status === 401 || response.status === 403) return { ok: false, message: `${name} did not accept this key.` };
  if (!response.ok) return { ok: null, message: `${name} answered ${response.status} when checking. Try again later.` };
  if (provider === 'openrouter') {
    const data = ((await response.json().catch(() => ({}))) as { data?: Record<string, unknown> }).data ?? {};
    const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : null);
    const limitUsd = num(data.limit);
    const usageUsd = num(data.usage);
    const remainingUsd = num(data.limit_remaining) ?? (limitUsd != null && usageUsd != null ? Math.round((limitUsd - usageUsd) * 100) / 100 : null);
    return { ok: true, message: limitUsd == null ? 'OpenRouter accepted the key. It has no spending limit.' : `OpenRouter accepted the key. ${remainingUsd != null ? `$${remainingUsd.toFixed(2)} of its $${limitUsd.toFixed(2)} limit is left.` : `Limit $${limitUsd.toFixed(2)}.`}`, limitUsd, usageUsd, remainingUsd };
  }
  return { ok: true, message: 'Anthropic accepted the key.' };
}

/** Saves a key after a live check. A key the provider refuses is not saved; an unreachable provider saves it unchecked. */
export async function saveKey(provider: AiProvider, key: string, by: string | null): Promise<KeyCheck> {
  const check = await checkKey(provider, key);
  if (check.ok === false) return check;
  await update((stored) => { stored.keys[provider] = { enc: encrypt(key), savedAt: new Date().toISOString(), savedBy: by }; });
  await auditAi(by, 'key.saved', `${PROVIDER[provider].name} key saved${check.ok ? ' and checked' : ' (not checked)'}`);
  return check;
}

export async function removeKey(provider: AiProvider, by: string | null): Promise<void> {
  await update((stored) => { delete stored.keys[provider]; });
  await auditAi(by, 'key.removed', `${PROVIDER[provider].name} key removed${envKey(provider) ? '; the server key is used again' : ''}`);
}

/** "Test key": the key in use now (admin first, else the server's). */
export async function testKey(provider: AiProvider, by: string | null): Promise<KeyCheck> {
  const key = await hostedEngineKey(provider);
  if (!key) return { ok: false, message: `No ${PROVIDER[provider].name} key is set.` };
  const check = await checkKey(provider, key);
  await auditAi(by, 'key.tested', `${PROVIDER[provider].name} key tested: ${check.ok === true ? 'accepted' : check.ok === false ? 'refused' : 'not reachable'}`);
  return check;
}

// ---- who does what --------------------------------------------------------------------------------

const pickTier = (value: string | undefined): BotModel | null => {
  const tier = value?.trim().toLowerCase();
  return BOT_MODELS.includes(tier as BotModel) ? tier as BotModel : null;
};

/** Orchestrator and fix-round tiers saved here (null = not set here). Read by server/factory/settings.ts. */
export async function adminTiers(): Promise<{ build: BotModel | null; fix: BotModel | null }> {
  if (!config.hosted) return { build: null, fix: null };
  const stored = await readStored().catch(() => null);
  return { build: stored?.orchestrator ?? null, fix: stored?.fixes ?? null };
}

const routeEnv = (tier: Tier) => envAny(`MANASITES_ENGINE_ROUTE_${tier.toUpperCase()}`)?.trim().toLowerCase() || '';
const effortEnv = (tier: Tier) => envAny(`MANASITES_ENGINE_EFFORT_${tier.toUpperCase()}`)?.trim().toLowerCase() || '';

/** What each tier runs on now: model id ("claude" = the tier's own Claude model), effort, and where that comes from. */
function effectiveTier(tier: Tier, stored: Stored) {
  const saved = stored.tiers[tier];
  const route = saved ? (saved.model === 'claude' ? '' : saved.model) : routeEnv(tier);
  const openRouter = route.includes('/');
  const envEffort = EFFORTS.includes(effortEnv(tier) as Effort) ? effortEnv(tier) as Effort : null;
  const effort = openRouter ? null : (saved ? saved.effort ?? MODELS[tier].effort : envEffort ?? MODELS[tier].effort);
  return {
    tier, model: openRouter ? route : 'claude', modelId: openRouter ? route : MODELS[tier].id,
    name: openRouter ? OPENROUTER_MODELS[route]?.name ?? route : MODELS[tier].name,
    effort, defaultEffort: MODELS[tier].effort, source: saved ? 'admin' as const : (routeEnv(tier) || envEffort) ? 'env' as const : 'default' as const,
  };
}

const effectiveProviders = (stored: Stored) => {
  if (stored.providers) return { list: stored.providers, source: 'admin' as const };
  const raw = envAny('MANASITES_ENGINE_OPENROUTER_PROVIDERS')?.trim();
  if (!raw) return { list: [...DEFAULT_PROVIDERS], source: 'default' as const };
  return { list: raw.toLowerCase() === 'any' ? [] : raw.split(',').map((slug) => slug.trim().toLowerCase()).filter(Boolean), source: 'env' as const };
};

/**
 * What the runner adds to a Manasites Engine session's env in hosted mode (runner.ts): the admin's
 * tier routes, efforts and host order (they override the server's MANASITES_ENGINE_* values), and the
 * OpenRouter key when any tier runs on OpenRouter.
 */
export async function hostedEngineSpawn(): Promise<{ env: Record<string, string>; openRouterKey: string | null }> {
  const stored = await readStored();
  const env: Record<string, string> = {};
  for (const tier of TIERS) {
    const saved = stored.tiers[tier];
    if (!saved) continue;
    const name = tier.toUpperCase();
    env[`MANASITES_ENGINE_ROUTE_${name}`] = saved.model === 'claude' ? '' : saved.model;
    // '' = the model's own default effort (an env effort no longer applies to a slot set here).
    env[`MANASITES_ENGINE_EFFORT_${name}`] = saved.model === 'claude' ? saved.effort ?? '' : '';
  }
  if (stored.providers) env.MANASITES_ENGINE_OPENROUTER_PROVIDERS = stored.providers.length ? stored.providers.join(',') : 'any';
  const routed = TIERS.some((tier) => effectiveTier(tier, stored).model !== 'claude');
  return { env, openRouterKey: routed ? await hostedEngineKey('openrouter') : null };
}

/**
 * A test on ONE build: its page steps run on an OpenRouter model, while its other steps, its fix
 * rounds and every other build stay on Claude (the tier routes above are server-wide). The owner sets
 * it by hand for a build on our own test site (app_settings `hosted_test_route:<job id>` =
 * {"pages":"deepseek/deepseek-v4.1-flash-1017"}); there is no page or API for it, so a customer
 * build never gets one. Only models in OPENROUTER_MODELS count, and "haiku" (the page steps run on
 * Claude Haiku 5.5 instead of Sonnet: test M1 of the 2026-12-01 plan).
 */
export async function testPageRoute(jobId: string): Promise<string | null> {
  if (!config.hosted) return null;
  const raw = await db.getSetting(`hosted_test_route:${jobId}`).catch(() => null) as { pages?: unknown } | null;
  const model = typeof raw?.pages === 'string' ? raw.pages.trim().toLowerCase() : '';
  return model === 'haiku' || OPENROUTER_MODELS[model] ? model : null;
}

export interface RolesChange {
  orchestrator?: BotModel | null;
  fixes?: BotModel | null;
  tiers?: Partial<Record<Tier, { model: string; effort?: Effort | null } | null>>;
  providers?: string[] | null;
}

/** Checks a "who does what" change; returns the error to show, or null. */
export function rolesProblem(change: RolesChange): string | null {
  for (const key of ['orchestrator', 'fixes'] as const) {
    const value = change[key];
    if (value !== undefined && value !== null && !BOT_MODELS.includes(value)) return `${key === 'orchestrator' ? 'Orchestrator' : 'Fix rounds'} must be opus, sonnet or haiku.`;
  }
  for (const [tier, choice] of Object.entries(change.tiers ?? {})) {
    if (!(TIERS as readonly string[]).includes(tier)) return `Unknown tier "${tier}".`;
    if (choice === null) continue;
    if (!choice || typeof choice.model !== 'string' || (choice.model !== 'claude' && !OPENROUTER_MODELS[choice.model])) return `Pick a model from the list for the ${tier} slot.`;
    if (choice.effort != null && (choice.model !== 'claude' || !EFFORTS.includes(choice.effort))) return choice.model !== 'claude' ? 'OpenRouter models take no effort setting.' : 'Effort must be low, medium, high, xhigh or max.';
  }
  if (change.providers != null) {
    if (!Array.isArray(change.providers) || change.providers.length > 8 || change.providers.some((slug) => typeof slug !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,40}$/.test(slug))) return 'Hosts are OpenRouter slugs like fireworks or google-vertex (at most 8).';
  }
  return null;
}

export async function saveRoles(change: RolesChange, by: string | null): Promise<void> {
  const notes: string[] = [];
  await update((stored) => {
    if (change.orchestrator !== undefined) { stored.orchestrator = change.orchestrator; notes.push(`Orchestrator → ${change.orchestrator ?? 'server default'}`); }
    if (change.fixes !== undefined) { stored.fixes = change.fixes; notes.push(`Fix rounds → ${change.fixes ?? 'server default'}`); }
    for (const [tier, choice] of Object.entries(change.tiers ?? {}) as Array<[Tier, { model: string; effort?: Effort | null } | null]>) {
      if (choice === null) { delete stored.tiers[tier]; notes.push(`${tier} slot → server default`); continue; }
      stored.tiers[tier] = { model: choice.model, effort: choice.model === 'claude' ? choice.effort ?? null : null };
      notes.push(`${tier} slot → ${choice.model === 'claude' ? MODELS[tier].name : choice.model}${choice.model === 'claude' && choice.effort ? ` (${choice.effort})` : ''}`);
    }
    if (change.providers !== undefined) { stored.providers = change.providers; notes.push(`OpenRouter hosts → ${change.providers === null ? 'server default' : change.providers.length ? change.providers.join(', ') : 'any zero-retention host'}`); }
  });
  if (notes.length) await auditAi(by, 'roles.saved', notes.join('; '));
}

// ---- the page -------------------------------------------------------------------------------------

const BUILD_ENV = 'MANASITES_BUILD_MODEL';
const FIX_ENV = 'MANASITES_FIX_MODEL';

/** Everything Admin → AI engine shows. Keys only masked. */
export async function aiEngineView() {
  const stored = await readStored();
  const keys = await Promise.all(AI_PROVIDERS.map(async (provider) => {
    const saved = stored.keys[provider];
    const admin = await adminKey(provider).catch(() => null);
    const server = envKey(provider);
    return {
      provider, name: PROVIDER[provider].name, prefix: PROVIDER[provider].prefix, envName: PROVIDER[provider].env,
      saved: admin ? { masked: maskKey(admin), savedAt: saved?.savedAt ?? null, savedBy: saved?.savedBy ?? null } : null,
      unreadable: Boolean(saved?.enc && !admin),
      server: server ? { masked: maskKey(server) } : null,
      inUse: admin ? 'admin' as const : server ? 'env' as const : null,
    };
  }));
  const tiers = Object.fromEntries(TIERS.map((tier) => [tier, effectiveTier(tier, stored)])) as Record<Tier, ReturnType<typeof effectiveTier>>;
  const buildEnv = pickTier(envAny(BUILD_ENV));
  const fixEnv = pickTier(envAny(FIX_ENV));
  const build = stored.orchestrator ?? buildEnv ?? 'sonnet';
  const fix = stored.fixes ?? fixEnv ?? 'opus';
  const source = (admin: unknown, env: unknown) => (admin ? 'admin' as const : env ? 'env' as const : 'default' as const);
  const runsOn = (tier: Tier) => tiers[tier].name;
  // TODO(escalation): "cheap first, then escalate to" needs a retry-on-a-higher-tier step in the build
  // loop (server/factory/convergence.ts). Until then every role shows it as not available yet.
  const roles = [
    { id: 'orchestrator', label: 'Orchestrator', what: 'The main build session: reads the site, plans the theme and runs the build.', tier: build, settable: true, source: source(stored.orchestrator, buildEnv), envName: BUILD_ENV, runsOn: runsOn(build), note: null },
    { id: 'pages', label: 'Page workers', what: 'One session per page. The build plan picks each page’s tier.', tier: null, settable: false, source: 'fixed' as const, envName: null, runsOn: `Plan’s choice, never above ${runsOn(build)}`, note: 'Follows the build plan, capped at the Orchestrator’s tier. It can’t be set on its own yet.' },
    { id: 'helpers', label: 'Helpers (sub-agents)', what: 'Short jobs a session hands off: HTTP calls, diffs, image checks.', tier: null, settable: false, source: 'fixed' as const, envName: null, runsOn: `Cheapest tier that fits, never above the session’s`, note: 'The session picks the tier per job. It can’t be set on its own yet.' },
    { id: 'checks', label: 'Checks', what: 'Verify steps in the build plan. The browser check after a build uses no AI.', tier: null, settable: false, source: 'fixed' as const, envName: null, runsOn: `Plan’s choice, never above ${runsOn(build)}`, note: 'Follows the build plan, like page workers. It can’t be set on its own yet.' },
    { id: 'fixes', label: 'Fix rounds', what: 'Sessions that fix what the check found.', tier: fix, settable: true, source: source(stored.fixes, fixEnv), envName: FIX_ENV, runsOn: runsOn(fix), note: null },
    { id: 'summaries', label: 'Summaries', what: 'Reads long web pages and answers one question about them.', tier: 'haiku' as BotModel, settable: false, source: 'fixed' as const, envName: null, runsOn: runsOn('haiku'), note: 'Always the Haiku slot. Change the Haiku slot below to change it.' },
  ].map((role) => ({ ...role, escalation: null as string | null }));
  const providers = effectiveProviders(stored);
  const routed = TIERS.filter((tier) => tiers[tier].model !== 'claude');
  const unchecked = providers.list.filter((slug) => !ZDR_HOSTS.includes(slug));
  const warnings: string[] = [];
  if (routed.length && !keys[1].inUse) warnings.push(`The ${routed.join(', ')} slot runs on OpenRouter, but no OpenRouter key is set. Sessions on that slot will fail until you add one.`);
  if (!keys[0].inUse) warnings.push('No Anthropic key is set. No build can start until you add one.');
  if (routed.length && unchecked.length) warnings.push(`${unchecked.join(', ')} ${unchecked.length === 1 ? 'is' : 'are'} not on our checked list of zero-retention hosts. The engine still asks OpenRouter for zero-retention hosts only, so a host that keeps data is skipped, but check its policy before you send customer code there.`);
  if (routed.length && providers.list.length === 0) warnings.push('Host order is "any": OpenRouter picks any zero-retention host. Customer code goes to hosts we have not checked one by one.');
  return {
    keys, roles, tiers,
    models: {
      claude: TIERS.map((tier) => ({ tier, id: MODELS[tier].id, name: MODELS[tier].name, rates: MODELS[tier].rates, defaultEffort: MODELS[tier].effort })),
      openRouter: Object.entries(OPENROUTER_MODELS).map(([id, spec]) => ({ id, name: spec.name, rates: spec.rates })),
      efforts: EFFORTS,
    },
    routing: { providers: providers.list, source: providers.source, defaults: [...DEFAULT_PROVIDERS], zdrHosts: [...ZDR_HOSTS], envName: 'MANASITES_ENGINE_OPENROUTER_PROVIDERS' },
    warnings,
  };
}
