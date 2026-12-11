// The credit estimate on the review step, before "Start build" (estimate.ts has the numbers).
//
// From the upload's zip scan when there is one ("About $9 · at most $14"), else from the page count,
// else a typical site. Only credit amounts leave the server: the browser never sees AI prices or the
// markup. Since 2026-12-11 it replaces the old range "pages × $0.30 to $0.78 of AI"
// (MANASITES_QUOTE_AI_PER_PAGE_USD, no longer read).
//
// A run stops at the build's budget (and at the free credits), so the answer also says when the
// estimate's "at most" is above what one run may use, and when the free credits are below "about".
import type { SiteFeatures } from '../factory/site-features';
import { pagesEstimate, publicEstimate, uploadEstimate, type Estimate, type Factors, type PublicEstimate } from './estimate';

export const MAX_QUOTE_PAGES = 200;
/** A site whose pages are not counted yet (a link-only build): most sites have 5 to 8 pages. */
export const TYPICAL_PAGES: [number, number] = [5, 8];

export interface BuildQuote {
  pages: number;
  /** Credits: "about" and "at most" (lowUsd and highUsd keep the old names for older screens). */
  lowUsd: number; highUsd: number;
  /** What one run may use: the build's budget, limited to the free credits. */
  runBudgetUsd: number;
  availableUsd: number | null;
  /** "At most" is above what one run may use: the build may stop at the budget and need Resume. */
  aboveBudget: boolean;
  /** The free credits are below "about": add credits first. */
  shortOfCredits: boolean;
  /** Set when the page count was not known: the range is for a typical site of this many pages. */
  typical?: { fromPages: number; toPages: number };
  estimate: PublicEstimate;
}

export function quoteFrom(estimate: Estimate, runBudgetUsd: number, availableUsd: number | null): BuildQuote {
  return {
    pages: estimate.pages, lowUsd: estimate.aboutUsd, highUsd: estimate.atMostUsd, runBudgetUsd, availableUsd,
    aboveBudget: estimate.atMostUsd > runBudgetUsd,
    shortOfCredits: availableUsd != null && availableUsd < estimate.aboutUsd,
    ...(estimate.stage === 'typical' ? { typical: { fromPages: TYPICAL_PAGES[0], toPages: TYPICAL_PAGES[1] } } : {}),
    estimate: publicEstimate(estimate)!,
  };
}

/** The estimate for the review step: the scan first, else the page count, else a typical site. */
export function estimateFor(input: { features?: SiteFeatures | null; pages?: number | null }, markup: number, factors?: Factors | null): Estimate {
  if (input.features?.sure) return uploadEstimate(input.features, markup, factors);
  if (input.pages != null && input.pages >= 1) return pagesEstimate(Math.min(MAX_QUOTE_PAGES, input.pages), markup);
  return uploadEstimate(null, markup);
}
