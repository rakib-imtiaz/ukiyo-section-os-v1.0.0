// "This build needs $45.00 of credits and $45.00 is free" (owner, 2026-12-08): the Cloud shows the free
// credits rounded to the nearest cent but holds against the exact balance. effectiveBudget must never ask
// for more than is surely free: one cent under the shown figure.
import { describe, expect, it } from 'vitest';
import { effectiveBudget } from '../server/hosted/accounts';

describe('effectiveBudget', () => {
  it('a budget equal to the free credits asks one cent less (the shown $45.00 may be $44.996)', () => {
    expect(effectiveBudget(45, 45)).toEqual({ usd: 44.99, clamped: true });
  });

  it('a budget under the free credits is kept', () => {
    expect(effectiveBudget(45, 46)).toEqual({ usd: 45, clamped: false });
    expect(effectiveBudget(10, 10.02)).toEqual({ usd: 10, clamped: false });
  });

  it('a budget over the free credits gets what is surely free', () => {
    expect(effectiveBudget(10, 5)).toEqual({ usd: 4.99, clamped: true });
    expect(effectiveBudget(10, 37.21 - 30)).toEqual({ usd: 7.2, clamped: true });
  });

  it('nothing free, or unknown credits', () => {
    expect(effectiveBudget(10, 0)).toEqual({ usd: 0, clamped: true });
    expect(effectiveBudget(10, -2)).toEqual({ usd: 0, clamped: true });
    expect(effectiveBudget(10, null)).toEqual({ usd: 10, clamped: false });
  });
});
