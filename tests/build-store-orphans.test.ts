// 2026-11-29: a build stopped during its check kept its build store for 7 hours. The scheduler's tick
// now frees stores held by builds that no longer run (releaseOrphanLeases).
import { describe, expect, it } from 'vitest';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { markChatLease, releaseOrphanLeases, resetOrphanSweepClock } from '../server/factory/build-stores';

const addStore = (name: string) => db.upsertBuildStore({ label: name, shop_domain: `${name}-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id: 'c'.repeat(32), client_secret_cipher: encrypt('shpss_test'), storefront_password_cipher: null });
const later = () => Date.now() + 10 * 60_000;   // leases look 10 minutes old

describe('build stores held by builds that ended', () => {
  it('frees a store whose build is gone or not running, and keeps running, queued and just-leased ones', async () => {
    for (const store of await db.listBuildStores()) { await db.releaseBuildStore(store.leased_job_id ?? ''); await db.deleteBuildStore(store.id); }
    for (const name of ['gone', 'running', 'fresh']) await addStore(name);
    await db.leaseBuildStore('job-gone');      // no such job any more
    await db.leaseBuildStore('job-running');   // still running in the scheduler
    resetOrphanSweepClock();
    expect(await releaseOrphanLeases((id) => id === 'job-running', later())).toBe(1);
    const held = (await db.listBuildStores()).map((store) => store.leased_job_id).filter(Boolean);
    expect(held).toEqual(['job-running']);

    // a store leased a moment ago is left alone (its build may be starting)
    await db.leaseBuildStore('job-starting');
    resetOrphanSweepClock();
    expect(await releaseOrphanLeases(() => false, Date.now())).toBe(0);
  });

  it('keeps a store a chat change borrowed (the build does not run, but the change uses the store)', async () => {
    for (const store of await db.listBuildStores()) { await db.releaseBuildStore(store.leased_job_id ?? ''); await db.deleteBuildStore(store.id); }
    await addStore('chat');
    await db.leaseBuildStore('job-chat');
    markChatLease('job-chat', true);
    resetOrphanSweepClock();
    expect(await releaseOrphanLeases(() => false, later())).toBe(0);
    // The change ended: the next sweep may free it.
    markChatLease('job-chat', false);
    resetOrphanSweepClock();
    expect(await releaseOrphanLeases(() => false, later())).toBe(1);
  });

  it('runs at most once a minute', async () => {
    resetOrphanSweepClock();
    const now = later();
    await releaseOrphanLeases(() => true, now);
    await db.leaseBuildStore('job-late');
    expect(await releaseOrphanLeases(() => false, now + 5_000)).toBe(0);
  });
});
