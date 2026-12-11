// The desktop app's side rail, in the web app's look (owner 2026-12-10: "this side bar also old design").
// The same parts as the web rail (hosted/WorkspaceRail.tsx, styles: hosted/clean.css "Side rail"):
// the fold handle with tooltips, the sliding highlight, small group names, the account at the bottom and
// a theme row. Desktop extras: the "New build" button under the logo, the AI engine row (opens its
// panel) and "Sign out of this computer". Phones and narrow windows keep the bottom tabs (Sidebar.tsx).
import type { ReactNode } from 'react';
import { ChevronLeft, CircleArrowDown, LogOut, Moon, Plus, RotateCw, Sun } from 'lucide-react';
import { BrandLockup, BrandMark } from './brand/Logo';
import { useAppUpdate } from './app-update';
import { desktopBridge } from './desktop-bridge';
import { EngineCard } from './EngineCard';
import { AccountMenu } from './hosted/HostedNav';
import { EmailLines } from './hosted/EmailLines';
import { useRail } from './rail/useRail';
import type { NavEntry } from './Sidebar';

const RAIL_KEY = 'manasites-rail';

export interface DesktopRailGroup { label: string; entries: Array<NavEntry | 'engine'> }

export function DesktopRail({ groups, openPage, dark, onToggleTheme, newBuild, email, onOpenSettings }: {
  groups: DesktopRailGroup[];
  /** What changes the open page: the highlight measures again. */
  openPage: string;
  dark: boolean;
  onToggleTheme: () => void;
  newBuild: { onSelect: () => void; active: boolean };
  /** The Manasites account this computer is signed in with; null: no account (developer copies). */
  email: string | null;
  onOpenSettings: () => void;
}) {
  const { collapsed, toggle, tip, rail, nav, hint, showHint, hideHint, pill } = useRail(RAIL_KEY, [openPage]);
  // Apps before 1.0.12 have no sign-out call: then the row is left out (Help → Sign out of this PC still works).
  const signOut = email && desktopBridge?.signOut ? () => void desktopBridge?.signOut?.() : null;
  const item = (entry: NavEntry): ReactNode => {
    const Icon = entry.icon;
    return (
      <button key={entry.id} type="button" className="cs-rail__item" aria-current={entry.active ? 'page' : undefined} onClick={entry.onSelect} data-tip={tip(entry.label)}>
        <Icon aria-hidden strokeWidth={1.8} /><span>{entry.label}</span>
      </button>
    );
  };
  const themeLabel = dark ? 'White theme' : 'Dark theme';
  // A new version found, downloading or ready (owner 2026-12-11: "a button for check updates").
  const update = useAppUpdate();
  const updateRow = update?.view.rail ?? null;
  return (
    <aside ref={rail} className={`cs-rail${collapsed ? ' is-collapsed' : ''}`} aria-label="Main menu"
      onMouseOver={showHint} onFocus={showHint} onMouseLeave={hideHint} onBlur={hideHint}>
      <button type="button" className="cs-rail__toggle" onClick={toggle} aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'} title={collapsed ? 'Expand menu' : 'Collapse menu'}>
        <ChevronLeft aria-hidden strokeWidth={2.2} />
      </button>
      <span className="cs-rail__brand"><BrandLockup size={24} /><BrandMark size={24} className="cs-rail__mark" /></span>
      <button type="button" className={`cs-rail__new${newBuild.active ? ' is-active' : ''}`} aria-current={newBuild.active ? 'page' : undefined}
        onClick={newBuild.onSelect} data-tip={tip('New build')}>
        <Plus aria-hidden strokeWidth={2.2} /><span>New build</span>
      </button>
      <nav ref={nav} className="cs-rail__nav" aria-label="Primary">
        {pill && <span className={`cs-rail__pill${pill.ready ? ' is-ready' : ''}`} aria-hidden style={{ transform: `translateY(${pill.top}px)`, height: pill.height }} />}
        {groups.map((group) => [
          <p key={`label-${group.label}`}>{group.label}</p>,
          ...group.entries.map((entry) => (entry === 'engine' ? <EngineCard key="engine" rail={{ tip: tip('AI engine') }} /> : item(entry))),
        ])}
      </nav>
      <div className="cs-rail__foot">
        {email && (
          <div className="cs-rail__me">
            <AccountMenu email={email} onSignOut={signOut ?? onOpenSettings} signOutLabel={signOut ? 'Sign out of this computer' : 'Account and sign-out'}
              onOpenSettings={onOpenSettings} label={<span className="cs-rail__who"><EmailLines email={email} glide /></span>} />
          </div>
        )}
        <div className="cs-rail__rows">
          {update && updateRow && (
            <button type="button" className={`cs-rail__row cs-rail__update${updateRow.action ? '' : ' is-busy'}`} aria-disabled={!updateRow.action}
              onClick={() => update.run(updateRow.action)} data-tip={tip(updateRow.label)} aria-live="polite">
              {update.state.kind === 'ready' ? <RotateCw aria-hidden strokeWidth={1.8} /> : <CircleArrowDown aria-hidden strokeWidth={1.8} />}<span>{updateRow.label}</span>
            </button>
          )}
          <button type="button" className="cs-rail__row" onClick={onToggleTheme} aria-label={dark ? 'Switch to the white theme' : 'Switch to the dark theme'} data-tip={tip(themeLabel)}>
            {dark ? <Sun aria-hidden strokeWidth={1.8} /> : <Moon aria-hidden strokeWidth={1.8} />}<span>{themeLabel}</span>
          </button>
          {signOut && (
            <button type="button" className="cs-rail__row cs-rail__out" onClick={signOut} data-tip={tip('Sign out')}>
              <LogOut aria-hidden strokeWidth={1.8} /><span>Sign out</span>
            </button>
          )}
        </div>
      </div>
      {hint && <span className={`cs-rail__tip${hint.on ? ' is-on' : ''}${hint.moving ? ' is-moving' : ''}`} aria-hidden style={{ top: hint.top }}>{hint.text}</span>}
    </aside>
  );
}
