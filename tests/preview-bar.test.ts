// Shopify's theme-preview bar (2026-12-16, chat workspace v2 F26): the new bar has no known id and
// covered the bottom of every draft-theme picture. hidePreviewBar (the same block in qa/qa-shared.mjs
// and qa-capture/capture-lib.mjs) hides it by its ids and classes, and by its text when it is a fixed
// element. A theme's own fixed header stays. The page is served by Playwright itself (no server, no store).
// Needs a browser: Playwright's Chromium, else the installed Chrome. Without one the tests skip.
import { readFileSync } from 'node:fs';
import type { Browser, Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error — plain-JS capture library
import * as captureLib from '../templates/factory/qa-capture/capture-lib.mjs';
// @ts-expect-error — plain-JS workspace template
import * as qaShared from '../templates/factory/qa/qa-shared.mjs';

let browser: Browser | null = null;

beforeAll(async () => {
  const { chromium } = await import('playwright');
  for (const option of ['', 'chrome']) {
    try { browser = await chromium.launch({ headless: true, ...(option ? { channel: option } : {}) }); break; } catch { /* try the next one */ }
  }
}, 60_000);

afterAll(async () => { await browser?.close(); });

const STORE = 'http://store.preview-bar.test';
const PAGE = `<!doctype html><html><head><style>body{margin:0;height:3000px}</style></head><body>
<header id="theme-header" style="position:fixed;top:0;left:0;right:0;height:60px;background:#fff">Shop Draft beers · Cart</header>
<div id="theme-cookie" style="position:fixed;bottom:80px;left:0;width:300px">We use cookies. <button>Accept</button></div>
<main><h1>Welcome</h1><p>Copy link to share this page with a friend. Our first draft is ready.</p></main>
<iframe id="PBarNextFrameWrapper" src="${STORE}/frame" style="position:fixed;bottom:0;left:0;width:100%;height:60px"></iframe>
<iframe id="old-bar" src="${STORE}/preview_bar_injector-1.js.html" style="position:fixed;bottom:0;width:100%;height:60px"></iframe>
<pb-x id="new-bar" style="position:fixed;bottom:0;left:0;right:0;height:56px;display:block"></pb-x>
<div id="text-bar" style="position:fixed;bottom:0;right:0;width:400px;height:48px">Draft · Password protected <button>Copy link</button></div>
<script>
  // The new bar: a custom element whose buttons live in an open shadow root.
  const host = document.getElementById('new-bar');
  host.attachShadow({ mode: 'open' }).innerHTML = '<span>Previewing Dawn</span><button>Hide bar</button><button>Exit preview</button>';
</script>
</body></html>`;

async function open(): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width: 1200, height: 800 } });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === `${STORE}/`) return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>bar</p>' });
  });
  await page.goto(`${STORE}/`, { waitUntil: 'load' });
  return page;
}

const shown = (page: Page, id: string) => page.evaluate((target) => {
  const element = document.getElementById(target);
  return Boolean(element) && getComputedStyle(element!).display !== 'none';
}, id);

describe('hidePreviewBar', () => {
  it('is the same block in both shared scripts', () => {
    const block = (file: string) => {
      const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
      return text.slice(text.indexOf('/** Shopify\'s theme-preview bar by its known ids'), text.indexOf('}).catch(() => {});\n}', text.indexOf('export async function hidePreviewBar')));
    };
    const shared = block('templates/factory/qa/qa-shared.mjs');
    expect(shared.length).toBeGreaterThan(500);
    expect(block('templates/factory/qa-capture/capture-lib.mjs')).toBe(shared);
  });

  for (const [name, lib] of [['qa-shared', qaShared], ['capture-lib', captureLib]] as Array<[string, { hidePreviewBar: (page: Page) => Promise<void> }]>) {
    it(`${name}: hides the old and the new bar, also when it comes back; the theme's own fixed parts stay`, async (context) => {
      if (!browser) return context.skip();
      const page = await open();
      try {
        for (const id of ['PBarNextFrameWrapper', 'old-bar', 'new-bar', 'text-bar']) expect(await shown(page, id)).toBe(true);
        await lib.hidePreviewBar(page);
        for (const id of ['PBarNextFrameWrapper', 'old-bar', 'new-bar', 'text-bar']) expect(await shown(page, id), id).toBe(false);
        for (const id of ['theme-header', 'theme-cookie']) expect(await shown(page, id), id).toBe(true);

        // The bar can come back after the page loads: the call before each picture hides it again.
        await page.evaluate(() => {
          const late = document.createElement('div');
          late.id = 'late-bar';
          late.style.cssText = 'position:fixed;bottom:0;left:0;right:0;height:50px';
          late.innerHTML = 'You are previewing a theme. <a href="#">Exit preview</a>';
          document.body.append(late);
        });
        expect(await shown(page, 'late-bar')).toBe(true);
        await lib.hidePreviewBar(page);
        expect(await shown(page, 'late-bar')).toBe(false);
        expect(await shown(page, 'theme-header')).toBe(true);
      } finally {
        await page.close();
      }
    }, 60_000);
  }
});
