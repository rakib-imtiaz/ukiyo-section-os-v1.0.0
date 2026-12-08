// The credit estimate on the new-build review step, before "Start build" (server/hosted/quote.ts):
// a range from past builds, never a fixed price. Credits only: no AI prices, no markup.
import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { hostedApi, type BuildQuote } from './api';
import { AddCreditsPrompt } from './CreditsPill';
import { money } from './mode';

/** The estimate for a page count (null until known, or when it did not load). */
export function useBuildQuote(pages: number, enabled = true): BuildQuote | null {
  const [quote, setQuote] = useState<BuildQuote | null>(null);
  useEffect(() => {
    if (!enabled || !(pages > 0)) { setQuote(null); return undefined; }
    let live = true;
    void hostedApi.quote(pages).then((value) => { if (live) setQuote(value); }).catch(() => { if (live) setQuote(null); });
    return () => { live = false; };
  }, [pages, enabled]);
  return quote;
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
        <span>Estimate: <b>{money(quote.lowUsd)} to {money(quote.highUsd)}</b> of credits for {quote.pages} page{quote.pages === 1 ? '' : 's'}, from past builds. It is not a fixed price: you pay only what the build uses. You set the budget on the next screen.</span>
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
