// 2026-12-13 (UI check): a 0.999 match showed as "100% match", which reads as "the page is the same".
import { describe, expect, it } from 'vitest';
import { matchPct, percent } from '../src/factory/match';

describe('match percent', () => {
  it('shows 100 only for a full match', () => {
    expect(matchPct(1)).toBe(100);
    expect(matchPct(1.2)).toBe(100);
    expect(matchPct(0.999)).toBe(99);
    expect(matchPct(0.995)).toBe(99);
    expect(matchPct(0.92)).toBe(92);
    expect(matchPct(0.004)).toBe(0);
    expect(matchPct(-0.5)).toBe(0);
  });
  it('the shared "92%" text follows the same rule', () => {
    expect(percent(0.999)).toBe('99%');
    expect(percent(1)).toBe('100%');
    expect(percent(0.9996, 1)).toBe('99.9%');
    expect(percent(0.9234, 1)).toBe('92.3%');
    expect(percent(null)).toBe('—');
  });
});
