// The top row of the side rail (web: hosted/WorkspaceRail.tsx, desktop: DesktopRail.tsx): the logo and
// the fold button, both inside the rail (owner 2026-12-13: "the rail's fold button is cut in half"; it
// hung 13 px outside the rail, under the top bar). Open: a small button at the right end of the row.
// Folded: the "m." logo on top and the button under it, always visible (owner 2026-12-15: "no one will
// ever guess" that pointing at the logo shows the expand button). The side-panel icon says what it does.
// One button, so keyboard and screen readers find it in both states. Styles: hosted/clean.css "Rail head".
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { BrandLockup, BrandMark } from '../brand/Logo';

export function RailHead({ collapsed, toggle, tip, href, label }: {
  collapsed: boolean; toggle: () => void; tip: (label: string) => string | undefined;
  /** The web app: the logo is a link (to Builds), in both states. */
  href?: string; label?: string;
}) {
  const logo = <><BrandLockup size={24} /><BrandMark size={24} className="cs-rail__mark" /></>;
  return (
    <div className="cs-rail__head">
      {href
        ? <a className="cs-rail__brand" href={href} aria-label={label}>{logo}</a>
        : <span className="cs-rail__brand">{logo}</span>}
      <button type="button" className="cs-rail__toggle" onClick={toggle} aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'} title={collapsed ? undefined : 'Collapse menu'} data-tip={tip('Expand menu')}>
        {collapsed ? <PanelLeftOpen aria-hidden strokeWidth={1.8} /> : <PanelLeftClose aria-hidden strokeWidth={1.8} />}
      </button>
    </div>
  );
}
