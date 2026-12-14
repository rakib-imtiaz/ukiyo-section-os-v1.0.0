// SIDEBAR — the Manasites rail (Matchmark design 04): the lockup, a WORKSPACE group and a SETTINGS
// group, the dark-mode switch and the "New build" button at the bottom. On a phone the rail is
// hidden and MobileTabBar (bottom tabs + More) takes over. Server health lives in the top-bar status
// pill (useHealth below). The desktop app and the web app share this rail with their own items.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Moon, MoreHorizontal, Plus, Sun, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BrandLockup } from './brand/Logo';

export interface SidebarNavItem<V extends string> {
  id: V;
  label: string;
  icon: LucideIcon;
}

/** One rail or tab entry: a link (web app: every page is a history entry) or a button.
 *  count: a number shown at the end of a side-rail item ("Stores 3"; rail/account.ts storeCountText). */
export interface NavEntry { id: string; label: string; icon: LucideIcon; active?: boolean; href?: string; onSelect?: () => void; count?: string | null }
/** A rail group. An entry can also be a ready-made node (the desktop's AI engine card). */
export interface NavGroup { label: string; entries: Array<NavEntry | { key: string; node: ReactNode }> }

interface Health { ok: boolean; version: string; database: string; uptimeSec: number; cloud?: { required: boolean; signedIn: boolean; offline: boolean } }

/** Live server health for the top-bar status pill — polls every 30s, pauses when hidden.
 *  cloudOffline: a desktop build that needs the Manasites servers can't reach them (builds wait). */
export function useHealth() {
  const [health, setHealth] = useState<Health | null>(null);
  const [state, setState] = useState<'checking' | 'online' | 'offline'>('checking');
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const response = await fetch('/api/health');
        if (!alive) return;
        if (response.ok) { setHealth(await response.json() as Health); setState('online'); }
        else setState('offline');
      } catch { if (alive) setState('offline'); }
    };
    void tick();
    const timer = setInterval(() => { if (!document.hidden) void tick(); }, 30_000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  return { health, state, cloudOffline: state === 'online' && Boolean(health?.cloud?.required && health.cloud.offline) };
}

function Entry({ entry, className = 'mm-nav__item' }: { entry: NavEntry; className?: string }) {
  const Icon = entry.icon;
  const body = <><Icon size={18} strokeWidth={1.7} aria-hidden /><span>{entry.label}</span></>;
  const cls = `${className}${entry.active ? ' is-active' : ''}`;
  return entry.href
    ? <a href={entry.href} className={cls} aria-current={entry.active ? 'page' : undefined} onClick={entry.onSelect}>{body}</a>
    : <button type="button" className={cls} aria-current={entry.active ? 'page' : undefined} onClick={entry.onSelect}>{body}</button>;
}

function ThemeSwitch({ dark, onToggle, className = 'mm-nav__item mm-theme' }: { dark: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" className={className} onClick={onToggle}>
      {dark ? <Moon size={18} strokeWidth={1.7} aria-hidden /> : <Sun size={18} strokeWidth={1.7} aria-hidden />}
      <span>Dark mode</span>
      <i className={`gs-switch${dark ? ' is-on' : ''}`} aria-hidden><b /></i>
    </button>
  );
}

export default function Sidebar({ groups, dark, onToggleTheme, newBuild, className }: {
  groups: NavGroup[];
  dark: boolean;
  onToggleTheme: () => void;
  /** The rail's main action. `active` while the wizard is open. */
  newBuild?: { href?: string; onSelect?: () => void; active?: boolean; label?: string };
  className?: string;
}) {
  const newBody = <><Plus size={18} strokeWidth={2.2} aria-hidden /><span>{newBuild?.label ?? 'New build'}</span></>;
  return (
    <aside className={`mm-side${className ? ` ${className}` : ''}`}>
      <div className="mm-side__brand"><BrandLockup size={30} /></div>
      <nav className="mm-side__nav" aria-label="Primary">
        {groups.map((group) => (
          <div key={group.label} className="mm-side__group" role="group" aria-label={group.label}>
            {group.label && <p className="mm-side__label" aria-hidden>{group.label}</p>}
            {group.entries.map((entry) => ('node' in entry ? <div key={entry.key} className="mm-side__node">{entry.node}</div> : <Entry key={entry.id} entry={entry} />))}
          </div>
        ))}
      </nav>
      <div className="mm-side__bottom">
        <ThemeSwitch dark={dark} onToggle={onToggleTheme} />
        {newBuild && (newBuild.href
          ? <a href={newBuild.href} className={`mm-side__new gbtn gbtn--primary${newBuild.active ? ' is-active' : ''}`} aria-current={newBuild.active ? 'page' : undefined} onClick={newBuild.onSelect}>{newBody}</a>
          : <button type="button" className={`mm-side__new gbtn gbtn--primary${newBuild.active ? ' is-active' : ''}`} aria-current={newBuild.active ? 'page' : undefined} onClick={newBuild.onSelect}>{newBody}</button>)}
      </div>
    </aside>
  );
}

/** Phone: bottom tabs (two each side of the New build button) and a More sheet for the rest. */
export function MobileTabBar({ tabs, more, dark, onToggleTheme, newBuild, moreExtra }: {
  tabs: [NavEntry, NavEntry, NavEntry];
  more: NavEntry[];
  dark: boolean;
  onToggleTheme: () => void;
  newBuild: { href?: string; onSelect?: () => void; active?: boolean; label?: string };
  moreExtra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const moreActive = more.some((entry) => entry.active);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    requestAnimationFrame(() => sheet.current?.querySelector<HTMLElement>('a, button')?.focus());
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const close = (entry: NavEntry): NavEntry => ({ ...entry, onSelect: () => { setOpen(false); entry.onSelect?.(); } });
  const plus = <><span className="mm-tabs__plus" aria-hidden><Plus size={22} strokeWidth={2.4} /></span><span>{newBuild.label ?? 'New build'}</span></>;
  return (
    <>
      <nav className="mm-tabs" aria-label="Primary">
        <Entry entry={tabs[0]} className="mm-tabs__item" />
        <Entry entry={tabs[1]} className="mm-tabs__item" />
        {newBuild.href
          ? <a href={newBuild.href} className={`mm-tabs__item mm-tabs__new${newBuild.active ? ' is-active' : ''}`} onClick={newBuild.onSelect}>{plus}</a>
          : <button type="button" className={`mm-tabs__item mm-tabs__new${newBuild.active ? ' is-active' : ''}`} onClick={newBuild.onSelect}>{plus}</button>}
        <Entry entry={tabs[2]} className="mm-tabs__item" />
        <button type="button" className={`mm-tabs__item${moreActive || open ? ' is-active' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}>
          <MoreHorizontal size={18} strokeWidth={1.7} aria-hidden /><span>More</span>
        </button>
      </nav>
      {open && (
        <div className="mm-more" onClick={() => setOpen(false)}>
          <div ref={sheet} className="mm-more__sheet" role="dialog" aria-modal="true" aria-label="More" onClick={(event) => event.stopPropagation()}>
            <div className="mm-more__head"><b>More</b><button type="button" className="mm-more__close" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button></div>
            {more.map((entry) => <Entry key={entry.id} entry={close(entry)} />)}
            {moreExtra}
            <ThemeSwitch dark={dark} onToggle={onToggleTheme} />
          </div>
        </div>
      )}
    </>
  );
}
