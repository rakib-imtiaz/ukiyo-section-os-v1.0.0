// /api/hosted/admin/build-stores — the owner's "Build stores" page: the pool of Manasites dev stores
// that web "download" builds run on (server/factory/build-stores.ts). Super admins and admins (roles.ts);
// everyone else gets the unknown-route 404. No answer ever holds a store's secret or password.
//
//   GET    /             the pool: free / busy / needs attention (no secrets)
//   POST   /             add or refresh a store { label, storeUrl, clientId, clientSecret, storefrontPassword? }
//                       (the keys are tested with Shopify first; missing permissions are named)
//   PATCH  /:id          { enabled?, label?, healthy? }   (healthy: true puts a store back after a fix)
//   POST   /:id/reset    empty the store now (refused while a build uses it)
//   DELETE /:id          remove it (refused while a build uses it)
import { Router, type NextFunction, type Request, type Response } from 'express';
import { config } from '../config';
import { db } from '../db';
import { encrypt, normalizeShop } from '../security';
import { buildStoreSummary, resetBuildStore } from '../factory/build-stores';
import { requireConsole } from './roles';
import { requireHostedAccount, requireSameOrigin } from './session';

/** What a build needs from a build store's app (pages, menus, products, images, the draft theme). */
export const BUILD_STORE_SCOPES = ['read_themes', 'write_themes', 'write_content', 'write_online_store_navigation', 'write_products', 'write_publications', 'write_files'];

const handle = (run: (request: Request, response: Response) => Promise<void>) => (request: Request, response: Response, next: NextFunction) => { run(request, response).catch(next); };

/** Mint a token with the keys and list the granted permissions. Throws a plain-language error. */
async function testKeys(shop: string, clientId: string, clientSecret: string): Promise<{ shopName: string; missing: string[] }> {
  const minted = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
  }).catch(() => null);
  if (!minted) throw new Error(`Could not reach ${shop}.`);
  if (!minted.ok) throw new Error(`Shopify refused the keys (HTTP ${minted.status}). Check the Client ID and secret, and that the app is installed on this store.`);
  const accessToken = ((await minted.json()) as { access_token: string }).access_token;
  const answer = await fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/graphql.json`, {
    method: 'POST', headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '{ shop { name } appInstallation { accessScopes { handle } } }' }),
  });
  const body = (await answer.json().catch(() => ({}))) as { data?: { shop: { name: string }; appInstallation: { accessScopes: Array<{ handle: string }> } } };
  if (!body.data) throw new Error('The keys work, but Shopify did not list the app permissions.');
  const granted = new Set(body.data.appInstallation.accessScopes.map((scope) => scope.handle));
  // A write permission includes its read permission.
  const has = (scope: string) => granted.has(scope) || (scope.startsWith('read_') && granted.has(scope.replace('read_', 'write_')));
  return { shopName: body.data.shop.name, missing: BUILD_STORE_SCOPES.filter((scope) => !has(scope)) };
}

export function createAdminBuildStoresRouter() {
  const router = Router();
  router.use(requireHostedAccount, requireConsole, (_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });

  router.get('/', handle(async (_request, response) => { response.json(await buildStoreSummary()); }));

  router.post('/', requireSameOrigin, handle(async (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const shop = normalizeShop(String(body.storeUrl ?? '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''));
    const clientId = String(body.clientId ?? '').trim();
    const clientSecret = String(body.clientSecret ?? '').trim();
    const password = String(body.storefrontPassword ?? '').trim();
    if (!shop) { response.status(422).json({ error: 'The store address must be a *.myshopify.com domain.' }); return; }
    if (!/^[0-9a-f]{32}$/i.test(clientId)) { response.status(422).json({ error: 'The Client ID must be 32 letters and digits.' }); return; }
    if (!/^shpss_/.test(clientSecret)) { response.status(422).json({ error: 'The Client secret must start with shpss_.' }); return; }
    let tested: { shopName: string; missing: string[] };
    try { tested = await testKeys(shop, clientId, clientSecret); }
    catch (error) { response.status(422).json({ error: error instanceof Error ? error.message : 'Could not test the keys.' }); return; }
    if (tested.missing.length) { response.status(422).json({ error: `The app on ${shop} is missing these permissions: ${tested.missing.join(', ')}. Add them, release a new version, install it again, then try again.`, missing: tested.missing }); return; }
    const label = String(body.label ?? '').trim().slice(0, 80) || tested.shopName;
    await db.upsertBuildStore({ label, shop_domain: shop, client_id: clientId, client_secret_cipher: encrypt(clientSecret), storefront_password_cipher: password ? encrypt(password) : null });
    response.status(201).json(await buildStoreSummary());
  }));

  router.patch('/:id', requireSameOrigin, handle(async (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const patch: { enabled?: boolean; label?: string; healthy?: boolean; health_note?: string | null } = {};
    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (typeof body.label === 'string' && body.label.trim()) patch.label = body.label.trim().slice(0, 80);
    if (body.healthy === true) { patch.healthy = true; patch.health_note = null; }
    const updated = await db.updateBuildStore(String(request.params.id), patch);
    if (!updated) { response.status(404).json({ error: 'Build store not found.' }); return; }
    response.json(await buildStoreSummary());
  }));

  router.post('/:id/reset', requireSameOrigin, handle(async (request, response) => {
    const store = await db.getBuildStore(String(request.params.id));
    if (!store) { response.status(404).json({ error: 'Build store not found.' }); return; }
    if (store.leased_job_id) { response.status(409).json({ error: 'A build is using this store right now. Reset it when the build ends.' }); return; }
    try { await resetBuildStore(store); }
    catch (error) { response.status(502).json({ error: error instanceof Error ? error.message : 'Could not reset the store.' }); return; }
    response.json(await buildStoreSummary());
  }));

  router.delete('/:id', requireSameOrigin, handle(async (request, response) => {
    if (!(await db.deleteBuildStore(String(request.params.id)))) { response.status(409).json({ error: 'This store is in use by a build (or does not exist). Remove it when the build ends.' }); return; }
    response.json(await buildStoreSummary());
  }));
  return router;
}
