// The check scripts (templates/factory/qa/*.mjs) without a browser: they parse, and no helper calls
// itself by mistake. On 2026-12-08 `shotDirFor` in section-compare.mjs called itself for every normal
// check, so every page of every full check failed with "Maximum call stack size exceeded" (Omari Rose:
// three 30-minute tries, then "Failed"). The browser test that runs the script
// (tests/qa-password-redirect.test.ts) needs QA_E2E=1; on a PC without Playwright's Chromium, add
// QA_BROWSER_CHANNEL=chrome to use the installed Chrome.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const QA_DIR = path.join(__dirname, '..', 'templates', 'factory', 'qa');
const scripts = readdirSync(QA_DIR).filter((name) => name.endsWith('.mjs'));

describe('check scripts (no browser)', () => {
  it('there are scripts to check', () => {
    expect(scripts).toEqual(expect.arrayContaining(['section-compare.mjs', 'interaction-verify.mjs', 'qa-shared.mjs']));
  });

  it.each(scripts)('%s parses', (name) => {
    expect(() => execFileSync(process.execPath, ['--check', path.join(QA_DIR, name)], { stdio: 'pipe' })).not.toThrow();
  });

  it.each(scripts)('%s: no arrow helper returns a call to itself with the same arguments', (name) => {
    const text = readFileSync(path.join(QA_DIR, name), 'utf8');
    // `const f = (a) => { if (…) return f(a);` — a guard that calls the helper again never ends.
    const selfCalls = [...text.matchAll(/const (\w+) = \(([\w\s,]*)\) => \{[^}]*?return \1\(\2\)/g)].map((match) => match[1]);
    expect(selfCalls).toEqual([]);
  });

  it('a normal check saves its pictures under qa/screenshots/factory/<round>/', () => {
    const text = readFileSync(path.join(QA_DIR, 'section-compare.mjs'), 'utf8');
    expect(text).toMatch(/if \(!TAG\) return screenshotDir\(ITER, route\);/);
  });

  it('section-compare closes a page’s browser window after an error', () => {
    const text = readFileSync(path.join(QA_DIR, 'section-compare.mjs'), 'utf8');
    const flat = text.replace(/\r\n/g, '\n');
    const catchBlock = flat.slice(flat.indexOf('} catch (error) {'), flat.indexOf('} finally {'));
    expect(catchBlock).toMatch(/await context\?\.close\(\)\.catch/);
  });

  it('both scripts leave after writing their report (no hang until the 30-minute limit)', () => {
    for (const name of ['section-compare.mjs', 'interaction-verify.mjs']) {
      const text = readFileSync(path.join(QA_DIR, name), 'utf8');
      expect(text, name).toMatch(/setTimeout\(\(\) => process\.exit\(0\), \d+\)\.unref\(\);\s*$/);
      expect(text, name).toMatch(/Promise\.race\(\[browser\.close\(\)/);
    }
  });

  it('section-compare has a time limit per page and stops when the first pages all fail', () => {
    const text = readFileSync(path.join(QA_DIR, 'section-compare.mjs'), 'utf8');
    expect(text).toMatch(/const PAGE_LIMIT_MS = /);
    expect(text).toMatch(/const FAIL_FAST_AFTER = 3;/);
    expect(text).toMatch(/fullErrors === fullPages/);
  });

  it('the click check does not click quick-test pages', () => {
    const text = readFileSync(path.join(QA_DIR, 'interaction-verify.mjs'), 'utf8');
    expect(text).toMatch(/page\.status === 'quick_checked'/);
    expect(text).toMatch(/'skipped', 'quick_checked'\]/);
  });
});

describe('shared layouts (qa-shared.mjs)', () => {
  it('the blog page and its tag pages share one layout; articles, products and collections their own', async () => {
    const shared = await import(pathToFileURL(path.join(QA_DIR, 'qa-shared.mjs')).href) as { sharedTemplateOf(shopifyPath: string): string | null };
    expect(shared.sharedTemplateOf('/blogs/journal')).toBe('blog');
    expect(shared.sharedTemplateOf('/blogs/journal/tagged/rose-rituals')).toBe('blog');
    expect(shared.sharedTemplateOf('/blogs/journal/a-post')).toBe('article');
    expect(shared.sharedTemplateOf('/products/rose-mist')).toBe('product');
    expect(shared.sharedTemplateOf('/collections/all')).toBe('collection');
    expect(shared.sharedTemplateOf('/pages/journal')).toBeNull();
  });
});
