// Security Group A (2026-12-06): SEC-04 (ledger guard, first step), SEC-12 (spend caps), SEC-13
// (hold records) and SEC-19 (CSV cells). Local only: memory database, a temp folder for the logs, and
// spies in place of the Cloud. No AI call.
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await mkdtemp(path.join(os.tmpdir(), 'sec-billing-'));
const ENV_KEYS = ['FACTORY_WORKSPACE_ROOT', 'MANASITES_ENGINE_USAGE_LOG', 'MANASITES_ADMIN_EMAILS', 'MANASITES_AI_DAILY_CAP_USD', 'MANASITES_AI_MONTHLY_CAP_USD', 'MANASITES_AI_ACCOUNT_DAILY_CAP_USD'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
for (const key of ENV_KEYS) delete process.env[key];
process.env.FACTORY_WORKSPACE_ROOT = path.join(tmp, 'builds');
process.env.MANASITES_ENGINE_USAGE_LOG = path.join(tmp, 'ai-usage.jsonl');
process.env.MANASITES_ADMIN_EMAILS = 'owner@sec-test.example';

const { CostMeter, ledgerTotal } = await import('../engine/src/cost');
const { db } = await import('../server/db');
const { encrypt } = await import('../server/security');
const { guardedLedgerTotal, ledgerHigh, forgetLedgerHigh } = await import('../server/factory/ledger-guard');
const { engineLedgerPath } = await import('../server/factory/runner');
const usage = await import('../server/hosted/usage');
const holds = await import('../server/hosted/holds');
const billing = await import('../server/hosted/billing');
const { hostedCloud } = await import('../server/hosted/cloud');
const { noteAccount } = await import('../server/hosted/owners');
const { csvCell } = await import('../server/csv');
const cloudCredits = await import('../cloud/src/credits');

afterAll(async () => {
  for (const key of ENV_KEYS) { if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key]; }
  await rm(tmp, { recursive: true, force: true }).catch(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

const line = (usd: number) => JSON.stringify({ v: 1, at: Date.now(), session: 's', model: 'claude-sonnet-4-5', kind: 'message', usd, input: 1, output: 1, cacheRead: 0, cacheWrite: 0 });
const newJob = (accountId: string | null, name = 'Guard test') => db.createFactoryJob({ name, slug: `guard-${Math.random().toString(36).slice(2, 8)}`, workspace_path: path.join(tmp, 'ws'), react_url: 'https://example.com', store_url: 'https://guard.myshopify.com', client_id_cipher: encrypt('c'), client_secret_cipher: encrypt('s'), storefront_password_cipher: null, prefix: 'gt', dev_theme_name: 'Guard (dev)', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 3, score_threshold: 0.9, account_id: accountId });

describe('SEC-04: the build ledger cannot go down', () => {
  it('ledgerTotal ignores a negative line', async () => {
    const file = path.join(tmp, 'negative.jsonl');
    await writeFile(file, [line(0.5), line(0.25)].join('\n') + '\n');
    const honest = await ledgerTotal(file);
    await writeFile(file, [line(0.5), line(-100), line(0.25), JSON.stringify({ usd: -0.01 })].join('\n') + '\n');
    expect(await ledgerTotal(file)).toBeCloseTo(honest, 9);
    expect(honest).toBeCloseTo(0.75, 9);
  });

  it('an emptied ledger does not lower the build’s total (server guard)', async () => {
    const file = path.join(tmp, 'emptied.jsonl');
    await writeFile(file, [line(1.5), line(0.5)].join('\n') + '\n');
    expect(await guardedLedgerTotal('job-guard', file)).toEqual({ total: 2, fileTotal: 2 });
    await writeFile(file, '');
    expect(await guardedLedgerTotal('job-guard', file)).toEqual({ total: 2, fileTotal: 0 });
    expect(await ledgerHigh('job-guard')).toBe(2);
    // It still goes up.
    await writeFile(file, line(3) + '\n');
    expect((await guardedLedgerTotal('job-guard', file)).total).toBe(3);
    await forgetLedgerHigh('job-guard');
    expect(await ledgerHigh('job-guard')).toBe(0);
  });

  it('billing uses the guarded total: a cut ledger does not lower what the build has spent', async () => {
    const job = await newJob('acc-ledger');
    const file = engineLedgerPath(job.id);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, line(4) + '\n');
    expect(await billing.engineSpent(job.id)).toBe(4);
    await writeFile(file, '');
    expect(await billing.engineSpent(job.id)).toBe(4);
  });

  it('the engine’s meter never reads a lower build total within a session', async () => {
    const file = path.join(tmp, 'meter.jsonl');
    await writeFile(file, line(1.25) + '\n');
    const meter = new CostMeter({ capUsd: 5, ledgerPath: file, sessionId: 'meter-test' });
    expect(await meter.buildSpentUsd()).toBeCloseTo(1.25, 9);
    await writeFile(file, '');
    expect(await meter.buildSpentUsd()).toBeCloseTo(1.25, 9);
    expect(await meter.roomUsd()).toBeCloseTo(3.75, 9);
  });
});

describe('SEC-12: the daily AI cap per account', () => {
  afterEach(() => { delete process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD; });

  it('reads the cap: default, a number, 0 = no cap', () => {
    expect(usage.accountDailyCap()).toBe(usage.DEFAULT_ACCOUNT_DAILY_CAP_USD);
    process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD = '5';
    expect(usage.accountDailyCap()).toBe(5);
    process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD = '0';
    expect(usage.accountDailyCap()).toBeNull();
    process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD = 'lots';
    expect(usage.accountDailyCap()).toBe(usage.DEFAULT_ACCOUNT_DAILY_CAP_USD);
  });

  it('refuses new work for an account over its cap; other accounts, builds carrying on and owners pass', async () => {
    const heavy = await newJob('acc-heavy');
    const light = await newJob('acc-light');
    const owners = await newJob('acc-owner');
    noteAccount({ id: 'acc-owner', email: 'owner@sec-test.example' });
    const yesterday = Date.now() - 2 * 24 * 60 * 60 * 1000;
    const usageLine = (job: string, usd: number, at = Date.now()) => JSON.stringify({ v: 1, at, session: 's', model: 'm', kind: 'message', usd, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, job });
    await writeFile(process.env.MANASITES_ENGINE_USAGE_LOG!, [usageLine(heavy.id, 20), usageLine(heavy.id, 10), usageLine(heavy.id, 500, yesterday), usageLine(light.id, 2), usageLine(owners.id, 90)].join('\n') + '\n');
    await usage.readUsageLog(true);
    expect(await usage.accountSpentToday('acc-heavy')).toBe(30);
    expect(await usage.accountSpentToday('acc-light')).toBe(2);
    await expect(usage.assertSpendAllowed({ accountId: 'acc-heavy' })).rejects.toMatchObject({ code: 'SPEND_LIMIT', period: 'account-day' });
    await expect(usage.assertSpendAllowed({ accountId: 'acc-heavy' })).rejects.toThrow(/AI engine/);
    await expect(usage.assertSpendAllowed({ accountId: 'acc-heavy', carryingOn: true })).resolves.toBeUndefined();
    await expect(usage.assertSpendAllowed({ accountId: 'acc-light' })).resolves.toBeUndefined();
    await expect(usage.assertSpendAllowed({ accountId: 'acc-owner' })).resolves.toBeUndefined();
    process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD = '0';
    await expect(usage.assertSpendAllowed({ accountId: 'acc-heavy' })).resolves.toBeUndefined();
    // A new build of the heavy account is refused before anything is held (billing.precheckCredits).
    delete process.env.MANASITES_AI_ACCOUNT_DAILY_CAP_USD;
    await expect(billing.precheckCredits('acc-heavy')).rejects.toMatchObject({ period: 'account-day' });
  });

  it('warns at start-up when the service has no daily or monthly limit', async () => {
    await usage.saveSpendLimits({ dailyUsd: null, monthlyUsd: null });
    expect(await usage.spendLimitWarning()).toMatch(/no daily and no monthly AI spend limit/);
    await usage.saveSpendLimits({ dailyUsd: 50, monthlyUsd: null });
    expect(await usage.spendLimitWarning()).toMatch(/no monthly AI spend limit/);
    await usage.saveSpendLimits({ dailyUsd: 50, monthlyUsd: 900 });
    expect(await usage.spendLimitWarning()).toBeNull();
    await usage.saveSpendLimits({ dailyUsd: null, monthlyUsd: null });
  });
});

describe('SEC-13: hold records', () => {
  const sample = (jobId: string) => ({ ref: `job-${jobId}-run-1`, accountId: 'acc-holds', jobName: 'Held', budgetUsd: 10, markup: 2, amountUsd: 10, ledgerBefore: 0, at: new Date().toISOString() });

  it('a failed database read throws, and the stored holds stay as they were', async () => {
    await holds.writeHold('hold-a', sample('hold-a'));
    await holds.writeHold('hold-b', sample('hold-b'));
    const read = vi.spyOn(db, 'getSetting').mockRejectedValueOnce(new Error('database is down'));
    const write = vi.spyOn(db, 'setSetting');
    await expect(holds.writeHold('hold-c', sample('hold-c'))).rejects.toThrow(/database is down/);
    expect(write).not.toHaveBeenCalled();
    read.mockRestore();
    const stored = await holds.readHolds();
    expect(Object.keys(stored)).toEqual(expect.arrayContaining(['hold-a', 'hold-b']));
    expect(stored).not.toHaveProperty('hold-c');
    // A reader that only needs a number gets an error, and its caller spends nothing.
    vi.spyOn(db, 'getSetting').mockRejectedValueOnce(new Error('database is down'));
    await expect(holds.hostedEngineCap('hold-a')).rejects.toThrow();
  });

  it('a stored record that is not a map throws instead of reading as empty', async () => {
    vi.spyOn(db, 'getSetting').mockResolvedValueOnce([1, 2, 3]);
    await expect(holds.readHolds()).rejects.toThrow(/not a map/);
    vi.spyOn(db, 'getSetting').mockResolvedValueOnce('{not json');
    await expect(holds.readCharges()).rejects.toThrow(/not valid JSON/);
  });

  it('records the hold the Cloud answered, never more than was asked for', async () => {
    expect(billing.heldAmount(10, 6)).toBe(6);
    expect(billing.heldAmount(10, 12)).toBe(10);
    expect(billing.heldAmount(10, undefined)).toBe(10);
    expect(billing.heldAmount(10, Number.NaN)).toBe(10);

    const job = await newJob('acc-holds', 'Cloud holds less');
    const credits = { balanceUsd: 50, heldUsd: 0, availableUsd: 50, markup: 2 };
    vi.spyOn(hostedCloud, 'credits').mockResolvedValue({ credits } as Awaited<ReturnType<typeof hostedCloud.credits>>);
    const hold = vi.spyOn(hostedCloud, 'hold').mockResolvedValue({ hold: { ref: 'x', amountUsd: 6, status: 'open', chargedUsd: null, createdAt: null, settledAt: null }, credits });
    const placed = await billing.placeRunHold(job);
    expect(hold).toHaveBeenCalledWith('acc-holds', expect.any(String), 10, expect.any(String));
    expect(placed.amountUsd).toBe(6);
    expect((await holds.holdFor(job.id))?.amountUsd).toBe(6);
    expect(await holds.hostedEngineCap(job.id)).toBe(3); // 6 credits ÷ markup 2
    await holds.writeHold(job.id, null);
  });
});

describe('SEC-19: CSV cells', () => {
  it('puts a single quote before a cell that a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('\t=1')).toBe("'\t=1");
    expect(csvCell('Hearth, Wick')).toBe('"Hearth, Wick"');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(-2)).toBe('-2'); // a number is data, not a formula
    expect(csvCell(null)).toBe('');
  });

  it('the usage exports quote a build name that starts with =', async () => {
    const job = await newJob('acc-csv', '=cmd|calc');
    await writeFile(process.env.MANASITES_ENGINE_USAGE_LOG!, JSON.stringify({ v: 1, at: Date.now(), session: 's', model: 'm', kind: 'message', usd: 0.1, input: 1, output: 1, cacheRead: 0, cacheWrite: 0, job: job.id, jobName: '=cmd|calc' }) + '\n');
    const csv = await usage.usageCsv(Date.now() - 60_000, Date.now() + 60_000);
    expect(csv).toContain(",'=cmd|calc,");
    expect(csv).not.toMatch(/,=cmd/);
    const report = { runs: [{ at: '2026-12-06', email: '@evil', build: '=cmd|calc', ref: 'r', status: 'settled', heldUsd: 1, aiCostUsd: 0.5, chargedUsd: 1, marginUsd: 0.5 }] } as unknown as Parameters<typeof cloudCredits.usageCsv>[0];
    const cloudCsv = cloudCredits.usageCsv(report);
    expect(cloudCsv).toContain("'@evil");
    expect(cloudCsv).toContain("'=cmd|calc");
  });
});
