// The credit estimate on the new-build review step, before "Start build" (server/hosted/quote.ts):
// a range from past builds, never a fixed price. Credits only: no AI prices, no markup.
import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { hostedApi, type BuildQuote } from './api';
import { AddCreditsPrompt } from './CreditsPill';
import { money } from './mode';

/** The estimate for an upload (its zip scan) or a page count (null until known, or when it did not load). */
export function useBuildQuote(pages: number, enabled = true, intakeId: string | null = null): BuildQuote | null {
  const [quote, setQuote] = useState<BuildQuote | null>(null);
  useEffect(() => {
    if (!enabled || (!(pages > 0) && !intakeId)) { setQuote(null); return undefined; }
    let live = true;
    void hostedApi.quote(pages, undefined, intakeId).then((value) => { if (live) setQuote(value); }).catch(() => { if (live) setQuote(null); });
    return () => { live = false; };
  }, [pages, enabled, intakeId]);
  return quote;
}

/** "We read your files: 12 pages, with 3D effects." (null when there is nothing to say). */
export function scanFacts(quote: BuildQuote | null): string | null {
  const estimate = quote?.estimate;
  if (!estimate || estimate.stage === 'typical' || !estimate.sure || !estimate.facts) return null;
  const parts = [`${estimate.pages} page${estimate.pages === 1 ? '' : 's'}`];
  if (estimate.facts.three) parts.push('with 3D effects');
  return `We read your files: ${parts.join(' ')}.`;
}

/** One line of the review's checklist (an <li>); nothing until the page count is known. */
export function BuildQuoteLine({ pages }: { pages: number }) {
  const [quote, setQuote] = useState<BuildQuote | null>(null);
  useEffect(() => {
    if (!(pages > 0)) { setQuote(null); return; }
    let live = true;
    void hostedApi.quote(pages).then((value) => { if (live) setQuote(value); }).catch(() => { if (live) setQuote(null); });
    return () => { live = false; };
  }, [pages]);
  if (!quote) return null;
  return (
    <li data-testid="build-quote">
      <Calculator aria-hidden />
      <span className="flex flex-col gap-1.5">
        <span>Estimate: about <b>{money(quote.lowUsd)}</b>, at most <b>{money(quote.highUsd)}</b> of credits for {quote.pages} page{quote.pages === 1 ? '' : 's'}, from past builds. It is not a fixed price: you pay only what the build uses.</span>
        {quote.shortOfCredits && (
          <>
            <span>You have <b>{money(quote.availableUsd)}</b> of free credit, less than the estimate.</span>
            <AddCreditsPrompt />
          </>
        )}
      </span>
    </li>
  );
}
