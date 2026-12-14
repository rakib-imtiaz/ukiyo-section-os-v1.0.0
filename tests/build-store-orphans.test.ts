// 2026-11-29: a build stopped during its check kept its build store for 7 hours. The scheduler's tick
// now frees stores held by builds that no longer run (releaseOrphanLeases).
import { describe, expect, it } from 'vitest';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { finishDownloadBuild, markChatLease, releaseOrphanLeases, resetOrphanSweepClock } from '../server/factory/build-stores';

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

// 2026-12-13 (lifecycle audit): the store was freed after the export without looking again, and the
// sweep could start a second finish during the first one's export.
describe('a download build that ends: its store is freed only when it is really free', () => {
  async function builtJob(status: 'stopped' | 'failed') {
    const workspace = await mkdtemp(path.join(tmpdir(), 'finish-'));
    await mkdir(path.join(workspace, 'qa', 'state'), { recursive: true });
    await writeFile(path.join(workspace, 'qa', 'state', 'theme.json'), JSON.stringify({ dev_theme_id: 42 }));
    const job = await db.createFactoryJob({ name: 'Finish', slug: `finish-${Math.random().toString(36).slice(2, 8)}`, workspace_path: workspace, react_url: 'https://example.com', store_url: 'https://pending-build-store.invalid', client_id_cipher: encrypt(''), client_secret_cipher: encrypt(''), storefront_password_cipher: null, prefix: 'fi', dev_theme_name: 'Finish (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, delivery: 'download' });
    for (const store of await db.listBuildStores()) { await db.releaseBuildStore(store.leased_job_id ?? ''); await db.deleteBuildStore(store.id); }
    await addStore('finish');
    await db.leaseBuildStore(job.id);
    return { job: (await db.updateFactoryJob(job.id, { status, status_detail: 'Stopped by you' }))!, workspace };
  }
  const holder = async () => (await db.listBuildStores()).map((store) => store.leased_job_id).find(Boolean) ?? null;

  it('a build resumed during its export keeps its store', async () => {
    const { job, workspace } = await builtJob('stopped');
    await finishDownloadBuild(job, async () => { await db.updateFactoryJob(job.id, { status: 'queued', status_detail: 'Resumed' }); });
    expect(await holder()).toBe(job.id);
    await rm(workspace, { recursive: true, force: true });
  });

  it('a build that stays stopped gives its store back after the export', async () => {
    const { job, workspace } = await builtJob('failed');
    let exported = 0;
    await finishDownloadBuild(job, async () => { exported += 1; });
    expect(exported).toBe(1);
    expect(await holder()).toBeNull();
    await rm(workspace, { recursive: true, force: true });
  });

  it('one finish at a time: the sweep and a second finish leave a running export alone', async () => {
    const { job, workspace } = await builtJob('stopped');
    let release!: () => void;
    let exported = 0;
    const first = finishDownloadBuild(job, () => { exported += 1; return new Promise<void>((done) => { release = done; }); });
    await new Promise((done) => setTimeout(done, 20));
    resetOrphanSweepClock();
    expect(await releaseOrphanLeases(() => false, later())).toBe(0);
    await finishDownloadBuild(job, async () => { exported += 1; });
    expect(exported).toBe(1);
    expect(await holder()).toBe(job.id);
    release();
    await first;
    expect(await holder()).toBeNull();
    await rm(workspace, { recursive: true, force: true });
  });
});

describe('a build store taken out after a short error comes back by itself', () => {
  it('after 10 minutes it is tried again: back in the pool when it answers, a dated note when not', async () => {
    const { vi } = await import('vitest');
    const { healBuildStores, HEAL_AFTER_MS } = await import('../server/factory/build-stores');
    for (const store of await db.listBuildStores()) { await db.releaseBuildStore(store.leased_job_id ?? ''); await db.deleteBuildStore(store.id); }
    const store = (await addStore('flaky'))!;
    await db.updateBuildStore(store.id, { healthy: false, health_note: 'Could not connect (HTTP 503).' });
    let answer = 503;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => String(url).endsWith('/admin/oauth/access_token')
      ? new Response(JSON.stringify({ access_token: 'shpat_x' }), { status: 200 })
      : new Response('{}', { status: answer })));
    try {
      expect(await healBuildStores(Date.now(), { force: true })).toBe(0);   // too soon: not tried
      const later = Date.now() + HEAL_AFTER_MS + 1000;
      expect(await healBuildStores(later, { force: true })).toBe(0);         // tried, still failing
      expect((await db.listBuildStores())[0].health_note).toMatch(/^Checked again .* still failing \(the store answered HTTP 503\)/);
      answer = 200;
      expect(await healBuildStores(later + HEAL_AFTER_MS + 1000, { force: true })).toBe(1);
      expect((await db.listBuildStores())[0]).toMatchObject({ healthy: true, health_note: null });
    } finally { vi.unstubAllGlobals(); }
  });
});
