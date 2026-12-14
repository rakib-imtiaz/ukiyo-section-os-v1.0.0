// The customer pages' side rail (Builds home v2, 2026-12-07; owner: "where are the side bars gone?").
// Wide screens only: phones keep the top bar and the bottom tabs (HostedNav.tsx). The admin console
// keeps its own rail (Sidebar.tsx). Styles: clean.css, "Side rail".
// 2026-12-08 (owner: "collapsebar for the sidebar"): the rail folds to its icons (68 px). The icons stay
// in place; only the words fade. The choice is kept in this browser.
// 2026-12-13 (owner notes, same as the desktop rail): one account menu (the chip at the bottom: e-mail,
// plan, theme, Sign out; no rows under it), Stores with its count, the fold button inside the rail.
import { WifiOff } from 'lucide-react';
import { useRail } from '../rail/useRail';
import { RailHead } from '../rail/RailHead';
import { planName, storeCountText, useStoreCount } from '../rail/account';
import type { CreditRequest, HostedCredits } from './api';
import { CreditsPill } from './CreditsPill';
import { AccountMenu, customerLinks, type HostedRole } from './HostedNav';
import { EmailLines } from './EmailLines';
import type { HostedView } from './mode';

const RAIL_KEY = 'manasites-rail';

export function WorkspaceRail({ view, role, roleLabel, email, plan, demo, reconnecting, credits, holds, request, dark, onToggleTheme, onOpenSettings, onChanged, onSignOut }: {
  view: HostedView; role: HostedRole; roleLabel: string | null; email?: string; plan?: string | null; demo: boolean; reconnecting: boolean;
  credits: HostedCredits | undefined; holds: { count: number; usd: number; spentUsd?: number } | undefined; request: CreditRequest | null | undefined;
  dark: boolean; onToggleTheme: () => void; onOpenSettings: () => void; onChanged: () => void; onSignOut: () => void;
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
          {/* Owner 2026-12-09: "any length of email". The whole row opens the one account menu (e-mail,
              plan, theme, Sign out); the e-mail shows as name + "@domain" (EmailLines). */}
          <AccountMenu email={email} plan={planName(plan)} dark={dark} onToggleTheme={onToggleTheme} onSignOut={onSignOut}
            label={<span className="cs-rail__who">{email ? <EmailLines email={email} glide /> : <b>Signed in</b>}</span>} />
        </div>
      </div>
      {hint && <span className={`cs-rail__tip${hint.on ? ' is-on' : ''}${hint.moving ? ' is-moving' : ''}`} aria-hidden style={{ top: hint.top }}>{hint.text}</span>}
    </aside>
  );
}
