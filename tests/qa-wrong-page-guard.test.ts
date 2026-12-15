// The wrong-page guard (2026-12-16, after Warrior Council stayed at a false 45%). The match check must
// never score a page against the home page of the React site: a page that shows the home page (same
// title, same first heading, mostly the same text) is found through the home page's own link to it,
// or it is not compared. A check that cannot read more than half of the pages gives no score.
//
// The browser tests need Playwright's Chromium or the installed Chrome; without one they skip.
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Browser } from 'playwright';
// @ts-expect-error — plain-JS workspace template
import * as qa from '../templates/factory/qa/qa-shared.mjs';
// @ts-expect-error — plain-JS capture library
import * as capture from '../templates/factory/qa-capture/capture-lib.mjs';
import { homeLookalikeFailure } from '../server/factory/qa-cloud';
import { HOSTED_CHECK_FAILED_HOME, HOSTED_CHECK_FAILED_SITE, hostedDetail } from '../server/factory/customer-text';

const LIBS = [['qa-shared', qa], ['capture-lib', capture]] as const;

afterEach(() => {
  for (const [, lib] of LIBS) { lib.setReactAddresses(null); lib.resetPageGuards(); }
});

/** Measured on the real Warrior Council site: the home page, "/about" (a 404 showing the home page), the real about page. */
const HOME = { title: "Warrior Council · Men's Leadership Community", heading: 'Become the ManThey Count On', text: 'A MEN\'S LEADERSHIP COMMUNITY Become the Man They Count On Warrior Council is a leadership community FIELD PLATE 28 TOPOGRAPHY Every threshold asks for a first step The Problem When men are not held accountable Find your path' };
const FAKE_ABOUT = { title: "Warrior Council · Men's Leadership Community", heading: 'Become the Man They Count On', text: 'A MEN\'S LEADERSHIP COMMUNITY Become the Man They Count On Warrior Council is a leadership community FIELD PLATE 80 CONSTELLATION Practice becomes a life The Problem When men are not held accountable Find your path' };
const REAL_ABOUT = { title: 'About Warrior Council · Our North Star and Facilitators', heading: 'Open Up The Heart', text: 'Open Up The Heart Our north star Meet the facilitators Brotherhood Warrior Council values FAQ' };

describe('is this the home page again?', () => {
  it('spots the home page behind another address, even when a few words change and the heading spacing differs', () => {
    for (const [, lib] of LIBS) {
      expect(lib.looksLikeHome(FAKE_ABOUT, HOME)).toBe(true);
      expect(lib.looksLikeHome(REAL_ABOUT, HOME)).toBe(false);
    }
  });

  it('a page with the home title but its own heading is its own page (single-page apps keep one title)', () => {
    for (const [, lib] of LIBS) {
      expect(lib.looksLikeHome({ ...HOME, heading: 'Our menu' }, HOME)).toBe(false);
      // Same title and heading but other content: a page that shares its hero, not the home page.
      expect(lib.looksLikeHome({ ...HOME, text: 'Opening hours Monday to Friday 9 to 5 Contact form name email message' }, HOME)).toBe(false);
    }
  });

  it('never guesses with nothing to compare by, and asks for more alike text when there is no heading', () => {
    for (const [, lib] of LIBS) {
      expect(lib.looksLikeHome({ title: '', heading: '', text: HOME.text }, { title: '', heading: '', text: HOME.text })).toBe(false);
      expect(lib.looksLikeHome(null, HOME)).toBe(false);
      const noHeading = { title: 'Site', heading: '', text: 'one two three four five six seven eight nine ten' };
      expect(lib.looksLikeHome({ ...noHeading, text: 'one two three four five six seven eight nine eleven' }, noHeading)).toBe(true);    // 90% alike
      expect(lib.looksLikeHome({ ...noHeading, text: 'one two three four five six seven alpha beta gamma' }, noHeading)).toBe(false);   // 70% alike
    }
  });
});

describe("the home page's own link to a page", () => {
  const base = 'https://site.example';
  // The Warrior Council home page's links, as the browser resolves them.
  const links = [
    { href: `${base}/index.html`, text: 'Warrior Council' },
    { href: `${base}/pages/training-grounds.html`, text: '01The Training Grounds' },
    { href: `${base}/pages/about.html`, text: '06About' },
    { href: `${base}/blogs/news.html`, text: 'Journal' },
    { href: 'https://www.skool.com/warrior-council-8194/about', text: 'Join Council' },
    { href: 'mailto:contact@example.com', text: 'contact@example.com' },
    { href: `${base}/#top`, text: 'About' },
  ];

  it('finds the link whose address ends like the route, or whose text is the page name', () => {
    for (const [, lib] of LIBS) {
      expect(lib.pickPageLink(links, { base, route: '/about' })).toBe('/pages/about.html');
      expect(lib.pickPageLink(links, { base, route: '/training-grounds' })).toBe('/pages/training-grounds.html');
      expect(lib.pickPageLink(links, { base, route: '/blogs/news' })).toBe('/blogs/news.html');
      expect(lib.pickPageLink(links, { base, route: '/field-notes', name: 'Journal' })).toBe('/blogs/news.html');   // by its name
      expect(lib.pickPageLink([{ href: `${base}/#/menu`, text: 'Menu' }], { base, route: '/menu' })).toBe('/#/menu');  // a hash-routed site
    }
  });

  it('never picks another site, the home page, a same-page anchor or the address that already failed', () => {
    for (const [, lib] of LIBS) {
      expect(lib.pickPageLink(links, { base, route: '/join' })).toBeNull();
      expect(lib.pickPageLink([{ href: `${base}/about`, text: 'About' }], { base, route: '/about' })).toBeNull();
      expect(lib.pickPageLink([{ href: `${base}/`, text: 'Home' }, { href: `${base}/index.html`, text: 'Home' }], { base, route: '/home' })).toBeNull();
      expect(lib.pickPageLink(links, { base: 'not a url', route: '/about' })).toBeNull();
      expect(lib.pickPageLink(null, { base, route: '/about' })).toBeNull();
    }
  });
});

describe('desktop check: no score when most pages show the home page', () => {
  const page = (route: string, showsHome = false) => ({ route, shopifyPath: `/pages${route}`, react: showsHome ? { ok: false, status: 200, showsHome: true } : { ok: true, status: 200 } });

  it('fails the check when more than half of the pages show the home page', () => {
    const routes = [{ route: '/', shopifyPath: '/', react: { ok: true } }, ...['/a', '/b', '/c'].map((route) => page(route, true)), { route: '/blog', shopifyPath: null }];
    expect(homeLookalikeFailure(routes)).toBe('the check could not read the React site on 3 of 4 pages (the React site shows its home page for this route)');
  });

  it('scores as usual when half or fewer do, and for odd input', () => {
    expect(homeLookalikeFailure([page('/'), page('/a', true), page('/b'), page('/c', true)])).toBeNull();
    expect(homeLookalikeFailure([])).toBeNull();
    expect(homeLookalikeFailure([null, 'x', 3] as unknown[])).toBeNull();
  });

  it('tells the customer what happened, not "make sure your website is online"', () => {
    expect(hostedDetail('QA failed: QA capture failed — the check could not read the React site on 9 of 10 pages (the React site shows its home page for this route)')).toBe(HOSTED_CHECK_FAILED_HOME);
    expect(hostedDetail('QA failed: QA capture failed — the check could not read the React site on 9 of 14 pages (the React page shows no content bands)')).toBe(HOSTED_CHECK_FAILED_SITE);
    expect(HOSTED_CHECK_FAILED_HOME).not.toMatch(/React|Claude|Anthropic|capture/);
  });
});

describe('opening pages of a site that shows its home page at unknown addresses (browser)', () => {
  let loads = 0;
  // Like the kimi.place host: any unknown address answers 200 with the home page, and the home page's
  // script changes one line on every load. Pages live at "/pages/<name>.html" and are linked from home.
  const html = (title: string, heading: string, body: string) => `<!doctype html><html><head><title>${title}</title></head><body><nav><a href="pages/about.html">06About</a> <a href="pages/the-forge.html">The Forge</a></nav><main><section><h1>${heading}</h1><p>${body}</p></section></main></body></html>`;
  const homePage = () => html('Warrior Council', 'Become the Man<br>They Count On', `A leadership community for men. Field plate ${++loads * 7}. Breathwork, council and retreats for husbands, fathers and leaders.`);
  let server: http.Server;
  let base = '';
  let browser: Browser | null = null;
  const oldReactBase = process.env.REACT_BASE;

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      const url = request.url ?? '/';
      response.writeHead(200, { 'content-type': 'text/html' });
      if (url === '/pages/about.html') response.end(html('About Warrior Council', 'Open Up The Heart', 'Our north star, our facilitators and our values.'));
      else if (url === '/pages/the-forge.html') response.end(html('The Forge', 'A three-day retreat', 'April in Utah.'));
      // A single-page app's own page: the home title kept, its own heading and text.
      else if (url === '/menu') response.end(html('Warrior Council', 'Our menu', 'Starters, mains and desserts.'));
      else response.end(homePage());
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

  for (const [name, lib] of LIBS) {
    it(`${name}: finds the real page through the home page's link, with no inventory`, async (context) => {
      if (!browser) return context.skip();
      lib.setReactAddresses({ pages: [] });
      const browserContext = await browser.newContext();
      try {
        const tab = await browserContext.newPage();
        const about = await lib.gotoRoute(tab, base, '/about', {});
        expect(about.ok).toBe(true);
        expect(new URL(tab.url()).pathname).toBe('/pages/about.html');
        expect(await tab.locator('h1').textContent()).toBe('Open Up The Heart');
        // Learned: the next load opens it directly, and its links map to the route.
        expect(lib.reactAddresses().toAddress.get('/about')).toBe('/pages/about.html');
        await lib.gotoRoute(tab, base, '/the-forge', {});
        expect(await tab.locator('h1').textContent()).toBe('A three-day retreat');
      } finally { await browserContext.close(); }
    }, 90_000);

    it(`${name}: a page with no real page and no link is not compared, never scored against the home page`, async (context) => {
      if (!browser) return context.skip();
      lib.setReactAddresses({ pages: [] });
      const browserContext = await browser.newContext();
      try {
        const tab = await browserContext.newPage();
        const ghost = await lib.gotoRoute(tab, base, '/ghost', {});
        expect(ghost).toMatchObject({ ok: false, showsHome: true, reason: lib.SHOWS_HOME_REASON });
        // A single-page app's page with the home title but its own heading is compared as usual.
        const menu = await lib.gotoRoute(tab, base, '/menu', {});
        expect(menu.ok).toBe(true);
        expect(menu.showsHome).toBeUndefined();
        // The home page itself is never questioned.
        expect((await lib.gotoRoute(tab, base, '/', {})).ok).toBe(true);
      } finally { await browserContext.close(); }
    }, 90_000);
  }
});
