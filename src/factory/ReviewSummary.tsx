// The new-build review, short (owner 2026-12-09: "is this even logical for a user to read this much
// info this way?", "too much info I don't need; if needed, visually better: icons, small text,
// shorter to consume"). One card: the real home-page picture, the name and link, and 4 small tiles
// (pages, estimate, goal, what you get), one line each. The details that were paragraphs (match
// weights, the Shopify import steps) sit behind "How it works". Styles: review-step.css.
import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, Coins, Download, FileStack, Globe, Info, Store, Target, TriangleAlert } from 'lucide-react';
import { api } from './api';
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
const QA_SHORT: Record<string, string> = { playwright: 'Quiet check', chrome: 'Browser check', headed: 'Visible check' };

export function ReviewSummary({ name, siteUrl, fromFiles, previewId, pages, intakeId = null, hosted, download, shop, autoQa, threshold, maxIterations, autoswap, qaEngine, settings, optionsOpen, onToggleOptions }: {
  name: string; siteUrl: string; fromFiles: boolean; previewId?: string | null; pages: string[];
  /** Web: the upload's id, so the estimate comes from its zip scan (server/factory/site-features.ts). */
  intakeId?: string | null;
  hosted: boolean; download: boolean; shop: string; autoQa: boolean; threshold: number; maxIterations: number; autoswap: boolean;
  qaEngine: string; settings: HostedSettings | null; optionsOpen: boolean; onToggleOptions: () => void;
}) {
  const [pagesOpen, setPagesOpen] = useState(false);
  const [allPages, setAllPages] = useState(false);
  const [shotGone, setShotGone] = useState(false);
  const names = useMemo(() => plainPages(pages), [pages]);
  const quote = useBuildQuote(pages.length, hosted, intakeId);
  const facts = scanFacts(quote);
  // The zip scan also counts pages made from the site's data (a blog post per entry): then the tile
  // shows that count, and the list shows the page designs (one per page file).
  const scanned = quote?.estimate?.stage === 'upload' && quote.estimate.sure ? quote.estimate.pages : 0;
  const fromData = scanned > names.length && names.length > 0;
  const pageCount = fromData ? scanned : names.length;
  const autoBudget = settings?.estimateMode?.autoBudget === true;
  const host = siteUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const usable = settings?.buildBudgetUsd ?? settings?.budgetUsd ?? null;
  const noCredit = Boolean(hosted && settings?.budgetLimitedByCredits && usable != null && usable < (settings.minRunUsd ?? 1));
  const lowCredit = !noCredit && Boolean(quote?.shortOfCredits);
  const summary = [autoQa ? 'Check and fix on' : 'Check and fix off', autoQa ? QA_SHORT[qaEngine] ?? null : null, !download && autoswap ? 'publish when it passes' : null].filter(Boolean).join(' · ');

  return (
    <div className="rv">
      <section className="rv-card" aria-label="Your build">
        <figure className="rv-shot">
          {previewId && !shotGone
            ? <img src={api.previewScreenshotUrl(previewId)} alt="Home page of your website" onError={() => setShotGone(true)} />
            : <span className="rv-shot__none"><Globe aria-hidden /></span>}
        </figure>
        <div className="rv-main">
          <p className="rv-eyebrow">Ready to build</p>
          <h3 className="rv-title">{name.trim() || host || 'Your website'}</h3>
          <p className="rv-link"><Globe aria-hidden /><span>{host || (fromFiles ? 'Your website’s files' : '—')}</span></p>
          <ul className="rv-tiles">
            <li className="rv-tile" style={{ '--i': 0 } as CSSProperties}>
              <FileStack aria-hidden />
              <span className="rv-tile__label">Pages</span>
              <b className="rv-tile__value">{pageCount || '—'}</b>
              {names.length > 0
                ? <button type="button" className="rv-tile__more" aria-expanded={pagesOpen} onClick={() => setPagesOpen((value) => !value)}>{pagesOpen ? 'Hide list' : fromData ? `See the ${names.length} design${names.length === 1 ? '' : 's'}` : 'See them'}</button>
                : <span className="rv-tile__note">counted when it plans</span>}
            </li>
            {hosted && (
              <li className={`rv-tile${noCredit || lowCredit ? ' is-warn' : ''}`} style={{ '--i': 1 } as CSSProperties}>
                <Coins aria-hidden />
                <span className="rv-tile__label">Estimate</span>
                <b className="rv-tile__value">{quote ? `About ${dollars(quote.lowUsd)}` : '—'}</b>
                <span className="rv-tile__note">{quote ? `at most ${dollars(quote.highUsd)} · pay only what it uses` : autoBudget ? 'counted when it plans' : 'you set the budget next'}</span>
              </li>
            )}
            <li className="rv-tile" style={{ '--i': 2 } as CSSProperties}>
              <Target aria-hidden />
              <span className="rv-tile__label">Goal</span>
              <b className="rv-tile__value">{autoQa ? `${Math.round(threshold * 100)}% match` : 'No check'}</b>
              <span className="rv-tile__note">{autoQa ? `up to ${maxIterations} fix round${maxIterations === 1 ? '' : 's'}` : 'you review it yourself'}</span>
            </li>
            <li className={`rv-tile${!download && autoswap ? ' is-warn' : ''}`} style={{ '--i': 3 } as CSSProperties}>
              {download ? <Download aria-hidden /> : <Store aria-hidden />}
              <span className="rv-tile__label">You get</span>
              <b className="rv-tile__value">{download ? 'Theme zip' : 'Draft theme'}</b>
              <span className="rv-tile__note">{download ? '+ a setup pack' : autoswap ? 'published when it passes' : shop || 'on your store'}</span>
            </li>
          </ul>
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
      <button type="button" className="rv-options" aria-expanded={optionsOpen} onClick={onToggleOptions}>
        <span className="rv-options__label">Options</span>
        <span className="rv-options__sum">{summary}</span>
        <span className="rv-options__change">{optionsOpen ? 'Close' : 'Change'} <ChevronDown aria-hidden /></span>
      </button>
    </div>
  );
}
