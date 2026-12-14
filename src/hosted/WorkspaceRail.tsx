// The customer pages' side rail (Builds home v2, 2026-12-07; owner: "where are the side bars gone?").
// Wide screens only: phones keep the top bar and the bottom tabs (HostedNav.tsx). The admin console
// keeps its own rail (Sidebar.tsx). Styles: clean.css, "Side rail".
// 2026-12-08 (owner: "collapsebar for the sidebar"): the rail folds to its icons (68 px). The icons stay
// in place; only the words fade. The choice is kept in this browser.
// 2026-12-13 (owner notes, same as the desktop rail): Stores with its count, the fold button inside the rail.
// 2026-12-15 (owner: the desktop changes "clickable for the web app also"): the bottom is a Profile row
// (the round initial + "Profile", no e-mail) that opens the Profile page (#profile: e-mail, plan, Sign
// out). The theme switch is in Settings → Look. Phones keep the account menu in the top bar.
import { WifiOff } from 'lucide-react';
import { useRail } from '../rail/useRail';
import { RailHead } from '../rail/RailHead';
import { storeCountText, useStoreCount } from '../rail/account';
import type { CreditRequest, HostedCredits } from './api';
import { CreditsPill } from './CreditsPill';
import { customerLinks, type HostedRole } from './HostedNav';
import { initialOf } from '../profile/ProfilePage';
import type { HostedView } from './mode';

const RAIL_KEY = 'manasites-rail';

export function WorkspaceRail({ view, role, roleLabel, email, demo, reconnecting, credits, holds, request, dark, onOpenSettings, onChanged }: {
  view: HostedView; role: HostedRole; roleLabel: string | null; email?: string; demo: boolean; reconnecting: boolean;
  credits: HostedCredits | undefined; holds: { count: number; usd: number; spentUsd?: number } | undefined; request: CreditRequest | null | undefined;
  dark: boolean; onOpenSettings: () => void; onChanged: () => void;
}) {
  // Fold, tooltips and the sliding highlight: shared with the desktop app's rail (rail/useRail.ts).
  const { collapsed, toggle, tip, rail, nav, hint, showHint, hideHint, pill } = useRail(RAIL_KEY, [view, role]);
  const { builds, stores, settings, consoleLinks } = customerLinks(view, role);
  const storeCount = storeCountText(useStoreCount(view));
  const usage = consoleLinks.find((entry) => entry.id === 'usage');
  const admin = consoleLinks.find((entry) => entry.id === 'admin');
  const link = (entry: typeof builds, current = entry.active, count: string | null = null) => {
    const Icon = entry.icon;
    return (
      <a key={entry.id} href={entry.href} aria-current={current ? 'page' : undefined} aria-label={count ? `${entry.label}, ${count}` : undefined} data-tip={tip(count ? `${entry.label} ${count}` : entry.label)}>
        <Icon aria-hidden strokeWidth={1.8} /><span>{entry.label}</span>{count && <small className="cs-rail__count" aria-hidden>{count}</small>}
      </a>
    );
  };
  return (
    <aside ref={rail} className={`cs-rail${collapsed ? ' is-collapsed' : ''}`} aria-label="Main menu"
      onMouseOver={showHint} onFocus={showHint} onMouseLeave={hideHint} onBlur={hideHint}>
      <RailHead collapsed={collapsed} toggle={toggle} tip={tip} href="#builds" label="Manasites, Builds" />
      {(demo || roleLabel) && (
        <div className="cs-rail__tags">
          {demo && <span className="glass-pill hosted-demo" title="No Shopify store is contacted and the AI is a scripted stand-in">Local demo</span>}
          {roleLabel && <span className="glass-pill hosted-role" title="Your role in the admin console">{roleLabel}</span>}
        </div>
      )}
      <nav ref={nav} className="cs-rail__nav" aria-label="Primary">
        {pill && <span className={`cs-rail__pill${pill.ready ? ' is-ready' : ''}`} aria-hidden style={{ transform: `translateY(${pill.top}px)`, height: pill.height }} />}
        <p>Workspace</p>
        {link(builds, builds.active || view === 'new')}
        {link(stores, stores.active, storeCount)}
        <p>Settings</p>
        {usage && link(usage)}
        {link(settings)}
        {admin && <><p>Admin</p>{link({ ...admin, label: 'Admin console' })}</>}
      </nav>
      <div className="cs-rail__foot">
        {reconnecting && <span className="glass-pill hosted-offline" role="status" title="Your builds keep running. This page reconnects by itself."><WifiOff size={14} /> Reconnecting…</span>}
        <CreditsPill variant="card" compact={collapsed} credits={credits} holds={holds} request={request} dark={dark} onOpenSettings={onOpenSettings} onChanged={onChanged} />
        <div className="cs-rail__me">
          {/* The same row as the desktop rail's (profile.css): the initial and "Profile"; the page has the rest. */}
          <a className="cs-rail__row cs-rail__profile" href="#profile" aria-current={view === 'profile' ? 'page' : undefined}
            aria-label={`Profile: ${email ?? 'signed in'}${reconnecting ? ' (reconnecting)' : ''}`} data-tip={tip('Profile')} data-testid="rail-profile">
            <i className="cs-rail__face" aria-hidden>{initialOf(email)}{reconnecting && <b />}</i><span>Profile</span>
          </a>
        </div>
      </div>
      {hint && <span className={`cs-rail__tip${hint.on ? ' is-on' : ''}${hint.moving ? ' is-moving' : ''}`} aria-hidden style={{ top: hint.top }}>{hint.text}</span>}
    </aside>
  );
}
