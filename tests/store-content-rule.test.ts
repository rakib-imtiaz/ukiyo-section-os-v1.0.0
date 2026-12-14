// 2026-12-13 (store safety audit): a build only ADDS to a store. It never changes or deletes the store
// owner's products, collections, pages, blogs, policies or menus, never writes to the live theme, and
// asks for no store access it does not use. These checks keep the instructions from drifting back.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCOPES } from '../src/factory/StoreKeysGuide';

const read = (...parts: string[]) => readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
const storeSetup = read('cloud', 'recipe', 'steps', 'store-setup.md');
const preflightStep = read('cloud', 'recipe', 'steps', 'preflight.md');
const finalStep = read('cloud', 'recipe', 'steps', 'final.md');
const localRecipe = read('templates', 'factory', 'commands', 'clone-theme.md');
const preflightScript = read('templates', 'factory', 'workspace', 'preflight.mjs');

describe("store setup never changes the owner's content", () => {
  it('states the rule first, and it overrides every agent', () => {
    expect(storeSetup.indexOf("The store owner's content rule")).toBeLessThan(storeSetup.indexOf('**Agent A'));
    expect(storeSetup).toContain('it never changes or deletes what it did not create');
    expect(storeSetup).toContain('reuse it as it is');
  });

  it('never replaces a product (productSet), never re-prices, never adds to the owner\'s collections', () => {
    expect(storeSetup).not.toContain('`productCreate` (or `productSet`)');
    expect(storeSetup).toContain('never `productSet`');
    expect(storeSetup).toContain('never add products to the owner\'s collections');
    expect(storeSetup).not.toContain('update instead of duplicating');
  });

  it('never writes shop policies, never posts into the owner\'s blog, keeps metafields in its own namespace', () => {
    expect(storeSetup).not.toContain('Create boilerplate privacy / ToS / refund policies');
    expect(storeSetup).toContain('never write a shop policy');
    expect(storeSetup).toContain('never post into the owner\'s blog');
    expect(storeSetup).toContain('`manasites_{{PREFIX}}`');
  });

  it('tags what it creates, records every change, and the final report lists them', () => {
    expect(storeSetup).toContain('`manasites-{{PREFIX}}`');
    expect(storeSetup).toContain('qa/state/store-changes.json');
    expect(finalStep).toContain('What this build added to your store');
  });

  it('no $0 products', () => {
    expect(storeSetup).toContain('Never create a product with a price of 0');
  });
});

describe('preflight writes nothing to the live theme and saves no token', () => {
  it('the script has no canary write and no token in token.json', () => {
    expect(preflightScript).not.toMatch(/method: 'PUT'|method: 'DELETE'/);
    expect(preflightScript).not.toContain('access_token: token');
  });

  it('the recipes say read only, never write to the live theme', () => {
    for (const text of [preflightStep, localRecipe]) {
      expect(text).not.toContain('canary write+delete OK');
      expect(text).toContain('Never write to the live theme');
    }
    expect(localRecipe).not.toContain('push their files to the **live theme**');
  });
});

describe('the store access the setup guide asks for', () => {
  it('has the write access builds use, and no write access to languages, translations or metaobjects', () => {
    const scopes = SCOPES.split(',');
    for (const needed of ['write_themes', 'write_theme_code', 'write_content', 'write_online_store_pages', 'write_online_store_navigation', 'write_products', 'write_files']) expect(scopes).toContain(needed);
    for (const unused of ['write_locales', 'write_translations', 'write_metaobjects', 'write_metaobject_definitions']) expect(scopes).not.toContain(unused);
    expect(scopes.some((scope) => /orders|customers|legal_policies|discounts|checkouts/.test(scope))).toBe(false);
  });
});
