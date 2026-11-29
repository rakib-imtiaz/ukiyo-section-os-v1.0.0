// "Did you mean …?" under the sign-in email field (src/hosted/emailTypo.ts): near misses of common mail
// domains get a fix; real domains, exact matches and far-off domains get none.
import { describe, expect, it } from 'vitest';
import { editDistance, suggestEmail } from '../src/hosted/emailTypo';

describe('email typo hint', () => {
  it('suggests the common domain for one slip', () => {
    const cases: Array<[string, string]> = [
      ['team.manahouse@gmai.com', 'team.manahouse@gmail.com'],
      ['a@gmial.com', 'a@gmail.com'],
      ['a@gmal.com', 'a@gmail.com'],
      ['a@gamil.com', 'a@gmail.com'],
      ['a@gmail.co', 'a@gmail.com'],
      ['a@gmail.con', 'a@gmail.com'],
      ['a@GMAIL.CON', 'a@gmail.com'],
      ['a@hotmial.com', 'a@hotmail.com'],
      ['a@yaho.com', 'a@yahoo.com'],
      ['a@outlok.com', 'a@outlook.com'],
      ['a@icloud.co', 'a@icloud.com'],
      ['a@liv.com', 'a@live.com'],
      ['a@protn.me', 'a@proton.me'],
      ['a@protonmial.cm', 'a@protonmail.com'],
      ['a@googlemial.com', 'a@googlemail.com'],
      [' First.Last+tag@gmai.com ', 'First.Last+tag@gmail.com'],
    ];
    for (const [typed, meant] of cases) expect(suggestEmail(typed), typed).toBe(meant);
  });

  it('leaves correct, real and unrelated domains alone', () => {
    for (const email of ['a@gmail.com', 'a@outlook.com', 'a@proton.me', 'a@mail.com', 'a@email.com', 'a@ymail.com', 'a@gmx.com', 'a@me.com', 'a@aol.com', 'a@hotmail.co.uk', 'a@outlook.de', 'a@company.com', 'a@manasites.com', 'a@gmail.de', 'a@live.ca']) {
      expect(suggestEmail(email), email).toBeNull();
    }
  });

  it('ignores what is not an email yet', () => {
    for (const email of ['', 'gmai.com', '@gmai.com', 'a@', 'a']) expect(suggestEmail(email), email).toBeNull();
  });

  it('counts a swap of two letters as one slip', () => {
    expect(editDistance('gmial.com', 'gmail.com')).toBe(1);
    expect(editDistance('gmai.com', 'gmail.com')).toBe(1);
    expect(editDistance('abc', 'abc')).toBe(0);
    expect(editDistance('', 'abc')).toBe(3);
  });
});
