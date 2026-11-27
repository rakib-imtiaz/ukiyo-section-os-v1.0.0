// The build detail's Compare view works out page scores and differences in the browser from the
// check's own report files. These tests pin it to the check's formula (cloud/src/qa/summary.ts):
// sections present 50% + text match 30% + interactions 20%, and to the report shapes.
import { describe, expect, it } from 'vitest';
import { bandOf, compositeScore, differencesFor, pageScores, reportRounds, routeOfSlug, sectionOf, slugOfRoute, type InteractionsFile, type SectionsFile } from '../src/factory/match';
import { compositeScore as cloudScore } from '../cloud/src/qa/summary';

const sections: SectionsFile = {
  presence: 0.9, text: 0.96,
  pages: [
    { route: '/', status: 'ok', reactSections: 5, matched: 4, missing: 1, sections: [
      { react: 'Golden Crumb', order: [0, 0], textScore: 1, structureMatch: true },
      { react: 'Slow sourdough', order: [2, 2], textScore: 0.81, structureMatch: true },
    ] },
    { route: '/contact', status: 'unreachable', reactSections: 0, matched: 0, missing: 0, reason: 'react route HTTP 404' },
  ],
  issues: [
    { id: 'a', kind: 'text_drift', page: '/', title: '"Slow sourdough" text drifts from React (81% match)' },
    { id: 'b', kind: 'missing_section', page: '/', title: 'Missing section: "Footer" (band 5 of 5)', detail: 'React band at y=1323 (93px, 0 media, 0 links). Excerpt: Footer' },
  ],
};
const interactions: InteractionsFile = {
  interaction: 0.8,
  pages: [{ route: '/', tested: 5, same: 4 }],
  issues: [{ id: 'c', kind: 'missing_interaction', page: '/', title: 'Missing on Shopify: a "Order" (main)' }],
};

describe('the match score in the browser', () => {
  it('uses the same weights as the check', () => {
    for (const subscores of [{ presence: 0.9, text: 0.96, interaction: 0.8 }, { presence: 1, text: null, interaction: 0.5 }, { presence: null, text: 0.7, interaction: null }]) {
      expect(compositeScore(subscores)).toBeCloseTo(cloudScore(subscores), 10);
    }
    expect(compositeScore({ presence: null, text: null, interaction: null })).toBeNull();
  });

  it('scores each page with its own sections, text pairs and interactions', () => {
    const [home, contact] = pageScores(sections, interactions);
    expect(home.route).toBe('/');
    expect(home.subscores.presence).toBeCloseTo(4 / 5);
    // per pair: 0.8 × text + 0.2 × structure, as the check scores the text subscore
    expect(home.subscores.text).toBeCloseTo((1 + (0.8 * 0.81 + 0.2)) / 2);
    expect(home.subscores.interaction).toBeCloseTo(4 / 5);
    expect(home.score).toBeCloseTo(cloudScore(home.subscores), 10);
    expect(home.issues).toBe(3);
    // a page that could not be loaded is not measured (never shown as 0%)
    expect(contact.score).toBeNull();
    expect(contact.reason).toBe('react route HTTP 404');
  });
});

describe('differences per page', () => {
  it('are numbered in the order the check fixes them, with their section and known position', () => {
    const list = differencesFor('/', sections, interactions);
    expect(list.map((diff) => [diff.n, diff.kind])).toEqual([[1, 'missing_section'], [2, 'text_drift'], [3, 'missing_interaction']]);
    expect(list[0].section).toBe('Footer');
    expect(list[0].band).toEqual({ y: 1323, height: 93 });
    expect(list[1].section).toBe('Slow sourdough');
    expect(list[1].band).toBeNull();          // text drift: no position in the report → list only
    expect(list[2].section).toBeNull();
    expect(differencesFor('/about', sections, interactions)).toEqual([]);
  });

  it('read a position only from a missing section\'s own detail line', () => {
    expect(bandOf({ kind: 'missing_section', detail: 'React band at y=0 (640px, 6 media, 6 links).' })).toEqual({ y: 0, height: 640 });
    expect(bandOf({ kind: 'text_drift', detail: 'React band at y=10 (20px' })).toBeNull();
    expect(bandOf({ kind: 'missing_section', detail: 'no position' })).toBeNull();
    expect(sectionOf({ kind: 'extra_section', title: 'Extra Shopify section not in React: "Promo"' })).toBe('Promo');
  });
});

describe('screenshot folders and rounds', () => {
  it('map routes to the check\'s folder names and back', () => {
    expect(slugOfRoute('/')).toBe('_home');
    expect(slugOfRoute('/products/bread')).toBe('_products_bread');
    expect(routeOfSlug('_home')).toBe('/');
    expect(routeOfSlug('_about')).toBe('/about');
  });
  it('list the rounds that have reports', () => {
    expect(reportRounds(['final.md', 'factory/sections-2.json', 'factory/interactions-1.json', 'factory/qa-summary-3.md'])).toEqual([1, 2]);
  });
});
