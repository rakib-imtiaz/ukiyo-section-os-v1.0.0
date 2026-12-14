// The top row of the side rail (web: hosted/WorkspaceRail.tsx, desktop: DesktopRail.tsx): the logo and
// the fold button, both inside the rail (owner 2026-12-13: "the rail's fold button is cut in half"; it
// hung 13 px outside the rail, under the top bar). Open: a small button at the right end of the row.
// Folded: the button lies over the "m." logo; pointing at it shows "›", and a click opens the rail.
// One button, so keyboard and screen readers find it in both states. Styles: hosted/clean.css "Rail head".
import { ChevronLeft } from 'lucide-react';
import { BrandLockup, BrandMark } from '../brand/Logo';

export function RailHead({ collapsed, toggle, tip, href, label }: {
  collapsed: boolean; toggle: () => void; tip: (label: string) => string | undefined;
  /** The web app: the logo is a link (to Builds). Folded, the button lies over it, so it leaves the tab order. */
  href?: string; label?: string;
}) {
  const logo = <><BrandLockup size={24} /><BrandMark size={24} className="cs-rail__mark" /></>;
  return (
    <div className="cs-rail__head">
      {href
        ? <a className="cs-rail__brand" href={href} aria-label={label} tabIndex={collapsed ? -1 : undefined} aria-hidden={collapsed || undefined}>{logo}</a>
        : <span className="cs-rail__brand">{logo}</span>}
      <button type="button" className="cs-rail__toggle" onClick={toggle} aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'} title={collapsed ? undefined : 'Collapse menu'} data-tip={tip('Expand menu')}>
        <ChevronLeft aria-hidden strokeWidth={2.2} />
      </button>
    </div>
  );
}
