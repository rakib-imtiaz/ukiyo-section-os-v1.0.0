// Builds at the same time (owner decision 2026-11-29, server/hosted/build-slots.ts): a queued build
// starts only when its account is under its number AND the server has a free slot AND (download
// builds) a build store is free. A waiting build says why, and holds no credits until it starts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

type Db = typeof import('../server/db');
type Scheduler = typeof import('../server/factory/scheduler');
type Slots = typeof import('../server/hosted/build-slots');
type Owners = typeof import('../server/hosted/owners');
type Holds = typeof import('../server/hosted/holds');
type Settings = typeof import('../server/factory/settings');
type Security = typeof import('../server/security');

let dbm: Db; let sched: Scheduler; let slots: Slots; let owners: Owners; let holds: Holds; let settings: Settings; let security: Security;
const savedAdmins = process.env.MANASITES_ADMIN_EMAILS;
const savedConcurrency = process.env.FACTORY_CONCURRENCY;

beforeAll(async () => {
  process.env.MANASITES_ADMIN_EMAILS = 'boss@slots.test';
  delete process.env.FACTORY_CONCURRENCY;
  dbm = await import('../server/db');
  sched = await import('../server/factory/scheduler');
  slots = await import('../server/hosted/build-slots');
  owners = await import('../server/hosted/owners');
  holds = await import('../server/hosted/holds');
  settings = await import('../server/factory/settings');
  security = await import('../server/security');
  owners.noteAccount({ id: 'acc_boss', email: 'boss@slots.test', plan: 'web' });
  owners.noteAccount({ id: 'acc_web', email: 'web@slots.test', plan: 'web' });
  owners.noteAccount({ id: 'acc_studio', email: 'studio@slots.test', plan: 'desktop_studio' });
  owners.noteAccount({ id: 'acc_agency', email: 'agency@slots.test', plan: 'desktop_agency' });
  owners.noteAccount({ id: 'acc_solo', email: 'solo@slots.test', plan: 'desktop_solo' });
});
afterAll(() => {
  if (savedAdmins === undefined) delete process.env.MANASITES_ADMIN_EMAILS; else process.env.MANASITES_ADMIN_EMAILS = savedAdmins;
  if (savedConcurrency === undefined) delete process.env.FACTORY_CONCURRENCY; else process.env.FACTORY_CONCURRENCY = savedConcurrency;
});

let counter = 0;
async function makeJob(account: string | null, options: { delivery?: 'store' | 'download'; storeUrl?: string } = {}) {
  counter += 1;
  const job = await dbm.db.createFactoryJob({
    name: `Slots ${counter}`, slug: `slots_${counter}_${Math.random().toString(36).slice(2, 6)}`, workspace_path: `/nonexistent/slots_${counter}`,
    react_url: 'https://example.com', store_url: options.storeUrl ?? `https://slots-${counter}.myshopify.com`,
    client_id_cipher: security.encrypt('a'.repeat(32)), client_secret_cipher: security.encrypt('shpss_x'), storefront_password_cipher: null,
    prefix: 'sl', dev_theme_name: 'dev', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright',
    max_iterations: 3, score_threshold: 0.9, account_id: account, delivery: options.delivery ?? 'store',
  });
  // created_at is the queue's order (ms precision).
  await new Promise((resolve) => setTimeout(resolve, 3));
  return job;
}

/** A driver that runs until finish(id) is called. */
class FakeDriver {
  started: string[] = [];
  private resolvers = new Map<string, () => void>();
  drive = async (jobId: string) => {
    this.started.push(jobId);
    await new Promise<void>((resolve) => this.resolvers.set(jobId, resolve));
  };
  finish(jobId: string) { this.resolvers.get(jobId)?.(); this.resolvers.delete(jobId); }
  finishAll() { for (const id of [...this.resolvers.keys()]) this.finish(id); }
}
const noReference = { prepare: async () => true, stop: async () => undefined };
const flush = () => new Promise((resolve) => setTimeout(resolve, 40));

/** The hosted rules with a fake credit hold: writes a hold like placeRunHold does, records each call. */
function policyWith(holdCalls: string[], refuse = new Set<string>()) {
  return {
    ...slots.hostedLaunchPolicy,
    beforeLaunch: (job: import('../server/db').FactoryJobRecord, mode: Parameters<Slots['holdAtLaunch']>[1]) => slots.holdAtLaunch(job, mode, async (held) => {
      holdCalls.push(held.id);
      if (refuse.has(held.id)) { const { BillingError } = await import('../server/hosted/billing'); throw new BillingError(402, 'INSUFFICIENT_CREDITS', 'A build needs at least $1.00 of free credit and $0.20 is free.'); }
      await holds.writeHold(held.id, { ref: `job-${held.id}-run-1`, accountId: held.account_id!, jobName: held.name, budgetUsd: 10, markup: 2, amountUsd: 10, ledgerBefore: 0, at: new Date().toISOString() });
    }),
  };
}

let drivers: FakeDriver[] = [];
beforeEach(async () => {
  for (const driver of drivers) driver.finishAll();
  drivers = [];
  await flush();
  await settings.updateFactorySettings({ launchStaggerSec: 0 });
  for (const job of await dbm.db.listFactoryJobs()) await dbm.db.deleteFactoryJob(job.id);
  for (const store of await dbm.db.listBuildStores()) { if (store.leased_job_id) await dbm.db.releaseBuildStore(store.leased_job_id); await dbm.db.deleteBuildStore(store.id); }
  for (const id of Object.keys(await holds.readHolds())) await holds.writeHold(id, null);
  await slots.saveSlots({ server: null, plans: { desktop_solo: null, desktop_studio: null, desktop_agency: null, web: null, owner: null } }, 'test');
});

function newScheduler(policy: import('../server/factory/scheduler').LaunchPolicy) {
  const driver = new FakeDriver();
  drivers.push(driver);
  return { driver, scheduler: new sched.FactoryScheduler(driver.drive, noReference, policy) };
}

describe('the numbers', () => {
  it('defaults: server 3, Solo 1, Studio 2, Agency 3, web 1, owner 3; unknown plans count as web', async () => {
    expect(await slots.serverSlots()).toBe(3);
    expect(await slots.accountSlots('acc_solo')).toEqual({ limit: 1, owner: false });
    expect(await slots.accountSlots('acc_studio')).toEqual({ limit: 2, owner: false });
    expect(await slots.accountSlots('acc_agency')).toEqual({ limit: 3, owner: false });
    expect(await slots.accountSlots('acc_web')).toEqual({ limit: 1, owner: false });
    expect(await slots.accountSlots('acc_never_seen')).toEqual({ limit: 1, owner: false });
    // The owner's account is on the web plan, but owner/admin accounts get the owner number.
    expect(await slots.accountSlots('acc_boss')).toEqual({ limit: 3, owner: true });
  });

  it('FACTORY_CONCURRENCY is the server default; a number saved on the admin page wins; null goes back', async () => {
    process.env.FACTORY_CONCURRENCY = '1';
    try {
      expect((await slots.buildSlotsView()).server).toMatchObject({ value: 1, defaultValue: 1, source: 'env' });
      await slots.saveSlots({ server: 3, plans: { web: 2 } }, 'boss@slots.test');
      expect(await slots.serverSlots()).toBe(3);
      expect(await slots.accountSlots('acc_web')).toEqual({ limit: 2, owner: false });
      expect((await slots.buildSlotsView()).server).toMatchObject({ value: 3, source: 'admin' });
      await slots.saveSlots({ server: null, plans: { web: null } }, 'boss@slots.test');
      expect(await slots.serverSlots()).toBe(1);
      expect(await slots.accountSlots('acc_web')).toEqual({ limit: 1, owner: false });
    } finally { delete process.env.FACTORY_CONCURRENCY; }
  });

  it('refuses numbers outside 1–10 and unknown plans', () => {
    expect(slots.slotsProblem({ server: 0 })).toMatch(/1 to 10/);
    expect(slots.slotsProblem({ server: 11 })).toMatch(/1 to 10/);
    expect(slots.slotsProblem({ server: 2.5 })).toMatch(/1 to 10/);
    expect(slots.slotsProblem({ plans: { gold: 2 } as never })).toMatch(/Unknown plan/);
    expect(slots.slotsProblem({ server: 3, plans: { desktop_studio: 2, owner: null } })).toBeNull();
  });

  it('says why a build waits, in plain words', () => {
    expect(slots.waitText({ kind: 'account', limit: 1, owner: false })).toBe('Waiting — your plan runs 1 build at a time. It starts when your other build ends.');
    expect(slots.waitText({ kind: 'account', limit: 2, owner: false })).toBe('Waiting — your plan runs 2 builds at a time. It starts when one of your other builds ends.');
    expect(slots.waitText({ kind: 'account', limit: 3, owner: true })).toMatch(/^Waiting — your account runs 3 builds at a time/);
    expect(slots.waitText({ kind: 'slot', position: 1 })).toBe('Waiting for a free build slot (next in line). It starts by itself.');
    expect(slots.waitText({ kind: 'slot', position: 2 })).toBe('Waiting for a free build slot (2nd in line). It starts by itself.');
    expect(slots.waitText({ kind: 'slot', position: 13 })).toContain('13th in line');
  });
});

describe('the queue', () => {
  it('account limit: a web account runs one build; its second waits and says so, then starts when the first ends', async () => {
    const calls: string[] = [];
    const { driver, scheduler } = newScheduler(policyWith(calls));
    const first = await makeJob('acc_web');
    const second = await makeJob('acc_web');
    const other = await makeJob('acc_studio');
    await scheduler.tick(); await flush();
    expect(driver.started).toEqual([first.id, other.id]);
    expect((await dbm.db.getFactoryJob(second.id))!).toMatchObject({ status: 'queued', status_detail: 'Waiting — your plan runs 1 build at a time. It starts when your other build ends.' });

    driver.finish(first.id); await flush(); await flush();
    expect(driver.started).toEqual([first.id, other.id, second.id]);
  });

  it('a Studio account runs two at once; an owner account runs three', async () => {
    const { driver, scheduler } = newScheduler(policyWith([]));
    await slots.saveSlots({ server: 10 }, 'test');
    const studio = [await makeJob('acc_studio'), await makeJob('acc_studio'), await makeJob('acc_studio')];
    const boss = [await makeJob('acc_boss'), await makeJob('acc_boss'), await makeJob('acc_boss'), await makeJob('acc_boss')];
    await scheduler.tick(); await flush();
    expect(driver.started).toEqual([studio[0].id, studio[1].id, boss[0].id, boss[1].id, boss[2].id]);
    expect((await dbm.db.getFactoryJob(studio[2].id))!.status_detail).toMatch(/^Waiting — your plan runs 2 builds at a time/);
    expect((await dbm.db.getFactoryJob(boss[3].id))!.status_detail).toMatch(/^Waiting — your account runs 3 builds at a time/);
  });

  it('server limit: with the server full, the rest wait for a free slot with their place in line', async () => {
    const { driver, scheduler } = newScheduler(policyWith([]));
    await slots.saveSlots({ server: 2 }, 'test');
    const jobs = [await makeJob('acc_agency'), await makeJob('acc_boss'), await makeJob('acc_studio'), await makeJob('acc_solo')];
    await scheduler.tick(); await flush();
    expect(driver.started).toEqual([jobs[0].id, jobs[1].id]);
    expect((await dbm.db.getFactoryJob(jobs[2].id))!.status_detail).toBe('Waiting for a free build slot (next in line). It starts by itself.');
    expect((await dbm.db.getFactoryJob(jobs[3].id))!.status_detail).toBe('Waiting for a free build slot (2nd in line). It starts by itself.');

    driver.finish(jobs[1].id); await flush(); await flush();
    expect(driver.started).toEqual([jobs[0].id, jobs[1].id, jobs[2].id]);
    expect((await dbm.db.getFactoryJob(jobs[3].id))!.status_detail).toBe('Waiting for a free build slot (next in line). It starts by itself.');
  });

  it('build store: a download build starts only when a build store is free; a store build does not need one', async () => {
    const { driver, scheduler } = newScheduler(policyWith([]));
    const store = await dbm.db.upsertBuildStore({ label: 'only', shop_domain: `only-${Math.random().toString(36).slice(2, 8)}.myshopify.com`, client_id: 'c'.repeat(32), client_secret_cipher: security.encrypt('shpss_test'), storefront_password_cipher: null });
    // Already pointed at the store, so binding it rewrites nothing in the (absent) workspace.
    const zipA = await makeJob('acc_agency', { delivery: 'download', storeUrl: `https://${store.shop_domain}` });
    const zipB = await makeJob('acc_studio', { delivery: 'download', storeUrl: `https://${store.shop_domain}` });
    const own = await makeJob('acc_solo');
    await scheduler.tick(); await flush();
    expect(driver.started).toEqual([zipA.id, own.id]);
    expect((await dbm.db.getFactoryJob(zipB.id))!).toMatchObject({ status: 'queued', status_detail: 'Waiting for a free build slot (next in line). It starts by itself.' });
    expect((await dbm.db.listBuildStores())[0].leased_job_id).toBe(zipA.id);
  });

  it('a queued build holds no credits: the hold is placed when it starts, and a check run holds nothing', async () => {
    const calls: string[] = [];
    const { driver, scheduler } = newScheduler(policyWith(calls));
    const running = await makeJob('acc_web');
    const waiting = await makeJob('acc_web');
    await scheduler.tick(); await flush();
    expect(calls).toEqual([running.id]);
    expect(Object.keys(await holds.readHolds())).toEqual([running.id]);
    expect(await holds.holdFor(waiting.id)).toBeNull();

    driver.finish(running.id); await flush(); await flush();
    expect(calls).toEqual([running.id, waiting.id]);
    expect(await holds.holdFor(waiting.id)).not.toBeNull();

    // A "Check" run uses no AI: it starts without a hold.
    driver.finish(waiting.id); await flush();
    const check = await makeJob('acc_agency');
    await dbm.db.updateFactoryJob(check.id, { status: 'converged' });
    await scheduler.runMode(check.id, { kind: 'check' }); await flush();
    expect(driver.started).toContain(check.id);
    expect(calls).not.toContain(check.id);
  });

  it('a build refused credits when its turn comes leaves the queue with the reason; the next one starts', async () => {
    const calls: string[] = [];
    const refused = await makeJob('acc_web');
    const next = await makeJob('acc_studio');
    const { driver, scheduler } = newScheduler(policyWith(calls, new Set([refused.id])));
    await slots.saveSlots({ server: 1 }, 'test');
    await scheduler.tick(); await flush(); await flush();
    expect((await dbm.db.getFactoryJob(refused.id))!).toMatchObject({ status: 'draft', status_detail: 'Could not start: A build needs at least $1.00 of free credit and $0.20 is free.' });
    expect(driver.started).toEqual([next.id]);
    expect(await holds.holdFor(refused.id)).toBeNull();
  });

  it('the account service is down: the build stays queued (no hold) and is tried again later', async () => {
    const job = await makeJob('acc_web');
    let tries = 0;
    const policy = { ...slots.hostedLaunchPolicy, beforeLaunch: (held: import('../server/db').FactoryJobRecord, mode: Parameters<Slots['holdAtLaunch']>[1]) => slots.holdAtLaunch(held, mode, async () => {
      tries += 1;
      const { HostedCloudError } = await import('../server/hosted/cloud');
      throw new HostedCloudError(503, 'CLOUD_UNAVAILABLE', 'Manasites can’t reach its account service.');
    }) };
    const { driver, scheduler } = newScheduler(policy);
    await scheduler.tick(); await flush(); await flush();
    expect(tries).toBe(1);
    expect(driver.started).toEqual([]);
    expect((await dbm.db.getFactoryJob(job.id))!.status).toBe('queued');
    // Not retried at once (put off for a minute).
    await scheduler.tick(); await flush();
    expect(tries).toBe(1);
  });

  it('the desktop app keeps one server-wide number and no per-account rule', async () => {
    const { driver, scheduler } = newScheduler(sched.desktopLaunchPolicy);
    await settings.updateFactorySettings({ concurrency: 2 });
    const jobs = [await makeJob(null), await makeJob(null), await makeJob(null)];
    await scheduler.tick(); await flush();
    expect(driver.started).toEqual([jobs[0].id, jobs[1].id]);
    // No reason is written on the desktop (its own status line stays).
    expect((await dbm.db.getFactoryJob(jobs[2].id))!.status_detail).toBeNull();
  });
});
