// Resume and restart carry on with the same step build only when the job's start time matches the one
// saved in factory/steps/build.json. On the web server Postgres returns that time as a Date; the old
// check turned it into text without milliseconds, so every Resume started over at step 1 (2026-11-29).
import { describe, expect, it } from 'vitest';
import { sameInstant } from '../server/factory/convergence';

describe('sameInstant (is this the same run of the build?)', () => {
  const saved = '2026-11-29T07:34:17.533Z';
  it('matches a Date from the database with the ISO time saved in build.json, milliseconds included', () => {
    expect(sameInstant(saved, new Date(saved))).toBe(true);
    expect(sameInstant(new Date(saved), saved)).toBe(true);
  });
  it('matches two ISO strings (desktop) and tells different runs apart', () => {
    expect(sameInstant(saved, saved)).toBe(true);
    expect(sameInstant(saved, new Date('2026-11-29T07:34:17.000Z'))).toBe(false);
    expect(sameInstant(saved, '2026-11-29T08:00:00.000Z')).toBe(false);
    expect(sameInstant(null, saved)).toBe(false);
  });
});
