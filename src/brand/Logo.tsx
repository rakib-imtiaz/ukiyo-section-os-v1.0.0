// The Manasites mark (chosen 2026-11-26): a bold M whose V tip is the yellow "match point". Same geometry
// as site/img/brand/mark.svg. The M takes currentColor; the point is always Signal Yellow (it sits on the
// blue M, so it reads on light and dark). Its two parts are named, so CSS can animate them (the intro splash).
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={`mm-mark${className ? ` ${className}` : ''}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path className="mm-mark__m" d="M8 56V8h11l13 19L45 8h11v48h-11V28L36 41.5h-8L19 28v28z" fill="currentColor" />
      <rect className="mm-mark__dot" x="28" y="33.5" width="8" height="8" fill="#D9F05B" />
    </svg>
  );
}

/** Mark + lowercase "manasites" in Sora 600: the primary lockup. */
export function BrandLockup({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span className={`mm-lockup${className ? ` ${className}` : ''}`}>
      <BrandMark size={size} />
      <span className="mm-lockup__word">manasites</span>
    </span>
  );
}

/** The left half of the sign-in and first-run screens: the mark inside registration corners, a ruler
 *  with the 92% target, and a two-line caption. Decorative only (aria-hidden). */
export function BrandAside({ title, line }: { title: string; line: string }) {
  return (
    <aside className="ob-aside mm-aside" aria-hidden>
      <div className="mm-aside__frame mm-corners"><BrandMark size={88} /></div>
      <div className="mm-aside__ruler"><span className="mm-aside__fill" /><b>92%</b></div>
      <div className="ob-aside__caption"><b>{title}</b><span>{line}</span></div>
      <p className="mm-aside__tag">Measure. Rebuild. Match.</p>
    </aside>
  );
}

/** The name in running text and titles. */
export const PRODUCT_NAME = 'Manasites';
