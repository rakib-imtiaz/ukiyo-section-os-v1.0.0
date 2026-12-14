// The new-build review (owner 2026-12-13: "why does it look so unprofessional, bland", seen at 2560 px).
// Left: the real picture of the website (the one step 1 took, kept by the wizard), large, in a browser
// frame with its address; a clean placeholder only when there is no picture yet. Right: one summary list
// in the flat-row style (Website · Store · Pages · Cost (web) · Goal · You get · Check and fix). The
// options open inside the "Check and fix" row, growing in place (NewJobWizard passes them in).
// Styles: review-step.css.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, Coins, Download, FileStack, Globe, ImageIcon, Info, Loader2, SlidersHorizontal, Store, Target, TriangleAlert } from 'lucide-react';
import { pictureUrl } from './keptPreview';
import { scanFacts, useBuildQuote } from '../hosted/BuildQuote';
import { AddCreditsPrompt } from '../hosted/CreditsPill';
import { dollars } from '../hosted/BudgetDialog';
import { money } from '../hosted/mode';
import type { HostedSettings } from '../hosted/api';
import './review-step.css';

/** "/journal/ArticlePage" → "Journal article"; "/NotFound" → "Page not found". It is listed: the build makes
 *  it too (Shopify's 404 template), and the estimate in the budget pop-up counts it (live 2026-12-09:
 *  the review said 6 pages, the pop-up 7). */
export function plainPageName(path: string): string | null {
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  if (parts.length && /^index(\.\w+)?$/i.test(parts[parts.length - 1])) parts.pop();
  if (!parts.length) return 'Home';
  const words = (value: string) => value.replace(/\.(html?|[jt]sx?)$/i, '').replace(/Page$/, '').replace(/[-_]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
  const rawLast = parts[parts.length - 1];
  const parent = parts.length > 1 ? words(parts[parts.length - 2]) : '';
  let last = /^[:[]/.test(rawLast) ? '' : words(rawLast);
  if (/^(not ?found|404|error)$/i.test(last)) return 'Page not found';
  if (!last) last = parent ? `${parent.replace(/s$/i, '')} page` : 'Page';
  let text = last;
  if (parent && !last.toLowerCase().includes(parent.toLowerCase().replace(/s$/, ''))) text = `${parent} ${last.toLowerCase()}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function plainPages(paths: string[]): string[] {
  const seen = new Set<string>();
  for (const path of paths) { const name = plainPageName(path); if (name) seen.add(name); }
  return [...seen];
}

const PAGE_CHIPS = 12;
const QA_SHORT: Record<string, string> = { playwright: 'quiet check', chrome: 'browser check', headed: 'visible check' };

/** The "Check and fix" row's value: "On · quiet check", "Off", and when it publishes by itself. */
export function checkSummary(autoQa: boolean, qaEngine: string, autoswap: boolean, download: boolean): string {
  return [autoQa ? 'On' : 'Off', autoQa ? QA_SHORT[qaEngine] ?? null : null, !download && autoswap ? 'publish when it passes' : null].filter(Boolean).join(' · ');
}

/** What the build gives. Truthful: a draft theme in the store, the live theme stays live until the
 *  owner publishes (never "your store is untouched": a build also adds pages, menus and products). */
export function youGetText(download: boolean, autoswap: boolean): string {
  if (download) return 'A theme zip and a setup pack. Your current theme stays live until you publish.';
  if (autoswap) return 'A new theme in your store, published live when it passes its check.';
  return 'A draft theme in your store. Your live theme stays live until you publish.';
}

export function ReviewSummary({ name, siteUrl, fromFiles, previewId, previewBusy = false, pages, intakeId = null, hosted, download, shop, autoQa, threshold, maxIterations, autoswap, qaEngine, settings, optionsOpen, onToggleOptions, options }: {
  name: string; siteUrl: string; fromFiles: boolean; previewId?: string | null;
  /** Step 1's picture is still being taken (it keeps going while the owner is on later steps). */
  previewBusy?: boolean;
  pages: string[];
  /** Web: the upload's id, so the estimate comes from its zip scan (server/factory/site-features.ts). */
  intakeId?: string | null;
  hosted: boolean; download: boolean; shop: string; autoQa: boolean; threshold: number; maxIterations: number; autoswap: boolean;
  qaEngine: string; settings: HostedSettings | null; optionsOpen: boolean; onToggleOptions: () => void;
  /** The options themselves: they open inside the "Check and fix" row. */
  options?: ReactNode;
}) {
  const [pagesOpen, setPagesOpen] = useState(false);
  const [allPages, setAllPages] = useState(false);
  const [shotGone, setShotGone] = useState<string | null>(null);
  const names = useMemo(() => plainPages(pages), [pages]);
  const quote = useBuildQuote(pages.length, hosted, intakeId);
  const facts = scanFacts(quote);
  // The zip scan also counts pages made from the site's data (a blog post per entry): then the row
  // shows that count, and the list shows the page designs (one per page file).
  const scanned = quote?.estimate?.stage === 'upload' && quote.estimate.sure ? quote.estimate.pages : 0;
  const fromData = scanned > names.length && names.length > 0;
  const pageCount = fromData ? scanned : names.length;
  const autoBudget = settings?.estimateMode?.autoBudget === true;
  const host = siteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const usable = settings?.buildBudgetUsd ?? settings?.budgetUsd ?? null;
  const noCredit = Boolean(hosted && settings?.budgetLimitedByCredits && usable != null && usable < (settings.minRunUsd ?? 1));
  const lowCredit = !noCredit && Boolean(quote?.shortOfCredits);
  const picture = previewId && shotGone !== previewId ? previewId : null;
  const address = host || (fromFiles ? 'Your website’s files' : 'Your website');

  return (
    <div className="rv">
      <section className="rv-card" aria-label="Your build">
        {/* The real picture, in a browser frame with its address. */}
        <figure className="rv-browser">
          <div className="rv-browser__bar">
            <span className="rv-browser__dots" aria-hidden><i /><i /><i /></span>
            <span className="rv-browser__addr" title={siteUrl || undefined}><Globe aria-hidden /><span>{address}</span></span>
          </div>
          <div className="rv-browser__view">
            {picture
              ? <img src={pictureUrl(picture)} alt="Home page of your website" onError={() => setShotGone(picture)} />
              : (
                <div className="rv-browser__none">
                  {previewBusy ? <Loader2 className="rv-spin" aria-hidden /> : <ImageIcon aria-hidden />}
                  <b>{previewBusy ? 'Taking a picture of your home page…' : 'No picture yet'}</b>
                  <span>{previewBusy ? 'It shows here as soon as it is ready.' : 'The build takes its own pictures as it works.'}</span>
                </div>
              )}
          </div>
        </figure>

        <div className="rv-side">
          <p className="rv-eyebrow">Ready to build</p>
          <h3 className="rv-title">{name.trim() || host || 'Your website'}</h3>
          <ul className="rv-list" aria-label="What happens">
            <li className="rv-row" style={{ '--i': 0 } as CSSProperties}>
              <span className="rv-row__label"><Globe aria-hidden />Website</span>
              <span className="rv-row__value">{host || (fromFiles ? 'Your website’s files' : '—')}</span>
            </li>
            <li className="rv-row" style={{ '--i': 1 } as CSSProperties}>
              <span className="rv-row__label"><Store aria-hidden />Store</span>
              <span className="rv-row__value">{download ? 'None needed: you get a theme zip' : shop || '—'}</span>
            </li>
            <li className="rv-row" style={{ '--i': 2 } as CSSProperties}>
              <span className="rv-row__label"><FileStack aria-hidden />Pages</span>
              <span className="rv-row__value">
                <b className="rv-num">{pageCount || '—'}</b>
                {names.length > 0
                  ? <button type="button" className="rv-link-btn" aria-expanded={pagesOpen} onClick={() => setPagesOpen((value) => !value)}>{pagesOpen ? 'hide the list' : fromData ? `see the ${names.length} design${names.length === 1 ? '' : 's'}` : 'see them'}</button>
                  : <span className="rv-muted">counted when it plans</span>}
              </span>
              {/* At most 12 names at first (a 120-page site was a wall of chips), then "+N more". The list
                  stays in the page, folded: it opens and closes smoothly and the chips fade in one by one
                  (owner 2026-12-09: "the pages shown has a glitch, not fade in motion"). */}
              {names.length > 0 && (
                <div className="rv-pages-wrap" data-open={pagesOpen} aria-hidden={!pagesOpen} inert={!pagesOpen}>
                  <div className="rv-pages-inner">
                    <ul className="rv-pages" aria-label="Pages found">
                      {(allPages ? names : names.slice(0, PAGE_CHIPS)).map((page, index) => (
                        <li key={page} className={index >= PAGE_CHIPS ? 'is-late' : undefined} style={{ '--i': index >= PAGE_CHIPS ? index - PAGE_CHIPS : index } as CSSProperties}>{page}</li>
                      ))}
                      {!allPages && names.length > PAGE_CHIPS && <li style={{ '--i': PAGE_CHIPS } as CSSProperties}><button type="button" className="rv-pages__more" onClick={() => setAllPages(true)}>+{names.length - PAGE_CHIPS} more</button></li>}
                    </ul>
                  </div>
                </div>
              )}
            </li>
            {hosted && (
              <li className={`rv-row${noCredit || lowCredit ? ' is-warn' : ''}`} style={{ '--i': 3 } as CSSProperties}>
                <span className="rv-row__label"><Coins aria-hidden />Cost</span>
                <span className="rv-row__value">
                  {quote ? <><b className="rv-num">About {dollars(quote.lowUsd)}</b><span className="rv-muted">at most {dollars(quote.highUsd)} · you pay only what it uses</span></>
                    : <span className="rv-muted">{autoBudget ? 'counted when it plans' : 'you set the budget next'}</span>}
                </span>
              </li>
            )}
            <li className="rv-row" style={{ '--i': 4 } as CSSProperties}>
              <span className="rv-row__label"><Target aria-hidden />Goal</span>
              <span className="rv-row__value">{autoQa ? <><b className="rv-num">{Math.round(threshold * 100)}% match</b><span className="rv-muted">up to {maxIterations} fix round{maxIterations === 1 ? '' : 's'}</span></> : <span>No check: you review it yourself</span>}</span>
            </li>
            <li className={`rv-row${!download && autoswap ? ' is-warn' : ''}`} style={{ '--i': 5 } as CSSProperties}>
              <span className="rv-row__label">{download ? <Download aria-hidden /> : <Store aria-hidden />}You get</span>
              <span className="rv-row__value">{youGetText(download, autoswap)}</span>
            </li>
            {/* Owner 2026-12-13 ("it shook the whole earth"): the options open here, inside this row, and
                grow smoothly (review-step.css rv-options-fold); nothing below jumps. */}
            <li className={`rv-row rv-row--options${optionsOpen ? ' is-open' : ''}`} style={{ '--i': 6 } as CSSProperties}>
              <span className="rv-row__label"><SlidersHorizontal aria-hidden />Check and fix</span>
              <span className="rv-row__value">
                <span>{checkSummary(autoQa, qaEngine, autoswap, download)}</span>
                <button type="button" className="rv-change" aria-expanded={optionsOpen} aria-controls="rv-options" onClick={onToggleOptions}>{optionsOpen ? 'Close' : 'Change'} <ChevronDown aria-hidden /></button>
              </span>
              {options && (
                <div id="rv-options" className="rv-options-fold" data-open={optionsOpen} aria-hidden={!optionsOpen} inert={!optionsOpen}>
                  <div className="rv-options-inner"><div className="rv-options">{options}</div></div>
                </div>
              )}
            </li>
          </ul>
          {noCredit && (
            <div className="rv-alert" role="alert"><TriangleAlert aria-hidden /><span>You have <b>{money(settings?.availableUsd ?? 0)}</b> of free credit. A build needs at least <b>{money(settings?.minRunUsd ?? 1)}</b>.</span><AddCreditsPrompt /></div>
          )}
          {lowCredit && quote && (
            <div className="rv-alert" role="status"><TriangleAlert aria-hidden /><span>You have <b>{money(quote.availableUsd)}</b> of free credit, less than the estimate.</span><AddCreditsPrompt /></div>
          )}
          <details className="rv-how">
            <summary><Info aria-hidden /> How it works</summary>
            <ul>
              {quote && <li>{facts ? `${facts} ` : ''}Builds like this use about {dollars(quote.lowUsd)} of credits{quote.typical ? ' (a typical site: the build counts the pages when it plans them)' : ''}; most stay under {dollars(quote.highUsd)}. We estimate again once the pages are planned.</li>}
              {quote?.estimate && autoQa && <li>A fix round after the check uses about {dollars(quote.estimate.fixRound.aboutUsd)}, at most {dollars(quote.estimate.fixRound.atMostUsd)}.</li>}
              <li>It builds each page, compares it with your website and fixes what differs, then checks again.</li>
              {autoQa && <li>The match counts sections (50%), text (30%) and buttons and links (20%).</li>}
              {download
                ? <li>When it is done, import the zip in Shopify (Online Store → Themes → Import). Your current theme stays live until you publish.</li>
                : <li>It builds a draft theme. Your current theme stays live until you publish.</li>}
            </ul>
          </details>
        </div>
      </section>
    </div>
  );
}
