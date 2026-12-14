// 2026-12-15 (owner's note): the build page kept "Building · 3:24 so far" for 4 minutes after the build
// had stopped, and changed only after a click. usePoll never asked while the page counted as hidden,
// and on Windows Chromium can count a window the person looks at as hidden.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HIDDEN_POLL_MS, POLL_HANG_MS, pollDue } from '../src/factory/api';

describe('a page that counts as hidden still updates', () => {
  it('a visible page asks every time; a hidden one every 10 s instead of never', () => {
    expect(pollDue({ busySince: 0, last: 1000 }, 4000, false, 3000)).toBe(true);
    expect(pollDue({ busySince: 0, last: 1000 }, 4000, true, 3000)).toBe(false);
    expect(pollDue({ busySince: 0, last: 1000 }, 1000 + HIDDEN_POLL_MS, true, 3000)).toBe(true);
  });

  it('asks at once when the page is seen again or gets focus', () => {
    expect(pollDue({ busySince: 0, last: 1000 }, 1500, true, 3000, true)).toBe(true);
  });

  it('one request at a time, but a request that hangs does not stop the page', () => {
    expect(pollDue({ busySince: 1000, last: 1000 }, 5000, false, 3000)).toBe(false);
    expect(pollDue({ busySince: 1000, last: 1000 }, 1000 + POLL_HANG_MS, false, 3000)).toBe(true);
  });

  it('usePoll listens for the page being seen again and for focus', () => {
    const api = readFileSync(path.join(__dirname, '..', 'src', 'factory', 'api.ts'), 'utf8');
    expect(api).toMatch(/document\.addEventListener\('visibilitychange', onSeen\)/);
    expect(api).toMatch(/window\.addEventListener\('focus', onSeen\)/);
    expect(api).not.toMatch(/if \(!document\.hidden\) void refresh\(\)/);
  });

  it('the desktop window never counts as hidden because Windows guessed it is covered', () => {
    const main = readFileSync(path.join(__dirname, '..', 'desktop', 'main.ts'), 'utf8');
    expect(main).toMatch(/app\.commandLine\.appendSwitch\('disable-features', 'CalculateNativeWinOcclusion'\)/);
    // Before the window exists (switches only count when set before the app is ready).
    expect(main.indexOf("appendSwitch('disable-features'")).toBeLessThan(main.indexOf('app.whenReady()'));
  });
});
