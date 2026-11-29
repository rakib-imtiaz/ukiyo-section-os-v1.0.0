// The Manasites logo (option 03, chosen 2026-11-27): the word "manasites." ending in a round match point, and
// the "m." on its own as the icon. Same geometry as site/img/brand/mark.svg (viewBox 0 0 78 48). The m takes
// currentColor; the icon's point is Signal Yellow (the icon is only used on dark surfaces). The word's point
// is ink on light themes and yellow on dark ones (--mm-pt in matchmark.css). Parts are named for the intro.
import { ArrowLeft } from 'lucide-react';

const M = 'M2 46V2H19A17 17 0 0 1 30 6.04A17 17 0 0 1 58 19V46H46V19A5 5 0 0 0 36 19V46H24V19A5 5 0 0 0 14 19V46Z';

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={`mm-mark${className ? ` ${className}` : ''}`} width={size} height={Math.round((size * 48) / 78)} viewBox="0 0 78 48" aria-hidden="true" focusable="false">
      <path className="mm-mark__m" d={M} fill="currentColor" />
      <circle className="mm-mark__dot" cx="70" cy="40" r="6" fill="#D9F05B" />
    </svg>
  );
}

/** The word "manasites." with the point: the primary lockup (the size sets the word's height). */
export function BrandLockup({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span className={`mm-lockup${className ? ` ${className}` : ''}`}>
      <span className="mm-lockup__word" style={{ fontSize: Math.round(size * 0.92) }}>manasites<i className="mm-lockup__pt" aria-hidden="true" /></span>
    </span>
  );
}

/** The left half of the sign-in and first-run screens: the landing page's instrument loop around the "m."
 *  (site/index.html .fin__mark), a mono readout under it, and a two-line caption. The loop is CSS only
 *  (matchmark.css, "mma-"): a hairline traces the m (measure), a scan line fills it (rebuild), four yellow
 *  brackets close on the point (match), then it rests. The base styles are the finished mark, so reduced
 *  motion shows a still, complete logo. Decorative only (aria-hidden). */
export function BrandAside({ title, line }: { title: string; line: string }) {
  return (
    <aside className="ob-aside mm-aside" aria-hidden>
      <div className="mma-mark">
        <svg viewBox="-14 -14 106 76" focusable="false">
          <g className="mma-logo">
            <path className="mma mma--m" d={M} />
            <circle className="mma mma--dot" cx="70" cy="40" r="6" />
          </g>
          <path className="mma mma--o" pathLength={1} d={M} />
          <g className="mma-lock" fill="none">
            <path className="mma mma--k mma--k1" d="M62 35.5V32H65.5" />
            <path className="mma mma--k mma--k2" d="M74.5 32H78V35.5" />
            <path className="mma mma--k mma--k3" d="M78 44.5V48H74.5" />
            <path className="mma mma--k mma--k4" d="M65.5 48H62V44.5" />
          </g>
          <path className="mma mma--scan" d="M2-9V57" />
        </svg>
        <span className="mma-read"><span className="mma-r mma-r--1">Measure</span><span className="mma-r mma-r--2">Rebuild</span><span className="mma-r mma-r--3">Match</span></span>
      </div>
      <div className="ob-aside__caption"><b>{title}</b><span>{line}</span></div>
    </aside>
  );
}

/** The landing page: https://manasites.com/, or the local site preview (port 5199) when the web app runs
 *  on this computer. The desktop app always uses the real site (its window opens outside links in the
 *  browser, desktop/main.ts). */
export function landingUrl(): string {
  if (typeof window === 'undefined') return 'https://manasites.com/';
  const desktop = Boolean((window as unknown as { manasitesDesktop?: unknown }).manasitesDesktop);
  const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(window.location.hostname);
  return local && !desktop ? 'http://127.0.0.1:5199/' : 'https://manasites.com/';
}

/** The top of the sign-in and first-run form: a quiet way back to the website, and the wordmark (also a
 *  link to the website). Plain links in the same tab. */
export function FormBrand() {
  const home = landingUrl();
  return (
    <>
      <a className="mm-home" href={home}><ArrowLeft size={14} aria-hidden /> Back to manasites.com</a>
      <a className="ob-brand mm-home-brand" href={home} aria-label="manasites.com home"><BrandLockup size={26} /></a>
    </>
  );
}

/** The name in running text and titles. */
export const PRODUCT_NAME = 'Manasites';
