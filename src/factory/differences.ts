// "What's still different": the check's differences in plain words, grouped by page, biggest page
// first. Informational items stay in the developer view. Accepted items ("It's fine") keep their key
// from round to round: kind + page + the title without numbers (same rule as
// server/factory/accepted-issues.ts issueKey — tests check both agree).
import { ISSUE_PRIORITY } from './match';
import type { QaIssue } from './types';

export function issueKey(issue: Pick<QaIssue, 'kind' | 'page' | 'title'>): string {
  const title = issue.title.toLowerCase()
    .replace(/\(\d+(?:\.\d+)?% match\)/g, '')
    .replace(/\(band \d+ of \d+\)/g, '')
    .replace(/\d+(?:\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
  return `${issue.kind}|${issue.page}|${title}`.slice(0, 400);
}

const clip = (text: string, max = 60) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
/** The first quoted name in a check title: Missing section: "Our story" (band 1 of 3) → Our story. */
const quoted = (title: string) => /["“]([^"”]+)["”]/.exec(title)?.[1] ?? null;
/** "BestsellerCedar & SmokeCandlesFrom $24" → "Bestseller Cedar & Smoke Candles From $24". */
const spaced = (text: string) => text.replace(/([a-z$\d])([A-Z])/g, '$1 $2');
const matchPct = (title: string) => /\((\d+)% match\)/.exec(title)?.[1] ?? null;

/** One difference as a sentence a store owner understands. */
export function plainIssue(issue: Pick<QaIssue, 'kind' | 'title'>): string {
  const name = quoted(issue.title);
  const named = name ? `“${clip(spaced(name))}”` : null;
  switch (issue.kind) {
    case 'missing_page': return 'This page isn’t in the theme yet.';
    case 'missing_section': return named ? `A section is missing: ${named}.` : 'A section is missing.';
    case 'extra_section': return named ? `The theme shows a section your website doesn’t have: ${named}.` : 'The theme shows a section your website doesn’t have.';
    case 'text_drift': { const pct = matchPct(issue.title); return named ? `The words in ${named} don’t match yet${pct ? ` (${pct}% the same)` : ''}.` : 'Some words don’t match yet.'; }
    case 'structure_drift': return named ? `${named} is laid out differently.` : 'A section is laid out differently.';
    case 'missing_interaction': return named ? `A link or button is missing: ${named}.` : 'A link or button is missing.';
    case 'interaction_target': return named ? `${named} does something different when clicked.` : 'A link or button does something different when clicked.';
    case 'interaction_noop': return named ? `${named} does nothing when clicked.` : 'A link or button does nothing when clicked.';
    case 'catalog_unseeded': return 'The products aren’t in the store yet, so product pages can’t be compared.';
    case 'coverage_gap': return 'Part of this page couldn’t be checked.';
    default: return clip(issue.title, 100);
  }
}

/** "/" → Home, "/product/fig-leaf" → Product: fig leaf, "/about" → About. */
export function pageLabel(route: string): string {
  if (route === '/' || route === '') return 'Home';
  const parts = route.replace(/^\/+|\/+$/g, '').split('/');
  const word = (text: string) => text.replace(/[-_]+/g, ' ').replace(/\.html?$/, '');
  if (parts.length >= 2 && /^(product|products|collections?|blogs?|pages)$/.test(parts[0])) {
    const kind = parts[0].replace(/s$/, '');
    return kind === 'page' ? word(parts.slice(1).join(' ')).replace(/^\w/, (c) => c.toUpperCase()) : `${kind.replace(/^\w/, (c) => c.toUpperCase())}: ${word(parts.slice(1).join(' '))}`;
  }
  return word(parts.join(' / ')).replace(/^\w/, (c) => c.toUpperCase());
}

export interface PlainDifference { id: string; key: string; kind: string; page: string; title: string; text: string; accepted: boolean }
export interface PageDifferences { page: string; label: string; open: PlainDifference[]; accepted: PlainDifference[] }

/**
 * Scoring issues only, grouped by page: pages with the most open differences first; inside a page,
 * the order the fixer works in (missing sections first). Accepted ones go to their own list.
 */
export function groupDifferences(issues: Array<Pick<QaIssue, 'id' | 'kind' | 'page' | 'title'>>, accepted: Set<string>): PageDifferences[] {
  const pages = new Map<string, PageDifferences>();
  const ordered = issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => (ISSUE_PRIORITY[a.issue.kind] ?? 9) - (ISSUE_PRIORITY[b.issue.kind] ?? 9) || a.index - b.index);
  for (const { issue } of ordered) {
    const key = issueKey(issue);
    const entry: PlainDifference = { id: issue.id, key, kind: issue.kind, page: issue.page, title: issue.title, text: plainIssue(issue), accepted: accepted.has(key) };
    const group = pages.get(issue.page) ?? { page: issue.page, label: pageLabel(issue.page), open: [], accepted: [] };
    (entry.accepted ? group.accepted : group.open).push(entry);
    pages.set(issue.page, group);
  }
  return [...pages.values()].sort((a, b) => b.open.length - a.open.length || a.label.localeCompare(b.label));
}
