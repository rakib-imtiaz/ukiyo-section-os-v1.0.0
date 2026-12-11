// The customer pages' side rail (Builds home v2, 2026-12-07; owner: "where are the side bars gone?").
// Wide screens only: phones keep the top bar and the bottom tabs (HostedNav.tsx). The admin console
// keeps its own rail (Sidebar.tsx). Styles: clean.css, "Side rail".
// 2026-12-08 (owner: "signout button hard to reach", "collapsebar for the sidebar"): a Sign out row, and a
// handle on the rail's edge that folds it to its icons (68 px). The icons stay in place; only the words fade.
// The choice is kept in this browser.
import { ChevronLeft, LogOut, Moon, Sun, WifiOff } from 'lucide-react';
import { BrandLockup, BrandMark } from '../brand/Logo';
import { useRail } from '../rail/useRail';
import type { CreditRequest, HostedCredits } from './api';
import { CreditsPill } from './CreditsPill';
import { AccountMenu, customerLinks, type HostedRole } from './HostedNav';
import { EmailLines } from './EmailLines';
import type { HostedView } from './mode';

const RAIL_KEY = 'manasites-rail';

export function WorkspaceRail({ view, role, roleLabel, email, demo, reconnecting, credits, holds, request, dark, onToggleTheme, onOpenSettings, onChanged, onSignOut }: {
  view: HostedView; role: HostedRole; roleLabel: string | null; email?: string; demo: boolean; reconnecting: boolean;
  credits: HostedCredits | undefined; holds: { count: number; usd: number; spentUsd?: number } | undefined; request: CreditRequest | null | undefined;
  dark: boolean; onToggleTheme: () => void; onOpenSettings: () => void; onChanged: () => void; onSignOut: () => void;
}) {
  // Fold, tooltips and the sliding highlight: shared with the desktop app's rail (rail/useRail.ts).
  const { collapsed, toggle, tip, rail, nav, hint, showHint, hideHint, pill } = useRail(RAIL_KEY, [view, role]);
  const { builds, stores, settings, consoleLinks } = customerLinks(view, role);
  const usage = consoleLinks.find((entry) => entry.id === 'usage');
  const admin = consoleLinks.find((entry) => entry.id === 'admin');
  const link = (entry: typeof builds, current = entry.active) => {
    const Icon = entry.icon;
    return <a key={entry.id} href={entry.href} aria-current={current ? 'page' : undefined} data-tip={tip(entry.label)}><Icon aria-hidden strokeWidth={1.8} /><span>{entry.label}</span></a>;
  };
  const themeLabel = dark ? 'White theme' : 'Dark theme';
  return (
    <aside ref={rail} className={`cs-rail${collapsed ? ' is-collapsed' : ''}`} aria-label="Main menu"
      onMouseOver={showHint} onFocus={showHint} onMouseLeave={hideHint} onBlur={hideHint}>
      <button type="button" className="cs-rail__toggle" onClick={toggle} aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
        <ChevronLeft aria-hidden strokeWidth={2.2} />
      </button>
      <a className="cs-rail__brand" href="#builds" aria-label="Manasites, Builds"><BrandLockup size={24} /><BrandMark size={24} className="cs-rail__mark" /></a>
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
        {link(stores)}
        <p>Account</p>
        {usage && link(usage)}
        {link(settings)}
        {admin && <><p>Admin</p>{link({ ...admin, label: 'Admin console' })}</>}
      </nav>
      <div className="cs-rail__foot">
        {reconnecting && <span className="glass-pill hosted-offline" role="status" title="Your builds keep running. This page reconnects by itself."><WifiOff size={14} /> Reconnecting…</span>}
        <CreditsPill variant="card" compact={collapsed} credits={credits} holds={holds} request={request} dark={dark} onOpenSettings={onOpenSettings} onChanged={onChanged} />
        <div className="cs-rail__me">
          {/* Owner 2026-12-09: "any length of email", "is it looking professional at all?". The whole row opens
              the account menu; the e-mail shows as name + "@domain" (EmailLines). The role is the tag at the top. */}
          <AccountMenu email={email} onSignOut={onSignOut} label={<span className="cs-rail__who">{email ? <EmailLines email={email} glide /> : <b>Signed in</b>}</span>} />
        </div>
        <div className="cs-rail__rows">
          <button type="button" className="cs-rail__row" onClick={onToggleTheme} aria-label={dark ? 'Switch to the white theme' : 'Switch to the dark theme'} data-tip={tip(themeLabel)}>
            {dark ? <Sun aria-hidden strokeWidth={1.8} /> : <Moon aria-hidden strokeWidth={1.8} />}<span>{themeLabel}</span>
          </button>
          <button type="button" className="cs-rail__row cs-rail__out" onClick={onSignOut} data-tip={tip('Sign out')}>
            <LogOut aria-hidden strokeWidth={1.8} /><span>Sign out</span>
          </button>
        </div>
      </div>
      {hint && <span className={`cs-rail__tip${hint.on ? ' is-on' : ''}${hint.moving ? ' is-moving' : ''}`} aria-hidden style={{ top: hint.top }}>{hint.text}</span>}
    </aside>
  );
}
