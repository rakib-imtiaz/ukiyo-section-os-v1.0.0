// 2026-12-13 (Axiom blocked on this PC): Playwright's own Chromium was not installed, so every page
// check failed. The checks now use the installed Google Chrome, then Microsoft Edge.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type Launch = (options: Record<string, unknown>) => Promise<{ channel: string }>;
const fakeChromium = (installed: string[]) => {
  const tried: string[] = [];
  const launch: Launch = async (options) => {
    const channel = String(options.channel ?? 'chromium');
    tried.push(channel);
    if (!installed.includes(channel)) throw new Error(channel === 'chromium' ? "browserType.launch: Executable doesn't exist at C:\\ms-playwright\\chromium_headless_shell-1228\\chrome.exe" : `Chromium distribution '${channel}' is not found`);
    return { channel };
  };
  return { chromium: { launch }, tried };
};

describe('the page check finds a browser', async () => {
  // @ts-expect-error — plain-JS workspace template
  const qa = await import('../templates/factory/qa/qa-shared.mjs');
  // @ts-expect-error — plain-JS workspace template
  const capture = await import('../templates/factory/qa-capture/capture-lib.mjs');

  type LaunchChromium = (chromium: unknown, options: Record<string, unknown>) => Promise<unknown>;
  const launchers: Array<[string, LaunchChromium]> = [['qa-shared', qa.launchChromium], ['capture-lib', capture.launchChromium]];
  for (const [name, launchChromium] of launchers) {
    it(`${name}: Playwright's Chromium first, then Chrome, then Edge`, async () => {
      let fake = fakeChromium(['chromium', 'chrome']);
      expect(await launchChromium(fake.chromium, { headless: true })).toEqual({ channel: 'chromium' });
      fake = fakeChromium(['chrome', 'msedge']);
      expect(await launchChromium(fake.chromium, { headless: true })).toEqual({ channel: 'chrome' });
      fake = fakeChromium(['msedge']);
      expect(await launchChromium(fake.chromium, { headless: true })).toEqual({ channel: 'msedge' });
      expect(fake.tried).toEqual(['chromium', 'chrome', 'msedge']);
    });

    it(`${name}: no browser at all says what to do, in plain words`, async () => {
      await expect(launchChromium(fakeChromium([]).chromium, {})).rejects.toThrow(/Install Google Chrome, then press Resume/);
    });

    it(`${name}: another launch error is not hidden behind a fallback`, async () => {
      const chromium = { launch: async () => { throw new Error('Target page, context or browser has been closed'); } };
      await expect(launchChromium(chromium, {})).rejects.toThrow(/has been closed/);
    });
  }

  it('every check script starts its browser through the fallback', () => {
    const read = (...parts: string[]) => readFileSync(path.join(__dirname, '..', 'templates', 'factory', ...parts), 'utf8');
    for (const file of [read('qa-capture', 'capture.mjs'), read('qa', 'calibrate.mjs')]) expect(file).not.toMatch(/chromium\.launch\(/);
    const engine = readFileSync(path.join(__dirname, '..', 'engine', 'src', 'tools', 'browser-session.ts'), 'utf8');
    expect(engine).toContain('await launchWithFallback(playwright, options)');
  });
});
