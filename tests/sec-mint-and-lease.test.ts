// Security Group A (2026-12-06): SEC-01 (the token mint) and SEC-05 (store keys bound to the
// build-store lease). Local only: memory database, Shopify answered by a stubbed fetch.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { db, PENDING_BUILD_STORE_URL, type FactoryJobRecord } from '../server/db';
import { encrypt } from '../server/security';
import { createFactoryRouter, cameThroughProxy } from '../server/factory/routes';
import { factoryScheduler } from '../server/factory/scheduler';
import { MINT_KEY_ENV, checkMintKey, clearMintKeys, endMintRun, mintKeyEnv, runMintKey, startMintRun } from '../server/factory/mint-keys';
import { leaseProblem } from '../server/factory/build-stores';
import { refreshMintWiring } from '../server/factory/scaffolder';
import { token } from '../server/factory/theme-sync';

describe('SEC-01 run keys (mint-keys.ts)', () => {
  afterEach(() => clearMintKeys());

  it('makes a random key per run, checks it, and drops it when the run ends', () => {
    const first = startMintRun('job-1');
    expect(first.length).toBeGreaterThanOrEqual(40);
    expect(checkMintKey('job-1', first)).toBe('ok');
    expect(checkMintKey('job-1', 'wrong')).toBe('bad-key');
    expect(checkMintKey('job-1', '')).toBe('bad-key');
    expect(checkMintKey('job-2', first)).toBe('no-run'); // a key is for its own build only
    const second = startMintRun('job-1');
    expect(second).not.toBe(first);
    expect(checkMintKey('job-1', first)).toBe('bad-key'); // the key of an ended run
    endMintRun('job-1', first); // an older run's end does not drop the newer key
    expect(checkMintKey('job-1', second)).toBe('ok');
    expect(mintKeyEnv('job-1')).toEqual({ [MINT_KEY_ENV]: second });
    endMintRun('job-1', second);
    expect(checkMintKey('job-1', second)).toBe('no-run');
    expect(mintKeyEnv('job-1')).toEqual({});
    expect(mintKeyEnv(null)).toEqual({});
  });

  it('ends a key after its time limit', () => {
    const key = startMintRun('job-1', 1_000, 60_000);
    expect(checkMintKey('job-1', key, 30_000)).toBe('ok');
    expect(checkMintKey('job-1', key, 61_000)).toBe('no-run');
    expect(runMintKey('job-1', 61_000)).toBeNull();
  });

  it('sees a request that came through a proxy', () => {
    expect(cameThroughProxy({ headers: {} })).toBe(false);
    expect(cameThroughProxy({ headers: { 'x-forwarded-for': '203.0.113.9' } })).toBe(true);
    expect(cameThroughProxy({ headers: { 'x-forwarded-proto': 'https' } })).toBe(true);
    expect(cameThroughProxy({ headers: { forwarded: 'for=203.0.113.9' } })).toBe(true);
  });

  it('takes the old permanent key out of an existing workspace and replaces an old qa/lib.mjs', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mint-wiring-'));
    await mkdir(path.join(root, 'qa'), { recursive: true });
    await writeFile(path.join(root, 'job.json'), JSON.stringify({ job_id: 'j', mint_url: 'http://127.0.0.1:1/x', mint_key: 'old-permanent-key' }));
    await writeFile(path.join(root, 'qa', 'lib.mjs'), 'export async function mint() { return proj.mint_key; }\n');
    expect(await refreshMintWiring(root)).toEqual({ jobJson: true, lib: true });
    const job = JSON.parse(await readFile(path.join(root, 'job.json'), 'utf8'));
    expect(job).not.toHaveProperty('mint_key');
    expect(job.mint_url).toBe('http://127.0.0.1:1/x');
    const lib = await readFile(path.join(root, 'qa', 'lib.mjs'), 'utf8');
    expect(lib).toContain('process.env.FACTORY_MINT_KEY');
    expect(lib).not.toContain('proj.mint_key');
    // Second run: nothing left to change.
    expect(await refreshMintWiring(root)).toEqual({ jobJson: false, lib: false });
    // A folder without the files is not an error.
    expect(await refreshMintWiring(path.join(root, 'missing'))).toEqual({ jobJson: false, lib: false });
  });
});

describe('SEC-01 + SEC-05: the mint, sync and export routes', () => {
  let server: Server;
  let base = '';
  const shopifyCalls: string[] = [];
  const realFetch = globalThis.fetch;

  beforeAll(async () => {
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.includes('myshopify.com')) return realFetch(input, init);
      shopifyCalls.push(url);
      if (url.endsWith('/admin/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'shpat_test', scope: 'read_themes' }), { status: 200 });
      if (url.endsWith('/shop.json')) return new Response(JSON.stringify({ shop: { myshopify_domain: new URL(url).host } }), { status: 200 });
      return new Response('{}', { status: 404 });
    });
    const app = express();
    app.use(express.json());
    app.use('/api/factory', createFactoryRouter());
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/factory`;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearMintKeys();
    await new Promise((resolve) => server.close(resolve));
  });

  const newJob = async (over: Partial<FactoryJobRecord> & { delivery?: 'store' | 'download' } = {}) => {
    const workspace = await mkdtemp(path.join(os.tmpdir(), 'mint-job-'));
    return db.createFactoryJob({ name: 'Mint test', slug: `mint-${Math.random().toString(36).slice(2, 8)}`, workspace_path: workspace, react_url: 'https://example.com', store_url: over.store_url ?? `https://mint-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id_cipher: encrypt('c'.repeat(32)), client_secret_cipher: encrypt('shpss_test'), storefront_password_cipher: null, prefix: 'mt', dev_theme_name: 'Mint (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, delivery: over.delivery ?? 'store' });
  };
  const mint = (jobId: string, headers: Record<string, string> = {}) => fetch(`${base}/jobs/${jobId}/mint-token`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } });

  it('refuses a request that came through the proxy, even with the right key of a running build', async () => {
    const job = await newJob();
    vi.spyOn(factoryScheduler, 'isRunning').mockImplementation((id: string) => id === job.id);
    const key = startMintRun(job.id);
    const before = shopifyCalls.length;
    for (const header of ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'forwarded']) {
      const response = await mint(job.id, { 'x-factory-mint-key': key, [header]: header === 'forwarded' ? 'for=203.0.113.9' : '203.0.113.9' });
      expect(response.status, header).toBe(404);
    }
    expect(shopifyCalls.length).toBe(before); // Shopify was never asked
    endMintRun(job.id, key);
  });

  it('mints only for a running build with the key of its current run', async () => {
    const job = await newJob();
    const running = vi.spyOn(factoryScheduler, 'isRunning').mockImplementation(() => false);
    // No run active: no key works.
    expect((await mint(job.id, { 'x-factory-mint-key': 'anything' })).status).toBe(404);
    running.mockImplementation((id: string) => id === job.id);
    const key = startMintRun(job.id);
    expect((await mint(job.id)).status).toBe(401);
    expect((await mint(job.id, { 'x-factory-mint-key': 'wrong' })).status).toBe(401);
    const ok = await mint(job.id, { 'x-factory-mint-key': key });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ access_token: 'shpat_test' });
    // The run ends: its key stops working.
    endMintRun(job.id, key);
    expect((await mint(job.id, { 'x-factory-mint-key': key })).status).toBe(404);
    // A key for one build does not work for another.
    const other = await newJob();
    running.mockImplementation(() => true);
    startMintRun(other.id);
    const otherKey = startMintRun(job.id);
    expect((await mint(other.id, { 'x-factory-mint-key': otherKey })).status).toBe(401);
  });

  it('a download build: mint, sync and export answer 409 once its build store is released, and the job loses the store keys', async () => {
    await db.upsertBuildStore({ label: 'lease', shop_domain: `lease-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id: 'c'.repeat(32), client_secret_cipher: encrypt('shpss_pool'), storefront_password_cipher: encrypt('pw') });
    const pending = await newJob({ delivery: 'download', store_url: PENDING_BUILD_STORE_URL });
    const store = await db.leaseBuildStore(pending.id);
    expect(store).toBeTruthy();
    const job = (await db.bindFactoryJobStore(pending.id, { store_url: `https://${store!.shop_domain}`, client_id_cipher: encrypt(store!.client_id), client_secret_cipher: store!.client_secret_cipher, storefront_password_cipher: store!.storefront_password_cipher }))!;
    expect(await leaseProblem(job)).toBeNull();
    vi.spyOn(factoryScheduler, 'isRunning').mockImplementation((id: string) => id === job.id);
    const key = startMintRun(job.id);
    expect((await mint(job.id, { 'x-factory-mint-key': key })).status).toBe(200);

    await db.releaseBuildStore(job.id);
    const released = (await db.getFactoryJob(job.id))!;
    expect(released).toMatchObject({ store_url: PENDING_BUILD_STORE_URL, client_id_cipher: '', client_secret_cipher: '', storefront_password_cipher: null });
    expect(await leaseProblem(released)).toMatch(/build slot/);
    // The old job row (as a caller may still hold it) cannot mint server-side either.
    await expect(token(job)).rejects.toThrow(/build slot/);

    expect((await mint(job.id, { 'x-factory-mint-key': key })).status).toBe(409);
    vi.spyOn(factoryScheduler, 'isRunning').mockImplementation(() => false);
    expect((await fetch(`${base}/jobs/${job.id}/sync`)).status).toBe(409);
    expect((await fetch(`${base}/jobs/${job.id}/sync`, { method: 'POST' })).status).toBe(409);
    expect((await fetch(`${base}/jobs/${job.id}/export`, { method: 'POST' })).status).toBe(409);
    endMintRun(job.id, key);
  });

  it('a build on the customer’s own store is not tied to a build-store lease', async () => {
    expect(await leaseProblem(await newJob())).toBeNull();
  });
});
