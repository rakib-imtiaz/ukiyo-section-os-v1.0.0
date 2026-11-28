import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildSetupZip, buildState, imageFileName, productsCsv, setupHtml, type SetupData, type SetupProduct } from '../server/factory/setup-pack';

const product = (over: Partial<SetupProduct> = {}): SetupProduct => ({
  title: 'Sourdough, "country" loaf', handle: 'country-loaf', descriptionHtml: '<p>Slow, 36 h</p>', vendor: 'Golden Crumb', productType: 'Bread', tags: ['bread', 'daily'], status: 'ACTIVE',
  options: ['Title'], variants: [{ price: '9.00', compareAtPrice: null, sku: 'GC-1', options: [{ name: 'Title', value: 'Default Title' }] }],
  images: [{ url: 'https://cdn.shopify.com/s/files/1/1/files/loaf.webp?v=1', alt: 'Loaf' }], ...over,
});

const data = (over: Partial<SetupData> = {}): SetupData => ({
  projectName: 'Golden <Crumb>', themeFileName: 'golden-crumb-theme.zip', prefix: 'gc',
  pages: [{ title: 'About us', handle: 'about', templateSuffix: 'gc_about', body: '' }],
  menus: [{ title: 'Main menu', handle: 'gc-main-menu', items: [{ title: 'Shop', url: '/collections/all', items: [{ title: 'Bread', url: '/collections/bread', items: [] }] }] }],
  blogs: [{ title: 'Journal', handle: 'journal', articles: [{ title: 'Why we wait', handle: 'why-we-wait', body: '', tags: ['process'], image: null, author: null }] }],
  products: [product()], images: [{ name: 'hero.webp', url: 'https://cdn.shopify.com/s/files/1/1/files/hero.webp?v=2' }], ...over,
});

const parseCsv = (csv: string) => {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < csv.length; i += 1) {
    const c = csv[i];
    if (quoted) { if (c === '"' && csv[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c; continue; }
    if (c === '"') quoted = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  return rows;
};

describe('setup pack', () => {
  it('writes products in Shopify import format, quoting commas and quotes', () => {
    const rows = parseCsv(productsCsv([product(), product({ handle: 'tee', title: 'Tee', options: ['Size'], images: [],
      variants: [{ price: '20.00', compareAtPrice: '25.00', sku: 'T-S', options: [{ name: 'Size', value: 'S' }] }, { price: '20.00', compareAtPrice: null, sku: 'T-M', options: [{ name: 'Size', value: 'M' }] }] })]));
    const header = rows[0];
    const col = (row: string[], name: string) => row[header.indexOf(name)];
    expect(header.slice(0, 3)).toEqual(['Handle', 'Title', 'Body (HTML)']);
    expect(col(rows[1], 'Title')).toBe('Sourdough, "country" loaf');
    expect(col(rows[1], 'Option1 Name')).toBe('Title');
    expect(col(rows[1], 'Option1 Value')).toBe('Default Title');
    expect(col(rows[1], 'Image Src')).toContain('loaf.webp');
    expect(col(rows[1], 'Status')).toBe('active');
    // The second product: two variant rows, the option name only on the first.
    expect(rows.filter((row) => row[0] === 'tee')).toHaveLength(2);
    expect(col(rows[2], 'Option1 Name')).toBe('Size');
    expect(col(rows[3], 'Option1 Name')).toBe('');
    expect(col(rows[3], 'Option1 Value')).toBe('M');
    expect(col(rows[3], 'Title')).toBe('');
  });

  it('lists every step a user needs, and escapes store text', () => {
    const html = setupHtml(data());
    for (const text of ['Import → Upload zip file', 'golden-crumb-theme.zip', 'Content → Files', '<code>about</code>', '<code>gc_about</code>', 'gc-main-menu', '/collections/bread', 'products.csv', 'Why we wait', 'Publish']) expect(html).toContain(text);
    expect(html).toContain('Golden &lt;Crumb&gt;');
    expect(html).not.toContain('Golden <Crumb>');
    expect(html).toContain('current theme stays live until you publish');
  });

  it('leaves out steps with nothing to do', () => {
    const html = setupHtml(data({ pages: [], menus: [], blogs: [], products: [], images: [] }));
    expect(html).not.toContain('Create the pages');
    expect(html).not.toContain('Import the products');
    expect(html).toContain('Import the theme');
  });

  it('names image files from CDN URLs and refuses odd names', () => {
    expect(imageFileName('https://cdn.shopify.com/s/files/1/0/files/hero-1.webp?v=17')).toBe('hero-1.webp');
    expect(imageFileName('https://cdn.shopify.com/s/files/1/0/files/run.sh')).toBeNull();
    expect(imageFileName('not a url')).toBeNull();
  });

  const dirs: string[] = [];
  afterAll(async () => { for (const dir of dirs) await rm(dir, { recursive: true, force: true }); });

  it('reads only the build’s own pages, products and blogs from qa/state', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'setup-pack-')); dirs.push(root);
    await mkdir(path.join(root, 'qa', 'state'), { recursive: true });
    await writeFile(path.join(root, 'qa', 'state', 'handles.json'), JSON.stringify([
      { route: '/', handle: '', shopify_path: '/' }, { route: '/about', handle: 'about', shopify_path: '/pages/about' },
      { route: '/products/loaf', handle: 'loaf', shopify_path: '/products/loaf' }, { route: '/journal', shopify_path: '/blogs/journal' },
    ]));
    await writeFile(path.join(root, 'qa', 'state', 'images.json'), JSON.stringify({ 'a.webp': 'https://cdn.shopify.com/s/files/1/0/files/a.webp?v=1', 'b.webp': 'https://cdn.shopify.com/s/files/1/0/files/a.webp?v=2' }));
    const state = await buildState(root);
    expect([...state.pageHandles]).toEqual(['about']);
    expect([...state.productHandles]).toEqual(['loaf']);
    expect([...state.blogHandles]).toEqual(['journal']);
    expect(state.images.map((image) => image.name)).toEqual(['a.webp']);
    const empty = await buildState(path.join(root, 'missing'));
    expect(empty.pageHandles.size + empty.images.length).toBe(0);
  });

  it('zips SETUP.html, products.csv and the images', async () => {
    const zip = await buildSetupZip(data(), new Map([['hero.webp', Buffer.from('img')]]));
    const text = zip.toString('latin1');
    for (const name of ['SETUP.html', 'products.csv', 'images/hero.webp']) expect(text).toContain(name);
  });
});
