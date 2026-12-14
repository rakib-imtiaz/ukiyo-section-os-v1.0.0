// Manasites build stores: the pool that web "download" builds run on (docs/STORE-OPTIONAL-PLAN.md).
//
// Life of a download build:
//   1. Intake: the job is created with a placeholder store (PENDING_STORE_URL) and scaffolded.
//   2. Scheduler, before launch: bindBuildStore() leases a free store (atomic, one build per store),
//      writes its keys onto the job and re-scaffolds the workspace for that store. No store free →
//      the build stays queued with WAITING_DETAIL and starts by itself when one frees up.
//   3. Finish (converged / exhausted): the theme zip + setup pack are exported, then the store is
//      released. Its data stays ("dirty") until ANOTHER build needs the store (lazy reset), so a later
//      check or fix of the same build usually gets the same store back with nothing to rebuild.
//   4. If the store went to another build meanwhile, the next run of this build gets a different
//      store: rehydrate() makes a new draft theme there, uploads the theme files and re-creates the
//      pages, products, posts and menus from the saved setup data.
// SAFETY: a build store is Manasites' own dev store. resetBuildStore() deletes every page, product,
// blog and extra menu there, so it only ever runs on rows of the build_stores table.
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { PENDING_BUILD_STORE_URL, db, type BuildStoreRecord, type FactoryJobRecord } from '../db';
import { decrypt, encrypt, normalizeShop } from '../security';
import { scaffoldWorkspace } from './scaffolder';
import { gql, type SetupData } from './setup-pack';
import { applySetupData } from './setup-apply';
import { uploadToDraft } from './theme-sync';
import { readWorkspaceJson, writeWorkspaceFile } from './safe-files';
import { exportTheme, setupDataPath } from './theme-export';
import { ACTIVE_STATUSES } from './types';

/** The store a download build has before it gets a build store, and again after it gives the store
 *  back (never contacted). */
export const PENDING_STORE_URL = PENDING_BUILD_STORE_URL;
export const WAITING_DETAIL = 'Waiting for a free build slot. It starts by itself.';

export const isDownloadJob = (job: Pick<FactoryJobRecord, 'delivery'>) => job.delivery === 'download';

/**
 * SEC-05 (2026-12-06): a download build may reach its build store (token mint, theme sync, theme
 * export) only while it holds the store's lease. The store serves another customer's build once it is
 * released. Returns why not, or null when the build may go on (any build that is not a download build).
 */
export async function leaseProblem(job: Pick<FactoryJobRecord, 'id' | 'delivery' | 'store_url'>): Promise<string | null> {
  if (!isDownloadJob(job)) return null;
  const store = await db.buildStoreForJob(job.id);
  if (!store) return 'This build does not hold a build slot right now. It gets one again the next time it runs.';
  if (normalizeShop(job.store_url) !== store.shop_domain) return 'This build is not linked to its build slot. Run it again to link it.';
  return null;
}

/** A short-lived Admin API token for a build store. */
export async function storeToken(store: BuildStoreRecord): Promise<string> {
  const response = await fetch(`https://${store.shop_domain}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: store.client_id, client_secret: decrypt(store.client_secret_cipher), grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not connect to the build store ${store.shop_domain} (HTTP ${response.status}).`);
  return ((await response.json()) as { access_token: string }).access_token;
}

async function rest(store: BuildStoreRecord, accessToken: string, route: string, init: RequestInit = {}) {
  return fetch(`https://${store.shop_domain}/admin/api/${config.shopify.apiVersion}/${route}`, { ...init, headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
}

/** Delete every node of one kind (paged), except the ones `keep` names. Returns how many went. */
async function deleteAll(store: BuildStoreRecord, accessToken: string, list: string, field: string, mutation: string, keep: (node: { handle?: string }) => boolean = () => false) {
  let deleted = 0;
  for (let round = 0; round < 40; round += 1) {
    const data = await gql<Record<string, { nodes: Array<{ id: string; handle?: string }> }>>(store.shop_domain, accessToken, `{ ${field}: ${list} { nodes { id ${list.startsWith('articles') ? '' : 'handle'} } } }`);
    const nodes = data[field].nodes.filter((node) => !keep(node));
    if (!nodes.length) return deleted;
    for (const node of nodes) { await gql(store.shop_domain, accessToken, mutation, { id: node.id }); deleted += 1; }
  }
  return deleted;
}

/** Empty a build store for the next build: draft themes, pages, products, collections, blog posts,
 *  blogs and extra menus. Files (images) stay: finished themes still load them from here. */
export async function resetBuildStore(store: BuildStoreRecord): Promise<void> {
  const accessToken = await storeToken(store);
  const themes = (await (await rest(store, accessToken, 'themes.json')).json()) as { themes?: Array<{ id: number; role: string }> };
  for (const theme of themes.themes ?? []) if (theme.role === 'unpublished' || theme.role === 'development') await rest(store, accessToken, `themes/${theme.id}.json`, { method: 'DELETE' });
  await deleteAll(store, accessToken, 'pages(first: 100)', 'pages', 'mutation($id: ID!) { pageDelete(id: $id) { userErrors { message } } }');
  await deleteAll(store, accessToken, 'products(first: 100)', 'products', 'mutation($id: ID!) { productDelete(input: { id: $id }) { userErrors { message } } }');
  await deleteAll(store, accessToken, 'collections(first: 100)', 'collections', 'mutation($id: ID!) { collectionDelete(input: { id: $id }) { userErrors { message } } }', (node) => node.handle === 'frontpage');
  await deleteAll(store, accessToken, 'articles(first: 100)', 'articles', 'mutation($id: ID!) { articleDelete(id: $id) { userErrors { message } } }');
  await deleteAll(store, accessToken, 'blogs(first: 50)', 'blogs', 'mutation($id: ID!) { blogDelete(id: $id) { userErrors { message } } }', (node) => node.handle === 'news');
  await deleteAll(store, accessToken, 'menus(first: 50)', 'menus', 'mutation($id: ID!) { menuDelete(id: $id) { userErrors { message } } }', (node) => node.handle === 'main-menu' || node.handle === 'footer');
  await db.updateBuildStore(store.id, { dirty: false, last_job_id: null, last_reset_at: new Date().toISOString() });
}

/** True when this build already made a draft theme somewhere (it has run before). */
async function hasBuiltBefore(job: FactoryJobRecord) {
  try { return Boolean(Number((await readWorkspaceJson<{ dev_theme_id?: number }>(job.workspace_path, 'qa/state/theme.json'))?.dev_theme_id)); }
  catch { return false; }
}

/** A build moved to another build store: a new draft theme with the build's files, and its pages,
 *  products, posts and menus again. Throws when the theme cannot be made (the run must not start). */
export async function rehydrate(job: FactoryJobRecord, store: BuildStoreRecord): Promise<string[]> {
  const accessToken = await storeToken(store);
  const created = await rest(store, accessToken, 'themes.json', { method: 'POST', body: JSON.stringify({ theme: { name: job.dev_theme_name, role: 'unpublished' } }) });
  if (!created.ok) throw new Error(`Could not make the draft theme on the build store (HTTP ${created.status}).`);
  const theme = ((await created.json()) as { theme: { id: number } }).theme;
  // SEC-07: the server made this theme, so it is the build's confirmed draft theme on this store.
  await db.bindFactoryJobDraftTheme(job.id, store.shop_domain, theme.id);
  // SEC-06: read and write the workspace file without following links.
  const previous = (await readWorkspaceJson<Record<string, unknown>>(job.workspace_path, 'qa/state/theme.json')) ?? {};
  await writeWorkspaceFile(job.workspace_path, 'qa/state/theme.json', JSON.stringify({ ...previous, host: store.shop_domain, dev_theme_id: theme.id, live_theme_id: null, preview_base: `https://${store.shop_domain}?preview_theme_id=${theme.id}` }, null, 2));
  const upload = await uploadToDraft(job);
  const problems = upload.failed.map((failure) => `${failure.key}: ${failure.error}`);
  const data = await readWorkspaceJson<SetupData>(job.workspace_path, path.relative(job.workspace_path, setupDataPath(job)), 50 * 1024 * 1024);
  if (data) problems.push(...(await applySetupData(store.shop_domain, accessToken, data)).errors);
  else problems.push('No saved setup data: pages, menus and products were not made again.');
  return problems;
}

/** Before a queued download build launches: give it a build store. False = none free (it waits).
 *  quiet: a chat change borrows a store for a build that is not queued (chat.ts borrowSlot); the
 *  build's status line must not say it waits for a slot. */
export async function bindBuildStore(job: FactoryJobRecord, { quiet = false }: { quiet?: boolean } = {}): Promise<boolean> {
  if (!isDownloadJob(job)) return true;
  const store = await db.leaseBuildStore(job.id);
  if (!store) {
    // (A line that already says so, maybe with its place in line from the scheduler, stays.)
    if (!quiet && !job.status_detail?.startsWith('Waiting for a free build slot')) await db.updateFactoryJob(job.id, { status_detail: WAITING_DETAIL });
    return false;
  }
  try {
    const storeUrl = `https://${store.shop_domain}`;
    // A release clears the job's store address (SEC-05), so "the build's data is still on this store"
    // comes from the store's own record (last_job_id): only a reset of the store clears it.
    const moved = job.store_url !== storeUrl && store.last_job_id !== job.id;
    // Another build's data is still on this store: empty it first.
    if (store.dirty && store.last_job_id !== job.id) await resetBuildStore(store);
    const bound = await db.bindFactoryJobStore(job.id, {
      store_url: storeUrl, client_id_cipher: encrypt(store.client_id), client_secret_cipher: store.client_secret_cipher, storefront_password_cipher: store.storefront_password_cipher,
    });
    if (!bound) throw new Error('This build is not a download build.');
    if (moved) {
      const password = store.storefront_password_cipher ? decrypt(store.storefront_password_cipher) : undefined;
      // Re-write the store's address and keys into the workspace (the React source is already in place).
      await scaffoldWorkspace({ job: bound, clientId: store.client_id, clientSecret: '', storefrontPassword: password, extraAllow: [] });
      if (await hasBuiltBefore(bound)) {
        const problems = await rehydrate(bound, store);
        // A chat change (quiet) leaves the build's status line alone; the server log keeps what failed.
        if (problems.length && quiet) console.warn(`[build-stores] chat borrow of ${job.id}: ${problems.length} item(s) not copied: ${problems.slice(0, 5).join(' | ').slice(0, 600)}`);
        else if (problems.length) await db.updateFactoryJob(job.id, { status_detail: `Moved to a new build slot (${problems.length} item${problems.length === 1 ? '' : 's'} could not be copied)` });
      }
    }
    return true;
  } catch (error) {
    // A store that cannot be used leaves the pool (the admin page shows why); the build waits for another.
    await db.releaseBuildStore(job.id, { unhealthy: error instanceof Error ? error.message : 'Could not prepare the build store.' });
    if (!quiet) await db.updateFactoryJob(job.id, { status_detail: WAITING_DETAIL });
    return false;
  }
}

/** Statuses that mean the build reached its end (the zip is the finished theme). Any other end
 *  (Stop, a blocker, the budget, a pause) exports "what was built so far" (ExportResult.partial). */
const FINISHED_STATUSES = ['converged', 'exhausted', 'checked'];

/** A download build's run ended (finished, failed, stopped or paused): save the theme zip and the
 *  setup pack while the build store is still this build's, then free the store. Freeing it also takes
 *  the store's address and keys off the job (db.releaseBuildStore, SEC-05). Owner 2026-11-29:
 *  "why can't I download the theme from here?" (a stopped build with 7 pages built had no zip).
 *  If the export fails, the store is still freed but keeps the data (dirty), so a retry of the export
 *  on the same store is possible until another build needs it. A build queued again meanwhile (Resume)
 *  keeps its store. */
export async function finishDownloadBuild(job: FactoryJobRecord, exportZip: (job: FactoryJobRecord, options: { partial: boolean }) => Promise<unknown> = exportTheme, stillInUse: (jobId: string) => boolean = () => false): Promise<void> {
  if (!isDownloadJob(job)) return;
  if (job.status === 'queued') return;
  // 2026-12-13 (lifecycle audit): one finish per build at a time. The orphan sweep could start a second
  // one during the first one's export, which then freed the store while the export still read it.
  if (finishing.has(job.id)) return;
  finishing.add(job.id);
  try {
    if (await hasBuiltBefore(job)) {
      await exportZip(job, { partial: !FINISHED_STATUSES.includes(job.status) }).catch(() => {});
    }
    // The export takes minutes. Look again before freeing the store: a build resumed meanwhile (Resume
    // during the export) still holds it, and another build's reset would delete its work.
    const fresh = await db.getFactoryJob(job.id).catch(() => null);
    if (fresh && (stillInUse(job.id) || fresh.status === 'queued' || (ACTIVE_STATUSES as string[]).includes(fresh.status))) return;
    await db.releaseBuildStore(job.id);
  } finally {
    finishing.delete(job.id);
  }
}
/** Builds whose finish (export, then store release) is running now. */
const finishing = new Set<string>();

/**
 * Frees build stores still held by a build that no longer runs (2026-11-29: a build stopped by its
 * owner during its check kept manasites-build-2 for 7 hours, so only 2 of 3 stores could be used).
 * Runs at most once a minute from the scheduler's tick. A store leased in the last 2 minutes is left
 * alone (its build may be starting), and so is a queued build's. Freeing goes through
 * finishDownloadBuild, so the build also gets its "what was built so far" zip.
 */
let lastOrphanSweep = 0;
/** Builds whose chat borrowed their build store for a change (chat.ts borrowSlot): the build does not
 *  "run", but the store is in use until the change and its check end. After a restart the set is
 *  empty, so a store a cut-off chat run held is freed by the next sweep. */
const chatLeases = new Set<string>();
export function markChatLease(jobId: string, on: boolean) { if (on) chatLeases.add(jobId); else chatLeases.delete(jobId); }
export async function releaseOrphanLeases(isRunning: (jobId: string) => boolean, now = Date.now()): Promise<number> {
  if (now - lastOrphanSweep < 60_000) return 0;
  lastOrphanSweep = now;
  let freed = 0;
  for (const store of await db.listBuildStores()) {
    const jobId = store.leased_job_id;
    if (!jobId || isRunning(jobId) || chatLeases.has(jobId) || finishing.has(jobId)) continue;
    if (store.leased_at && now - Date.parse(store.leased_at) < 120_000) continue;
    const job = await db.getFactoryJob(jobId);
    if (job?.status === 'queued') continue;
    if (job) await finishDownloadBuild(job, undefined, isRunning); else await db.releaseBuildStore(jobId);
    freed++;
  }
  return freed;
}

/** Test hook: lets the next sweep run at once. */
export function resetOrphanSweepClock() { lastOrphanSweep = 0; }

/**
 * 2026-12-13 (lifecycle audit item 7): one short Shopify error while a build store was prepared took it
 * out of the pool for good (only the admin page put it back). Every 10 minutes, a free store marked
 * unhealthy is tried again (a fresh token and one read of the shop). It goes back into the pool when
 * that works; otherwise its note says when it last failed. Runs in the background from the scheduler.
 */
export const HEAL_AFTER_MS = 10 * 60_000;
let healing = false;
let lastHeal = 0;
export async function healBuildStores(now = Date.now(), { force = false }: { force?: boolean } = {}): Promise<number> {
  if (healing || (!force && now - lastHeal < 60_000)) return 0;
  healing = true;
  lastHeal = now;
  let healed = 0;
  try {
    for (const store of await db.listBuildStores()) {
      if (!store.enabled || store.healthy || store.leased_job_id) continue;
      if (now - Date.parse(store.updated_at) < HEAL_AFTER_MS) continue;
      try {
        const accessToken = await storeToken(store);
        const shop = await rest(store, accessToken, 'shop.json', { signal: AbortSignal.timeout(30_000) });
        if (!shop.ok) throw new Error(`the store answered HTTP ${shop.status}`);
        await db.updateBuildStore(store.id, { healthy: true, health_note: null });
        healed += 1;
      } catch (error) {
        const why = (error instanceof Error ? error.message : String(error)).slice(0, 300);
        await db.updateBuildStore(store.id, { health_note: `Checked again ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC: still failing (${why})` });
      }
    }
  } finally {
    healing = false;
  }
  return healed;
}

/** A download build was deleted: free its store and clear the link (its data goes at the next reset). */
export async function forgetDownloadBuild(jobId: string) {
  await db.releaseBuildStore(jobId);
  for (const store of await db.listBuildStores()) if (store.last_job_id === jobId) await db.updateBuildStore(store.id, { last_job_id: null });
}

/** Admin view of the pool (no secrets). */
export async function buildStoreSummary() {
  const stores = await db.listBuildStores();
  return {
    total: stores.length,
    free: stores.filter((store) => store.enabled && store.healthy && !store.leased_job_id).length,
    stores: stores.map((store) => ({
      id: store.id, label: store.label, shop_domain: store.shop_domain, enabled: store.enabled, healthy: store.healthy, health_note: store.health_note,
      busy: Boolean(store.leased_job_id), leased_job_id: store.leased_job_id, leased_at: store.leased_at, dirty: store.dirty, last_reset_at: store.last_reset_at,
      builds_count: store.builds_count, has_password: Boolean(store.storefront_password_cipher),
    })),
  };
}

/** Remove the workspace's per-store files when a build is deleted (nothing else to do here). */
export async function clearExport(job: FactoryJobRecord) { await rm(path.join(job.workspace_path, 'export'), { recursive: true, force: true }); }
