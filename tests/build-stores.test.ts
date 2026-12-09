import { describe, expect, it } from 'vitest';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { menuItemInput } from '../server/factory/setup-apply';
import { WAITING_DETAIL, bindBuildStore } from '../server/factory/build-stores';
import { BUILD_STORE_SCOPES } from '../server/hosted/admin-build-stores';

const addStore = (name: string) => db.upsertBuildStore({ label: name, shop_domain: `${name}-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id: 'c'.repeat(32), client_secret_cipher: encrypt('shpss_test'), storefront_password_cipher: null });

describe('build store pool (memory mode)', () => {
  it('gives each build its own store, never one store to two builds, and nothing when all are busy', async () => {
    for (const store of await db.listBuildStores()) { await db.releaseBuildStore(store.leased_job_id ?? ''); await db.deleteBuildStore(store.id); }
    const one = await addStore('one');
    const two = await addStore('two');
    const a = await db.leaseBuildStore('job-a');
    const b = await db.leaseBuildStore('job-b');
    expect(a && b).toBeTruthy();
    expect(new Set([a!.id, b!.id])).toEqual(new Set([one.id, two.id]));
    expect(await db.leaseBuildStore('job-c')).toBeNull();
    // Asking again returns the store the build already holds.
    expect((await db.leaseBuildStore('job-a'))!.id).toBe(a!.id);
    // A store in use cannot be removed.
    expect(await db.deleteBuildStore(a!.id)).toBe(false);
  });

  it('keeps a finished build’s data (lazy reset) and gives the same store back to that build first', async () => {
    const released = await db.releaseBuildStore('job-a');
    expect(released).toMatchObject({ leased_job_id: null, last_job_id: 'job-a', dirty: true });
    const fresh = await addStore('fresh');
    // Another build prefers a clean store over job-a's dirty one.
    expect((await db.leaseBuildStore('job-d'))!.id).toBe(fresh.id);
    await db.releaseBuildStore('job-d');
    // job-a comes back to its own store, with its data still there.
    expect((await db.leaseBuildStore('job-a'))!.id).toBe(released!.id);
  });

  it('takes a broken store out of the pool', async () => {
    const broken = await db.releaseBuildStore('job-b', { unhealthy: 'Shopify refused the keys' });
    expect(broken).toMatchObject({ healthy: false, health_note: 'Shopify refused the keys' });
    expect((await db.leaseBuildStore('job-e'))?.id).not.toBe(broken!.id);
  });
});

describe('a download build waiting for a build store', () => {
  it('stays queued and says it waits when every build store is busy', async () => {
    for (let i = 0; i < 10; i += 1) if (!(await db.leaseBuildStore(`filler-${i}`))) break;
    const job = await db.createFactoryJob({ name: 'Waits', slug: `waits-${Math.random().toString(36).slice(2, 8)}`, workspace_path: '/nonexistent', react_url: 'https://example.com', store_url: 'https://pending-build-store.invalid', client_id_cipher: encrypt(''), client_secret_cipher: encrypt(''), storefront_password_cipher: null, prefix: 'wa', dev_theme_name: 'Waits (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, delivery: 'download' });
    expect(await bindBuildStore(job)).toBe(false);
    expect((await db.getFactoryJob(job.id))?.status_detail).toBe(WAITING_DETAIL);
    // A store build (the user's own store) never waits for a build store.
    expect(await bindBuildStore({ ...job, delivery: 'store' })).toBe(true);
  });

  it('a chat change that finds no free store leaves the status line of the build alone (quiet)', async () => {
    for (let i = 0; i < 10; i += 1) if (!(await db.leaseBuildStore(`filler-q-${i}`))) break;
    const job = await db.createFactoryJob({ name: 'Chat', slug: `chat-${Math.random().toString(36).slice(2, 8)}`, workspace_path: '/nonexistent', react_url: 'https://example.com', store_url: 'https://pending-build-store.invalid', client_id_cipher: encrypt(''), client_secret_cipher: encrypt(''), storefront_password_cipher: null, prefix: 'mb', dev_theme_name: 'Chat (dev)', autoswap: false, auto_qa: false, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.92, delivery: 'download' }, 'draft');
    await db.updateFactoryJob(job.id, { status: 'stopped', status_detail: 'Stopped by you' });
    const stopped = (await db.getFactoryJob(job.id))!;
    expect(await bindBuildStore(stopped, { quiet: true })).toBe(false);
    expect((await db.getFactoryJob(job.id))?.status_detail).toBe('Stopped by you');
  });
});

describe('re-creating store data on another build store', () => {
  it('links menu items to pages and products made there, and keeps other links as web links', () => {
    const ids = { pages: new Map([['about', 'gid://shopify/Page/1']]), products: new Map([['loaf', 'gid://shopify/Product/2']]), blogs: new Map<string, string>() };
    expect(menuItemInput({ title: 'Home', url: '/', items: [] }, ids)).toMatchObject({ type: 'FRONTPAGE' });
    expect(menuItemInput({ title: 'About', url: '/pages/about', items: [] }, ids)).toMatchObject({ type: 'PAGE', resourceId: 'gid://shopify/Page/1' });
    expect(menuItemInput({ title: 'Loaf', url: '/products/loaf?x=1', items: [] }, ids)).toMatchObject({ type: 'PRODUCT', resourceId: 'gid://shopify/Product/2' });
    expect(menuItemInput({ title: 'Insta', url: 'https://instagram.com/x', items: [{ title: 'Missing', url: '/pages/nope', items: [] }] }, ids))
      .toMatchObject({ type: 'HTTP', url: 'https://instagram.com/x', items: [{ type: 'HTTP', url: '/pages/nope' }] });
  });

  it('asks build store apps for every permission a build uses', () => {
    for (const scope of ['write_themes', 'write_content', 'write_online_store_navigation', 'write_products', 'write_publications', 'write_files']) expect(BUILD_STORE_SCOPES).toContain(scope);
  });
});
