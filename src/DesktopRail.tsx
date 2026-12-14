// The desktop app's side rail, in the web app's look (owner 2026-12-10: "this side bar also old design").
// The same parts as the web rail (hosted/WorkspaceRail.tsx, styles: hosted/clean.css "Side rail"):
// the logo row with the fold button, tooltips, the sliding highlight, small group names and the account
// at the bottom. Desktop extras: the "New build" button under the logo, the AI engine item (opens the AI
// engine page: engine/EnginePage.tsx; no pop-up since 2026-12-13) and the app version line. Phones and narrow windows keep the bottom tabs (Sidebar.tsx).
// 2026-12-13 (owner notes): one account menu (the chip: e-mail, plan, theme, "Sign out of this
// computer"; no rows under it), the Connections page's parts spread over the rail (Stores with its count,
// the version line) and Settings, the fold button inside the rail.
// 2026-12-15 (owner: "take out the name from this, and make a separate profile page"): the bottom shows
// only the round initial; it opens the Profile page (profile/ProfilePage.tsx), which holds what the
// account menu held (e-mail, plan, Online / Offline, Sign out). White / Dark: Settings → General.
import type { ReactNode } from 'react';
import { Moon, Plus, Sun } from 'lucide-react';
import { EngineRailItem } from './engine/EngineRailItem';
import { useRail } from './rail/useRail';
import { RailHead } from './rail/RailHead';
import { VersionLine } from './rail/VersionLine';
import { storeCountText, useStoreCount } from './rail/account';
import { initialOf } from './profile/ProfilePage';
import type { NavEntry } from './Sidebar';

const RAIL_KEY = 'manasites-rail';

export interface DesktopRailGroup { label: string; entries: Array<NavEntry | 'engine'> }

export function DesktopRail({ groups, openPage, dark, onToggleTheme, newBuild, account, engine, profile }: {
  groups: DesktopRailGroup[];
  /** What changes the open page: the highlight measures again. */
  openPage: string;
  dark: boolean;
  onToggleTheme: () => void;
  newBuild: { onSelect: () => void; active: boolean };
  /** The Manasites account this computer is signed in with; null: no account (developer copies). */
  account: { email: string; plan: string | null; offline: boolean } | null;
  /** The AI engine item: opens the AI engine page. */
  engine?: { onSelect: () => void; active: boolean };
  /** The round initial at the bottom: opens the Profile page. */
  profile?: { onSelect: () => void; active: boolean };
}) {
  const { collapsed, toggle, tip, rail, nav, hint, showHint, hideHint, pill } = useRail(RAIL_KEY, [openPage]);
  // The Stores item shows how many stores there are ("Stores 3").
  const storeCount = storeCountText(useStoreCount(openPage));
  const item = (raw: NavEntry): ReactNode => {
    const entry = raw.id === 'stores' ? { ...raw, count: storeCount } : raw;
    const Icon = entry.icon;
    return (
      <button key={entry.id} type="button" className="cs-rail__item" aria-current={entry.active ? 'page' : undefined} onClick={entry.onSelect}
        aria-label={entry.count ? `${entry.label}, ${entry.count}` : undefined} data-tip={tip(entry.count ? `${entry.label} ${entry.count}` : entry.label)}>
        <Icon aria-hidden strokeWidth={1.8} /><span>{entry.label}</span>{entry.count && <small className="cs-rail__count" aria-hidden>{entry.count}</small>}
      </button>
    );
  };
  const themeLabel = dark ? 'White theme' : 'Dark theme';
  return (
    <aside ref={rail} className={`cs-rail${collapsed ? ' is-collapsed' : ''}`} aria-label="Main menu"
      onMouseOver={showHint} onFocus={showHint} onMouseLeave={hideHint} onBlur={hideHint}>
      <RailHead collapsed={collapsed} toggle={toggle} tip={tip} />
      <button type="button" className={`cs-rail__new${newBuild.active ? ' is-active' : ''}`} aria-current={newBuild.active ? 'page' : undefined}
        onClick={newBuild.onSelect} data-tip={tip('New build')}>
        <Plus aria-hidden strokeWidth={2.2} /><span>New build</span>
      </button>
      <nav ref={nav} className="cs-rail__nav" aria-label="Primary">
        {pill && <span className={`cs-rail__pill${pill.ready ? ' is-ready' : ''}`} aria-hidden style={{ transform: `translateY(${pill.top}px)`, height: pill.height }} />}
        {groups.map((group) => [
          <p key={`label-${group.label}`}>{group.label}</p>,
          ...group.entries.map((entry) => (entry === 'engine' ? <EngineRailItem key="engine" tip={tip('AI engine')} active={engine?.active} onSelect={engine?.onSelect} /> : item(entry))),
        ])}
      </nav>
      <div className="cs-rail__foot">
        {/* "Version 1.0.12 · Up to date"; lime "Update to 1.0.13" when one is found (owner 2026-12-13). */}
        <VersionLine tip={tip} />
        {account ? (
          <div className="cs-rail__me">
            {/* A rail row like the others: the small round initial and "Profile" (no name or e-mail;
                owner 2026-12-15). It opens the Profile page. An amber dot: offline. Folded: the initial only. */}
            <button type="button" className="cs-rail__row cs-rail__profile" onClick={profile?.onSelect} aria-current={profile?.active ? 'page' : undefined}
              aria-label={`Profile: ${account.email}${account.offline ? ' (offline)' : ''}`} data-tip={tip('Profile')} data-testid="rail-profile">
              <i className="cs-rail__face" aria-hidden>{initialOf(account.email)}{account.offline && <b />}</i><span>Profile</span>
            </button>
          </div>
        ) : (
          // Developer copies have no account, so no account menu: the theme keeps its own row.
          <button type="button" className="cs-rail__row" onClick={onToggleTheme} aria-label={dark ? 'Switch to the white theme' : 'Switch to the dark theme'} data-tip={tip(themeLabel)}>
            {dark ? <Sun aria-hidden strokeWidth={1.8} /> : <Moon aria-hidden strokeWidth={1.8} />}<span>{themeLabel}</span>
          </button>
        )}
      </div>
      {hint && <span className={`cs-rail__tip${hint.on ? ' is-on' : ''}${hint.moving ? ' is-moving' : ''}`} aria-hidden style={{ top: hint.top }}>{hint.text}</span>}
    </aside>
  );
}
