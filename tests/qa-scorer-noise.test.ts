// The match check's noise rules (2026-11-29 "before" build): prices in another currency, related
// products in another order, one product band split in two, the same finding on every product page,
// and issues the customer marked "It's fine".
import { describe, expect, it } from 'vitest';
import {
  normalizePrices, diceSimilarity, sectionTextScore, isRelatedSection, joinSplitSections, alignSections,
  comparePageSections, templateGroups, mergeTemplateIssues, issueKey, sharedTemplateOf,
// @ts-expect-error — plain-JS workspace template, imported directly for unit testing
} from '../templates/factory/qa/qa-shared.mjs';
// @ts-expect-error — plain-JS workspace template
import { pushRank } from '../templates/factory/workspace/qa/lib.mjs';

type Section = { text: string; headings: string[]; imgCount: number; imgAlts: string[]; linkCount: number; shapeHash: string; childCount: number; bbox: { y: number; height: number } };
const band = (text: string, headings: string[] = [], imgCount = 0): Section => ({ text, headings, imgCount, imgAlts: [], linkCount: 0, shapeHash: 'x', childCount: 1, bbox: { y: 0, height: 300 } });

const PRODUCT_TEXT = 'DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame. Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds. Lasts about three months in an average room.';

describe('prices in another currency', () => {
  it('compares prices without their currency', () => {
    expect(normalizePrices('From Tk 38.00')).toBe('From 38');
    expect(normalizePrices('Price $54')).toBe('Price 54');
    expect(normalizePrices('54.00 BDT')).toBe('54');
    expect(normalizePrices('Total 1,200.50 USD')).toBe('Total 1200.50');
    expect(normalizePrices('100 ml bottle')).toBe('100 ml bottle');
    expect(diceSimilarity('Meadow Reed Diffuser From $38', 'Meadow Reed Diffuser From Tk 38.00')).toBe(1);
  });
});

describe('"You may also like"', () => {
  it('matches on the heading, whatever products Shopify picks and in any order', () => {
    const react = band('You may also like Amber Hour Candles From $26 Fig Leaf Candles From $22', ['You may also like']);
    const theme = band('You may also like Winter Orchard Diffuser From Tk 38.00 Salt & Sage From Tk 22.00', ['You may also like']);
    expect(isRelatedSection(react)).toBe(true);
    expect(sectionTextScore(react, theme)).toBe(1);
    const result = comparePageSections('/product/fig-leaf', [react], [theme]);
    expect(result.issues).toEqual([]);
  });
});

describe('one band split in two', () => {
  it('joins a product band the theme split into a gallery band and an info band', () => {
    const react = [band(`${PRODUCT_TEXT} $54 Add to cart`, ['Meadow Reed Diffuser'], 3)];
    const theme = [band('', [], 3), band(`${PRODUCT_TEXT} Tk 54.00 Add to cart`, ['Meadow Reed Diffuser'], 0)];
    const result = comparePageSections('/product/meadow-reed-diffuser', react, theme);
    expect(result.issues).toEqual([]);
    expect(result.matched).toBe(1);
    expect(result.extra).toBe(0);
  });
  it('joins text split over two theme bands instead of reporting "10% match" and an extra band', () => {
    const react = [band('Hero Light something slow. Hand-poured soy candles.', ['Light something slow.']), band(PRODUCT_TEXT, [])];
    const theme = [band('Hero Light something slow. Hand-poured soy candles.', ['Light something slow.']),
      band('DIFFUSERS Meadow Reed Diffuser Quiet fragrance, no flame.', []),
      band('Wild chamomile, cut grass and white clover in a fluted glass bottle with natural rattan reeds. Lasts about three months in an average room.', [])];
    const plain = alignSections(react, theme);
    expect(plain.extra.length + plain.missing.length).toBeGreaterThan(0);
    const joined = joinSplitSections(react, theme, plain);
    expect(joined.missing).toEqual([]);
    expect(joined.extra).toEqual([]);
    expect(joined.pairs[1].bs).toEqual([1, 2]);
    expect(joined.pairs[1].score).toBeGreaterThan(0.9);
  });
  it('still reports a band that is really missing', () => {
    const react = [band('Our story began in a boatyard in 2019 with a borrowed pot.', ['Our story']), band('Visit the workshop every first Saturday of the month.', ['Visit the workshop'])];
    const theme = [band('Our story began in a boatyard in 2019 with a borrowed pot.', ['Our story'])];
    const result = comparePageSections('/about', react, theme);
    expect(result.issues.map((issue: { kind: string }) => issue.kind)).toEqual(['missing_section']);
    expect(result.issues[0].key).toBe('missing_section|/about|missing section: "visit the workshop"');
  });
});

describe('"It\'s fine" (accepted issues)', () => {
  it('counts an accepted missing band as matched and keeps it out of the issues', () => {
    const react = [band('Our story began in a boatyard.', ['Our story']), band('Visit the workshop on Saturdays.', ['Visit the workshop'])];
    const theme = [band('Our story began in a boatyard.', ['Our story'])];
    const accepted = new Set([issueKey({ kind: 'missing_section', page: '/about', title: 'Missing section: "Visit the workshop" (band 2 of 2)' })]);
    const result = comparePageSections('/about', react, theme, { accepted });
    expect(result.issues).toEqual([]);
    expect(result.accepted).toHaveLength(1);
    expect(result.matched).toBe(2);
    expect(result.missing).toBe(0);
  });
  it('accepts a text drift: the pair scores as a full match', () => {
    const react = [band('Handcrafted botanical rituals for modern life, small batch.', ['Hero'])];
    const theme = [band('Botanical rituals, made for today. Our blends arrive sealed.', ['Hero'])];
    const before = comparePageSections('/', react, theme);
    expect(before.issues[0].kind).toBe('text_drift');
    const after = comparePageSections('/', react, theme, { accepted: new Set([before.issues[0].key]) });
    expect(after.issues).toEqual([]);
    expect(after.pairScores[0]).toBe(1);
  });
  it('accepts a template-wide finding on every page of that template', () => {
    const react = [band('Care guide: trim the wick to 5 mm before every burn.', ['Care guide'])];
    const merged = { kind: 'missing_section', page: '/product/amber-hour', title: 'Missing section: "Care guide" (band 1 of 1) — on 10 product pages' };
    const result = comparePageSections('/product/fig-leaf', react, [], { accepted: new Set([issueKey(merged)]), group: { template: 'product', size: 10, first: '/product/amber-hour' } });
    expect(result.issues).toEqual([]);
    expect(result.matched).toBe(1);
  });
});

describe('pages that share one template', () => {
  const entries = [
    { route: '/', shopifyPath: '/' },
    { route: '/about', shopifyPath: '/pages/about' },
    { route: '/product/a', shopifyPath: '/products/a' },
    { route: '/product/b', shopifyPath: '/products/b' },
    { route: '/product/c', shopifyPath: '/products/c' },
    { route: '/collections/all', shopifyPath: '/collections/all' },
  ];
  it('groups product pages; a lone collection keeps its own weight', () => {
    expect(sharedTemplateOf('/products/a?preview_theme_id=1')).toBe('product');
    expect(sharedTemplateOf('/pages/about')).toBeNull();
    const groups = templateGroups(entries);
    expect(groups.get('/product/b')).toEqual({ template: 'product', size: 3, first: '/product/a' });
    expect(groups.get('/collections/all')).toEqual({ template: null, size: 1, first: '/collections/all' });
    expect(groups.get('/about')?.size).toBe(1);
  });
  it('reports the same finding on many product pages once, but keeps per-product findings', () => {
    const groups = templateGroups(entries);
    const issues = ['/product/a', '/product/b', '/product/c'].flatMap((page) => [
      { kind: 'missing_section', page, title: 'Missing section: "Care guide" (band 3 of 3)' },
      { kind: 'text_drift', page, title: `"${page}" text drifts from React (40% match)` },
    ]);
    const merged = mergeTemplateIssues(issues, groups);
    expect(merged).toHaveLength(4);
    const care = merged.find((issue: { kind: string }) => issue.kind === 'missing_section');
    expect(care.pages).toEqual(['/product/a', '/product/b', '/product/c']);
    expect(care.page).toBe('/product/a');
    expect(care.key).toBe('missing_section|/product/a|missing section: "care guide" — on # product pages');
    expect(care.title).toMatch(/on 3 product pages$/);
  });
});

describe('push order', () => {
  it('pushes sections before section groups before templates', () => {
    const keys = ['templates/index.json', 'sections/footer-group.json', 'config/settings_data.json', 'sections/haw-footer.liquid', 'layout/theme.liquid', 'snippets/haw-icon.liquid', 'assets/haw.css'];
    const sorted = [...keys].sort((a, b) => pushRank(a) - pushRank(b) || a.localeCompare(b));
    expect(sorted).toEqual(['assets/haw.css', 'snippets/haw-icon.liquid', 'sections/haw-footer.liquid', 'sections/footer-group.json', 'layout/theme.liquid', 'templates/index.json', 'config/settings_data.json']);
  });
});
