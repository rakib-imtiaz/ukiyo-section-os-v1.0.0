// 2026-12-10, build "Omari`": Resume on a build whose 5 check rounds were used (each check had
// failed on the store's password page) raised its rounds to 10 but kept the loop's end at 5, so the
// run did no round and ended still marked "Building your theme". Run check then said "busy", and the
// deploy guard counted it as running for hours. checkRounds moves the end with the new rounds;
// settleIfLeftRunning parks any run that ends while still marked as running.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkRounds, LEFT_RUNNING_DETAIL, settleIfLeftRunning } from '../server/factory/convergence';
import { hostedDetail } from '../server/factory/customer-text';
import { db } from '../server/db';
import { encrypt } from '../server/security';

describe('checkRounds', () => {
  it('a Resume after all rounds were used runs the next round (the Omari` case)', () => {
    expect(checkRounds(5, 5, undefined, 5)).toEqual({ start: 6, last: 10, maxRounds: 10 });
    // Hand-started checks went past the build's rounds (7 of 5): the next plain run still gets one.
    expect(checkRounds(5, 7, undefined, 0)).toEqual({ start: 8, last: 8, maxRounds: 8 });
  });
  it('never ends before it starts on a plain run', () => {
    for (const [max, done, extra] of [[5, 5, 5], [5, 4, 5], [3, 3, 1], [1, 1, 0], [10, 10, 10], [5, 0, 5], [5, 9, 1], [2, 30, 0]]) {
      const rounds = checkRounds(max, done, undefined, extra);
      expect(rounds.last).toBeGreaterThanOrEqual(rounds.start);
    }
  });
  it('keeps the rounds of a build that still has some, and of hand-started checks and fixes', () => {
    expect(checkRounds(5, 2, undefined, 5)).toEqual({ start: 3, last: 5, maxRounds: 5 });
    expect(checkRounds(5, 5, { kind: 'check' }, 5)).toEqual({ start: 6, last: 6, maxRounds: 5 });
    expect(checkRounds(5, 5, { kind: 'fix', rounds: 2 }, 5)).toEqual({ start: 6, last: 8, maxRounds: 5 });
  });
});

describe('settleIfLeftRunning', () => {
  let tmp: string;
  beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'tb-left-running-')); });
  afterAll(async () => { await rm(tmp, { recursive: true, force: true }); });

  async function job(name: string, status: string) {
    const created = await db.createFactoryJob({ name, slug: `${name}-${Math.random().toString(36).slice(2, 8)}`, workspace_path: path.join(tmp, name), react_url: 'https://example.com', store_url: 'https://left-running.myshopify.com', client_id_cipher: encrypt(''), client_secret_cipher: encrypt(''), storefront_password_cipher: null, prefix: 'lr', dev_theme_name: `${name} (dev)`, autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 5, score_threshold: 0.9 });
    return (await db.updateFactoryJob(created.id, { status, status_detail: 'Building your theme' }))!;
  }

  it('parks a build whose run ended while still marked as running', async () => {
    for (const status of ['scaffolding', 'cloning', 'qa_running', 'fixing']) {
      const left = await job(`left-${status}`, status);
      await settleIfLeftRunning(left.id, false);
      expect(await db.getFactoryJob(left.id)).toMatchObject({ status: 'blocked', status_detail: LEFT_RUNNING_DETAIL });
    }
  });
  it('leaves resting builds and stopped runs alone (a stop sets its own status)', async () => {
    const checked = await job('checked', 'checked');
    await settleIfLeftRunning(checked.id, false);
    expect((await db.getFactoryJob(checked.id))!.status).toBe('checked');
    const stopped = await job('stopped', 'cloning');
    await settleIfLeftRunning(stopped.id, true);
    expect((await db.getFactoryJob(stopped.id))!.status).toBe('cloning');
    await expect(settleIfLeftRunning('no-such-build', false)).resolves.toBeUndefined();
  });
  it('tells the customer what to do', () => {
    expect(hostedDetail(LEFT_RUNNING_DETAIL)).toMatch(/Resume/);
    expect(hostedDetail(LEFT_RUNNING_DETAIL)).not.toMatch(/support/i);
  });
});
