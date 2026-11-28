// Setup pack: what a theme zip does NOT carry, so a user can set up their own store by hand.
// A theme only holds code and settings. The build also made store data that the theme expects:
// pages (handle + template), menus, blog posts, products and images (Files). This module reads that
// data from the build's store (before a build store is reset) and writes:
//   SETUP.html   plain-language steps, in order, with every page, menu and post to create
//   products.csv Shopify's product import format (Products → Import)
//   images/      every image the build uploaded, to add in Content → Files
// Only the build's own data is listed: pages, products and blogs named in qa/state/handles.json, and
// menus whose handle starts with the build's prefix (a desktop build runs on the agency's real store,
// which has other pages and products too).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import archiver from 'archiver';
import { config } from '../config';
import type { FactoryJobRecord } from '../db';

export interface SetupPage { title: string; handle: string; templateSuffix: string | null; body: string }
export interface MenuItem { title: string; url: string; items: MenuItem[] }
export interface SetupMenu { title: string; handle: string; items: MenuItem[] }
export interface SetupArticle { title: string; handle: string; body: string; tags: string[]; image: string | null; author: string | null }
export interface SetupBlog { title: string; handle: string; articles: SetupArticle[] }
export interface SetupVariant { price: string; compareAtPrice: string | null; sku: string | null; options: Array<{ name: string; value: string }> }
export interface SetupProduct { title: string; handle: string; descriptionHtml: string; vendor: string; productType: string; tags: string[]; status: string; options: string[]; variants: SetupVariant[]; images: Array<{ url: string; alt: string | null }> }
export interface SetupImage { name: string; url: string }

export interface SetupData {
  projectName: string;
  themeFileName: string;
  prefix: string;
  pages: SetupPage[];
  menus: SetupMenu[];
  blogs: SetupBlog[];
  products: SetupProduct[];
  images: SetupImage[];
}

// --- Pure parts (tested) -----------------------------------------------------------------------

const csvCell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const CSV_HEADER = ['Handle', 'Title', 'Body (HTML)', 'Vendor', 'Type', 'Tags', 'Published', 'Option1 Name', 'Option1 Value', 'Option2 Name', 'Option2 Value', 'Option3 Name', 'Option3 Value', 'Variant SKU', 'Variant Price', 'Variant Compare At Price', 'Variant Inventory Policy', 'Variant Fulfillment Service', 'Variant Requires Shipping', 'Variant Taxable', 'Image Src', 'Image Position', 'Image Alt Text', 'Status'];

/** Products in Shopify's import format: one row per variant, extra rows for extra images. */
export function productsCsv(products: SetupProduct[]): string {
  const rows: string[][] = [CSV_HEADER];
  for (const product of products) {
    const variants = product.variants.length ? product.variants : [{ price: '0.00', compareAtPrice: null, sku: null, options: [] }];
    const lines = Math.max(variants.length, product.images.length);
    for (let index = 0; index < lines; index += 1) {
      const variant = variants[index];
      const image = product.images[index];
      const row = new Array<string>(CSV_HEADER.length).fill('');
      const set = (column: string, value: string | null | undefined) => { row[CSV_HEADER.indexOf(column)] = value ?? ''; };
      set('Handle', product.handle);
      if (index === 0) {
        set('Title', product.title); set('Body (HTML)', product.descriptionHtml); set('Vendor', product.vendor); set('Type', product.productType);
        set('Tags', product.tags.join(', ')); set('Published', 'TRUE'); set('Status', product.status.toLowerCase() === 'active' ? 'active' : 'draft');
      }
      if (variant) {
        // A product without real options still needs Option1 = Title / Default Title.
        const options = variant.options.length && !(variant.options.length === 1 && variant.options[0].value === 'Default Title') ? variant.options : [{ name: 'Title', value: 'Default Title' }];
        options.slice(0, 3).forEach((option, at) => { if (index === 0) set(`Option${at + 1} Name`, product.options[at] ?? option.name); set(`Option${at + 1} Value`, option.value); });
        set('Variant SKU', variant.sku); set('Variant Price', variant.price); set('Variant Compare At Price', variant.compareAtPrice);
        set('Variant Inventory Policy', 'deny'); set('Variant Fulfillment Service', 'manual'); set('Variant Requires Shipping', 'TRUE'); set('Variant Taxable', 'TRUE');
      }
      if (image) { set('Image Src', image.url); set('Image Position', String(index + 1)); set('Image Alt Text', image.alt); }
      rows.push(row);
    }
  }
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function menuList(items: MenuItem[]): string {
  if (!items.length) return '';
  return `<ul>${items.map((item) => `<li><b>${escapeHtml(item.title)}</b> → <code>${escapeHtml(item.url)}</code>${menuList(item.items)}</li>`).join('')}</ul>`;
}

/** The printable setup list. Steps are in the order that works in Shopify. */
export function setupHtml(data: SetupData): string {
  const step = (title: string, body: string) => `<section class="step"><h2>${title}</h2>${body}</section>`;
  const steps: string[] = [];
  steps.push(step('Import the theme', `<ol>
<li>In your Shopify admin, open <b>Online Store → Themes</b>.</li>
<li>Click <b>Import → Upload zip file</b> and pick <code>${escapeHtml(data.themeFileName)}</code>. Do not unzip it first.</li>
<li>The theme arrives as a draft. Your current theme stays live until you publish.</li></ol>`));
  if (data.images.length) steps.push(step('Upload the images', `<p>Unzip the setup pack. Open <b>Content → Files</b>, click <b>Upload files</b>, open the <code>images</code> folder and select all ${data.images.length} files at once (Ctrl+A or Cmd+A). Keep the file names: the theme finds each image by its name, and the images appear in the theme by themselves. If a file with the same name is already in Files, Shopify renames the new one; pick that image in the theme editor.</p>`));
  if (data.pages.length) steps.push(step('Create the pages', `<p>Open <b>Online Store → Pages → Add page</b> for each row. Type the title, then under <b>Search engine listing → Edit</b> set the URL handle exactly as shown. Pick the theme template under <b>Theme template</b>. If the template is not in the list yet, publish the theme first, or assign it in the theme editor.</p>
<table><thead><tr><th>Title</th><th>URL handle</th><th>Theme template</th></tr></thead><tbody>
${data.pages.map((page) => `<tr><td>${escapeHtml(page.title)}</td><td><code>${escapeHtml(page.handle)}</code></td><td><code>${escapeHtml(page.templateSuffix || 'Default page')}</code></td></tr>`).join('\n')}
</tbody></table>`));
  if (data.menus.length) steps.push(step('Create the menus', `<p>Open <b>Online Store → Navigation → Add menu</b>. Give it the title, set the handle exactly as shown, and add the links. Until you do this, the header and footer show the theme's built-in links.</p>
${data.menus.map((menu) => `<h3>${escapeHtml(menu.title)} <small>handle <code>${escapeHtml(menu.handle)}</code></small></h3>${menuList(menu.items)}`).join('\n')}`));
  if (data.products.length) steps.push(step('Import the products', `<p>Open <b>Products → Import</b> and pick <code>products.csv</code> (${data.products.length} product${data.products.length === 1 ? '' : 's'}). Check prices and stock after the import.</p>`));
  if (data.blogs.some((blog) => blog.articles.length)) steps.push(step('Add the blog posts', `<p>Open <b>Content → Blog posts → Create blog post</b> for each post. Put it in the blog named below.</p>
${data.blogs.map((blog) => `<h3>Blog: ${escapeHtml(blog.title)} <small>handle <code>${escapeHtml(blog.handle)}</code></small></h3><ul>${blog.articles.map((article) => `<li><b>${escapeHtml(article.title)}</b>${article.tags.length ? ` <small>tags: ${escapeHtml(article.tags.join(', '))}</small>` : ''}</li>`).join('')}</ul>`).join('\n')}`));
  steps.push(step('Preview, then publish', `<p>In <b>Online Store → Themes</b>, click <b>Preview</b> on the new theme and check every page. When you are happy, click <b>Publish</b>.</p>`));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Set up ${escapeHtml(data.projectName)} in Shopify</title>
<style>
body{font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;color:#1d1a16;background:#fff;max-width:820px;margin:0 auto;padding:32px 16px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:0 0 8px}h3{font-size:16px;margin:16px 0 4px}small{color:#6b625a;font-weight:400}
.step{border:1px solid #e4ddd3;border-radius:10px;padding:16px 18px;margin:16px 0;counter-increment:step}.step h2::before{content:counter(step) ". "}
body{counter-reset:step}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid #eee7dc;padding:6px 8px;text-align:left;vertical-align:top}
code{background:#f4efe7;padding:1px 5px;border-radius:4px;font-size:.92em;word-break:break-all}
@media print{.step{break-inside:avoid}}
</style></head><body>
<h1>Set up ${escapeHtml(data.projectName)} in Shopify</h1>
<p>Your theme is in <code>${escapeHtml(data.themeFileName)}</code>. The theme holds the design. The steps below add the store content it expects. If you connect your store in Manasites instead, Manasites does these steps for you.</p>
${steps.join('\n')}
<p><small>Made by Manasites.</small></p>
</body></html>
`;
}

/** File name for an image URL: the last path part, without the CDN's ?v= query. */
export function imageFileName(url: string): string | null {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
    return /^[\w.\- ]+\.(png|jpe?g|gif|webp|avif|svg)$/i.test(name) ? name : null;
  } catch { return null; }
}

/** The setup pack zip (SETUP.html, products.csv, images/). Image bytes come from `images`. */
export async function buildSetupZip(data: SetupData, imageBytes: Map<string, Buffer>): Promise<Buffer> {
  const zip = archiver('zip', { zlib: { level: 9 } });
  const chunks: Buffer[] = [];
  zip.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve, reject) => { zip.on('end', () => resolve()); zip.on('error', reject); });
  const date = new Date('2026-01-01T00:00:00Z');
  zip.append(setupHtml(data), { name: 'SETUP.html', date });
  if (data.products.length) zip.append(productsCsv(data.products), { name: 'products.csv', date });
  for (const image of data.images) { const bytes = imageBytes.get(image.name); if (bytes) zip.append(bytes, { name: `images/${image.name}`, date }); }
  await zip.finalize();
  await finished;
  return Buffer.concat(chunks);
}

// --- Reading the build's store data --------------------------------------------------------------

interface HandleEntry { route?: string; handle?: string; shopify_path?: string }

/** What the build created, from qa/state (handles + images). Missing files mean "nothing". */
export async function buildState(workspace: string): Promise<{ pageHandles: Set<string>; productHandles: Set<string>; blogHandles: Set<string>; images: SetupImage[] }> {
  const read = async <T>(name: string, fallback: T): Promise<T> => { try { return JSON.parse(await readFile(path.join(workspace, 'qa', 'state', name), 'utf8')) as T; } catch { return fallback; } };
  const handles = await read<HandleEntry[]>('handles.json', []);
  const pageHandles = new Set<string>(); const productHandles = new Set<string>(); const blogHandles = new Set<string>();
  for (const entry of Array.isArray(handles) ? handles : []) {
    const shopifyPath = String(entry.shopify_path ?? '');
    const match = /^\/(pages|products|blogs)\/([^/?#]+)/.exec(shopifyPath);
    if (!match) continue;
    (match[1] === 'pages' ? pageHandles : match[1] === 'products' ? productHandles : blogHandles).add(match[2]);
  }
  const map = await read<Record<string, string>>('images.json', {});
  const seen = new Set<string>();
  const images: SetupImage[] = [];
  for (const url of Object.values(map && typeof map === 'object' ? map : {})) {
    const name = typeof url === 'string' ? imageFileName(url) : null;
    if (name && !seen.has(name)) { seen.add(name); images.push({ name, url }); }
  }
  return { pageHandles, productHandles, blogHandles, images };
}

const STORE_QUERY = `query SetupPack {
  pages(first: 250) { nodes { title handle body templateSuffix } }
  menus(first: 50) { nodes { title handle items { title url items { title url items { title url } } } } }
  blogs(first: 25) { nodes { title handle articles(first: 100) { nodes { title handle body tags image { url } author { name } } } } }
}`;
const PRODUCTS_QUERY = `query SetupProducts($query: String!) {
  products(first: 100, query: $query) { nodes { title handle descriptionHtml vendor productType tags status options { name }
    variants(first: 100) { nodes { price compareAtPrice sku selectedOptions { name value } } }
    media(first: 20) { nodes { ... on MediaImage { image { url altText } } } } } }
}`;

type RawItem = { title: string; url: string | null; items?: RawItem[] };
const toItems = (items: RawItem[] = []): MenuItem[] => items.map((item) => ({ title: item.title, url: item.url ?? '', items: toItems(item.items) }));

export async function gql<T>(shop: string, accessToken: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`https://${shop}/admin/api/${config.shopify.apiVersion}/graphql.json`, {
    method: 'POST', headers: { 'X-Shopify-Access-Token': accessToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`Could not read the store's content (HTTP ${response.status}).`);
  const body = (await response.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (!body.data) throw new Error(`Shopify refused to list the store's content: ${body.errors?.[0]?.message ?? 'no data'}`);
  return body.data;
}

/** The build's own pages, menus, blog posts, products and images, read from its store. */
export async function collectSetupData(job: FactoryJobRecord, shop: string, accessToken: string, themeFileName: string): Promise<SetupData> {
  const state = await buildState(job.workspace_path);
  const prefix = `${job.prefix}-`;
  const store = await gql<{ pages: { nodes: Array<{ title: string; handle: string; body: string; templateSuffix: string | null }> }; menus: { nodes: Array<{ title: string; handle: string; items: RawItem[] }> }; blogs: { nodes: Array<{ title: string; handle: string; articles: { nodes: Array<{ title: string; handle: string; body: string; tags: string[]; image: { url: string } | null; author: { name: string } | null }> } }> } }>(shop, accessToken, STORE_QUERY);
  const pages = store.pages.nodes
    .filter((page) => state.pageHandles.has(page.handle) || Boolean(page.templateSuffix?.startsWith(`${job.prefix}_`)))
    .map((page) => ({ title: page.title, handle: page.handle, templateSuffix: page.templateSuffix, body: page.body ?? '' }));
  const menus = store.menus.nodes.filter((menu) => menu.handle.startsWith(prefix)).map((menu) => ({ title: menu.title, handle: menu.handle, items: toItems(menu.items) }));
  const blogs = store.blogs.nodes.filter((blog) => state.blogHandles.has(blog.handle)).map((blog) => ({
    title: blog.title, handle: blog.handle,
    articles: blog.articles.nodes.map((article) => ({ title: article.title, handle: article.handle, body: article.body ?? '', tags: article.tags ?? [], image: article.image?.url ?? null, author: article.author?.name ?? null })),
  }));
  let products: SetupProduct[] = [];
  if (state.productHandles.size) {
    const query = [...state.productHandles].map((handle) => `handle:${handle}`).join(' OR ');
    const found = await gql<{ products: { nodes: Array<{ title: string; handle: string; descriptionHtml: string; vendor: string; productType: string; tags: string[]; status: string; options: Array<{ name: string }>; variants: { nodes: Array<{ price: string; compareAtPrice: string | null; sku: string | null; selectedOptions: Array<{ name: string; value: string }> }> }; media: { nodes: Array<{ image?: { url: string; altText: string | null } }> } }> } }>(shop, accessToken, PRODUCTS_QUERY, { query });
    products = found.products.nodes.filter((product) => state.productHandles.has(product.handle)).map((product) => ({
      title: product.title, handle: product.handle, descriptionHtml: product.descriptionHtml, vendor: product.vendor, productType: product.productType, tags: product.tags, status: product.status,
      options: product.options.map((option) => option.name),
      variants: product.variants.nodes.map((variant) => ({ price: variant.price, compareAtPrice: variant.compareAtPrice, sku: variant.sku, options: variant.selectedOptions })),
      images: product.media.nodes.filter((node) => node.image).map((node) => ({ url: node.image!.url, alt: node.image!.altText })),
    }));
  }
  return { projectName: job.name, themeFileName, prefix: job.prefix, pages, menus, blogs, products, images: state.images };
}

/** Download the build's images (best effort: a failed image is left out and named in `missing`). */
export async function downloadImages(images: SetupImage[]): Promise<{ bytes: Map<string, Buffer>; missing: string[] }> {
  const bytes = new Map<string, Buffer>(); const missing: string[] = [];
  for (const image of images) {
    try {
      const response = await fetch(image.url);
      if (!response.ok) throw new Error(String(response.status));
      bytes.set(image.name, Buffer.from(await response.arrayBuffer()));
    } catch { missing.push(image.name); }
  }
  return { bytes, missing };
}
