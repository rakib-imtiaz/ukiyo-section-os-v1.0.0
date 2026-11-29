// /api/hosted/admin/ai — Admin → AI engine (owner only; anyone else gets 404). See ai-engine.ts.
//
//   GET    /                     the page: keys (masked), who does what, model slots, routing, money, history
//   PUT    /keys/:provider       { key }  anthropic | openrouter → live check, then saved encrypted
//   POST   /keys/:provider/test  live check of the key in use now
//   DELETE /keys/:provider       back to the server's env key (if any)
//   PUT    /roles                { orchestrator?, fixes?, tiers?, providers? }  (null = back to the server default)
//   PUT    /slots                { server?, plans?: { desktop_solo?, desktop_studio?, desktop_agency?, web?, owner? } }
//                                builds at the same time, 1–10 (null = back to the default; build-slots.ts)
//
// A key is never sent back, not even in an error: only its mask ("sk-or-…a1b2").
import { Router, type NextFunction, type Request, type Response } from 'express';
import { AI_PROVIDERS, aiAudit, aiEngineView, keyProblem, removeKey, rolesProblem, saveKey, saveRoles, testKey, type AiProvider, type RolesChange } from './ai-engine';
import { defaultBudget } from './accounts';
import { buildStoreSummary } from '../factory/build-stores';
import { buildSlotsView, saveSlots, slotsProblem, type SlotsChange } from './build-slots';
import { readUsageLog } from './usage';
import { requireOwner } from './routes';
import { currentAccount, requireHostedAccount, requireSameOrigin } from './session';

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);

const providerOf = (request: Request): AiProvider | null => {
  const value = String(request.params.provider ?? '').toLowerCase();
  return (AI_PROVIDERS as readonly string[]).includes(value) ? value as AiProvider : null;
};

/** Today's AI cost (UTC day) per provider, from the usage log: OpenRouter model ids have a "/". */
async function spendToday(now = Date.now()) {
  const start = new Date(now); start.setUTCHours(0, 0, 0, 0);
  const out = { anthropicUsd: 0, openRouterUsd: 0, calls: 0 };
  for (const line of await readUsageLog()) {
    if (line.at < start.getTime()) continue;
    if (line.model.includes('/')) out.openRouterUsd += line.usd; else out.anthropicUsd += line.usd;
    out.calls += 1;
  }
  return { anthropicUsd: Math.round(out.anthropicUsd * 10_000) / 10_000, openRouterUsd: Math.round(out.openRouterUsd * 10_000) / 10_000, calls: out.calls };
}

async function page() {
  const [view, history, budget, today, slots, stores] = await Promise.all([aiEngineView(), aiAudit(), defaultBudget(), spendToday(), buildSlotsView(), buildStoreSummary().catch(() => null)]);
  return {
    ...view, history: history.slice(0, 30),
    money: { defaultBudgetUsd: budget.usd, defaultBudgetSource: budget.source, today },
    // Builds at the same time: the server's number and one per plan (enforced by the scheduler).
    slots: { ...slots, buildStores: stores ? { total: stores.total, free: stores.free } : null },
  };
}

export function createAdminAiRouter() {
  const router = Router();
  router.use(requireHostedAccount, requireOwner, requireSameOrigin);
  router.use((_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });
  const who = (response: Response) => currentAccount(response)?.email ?? null;

  router.get('/', handle(async (_request, response) => { response.json(await page()); }));

  router.put('/keys/:provider', handle(async (request, response) => {
    const provider = providerOf(request);
    if (!provider) { response.status(404).json({ error: 'Not found.' }); return; }
    const key = typeof request.body?.key === 'string' ? request.body.key.trim() : '';
    const problem = keyProblem(provider, key);
    if (problem) { response.status(422).json({ error: problem, code: 'BAD_KEY' }); return; }
    const check = await saveKey(provider, key, who(response));
    if (check.ok === false) { response.status(422).json({ error: `${check.message} It was not saved.`, code: 'KEY_REFUSED' }); return; }
    response.json({ check, page: await page() });
  }));

  router.post('/keys/:provider/test', handle(async (request, response) => {
    const provider = providerOf(request);
    if (!provider) { response.status(404).json({ error: 'Not found.' }); return; }
    response.json({ check: await testKey(provider, who(response)), page: await page() });
  }));

  router.delete('/keys/:provider', handle(async (request, response) => {
    const provider = providerOf(request);
    if (!provider) { response.status(404).json({ error: 'Not found.' }); return; }
    await removeKey(provider, who(response));
    response.json({ page: await page() });
  }));

  router.put('/roles', handle(async (request, response) => {
    const body = (request.body && typeof request.body === 'object' ? request.body : {}) as RolesChange;
    const change: RolesChange = {};
    if ('orchestrator' in body) change.orchestrator = body.orchestrator ?? null;
    if ('fixes' in body) change.fixes = body.fixes ?? null;
    if ('tiers' in body && body.tiers && typeof body.tiers === 'object') change.tiers = body.tiers;
    if ('providers' in body) change.providers = body.providers ?? null;
    const problem = rolesProblem(change);
    if (problem) { response.status(422).json({ error: problem, code: 'BAD_REQUEST' }); return; }
    await saveRoles(change, who(response));
    response.json({ page: await page() });
  }));

  router.put('/slots', handle(async (request, response) => {
    const body = (request.body && typeof request.body === 'object' ? request.body : {}) as SlotsChange;
    const change: SlotsChange = {};
    if ('server' in body) change.server = body.server ?? null;
    if ('plans' in body) change.plans = body.plans;
    const problem = slotsProblem(change);
    if (problem) { response.status(422).json({ error: problem, code: 'BAD_REQUEST' }); return; }
    await saveSlots(change, who(response));
    response.json({ page: await page() });
  }));

  return router;
}
