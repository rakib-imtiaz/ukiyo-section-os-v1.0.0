import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './theme.css';
import { ToastProvider, useToast } from './ui';
import { api, usePoll } from './api';
import { Dashboard } from './Dashboard';
import { NewJobWizard } from './NewJobWizard';
import { JobDetail } from './JobDetail';
import { SettingsPanel } from './SettingsPanel';
import { STATUS_META, TERMINAL, type FactorySettings, type Job } from './types';
import { brand } from '../hosted/mode';

/** Views the factory surface can hand off to (terminal "open here", browser compare). */
export type FactoryNavigate = (view: 'terminal' | 'browser') => void;
export type FactoryTab = 'dashboard' | 'new' | 'settings';

/** The factory surface is driven by the app sidebar: Builds → dashboard, "Build a new store" →
 *  new, Settings → settings. It no longer draws its own brand bar or tab strip. */
function FactoryInner({ onNavigate, tab, onTabChange, focusJobId, banner, settingsTop, look }: {
  onNavigate?: FactoryNavigate; tab: FactoryTab; onTabChange: (tab: FactoryTab) => void; focusJobId?: string | null; banner?: ReactNode; settingsTop?: ReactNode; look?: SettingsLook;
}) {
  const toast = useToast();
  const [openJobId, setOpenJobId] = useState<string | null>(focusJobId ?? null);
  // A build opens as its own page (owner 2026-12-09; the desktop app too since the same day), with its
  // own entry in the address bar: Back, or Builds in the side rail, returns to the list at the place it was left.
  const listScroll = useRef<{ box: HTMLElement | null; top: number }>({ box: null, top: 0 });
  const scrollBox = () => { let node = document.querySelector<HTMLElement>('.glass-page')?.parentElement ?? null; while (node && !(node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY))) node = node.parentElement; return node; };
  const openJob = (id: string) => {
    const box = scrollBox();
    listScroll.current = { box, top: box?.scrollTop ?? window.scrollY };
    setOpenJobId(id);
    // Opened from another page (the desktop app's Home): that entry becomes the list, so Back and
    // "All builds" come back to the builds, not to Home.
    if (!/^#builds(\/|$)/.test(window.location.hash)) window.history.replaceState(null, '', '#builds');
    // A link or reload is already at this address: no second entry (Back would need two presses).
    const target = `#builds/${encodeURIComponent(id)}`;
    if (window.location.hash !== target) window.history.pushState({ buildPage: id }, '', target);
    (box ?? window).scrollTo({ top: 0 });
  };
  // A build picked on another page (the desktop app's Home → its recent builds): open its page.
  // Before the browser draws, so the list doesn't show for a moment first.
  useLayoutEffect(() => { if (focusJobId) openJob(focusJobId); }, [focusJobId]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeJob = () => {
    void refresh(); // back on the list: its cards show the newest status at once
    if (window.history.state?.buildPage === openJobId) { window.history.back(); return; }
    setOpenJobId(null);
  };
  useEffect(() => {
    const onAddress = () => {
      const match = /^#builds\/([^/?#]+)/.exec(window.location.hash);
      setOpenJobId(match ? decodeURIComponent(match[1]) : null);
    };
    window.addEventListener('popstate', onAddress);
    window.addEventListener('hashchange', onAddress);
    return () => { window.removeEventListener('popstate', onAddress); window.removeEventListener('hashchange', onAddress); };
  }, []);
  // Back on the list: the place it was left, set before the browser draws the list (no animation
  // frame: Chrome pauses those in a background tab, and the list would stay at the page's place).
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (openJobId) { wasOpen.current = true; return; }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const { box, top } = listScroll.current;
    (box ?? window).scrollTo({ top });
  }, [openJobId]);
  const [defaults, setDefaults] = useState<FactorySettings | null>(null);
  const { data, loading, refresh } = usePoll(() => api.listJobs(), 3000);
  const previousStatuses = useRef(new Map<string, string>());

  useEffect(() => { void api.settings().then((response) => setDefaults(response.settings)).catch(() => {}); }, []);

  // Toast on meaningful state transitions (done, needs you, failed…)
  useEffect(() => {
    const jobs = data?.jobs ?? [];
    for (const job of jobs) {
      const previous = previousStatuses.current.get(job.id);
      if (previous && previous !== job.status) {
        const meta = STATUS_META[job.status];
        if (TERMINAL.includes(job.status) || job.status === 'blocked') {
          toast.push({
            title: `${job.name}: ${meta.label}`,
            detail: job.status_detail ?? undefined,
            variant: job.status === 'converged' ? 'success' : job.status === 'blocked' || job.status === 'exhausted' ? 'warning' : TERMINAL.includes(job.status) ? 'destructive' : 'default',
          });
        }
      }
      previousStatuses.current.set(job.id, job.status);
    }
  }, [data, toast]);

  const jobs: Job[] = data?.jobs ?? [];

  return (
    <div className="glass-page">
      <div key={tab} className="tab-panel flex w-full flex-col gap-6">
        {/* The Builds home draws its own headline and New build button (BuildsHome.tsx). */}
        {tab === 'dashboard' && (
          <div className={openJobId ? 'hidden' : 'contents'}>
            <Dashboard jobs={jobs} scheduler={data?.scheduler ?? null} loading={loading} refresh={refresh} onOpen={openJob} onNew={() => onTabChange('new')} banner={banner} />
          </div>
        )}
        {tab === 'dashboard' && openJobId && <JobDetail page jobId={openJobId} onClose={closeJob} onNavigate={onNavigate} onChanged={() => void refresh()} />}
        {tab === 'new' && <NewJobWizard defaults={defaults} onCreated={() => { onTabChange('dashboard'); refresh(); }} onCancel={() => onTabChange('dashboard')} onOpenBrowser={onNavigate ? () => onNavigate('browser') : undefined} />}
        {tab === 'settings' && (
          <>
            <div className="glass-heading"><div><h2>Settings</h2><p>How {brand()} builds, checks, and keeps things safe.</p></div></div>
            <SettingsPanel jobs={jobs} refreshFleet={refresh} general={settingsTop} look={look} />
          </>
        )}
      </div>
    </div>
  );
}

/** The White / Dark switch in Settings → General (the app shell owns the theme). */
export type SettingsLook = { dark: boolean; onChange: (dark: boolean) => void };

/** banner: shown on the dashboard under its heading (the web app's welcome card, src/hosted/WelcomeCard.tsx).
 *  settingsTop: shown in Settings → General (the desktop app's "This computer" rows, src/BuildFolderCard.tsx).
 *  look: Settings → General's White / Dark switch. */
export default function FactoryApp({ onNavigate, tab = 'dashboard', onTabChange, focusJobId, banner, settingsTop, look }: {
  onNavigate?: FactoryNavigate; tab?: FactoryTab; onTabChange?: (tab: FactoryTab) => void; focusJobId?: string | null; banner?: ReactNode; settingsTop?: ReactNode; look?: SettingsLook;
} = {}) {
  const initial = typeof localStorage !== 'undefined' && localStorage.getItem('factory-theme') === 'dark' ? 'dark' : 'light';
  const [localTab, setLocalTab] = useState<FactoryTab>(tab);
  useEffect(() => { setLocalTab(tab); }, [tab]);
  const changeTab = (next: FactoryTab) => { setLocalTab(next); onTabChange?.(next); };
  return (
    <div className="factory-root" data-theme={initial}>
      <ToastProvider>
        <FactoryInner onNavigate={onNavigate} tab={localTab} onTabChange={changeTab} focusJobId={focusJobId} banner={banner} settingsTop={settingsTop} look={look} />
      </ToastProvider>
    </div>
  );
}
