// The small pieces of the cost plan of 2026-12-01 (`_deliverables/2026-12-01_fix-round-data/
// Manasites-Cost-Cut-Plan-2026-12-01.md`): the check's structure rule (C1), plain words for checks
// that could not read a page and for builds without source files (C2, C10), forgiving engine tool
// input (C8), and the engine's per-step limits (C3). No AI, no network.
import { describe, expect, it } from 'vitest';
import { parseArgs } from '../engine/src/args';
import { forgivingInput } from '../engine/src/tools/index';
import { structureAlike as cloudStructureAlike } from '../cloud/src/qa/sections';
import { HOSTED_CHECK_FAILED_SITE, HOSTED_CHECK_FAILED_THEME, HOSTED_CHECK_STORE_PASSWORD, HOSTED_SOURCE_MISSING, hostedDetail } from '../server/factory/customer-text';
// @ts-expect-error — plain-JS workspace template
import { SCORING_VERSION, structureAlike } from '../templates/factory/qa/qa-shared.mjs';

const band = (imgCount: number, linkCount: number, headings: number) => ({ imgCount, linkCount, headings: Array.from({ length: headings }, (_, index) => `h${index}`) });

describe('C1: the structure part of a section pair can match across React and Liquid', () => {
  it('counts images, links and headings, within 1 or 25%', () => {
    for (const alike of [structureAlike, cloudStructureAlike]) {
      expect(alike(band(3, 6, 1), band(3, 6, 1))).toBe(true);
      expect(alike(band(3, 6, 1), band(4, 5, 2))).toBe(true);        // within 1 each
      expect(alike(band(0, 20, 1), band(0, 16, 1))).toBe(true);      // 20 vs 16: within 25%
      expect(alike(band(0, 20, 1), band(0, 12, 1))).toBe(false);     // 20 vs 12: too far
      expect(alike(band(6, 2, 1), band(1, 2, 1))).toBe(false);       // images missing
      expect(alike(band(0, 0, 3), band(0, 0, 0))).toBe(false);       // headings missing
    }
    expect(SCORING_VERSION).toBe(3);
  });
});

describe('C2 / C10: plain words for the customer', () => {
  it('turns a failed check and a missing source into one clear next step', () => {
    // The store's own password page has its own next step since 2026-12-10 (tests/store-password-pause.test.ts).
    expect(hostedDetail('QA failed: QA capture failed — the check could not read the draft theme on 5 of 19 pages (the storefront password page showed instead of the theme)')).toBe(HOSTED_CHECK_STORE_PASSWORD);
    expect(hostedDetail('QA failed: QA capture failed — the check could not read the draft theme on 5 of 19 pages (the pages did not load in time)')).toBe(HOSTED_CHECK_FAILED_THEME);
    expect(hostedDetail('QA failed: QA capture failed — the check could not read the React site on 9 of 14 pages (the React page shows no content bands)')).toBe(HOSTED_CHECK_FAILED_SITE);
    expect(hostedDetail('# BLOCKED: React source missing | `react_files/` exists but is completely empty (no `src/`). Without it, routes can\'t be enumerated (step 0.3)')).toBe(HOSTED_SOURCE_MISSING);
    for (const line of [HOSTED_CHECK_FAILED_THEME, HOSTED_CHECK_STORE_PASSWORD, HOSTED_CHECK_FAILED_SITE, HOSTED_SOURCE_MISSING]) expect(line).not.toMatch(/react_files|step 0\.3|Claude|Anthropic/);
  });
});

describe('C8: small tool-input slips no longer cost a turn', () => {
  it('accepts path for file_path, caps Grep context at 50 and reads a leading (?i) as ignore case', () => {
    expect(forgivingInput('Read', { path: 'sections/a.liquid' })).toEqual({ file_path: 'sections/a.liquid' });
    expect(forgivingInput('Write', { path: 'a', file_path: 'b', content: 'x' })).toEqual({ path: 'a', file_path: 'b', content: 'x' });
    expect(forgivingInput('Grep', { pattern: '(?i)hero', '-C': 80, '-A': 10 })).toEqual({ pattern: 'hero', '-i': true, '-C': 50, '-A': 10 });
    expect(forgivingInput('Bash', { path: 'x' })).toEqual({ path: 'x' });
  });
});

describe('C3: per-step limits in the engine', () => {
  it('parses --max-session-usd and --max-context, and refuses bad values', () => {
    expect(parseArgs(['-p', '--max-session-usd', '1.5', '--max-context', '100000'])).toMatchObject({ maxSessionUsd: 1.5, maxContext: 100_000, errors: [] });
    expect(parseArgs(['-p', '--max-session-usd', '0', '--max-context', '50']).errors).toHaveLength(2);
  });
});

describe('DeepSeek test route: a routed page step gets its own turn limit', () => {
  it('replaces the --max-turns value, or adds one', async () => {
    const { withMaxTurns, ROUTED_PAGE_TURNS } = await import('../server/factory/runner');
    expect(ROUTED_PAGE_TURNS).toBeGreaterThan(36);
    expect(withMaxTurns(['-p', '--model', 'sonnet', '--max-turns', '36', '--chrome'], 90)).toEqual(['-p', '--model', 'sonnet', '--max-turns', '90', '--chrome']);
    expect(withMaxTurns(['-p', '--model', 'sonnet'], 90)).toEqual(['-p', '--model', 'sonnet', '--max-turns', '90']);
  });
});

describe('a long project name still gives a theme name Shopify accepts', () => {
  it('keeps names up to 50 characters and shortens longer ones, keeping the ending', async () => {
    const { fitThemeName, THEME_NAME_MAX } = await import('../server/factory/routes');
    expect(fitThemeName('Golden Crumb (Manasites draft)')).toBe('Golden Crumb (Manasites draft)');
    const long = fitThemeName('Hearth and Wick (DeepSeek pages test) (Manasites draft)');
    expect(long.length).toBeLessThanOrEqual(THEME_NAME_MAX);
    expect(long.endsWith(' (Manasites draft)')).toBe(true);
    expect(long.startsWith('Hearth and Wick')).toBe(true);
    expect(fitThemeName('x'.repeat(80)).length).toBe(THEME_NAME_MAX);
  }, 30_000); // the first import of the routes module is slow
});

describe('Haiku test route: a page step can run on Haiku', () => {
  it('replaces the --model value, or adds one', async () => {
    const { withModel } = await import('../server/factory/runner');
    expect(withModel(['-p', '--model', 'sonnet', '--max-turns', '36'], 'haiku')).toEqual(['-p', '--model', 'haiku', '--max-turns', '36']);
    expect(withModel(['-p'], 'haiku')).toEqual(['-p', '--model', 'haiku']);
  });
});

describe('A2: a click test that lost too many pages gives the check no score', () => {
  it('throws the capture error, so no fix round starts on it', async () => {
    const { mkdtemp, mkdir: mk, writeFile: wf } = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const { summarizeCheck } = await import('../server/factory/qa');
    const { QaCaptureError } = await import('../server/factory/qa-cloud');
    const root = await mkdtemp(path.join(os.tmpdir(), 'a2-'));
    const reports = path.join(root, 'qa', 'reports', 'factory');
    await mk(reports, { recursive: true });
    await wf(path.join(reports, 'sections-1.json'), JSON.stringify({ presence: 1, text: 0.95, pages: [], issues: [], notChecked: [], captureProblems: [], captureFailed: null }));
    await wf(path.join(reports, 'interactions-1.json'), JSON.stringify({ interaction: 0.4, issues: [], captureFailed: { reason: 'the click test could not open 10 of 11 pages' } }));
    const job = { id: 'a2', name: 'A2 test', workspace_path: root, qa_mode: 'both', react_url: 'https://example.com', store_url: 'https://x.myshopify.com' } as any;
    await expect(summarizeCheck(job, 1, { scoreWeights: { presence: 0.5, text: 0.3, interaction: 0.2 } } as any, false)).rejects.toBeInstanceOf(QaCaptureError);
  }, 30_000);
});
