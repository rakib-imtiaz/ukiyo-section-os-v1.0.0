// The hosted web app: sign in → start a build → watch it → download the theme zip, or (optional) connect
// a store first and the build goes straight into it. Reuses the
// desktop's shell (the Manasites rail, Sidebar.tsx) and its factory screens (build list, wizard,
// build panel); adds its own rail items (real page links), the account header (email, credits,
// sign out), the store page and settings.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Moon, Sun, WifiOff } from 'lucide-react';
import FactoryApp from '../factory/FactoryApp';
import { applyFactoryTheme } from '../factory/applyTheme';
import { ToastProvider } from '../factory/ui';
import { clearWizardDraft } from '../factory/NewJobWizard';
import { BrandLockup } from '../brand/Logo';
import '../glass.css';
import '../factory/theme.css';
import './hosted.css';
import './clean.css';
import { hostedApi, type HostedMe } from './api';
import { hostedViewFromHash, type HostedView } from './mode';
import { AccountMenu, HostedNav, isConsoleView, type HostedRole } from './HostedNav';
import { WorkspaceRail } from './WorkspaceRail';
import type { ConsoleNav } from './admin/superNav';
import { HostedSignIn } from './SignIn';
import { StorePage } from './StorePage';
import { HostedSettingsPage } from './SettingsPage';
import { WelcomeCard } from './WelcomeCard';
import { CreditsPill } from './CreditsPill';
import { planName } from '../rail/account';
import { ProfilePage } from '../profile/ProfilePage';

// The Admin console: its own chunk, so customers never download it. The super admin's pages are a
// second chunk inside it (admin/SuperAdminApp.tsx), and so is the Usage page.
const AdminApp = lazy(() => import('./admin/AdminApp'));
const UsagePage = lazy(() => import('./UsagePage').then((module) => ({ default: module.UsagePage })));
type SuperNav = (view: string, page: string, openRequests: number) => ConsoleNav;

type View = HostedView;

// The clean look (clean.css, <html data-ui="clean">) is switched on in main.tsx, for both apps.

/** Shown while the account service doesn't answer (the server says "signed out" with a cloudError). */
const OFFLINE_NOTICE = 'We can’t reach your account right now. Trying again automatically…';

function PageFrame({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const theme = localStorage.getItem('factory-theme') === 'dark' ? 'dark' : 'light';
  return (
    <div className="factory-root" data-theme={theme}>
      <ToastProvider>
        <div className="glass-page">
          <div className="glass-heading"><div><h2>{title}</h2><p>{description}</p></div></div>
          {children}
        </div>
      </ToastProvider>
    </div>
  );
}

export default function HostedApp({ demo, cloudError }: { demo: boolean; cloudError?: string | null }) {
  const [me, setMe] = useState<HostedMe | null>(null);
  const [view, setView] = useState<View>(() => hostedViewFromHash(window.location.hash) ?? 'builds');
  const [hash, setHash] = useState(() => window.location.hash);
  // Opened without a page (app.manasites.com/): console users land on Admin once /me says who they are.
  const startedBare = useRef(window.location.hash.replace(/^#/, '') === '');
  const [focusJobId, setFocusJobId] = useState<string | null>(null);
  const [dark, setDark] = useState(() => localStorage.getItem('factory-theme') === 'dark');
  const [notice, setNotice] = useState<string | null>(cloudError ? OFFLINE_NOTICE : null);
  const [reconnecting, setReconnecting] = useState(false);

  const load = useCallback(async (fresh = false) => {
    try {
      const answer = await hostedApi.me(fresh);
      // "Signed out" WITH a cloudError means the account service didn't answer, not that the session
      // ended: someone already in stays in. Only a real sign-out or an expired session ends it.
      const hiccup = !answer.signedIn && Boolean(answer.cloudError);
      setReconnecting(hiccup);
      setMe((current) => (hiccup && current?.signedIn ? current : answer));
    } catch {
      setReconnecting(true);
      setMe((current) => current ?? { signedIn: false, demo, cloudError: OFFLINE_NOTICE });
    }
  }, [demo]);
  useEffect(() => { void load(true); }, [load]);
  // Credits move while builds run (held at the start, charged at the end): keep the header current.
  useEffect(() => {
    if (!me?.signedIn) return;
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => window.clearInterval(timer);
  }, [me?.signedIn, load]);
  // Shown Sign in only because the account service didn't answer: keep asking, and go straight in
  // once it does (the session cookie is still there).
  useEffect(() => {
    if (!me || me.signedIn || !me.cloudError) return;
    const timer = window.setInterval(() => { if (!document.hidden) void load(true); }, 10_000);
    return () => window.clearInterval(timer);
  }, [me, load]);

  // Page ↔ address bar. Links and go() add history entries; Back, Forward and a typed hash switch the
  // page through hashchange, without a reload. An unknown hash shows Builds and is left as it is.
  useEffect(() => {
    if (!hostedViewFromHash(window.location.hash) && window.location.hash.replace(/^#/, '') === '') window.history.replaceState(null, '', '#builds');
    const onHashChange = () => { setView(hostedViewFromHash(window.location.hash) ?? 'builds'); setHash(window.location.hash); };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const go = useCallback((target: View, replace = false) => {
    setFocusJobId(null);
    setView(target);
    if (window.location.hash === `#${target}`) return;
    if (replace) window.history.replaceState(null, '', `#${target}`);
    else window.location.hash = target;
  }, []);
  // Console roles (server/hosted/roles.ts): super admins see Admin and Usage; admins see Admin (three
  // pages); anyone else who opens them lands on Builds, and the address says so.
  const role: HostedRole = me?.signedIn ? (me.role ?? (me.isOwner ? 'super_admin' : null)) : null;
  const mayView = (target: View) => (target === 'usage' ? role === 'super_admin' : target === 'admin' ? role !== null : true);
  useEffect(() => { if (me?.signedIn && !mayView(view)) go('builds', true); });
  useEffect(() => { if (me?.signedIn && role && startedBare.current) { startedBare.current = false; go('admin', true); } }, [me?.signedIn, role, go]);
  // The super admin's console menu and role label: a chunk only super admins load.
  const [superNav, setSuperNav] = useState<{ nav: SuperNav; label: string } | null>(null);
  useEffect(() => {
    if (role !== 'super_admin' || superNav) return;
    let live = true;
    import('./admin/superNav').then((module) => { if (live) setSuperNav({ nav: module.superAdminNav, label: module.SUPER_ADMIN_LABEL }); }).catch(() => {});
    return () => { live = false; };
  }, [role, superNav]);
  const roleLabel = role === 'admin' ? 'Admin' : role === 'super_admin' ? superNav?.label ?? null : null;
  // Every page opens at its top (the scrolling area is shared by all pages).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [view]);
  // A new page fades up into place (not on the first load: the page has its own entrance).
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const page = mainRef.current;
    page?.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.32, .72, 0, 1)' });
  }, [view]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem('factory-theme', next ? 'dark' : 'light');
    applyFactoryTheme(next);
    window.setTimeout(() => document.documentElement.classList.remove('theme-anim'), 1200);
  };

  const signOut = async () => {
    await hostedApi.signOut().catch(() => undefined);
    // Drafts may name the last person's site and store: a shared computer starts clean.
    clearWizardDraft();
    go('builds', true); setNotice(null); setReconnecting(false);
    setMe({ signedIn: false, demo });
  };

  if (!me) return <div className="app-boot"><LoaderCircle className="spin" size={26} /></div>;
  if (!me.signedIn) return <HostedSignIn demo={me.demo || demo} notice={me.cloudError ? OFFLINE_NOTICE : notice} onSignedIn={() => { setNotice(null); void load(true); }} />;

  const credits = me.credits;
  // The wizard hands back to Builds when a build starts or is cancelled: that replaces its entry, so
  // Back doesn't reopen an emptied wizard. Everything else is a new entry.
  const tabChange = (tab: 'dashboard' | 'new' | 'settings') => (tab === 'new' ? go('new') : tab === 'settings' ? go('settings') : go('builds', view === 'new'));

  const consoleView = isConsoleView(role, view);
  return (
    // Customer pages: the side rail on wide screens (WorkspaceRail, Builds home v2); the top bar only
    // on phones. Console pages: their own rail and the top bar.
    <div className="glass-shell" data-hosted="1" data-layout={consoleView ? 'side' : 'rail'}>
      <div className="glass-window">
        {!consoleView && <WorkspaceRail view={view} role={role} roleLabel={roleLabel} email={me.account?.email} demo={Boolean(me.demo || demo)} reconnecting={reconnecting}
          credits={credits} holds={me.holds} request={me.creditRequest} dark={dark} onOpenSettings={() => go('settings')} onChanged={() => void load(true)} />}
        <HostedNav view={view} hash={hash} role={role} superNav={superNav?.nav ?? null} email={me.account?.email} openRequests={me.openCreditRequests ?? 0} dark={dark} onToggleTheme={toggleTheme} onSignOut={() => void signOut()} />
        <main className="glass-main" ref={mainRef}>
          <header className="glass-topbar hosted-topbar">
            <a className="mm-topbar-brand" href="#builds" aria-label="Manasites, Builds"><BrandLockup size={24} /></a>
            <span className="cl-spacer" />
            {reconnecting && <span className="glass-pill hosted-offline" role="status" title="Your builds keep running. This page reconnects by itself."><WifiOff size={14} /> Reconnecting…</span>}
            {(me.demo || demo) && <span className="glass-pill hosted-demo" title="No Shopify store is contacted and the AI is a scripted stand-in">Local demo</span>}
            {roleLabel && <span className="glass-pill hosted-role" title="Your role in the admin console">{roleLabel}</span>}
            {!consoleView && <CreditsPill credits={credits} holds={me.holds} request={me.creditRequest} dark={dark} onOpenSettings={() => go('settings')} onChanged={() => void load(true)} />}
            {!consoleView && <button type="button" className="cl-iconbtn cl-theme" onClick={toggleTheme} aria-label={dark ? 'Switch to the white theme' : 'Switch to the dark theme'} title={dark ? 'White theme' : 'Dark theme'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>}
            <AccountMenu email={me.account?.email} plan={planName(me.account?.plan)} dark={dark} onToggleTheme={toggleTheme} onSignOut={() => void signOut()} profileHref="#profile" />
          </header>

          {view === 'builds' && <FactoryApp tab="dashboard" focusJobId={focusJobId} onTabChange={tabChange} banner={me.account && !me.isOwner ? <WelcomeCard accountId={me.account.id} /> : null} />}
          {view === 'new' && <FactoryApp tab="new" onTabChange={(tab) => { tabChange(tab); void load(); }} />}
          {view === 'store' && <PageFrame title="Stores" description="Optional. Connect a Shopify store and Manasites builds your themes right in it. Without one, you download each theme as a zip."><StorePage onBuild={() => go('new')} /></PageFrame>}
          {view === 'settings' && <PageFrame title="Settings" description="Your credits, and how Manasites looks."><HostedSettingsPage onChanged={() => void load()} look={{ dark, onChange: (next) => { if (next !== dark) toggleTheme(); } }} /></PageFrame>}
          {view === 'profile' && <ProfilePage place="browser" account={me.account?.email ? { email: me.account.email, plan: me.account.plan ?? null, offline: reconnecting } : null} onSignOut={() => void signOut()} />}
          {view === 'admin' && role && <Suspense fallback={<div className="app-boot"><LoaderCircle className="spin" size={26} /></div>}><AdminApp dark={dark} role={role} /></Suspense>}
          {view === 'usage' && role === 'super_admin' && <PageFrame title="Usage" description="Every AI call and what it cost: per build, per customer, per model, plus internal calls."><Suspense fallback={<div className="app-boot"><LoaderCircle className="spin" size={26} /></div>}><UsagePage /></Suspense></PageFrame>}
        </main>
      </div>
    </div>
  );
}
