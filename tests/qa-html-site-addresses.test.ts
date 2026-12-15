// Sites made of separate .html pages (Warrior Council, a kimi.place site, 2026-12-15). "/about" was a
// 404 that showed the home page; the page itself lives at "/pages/about.html". The match check compared
// every page with the home page (45% after 8 checks), and link checks expected "/pages/pages-about.html".
// The check now opens each page's own file, named by the inventory, and maps .html links to routes.
//
// The browser test needs Playwright's Chromium or the installed Chrome; without one it skips.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
// @ts-expect-error — plain-JS workspace template
import * as qa from '../templates/factory/qa/qa-shared.mjs';
// @ts-expect-error — plain-JS capture library
import * as capture from '../templates/factory/qa-capture/capture-lib.mjs';

/** The Warrior Council inventory (qa/state/inventory.json), trimmed to what the rule reads. */
const WARRIOR_COUNCIL = {
  pages: [
    { route: '/', react_file: 'app/index.html' },
    { route: '/about', react_file: 'app/pages/about.html' },
    { route: '/training-grounds', react_file: 'app/pages/training-grounds.html' },
    { route: '/contact', react_file: 'app/pages/contact.html' },
    { route: '/blogs/news', react_file: 'app/blogs/news.html' },
  ],
};
const HANDLES = {
  '/about': '/pages/about',
  '/training-grounds': '/pages/training-grounds',
  '/contact': '/pages/contact',
  '/blogs/news': '/blogs/wc-news',
};

afterEach(() => {
  qa.setReactAddresses(null);
  capture.setReactAddresses(null);
});

describe('addresses of an .html site', () => {
  it('maps each route to its file path from the home page folder', () => {
    for (const lib of [qa, capture]) {
      const { toAddress, toRoute } = lib.parseReactAddresses(WARRIOR_COUNCIL);
      expect(Object.fromEntries(toAddress)).toEqual({
        '/about': '/pages/about.html',
        '/training-grounds': '/pages/training-grounds.html',
        '/contact': '/pages/contact.html',
        '/blogs/news': '/blogs/news.html',
      });
      expect(toRoute.get('/pages/about.html')).toBe('/about');
      expect(toAddress.has('/')).toBe(false);
    }
  });

  it('changes nothing for a React app, a missing inventory or a page already at its file path', () => {
    for (const lib of [qa, capture]) {
      const spa = { pages: [{ route: '/', react_file: 'src/pages/Home.tsx' }, { route: '/about', react_file: 'src/pages/About.tsx' }] };
      expect(lib.parseReactAddresses(spa).toAddress.size).toBe(0);
      expect(lib.parseReactAddresses(null).toAddress.size).toBe(0);
      expect(lib.parseReactAddresses({ pages: 'nonsense' }).toAddress.size).toBe(0);
      const same = { pages: [{ route: '/', react_file: 'index.html' }, { route: '/about.html', react_file: 'about.html' }, { route: '/shop', react_file: 'shop/index.html' }] };
      expect(Object.fromEntries(lib.parseReactAddresses(same).toAddress)).toEqual({});
      // Windows slashes and a "react_files/" prefix are read the same way.
      const windows = { pages: [{ route: '/', react_file: 'react_files\\app\\index.html' }, { route: '/about', react_file: 'react_files\\app\\pages\\about.html' }] };
      expect(lib.parseReactAddresses(windows).toAddress.get('/about')).toBe('/pages/about.html');
    }
  });

  it('reads absolute, relative and home links as routes; anything else stays unknown', () => {
    for (const lib of [qa, capture]) {
      const addresses = lib.parseReactAddresses(WARRIOR_COUNCIL);
      expect(lib.routeOfReactAddress('/pages/about.html', addresses)).toBe('/about');
      expect(lib.routeOfReactAddress('pages/about.html', addresses)).toBe('/about');
      expect(lib.routeOfReactAddress('about.html', addresses)).toBe('/about');           // from another page in /pages/
      expect(lib.routeOfReactAddress('../pages/contact.html#form', addresses)).toBe('/contact');
      expect(lib.routeOfReactAddress('../index.html', addresses)).toBe('/');
      expect(lib.routeOfReactAddress('/index.html', addresses)).toBe('/');
      expect(lib.routeOfReactAddress('/about', addresses)).toBeNull();
      expect(lib.routeOfReactAddress('/pages/unknown.html', addresses)).toBeNull();
      expect(lib.routeOfReactAddress('/pages/about.html', lib.parseReactAddresses(null))).toBeNull();
    }
  });

  it('maps .html links to the Shopify page, so link checks expect /pages/about, not /pages/pages-about.html', () => {
    expect(qa.computeShopifyPath('/pages/about.html', HANDLES)).toBe('/pages/pages-about.html');   // the old mistake
    qa.setReactAddresses(WARRIOR_COUNCIL);
    capture.setReactAddresses(WARRIOR_COUNCIL);
    for (const lib of [qa, capture]) {
      expect(lib.computeShopifyPath('/pages/about.html', HANDLES)).toBe('/pages/about');
      expect(lib.computeShopifyPath('/blogs/news.html', HANDLES)).toBe('/blogs/wc-news');
      expect(lib.computeShopifyPath('/about', HANDLES)).toBe('/pages/about');                   // routes unchanged
      expect(lib.computeShopifyPath('/pages/training-grounds.html', {})).toBe('/pages/training-grounds');
    }
    expect(qa.linkTargetMatches('/pages/about.html', '/pages/about', HANDLES)).toBe(true);
    expect(qa.linkTargetMatches('pages/contact.html', '/pages/contact', HANDLES)).toBe(true);
    expect(qa.linkTargetMatches('/pages/about.html', '/pages/contact', HANDLES)).toBe(false);
  });

  it('changes the saved React side stamp only for an .html site', () => {
    const plain = qa.reactSourceStamp('sections|x');
    qa.setReactAddresses({ pages: [] });
    expect(qa.reactSourceStamp('sections|x')).toBe(plain);
    qa.setReactAddresses(WARRIOR_COUNCIL);
    expect(qa.reactSourceStamp('sections|x')).not.toBe(plain);
  });
});

describe('opening a page of an .html site (browser)', () => {
  const page = (title: string) => `<!doctype html><html><head><title>${title}</title></head><body><main><section><h1>${title}</h1><p>${title} text.</p></section></main></body></html>`;
  let server: http.Server;
  let base = '';
  let browser: Browser | null = null;
  const oldReactBase = process.env.REACT_BASE;

  beforeAll(async () => {
    // Like the kimi.place host: an unknown path is a 404 that shows the home page.
    server = http.createServer((request, response) => {
      const url = request.url ?? '/';
      const known: Record<string, string> = { '/': 'Home', '/index.html': 'Home', '/pages/about.html': 'About Warrior Council', '/blogs/news.html': 'Field Notes' };
      response.writeHead(known[url] ? 200 : 404, { 'content-type': 'text/html' });
      response.end(page(known[url] ?? 'Home'));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.REACT_BASE = base;
    const { chromium } = await import('playwright');
    for (const option of ['', 'chrome']) {
      try { browser = await chromium.launch({ headless: true, ...(option ? { channel: option } : {}) }); break; } catch { /* try the next one */ }
    }
  }, 60_000);

  afterAll(async () => {
    if (oldReactBase === undefined) delete process.env.REACT_BASE; else process.env.REACT_BASE = oldReactBase;
    await browser?.close();
    await new Promise((resolve) => server?.close(resolve));
  }, 60_000);

  it('opens /pages/about.html for the route /about (check scripts and capture)', async (context) => {
    if (!browser) return context.skip();
    qa.setReactAddresses(WARRIOR_COUNCIL);
    capture.setReactAddresses(WARRIOR_COUNCIL);
    for (const go of [qa.gotoRoute, capture.gotoRoute]) {
      const browserContext = await browser.newContext();
      try {
        const tab = await browserContext.newPage();
        const result = await go(tab, base, '/about', {});
        expect(result.ok).toBe(true);
        expect(new URL(tab.url()).pathname).toBe('/pages/about.html');
        expect(await tab.locator('h1').textContent()).toBe('About Warrior Council');
        await go(tab, base, '/blogs/news', {});
        expect(await tab.locator('h1').textContent()).toBe('Field Notes');
      } finally { await browserContext.close(); }
    }
  }, 60_000);

  it('a site without .html pages is opened by its route, as before', async (context) => {
    if (!browser) return context.skip();
    qa.setReactAddresses({ pages: [] });
    const browserContext = await browser.newContext();
    try {
      const tab = await browserContext.newPage();
      await qa.gotoRoute(tab, base, '/about', {});
      expect(new URL(tab.url()).pathname).not.toBe('/pages/about.html');
    } finally { await browserContext.close(); }
  }, 60_000);
});
