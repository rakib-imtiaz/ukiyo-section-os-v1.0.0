// Owner 2026-12-11: "every build needs a separate client id and pass, because every build needs a
// separate store?" No: a store takes many builds, one at a time, and its keys are saved once.
// A finished "Checked" build used to hold its store for ever (it was missing from the finished list),
// so a second build on the same store was refused. Now only a build that is working holds its store,
// and every way a build starts working checks the store first.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { db } from '../server/db';
import { encrypt } from '../server/security';
import { storeBusyText } from '../server/factory/routes';

function jobInput(suffix: string, store: string) {
  return {
    name: `Store reuse ${suffix}`, slug: `store_reuse_${suffix}`, workspace_path: `C:/tmp/factory/store_reuse_${suffix}`,
    react_url: 'https://example.com', store_url: store,
    client_id_cipher: encrypt('a'.repeat(32)), client_secret_cipher: encrypt('shpss_secret'), storefront_password_cipher: null,
    prefix: 'sr', dev_theme_name: 'Store reuse (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright',
    max_iterations: 5, score_threshold: 0.92,
  };
}
const id = () => Math.random().toString(36).slice(2, 9);

describe('one store, many builds (one at a time)', () => {
  it('a build that is not working does not hold its store', async () => {
    const store = `https://reuse-${id()}.myshopify.com`;
    const job = await db.createFactoryJob(jobInput(id(), store));
    expect((await db.findActiveFactoryJobByStore(store))?.id).toBe(job.id); // queued = working
    for (const status of ['checked', 'converged', 'exhausted', 'paused', 'blocked', 'draft', 'failed', 'aborted', 'canceled'] as const) {
      await db.updateFactoryJob(job.id, { status });
      expect(await db.findActiveFactoryJobByStore(store), status).toBeNull();
    }
    for (const status of ['queued', 'scaffolding', 'cloning', 'qa_running', 'fixing'] as const) {
      await db.updateFactoryJob(job.id, { status });
      expect((await db.findActiveFactoryJobByStore(store))?.id, status).toBe(job.id);
    }
  });

  it('a second build on the same store waits only while the first one works', async () => {
    const store = `https://reuse-${id()}.myshopify.com`;
    const first = await db.createFactoryJob(jobInput(id(), store));
    const second = await db.createFactoryJob(jobInput(id(), store));
    await db.updateFactoryJob(second.id, { status: 'checked' });
    // Starting the second build again: the first is still working on the store.
    expect((await db.findActiveFactoryJobByStore(store, second.id))?.id).toBe(first.id);
    // The first one finishes: the store is free for the second.
    await db.updateFactoryJob(first.id, { status: 'checked' });
    expect(await db.findActiveFactoryJobByStore(store, second.id)).toBeNull();
  });

  it('says plainly which build has the store, and never names another account’s build', () => {
    expect(storeBusyText('wild.myshopify.com', { name: 'Wild & Sacred' }, false))
      .toBe('"Wild & Sacred" is building in wild.myshopify.com right now. A store takes one build at a time: wait for it to finish (or stop it), then try again.');
    expect(storeBusyText('wild.myshopify.com', { name: 'Someone else' }, true))
      .toBe('wild.myshopify.com has another build running. Wait for it to finish, or use another store.');
  });

  it('every way a build starts working checks its store first', () => {
    const routes = readFileSync('server/factory/routes.ts', 'utf8');
    for (const route of ['rebuild', 'check', 'fix', 'retry', 'start']) {
      const start = routes.indexOf(`router.post('/jobs/:id/${route}'`);
      const body = routes.slice(start, routes.indexOf('}));', start));
      expect(body, route).toContain('await storeBusy(');
    }
  });
});
