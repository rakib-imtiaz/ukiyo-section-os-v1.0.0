// What the build detail's Compare view shows, worked out in the browser from the check's own files
// (qa/reports/factory/sections-<round>.json, interactions-<round>.json and the screenshots). The
// score is the check's real formula, mirrored from cloud/src/qa/summary.ts: sections present 50% +
// text match 30% + interactions 20%. Nothing here is a pixel comparison.
import type { QaIssue, QaSubscores } from './types';

export const SCORE_WEIGHTS = { presence: 0.5, text: 0.3, interaction: 0.2 } as const;
/** Same order as the check's "FIX THESE" list (cloud/src/qa/summary.ts ISSUE_PRIORITY). */
export const ISSUE_PRIORITY: Record<string, number> = { missing_section: 0, missing_page: 1, structure_drift: 2, text_drift: 3, missing_interaction: 4, interaction_noop: 5, interaction_target: 6, extra_section: 7 };

/** Weighted mean over the subscores that were measured (absent ones are left out and the rest re-weighted). */
export function compositeScore(subscores: QaSubscores): number | null {
  const parts: Array<[number, number]> = [];
  if (subscores.presence != null) parts.push([subscores.presence, SCORE_WEIGHTS.presence]);
  if (subscores.text != null) parts.push([subscores.text, SCORE_WEIGHTS.text]);
  if (subscores.interaction != null) parts.push([subscores.interaction, SCORE_WEIGHTS.interaction]);
  const weight = parts.reduce((sum, [, w]) => sum + w, 0);
  return weight ? parts.reduce((sum, [value, w]) => sum + value * w, 0) / weight : null;
}

// ---- report shapes (the fields this view reads; see cloud/src/qa/types.ts) ----
export interface SectionsPage {
  route: string; shopifyPath?: string; status: string; reactSections?: number; matched?: number; missing?: number; extra?: number;
  textScore?: number | null; sections?: Array<{ react: string; order: [number, number]; textScore: number; structureMatch: boolean }>; reason?: string;
}
export interface InteractionsPage { route: string; tested: number; same: number; status?: string; reason?: string }
export interface SectionsFile { presence?: number; text?: number; pages?: SectionsPage[]; issues?: QaIssue[] }
export interface InteractionsFile { interaction?: number; pages?: InteractionsPage[]; issues?: QaIssue[]; informational?: QaIssue[] }

/** Screenshot folder name for a route (templates/factory/qa/qa-shared.mjs screenshotDir). */
export const slugOfRoute = (route: string) => (route === '/' ? '_home' : route.replace(/\//g, '_'));
export const routeOfSlug = (slug: string) => (slug === '_home' ? '/' : slug.replace(/_/g, '/'));

export interface PageScore {
  route: string;
  /** null = not measured (the page could not be loaded, or nothing on it could be compared). */
  score: number | null;
  subscores: QaSubscores;
  status: string;
  reason?: string;
  issues: number;
}

/** One page's score with the same formula: its sections present, its text match (per pair:
 *  0.8 text + 0.2 structure, as the check scores it) and its interactions. */
export function pageScores(sections: SectionsFile | null, interactions: InteractionsFile | null): PageScore[] {
  const routes = new Map<string, PageScore>();
  const issueCount = new Map<string, number>();
  for (const issue of [...(sections?.issues ?? []), ...(interactions?.issues ?? [])]) issueCount.set(issue.page, (issueCount.get(issue.page) ?? 0) + 1);
  const scoredStatus = (status: string) => status === 'ok' || status === 'missing_page';
  for (const page of sections?.pages ?? []) {
    const measured = scoredStatus(page.status) && (page.reactSections ?? 0) > 0;
    const pairs = page.sections ?? [];
    routes.set(page.route, {
      route: page.route, status: page.status, reason: page.reason, issues: 0, score: null,
      subscores: {
        presence: measured ? (page.matched ?? 0) / (page.reactSections ?? 1) : null,
        text: measured && pairs.length ? pairs.reduce((sum, pair) => sum + 0.8 * pair.textScore + 0.2 * (pair.structureMatch ? 1 : 0), 0) / pairs.length : null,
        interaction: null,
      },
    });
  }
  for (const page of interactions?.pages ?? []) {
    const entry = routes.get(page.route) ?? { route: page.route, status: page.status ?? 'ok', reason: page.reason, issues: 0, score: null, subscores: { presence: null, text: null, interaction: null } };
    entry.subscores = { ...entry.subscores, interaction: page.tested > 0 ? page.same / page.tested : null };
    routes.set(page.route, entry);
  }
  return [...routes.values()].map((entry) => ({ ...entry, issues: issueCount.get(entry.route) ?? 0, score: compositeScore(entry.subscores) }))
    .sort((a, b) => (a.route === '/' ? -1 : b.route === '/' ? 1 : a.route.localeCompare(b.route)));
}

export interface Difference extends QaIssue {
  /** 1-based, in fix order, per page. */
  n: number;
  /** The section the difference is about, when the issue names one. */
  section: string | null;
  /** Where the section sits on the ORIGINAL desktop screenshot (CSS px at 1440 wide), when the report says. */
  band: { y: number; height: number } | null;
}

/** The section name in a check issue's title ("Missing section: "X" (band 2 of 5)", ""X" text drifts …"). */
export function sectionOf(issue: Pick<QaIssue, 'kind' | 'title'>): string | null {
  const quoted = /"([^"]+)"/.exec(issue.title);
  if (!quoted) return null;
  return ['missing_section', 'extra_section', 'text_drift', 'structure_drift'].includes(issue.kind) ? quoted[1] : null;
}

/** A missing section's position on the original page: "React band at y=1323 (93px, …)". */
export function bandOf(issue: Pick<QaIssue, 'kind' | 'detail'>): { y: number; height: number } | null {
  if (issue.kind !== 'missing_section' || !issue.detail) return null;
  const match = /band at y=(-?\d+(?:\.\d+)?) \((\d+(?:\.\d+)?)px/.exec(issue.detail);
  if (!match) return null;
  const y = Number(match[1]); const height = Number(match[2]);
  return Number.isFinite(y) && Number.isFinite(height) && height > 0 ? { y: Math.max(0, y), height } : null;
}

/** A page's scoring differences, numbered in the order the check would fix them. */
export function differencesFor(route: string, sections: SectionsFile | null, interactions: InteractionsFile | null): Difference[] {
  const issues = [...(sections?.issues ?? []), ...(interactions?.issues ?? [])].filter((issue) => issue.page === route);
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => (ISSUE_PRIORITY[a.issue.kind] ?? 9) - (ISSUE_PRIORITY[b.issue.kind] ?? 9) || a.index - b.index)
    .map(({ issue }, index) => ({ ...issue, n: index + 1, section: sectionOf(issue), band: bandOf(issue) }));
}

/** Rounds that have reports, from the job's report listing ("factory/sections-2.json" → 2). */
export function reportRounds(reports: string[]): number[] {
  const rounds = new Set<number>();
  for (const name of reports) {
    const match = /^factory\/(?:sections|interactions)-(\d+)\.json$/.exec(name);
    if (match) rounds.add(Number(match[1]));
  }
  return [...rounds].sort((a, b) => a - b);
}

/**
 * A match score as a whole percent (0–100). A score under 1 never shows as 100: 0.996 is "99%", because
 * "100% match" means the page is the same (seen 2026-12-13: 0.999 showed as "100% match").
 */
export const matchPct = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped >= 1 ? 100 : Math.min(99, Math.round(clamped * 100));
};

/** "92%" — the one way a share is written in this view. */
export const percent = (value: number | null | undefined, digits = 0) => (value == null ? '—'
  : digits === 0 ? `${matchPct(value)}%` : `${Math.min(value < 1 ? 99.9 : 100, value * 100).toFixed(digits)}%`);
