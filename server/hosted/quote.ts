// The credit estimate on the review step, before "Start build" (top-ups phase 2).
//
// It is an estimate from past builds, not a price: AI cost per page × the credit markup, as a range.
// The AI cost per page comes from MANASITES_QUOTE_AI_PER_PAGE_USD ("low,high"; default "0.30,0.78":
// the all-in cost per page of the T6 and T7 builds, _deliverables/2026-12-02_pricing). Only credit
// amounts leave the server: the browser never sees AI prices or the markup.
//
// A run stops at "Budget per build" (and at the free credits), so the answer also says when the
// estimate is above what one run may use, and when the free credits are below the low end.
import { envAny } from '../../engine/src/env-names';

const DEFAULT_PER_PAGE: [number, number] = [0.3, 0.78];
export const MAX_QUOTE_PAGES = 200;
/** A site whose pages are not counted yet (a link-only build): most sites have 5 to 8 pages. */
export const TYPICAL_PAGES: [number, number] = [5, 8];

/** The AI cost range per page, from the setting (a bad value falls back to the default). */
export function aiPerPageUsd(raw = envAny('MANASITES_QUOTE_AI_PER_PAGE_USD') ?? ''): [number, number] {
  const parts = raw.split(',').map((part) => Number(part.trim()));
  if (parts.length !== 2 || parts.some((value) => !Number.isFinite(value) || value <= 0 || value > 50) || parts[0] > parts[1]) return DEFAULT_PER_PAGE;
  return [parts[0], parts[1]];
}

export interface BuildQuote {
  pages: number;
  /** Credits the build is likely to use, low and high end (whole dollars, rounded up). */
  lowUsd: number; highUsd: number;
  /** What one run may use: "Budget per build", limited to the free credits. */
  runBudgetUsd: number;
  availableUsd: number | null;
  /** The high end is above what one run may use: the build may stop at the budget and need Resume. */
  aboveBudget: boolean;
  /** The free credits are below the low end: add credits first. */
  shortOfCredits: boolean;
  /** Set when the page count was not known: the range is for a typical site of this many pages. */
  typical?: { fromPages: number; toPages: number };
}

export function buildQuote(pages: number, markup: number, runBudgetUsd: number, availableUsd: number | null, perPage = aiPerPageUsd()): BuildQuote {
  const count = Math.min(MAX_QUOTE_PAGES, Math.max(1, Math.round(pages)));
  const factor = Number.isFinite(markup) && markup > 0 ? markup : 3;
  const lowUsd = Math.max(1, Math.ceil(count * perPage[0] * factor));
  const highUsd = Math.max(lowUsd, Math.ceil(count * perPage[1] * factor));
  return {
    pages: count, lowUsd, highUsd, runBudgetUsd, availableUsd,
    aboveBudget: highUsd > runBudgetUsd,
    shortOfCredits: availableUsd != null && availableUsd < lowUsd,
  };
}
