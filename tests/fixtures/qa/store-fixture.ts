// A small copy of the 2026-11-29 "before" test build (Hearth & Wick), for the match check:
//   * source site (React): home, about and 3 product pages (/product/<handle>), prices in "$"
//   * theme store (Shopify): the same pages at /pages/about and /products/<handle>, behind a
//     storefront password. Like Shopify, the password form sends you to the HOME page, not to the
//     page you asked for, and a preview bar sits at the bottom of every page.
// Known noise the check must NOT report: prices in "Tk 54.00" (the build store's currency), the
// "You may also like" products in another order, the product band split into a media band and an
// info band, and header/footer section-group wrappers.
// Known real difference the check MUST report: the about page's "Visit the workshop" band is missing.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const STORE_PASSWORD = 'open-sesame';

const products = [
  { handle: 'amber-hour', name: 'Amber Hour', kind: 'Candles', price: 26, text: 'Warm amber, tonka bean and a little smoke, poured in a ribbed amber glass jar that you can reuse.' },
  { handle: 'fig-leaf', name: 'Fig Leaf', kind: 'Candles', price: 22, text: 'Green fig, crushed leaves and cedar bark, the scent our guests ask about first when they visit.' },
  { handle: 'meadow-reed-diffuser', name: 'Meadow Reed Diffuser', kind: 'Diffusers', price: 54, text: 'Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds.' },
];

const css = `body{margin:0;font-family:sans-serif} header,footer{padding:16px 24px;background:#f4f1ea} section{min-height:200px;padding:32px 24px}
  .gallery{min-height:300px;background:#ddd} [hidden]{display:none}`;

const script = `<script>
  document.querySelectorAll('[data-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      document.getElementById(button.getAttribute('data-toggle')).hidden = open;
    });
  });
</script>`;

const doc = (title: string, body: string, extraHead = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style>${extraHead}</head><body>${body}${script}</body></html>`;

type Site = 'react' | 'shopify';
const productPath = (site: Site, handle: string) => (site === 'react' ? `/product/${handle}` : `/products/${handle}`);
const aboutPath = (site: Site) => (site === 'react' ? '/about' : '/pages/about');
const money = (site: Site, amount: number) => (site === 'react' ? `$${amount}` : `Tk ${amount.toFixed(2)}`);

function header(site: Site) {
  const nav = `<header><nav><a href="/">Home</a><a href="${aboutPath(site)}">About</a>${products.map((product) => `<a href="${productPath(site, product.handle)}">${product.name}</a>`).join('')}<button type="button" data-toggle="search-panel" aria-expanded="false">Search</button></nav><div id="search-panel" hidden><p>Search the shop</p></div></header>`;
  return site === 'shopify' ? `<div class="shopify-section-group-header-group" id="shopify-section-sections--1__header">${nav}</div>` : nav;
}
function footer(site: Site) {
  const inner = `<footer><a href="${aboutPath(site)}">Our story</a><a href="https://instagram.com/hearthandwick">Instagram</a></footer>`;
  return site === 'shopify' ? `<div class="shopify-section-group-footer-group" id="shopify-section-sections--2__footer">${inner}</div>` : inner;
}
const previewBar = '<div id="preview-bar-iframe" style="position:fixed;left:0;right:0;bottom:0;height:64px;background:#111;color:#fff">You are previewing a draft theme</div>';
const wrap = (site: Site, main: string) => `${header(site)}<main>${main}</main>${footer(site)}${site === 'shopify' ? previewBar : ''}`;

function home(site: Site) {
  const cards = products.map((product) => `<li><a href="${productPath(site, product.handle)}">${product.name}</a> ${product.kind} From ${money(site, product.price)}</li>`).join('');
  return doc('Hearth & Wick', wrap(site, `
    <section><h1>Light something slow.</h1><p>Hand-poured soy candles, diffusers and room sprays made in small batches with phthalate-free fragrance and cotton wicks.</p></section>
    <section><h2>Bestsellers</h2><ul>${cards}</ul></section>
    <section><h2>Poured in a boatyard, ten candles at a time.</h2><p>We started in 2019 with a camping stove and a borrowed pot. Today there are four of us, one workshop and a lot of cedar.</p></section>`));
}

function about(site: Site) {
  const workshop = `<section><h2>Visit the workshop</h2><p>We open the doors every first Saturday of the month. Come and pour your own candle, or pick up an order without paying for shipping.</p></section>`;
  return doc('About — Hearth & Wick', wrap(site, `
    <section><h1>A camping stove, a borrowed pot and a lot of cedar.</h1><p>Hearth and Wick began in 2019, when Nora Ellison could not find a candle that smelled like the cabin her grandparents kept on Casco Bay.</p>
      <button type="button" data-toggle="story-more" aria-expanded="false">Read more</button><p id="story-more" hidden>She bought a pot, a bag of soy wax and a box of cedar chips the same week.</p></section>
    <section><h2>What we care about</h2><p>Small batches: we never pour more than ten candles at a time. Honest ingredients: soy wax from a family farm and cotton wicks.</p></section>
    ${site === 'react' ? workshop : ''}`));
}

function product(site: Site, handle: string) {
  const item = products.find((entry) => entry.handle === handle)!;
  const others = products.filter((entry) => entry.handle !== handle);
  const related = (site === 'react' ? others : [...others].reverse())
    .map((entry) => `<li><a href="${productPath(site, entry.handle)}">${entry.name}</a> ${entry.kind} From ${money(site, entry.price)}</li>`).join('');
  const info = `<p>${item.kind.toUpperCase()}</p><h1>${item.name}</h1><p>${item.text}</p><p>Lasts about three months in an average room.</p><p class="price">${money(site, item.price)}</p>
    <button type="button" data-toggle="details-${handle}" aria-expanded="false">Details</button><div id="details-${handle}" hidden><p>Wax 100% soy, cotton wick. Poured in Portland, Maine.</p></div>
    <button type="button" class="product-form__add">Add to cart</button>`;
  const gallery = `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="${item.name}" width="600" height="300">`;
  // The source site shows the product in ONE band; the theme splits it into a media band and an info band.
  const productBands = site === 'react'
    ? `<section><div class="gallery">${gallery}</div>${info}</section>`
    : `<section class="gallery">${gallery}</section><section>${info}</section>`;
  return doc(`${item.name} — Hearth & Wick`, wrap(site, `${productBands}<section><h2>You may also like</h2><ul>${related}</ul></section>`));
}

function pageFor(site: Site, pathname: string): string | null {
  if (pathname === '/') return home(site);
  if (pathname === aboutPath(site)) return about(site);
  const match = (site === 'react' ? /^\/product\/([\w-]+)$/ : /^\/products\/([\w-]+)$/).exec(pathname);
  if (match && products.some((entry) => entry.handle === match[1])) return product(site, match[1]);
  return null;
}

const passwordPage = doc('Opening soon', `<main><h1>Opening soon</h1><form action="/password" method="post"><input type="password" name="password" id="Password"><button type="submit">Enter</button></form></main>`);

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve) => { let body = ''; request.on('data', (chunk) => { body += chunk; }); request.on('end', () => resolve(body)); });
}

function serve(site: Site, onRequest?: (pathname: string) => void): Promise<Server> {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const pathname = url.pathname.replace(/\/$/, '') || '/';
    onRequest?.(pathname);
    if (site === 'shopify') {
      const unlocked = /storefront_digest=ok/.test(request.headers.cookie ?? '');
      if (pathname === '/password' && request.method === 'POST') {
        const password = new URLSearchParams(await readBody(request)).get('password');
        if (password === STORE_PASSWORD) {
          // Like Shopify: after the password, always the HOME page.
          response.writeHead(302, { 'Set-Cookie': 'storefront_digest=ok; Path=/', Location: '/' });
          response.end();
          return;
        }
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(passwordPage); return;
      }
      if (pathname === '/password') { response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); response.end(passwordPage); return; }
      if (!unlocked) { response.writeHead(302, { Location: '/password' }); response.end(); return; }
    }
    const body = pageFor(site, pathname);
    response.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(body ?? '<!doctype html><html><body><h1>Not found</h1></body></html>');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

export interface StoreFixture { reactBase: string; shopifyBase: string; handles: Record<string, string>; shopifyRequests: string[]; close(): Promise<void> }

export async function startStoreFixture(): Promise<StoreFixture> {
  const shopifyRequests: string[] = [];
  const react = await serve('react');
  const shopify = await serve('shopify', (pathname) => shopifyRequests.push(pathname));
  const url = (server: Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const handles: Record<string, string> = { '/about': '/pages/about' };
  for (const entry of products) handles[`/product/${entry.handle}`] = `/products/${entry.handle}`;
  return {
    reactBase: url(react),
    shopifyBase: url(shopify),
    handles,
    shopifyRequests,
    async close() {
      for (const server of [react, shopify]) {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    },
  };
}
