// The hosted web app: sign in → start a build → watch it → download the theme zip, or (optional) connect
// a store first and the build goes straight into it. Reuses the
// desktop's shell (the Manasites rail, Sidebar.tsx) and its factory screens (build list, wizard,
// build panel); adds its own rail items (real page links), the account header (email, credits,
// sign out), the store page and settings.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Cpu, HandCoins, History, Home, Layers, LoaderCircle, LogOut, Receipt, Settings, ShieldAlert, ShieldCheck, Store, Ticket, Users, WifiOff, Warehouse } from 'lucide-react';
import FactoryApp from '../factory/FactoryApp';
import { applyFactoryTheme } from '../factory/applyTheme';
import { ToastProvider } from '../factory/ui';
import { clearWizardDraft } from '../factory/NewJobWizard';
import Sidebar, { MobileTabBar, type NavEntry } from '../Sidebar';
import { BrandLockup } from '../brand/Logo';
import '../glass.css';
import '../factory/theme.css';
import './hosted.css';
import { hostedApi, type HostedMe } from './api';
import { OWNER_VIEWS, hostedViewFromHash, money, type HostedView } from './mode';
import { HostedSignIn } from './SignIn';
import { StorePage } from './StorePage';
import { HostedSettingsPage } from './SettingsPage';
import { UsagePage } from './UsagePage';
import { WelcomeCard } from './WelcomeCard';
import { CreditsPill } from './CreditsPill';

// The owner's Admin console: its own chunk, so customers never download it.
const AdminApp = lazy(() => import('./admin/AdminApp'));

type View = HostedView;

/** Shown while the account service doesn't answer (the server says "signed out" with a cloudError). */
const OFFLINE_NOTICE = 'We can’t reach your account right now. Trying again automatically…';

/** The rail and the phone tabs, as links: every page is its own browser-history entry. Usage and
 *  Admin are only for the owner's accounts (THEMEBOT_ADMIN_EMAILS on the server). */
function HostedNav({ view, hash, isOwner, email, openRequests = 0, dark, onToggleTheme, onSignOut }: { view: View; hash: string; isOwner: boolean; email?: string; openRequests?: number; dark: boolean; onToggleTheme: () => void; onSignOut: () => void }) {
  // Phones hide the top bar's email pill, so the More sheet says who is signed in, above Sign out.
  const signOutRow = <>{email && <div className="mm-more__who" title={email}>Signed in as <b>{email}</b></div>}<button type="button" className="mm-nav__item" onClick={onSignOut}><LogOut size={18} strokeWidth={1.7} aria-hidden /><span>Sign out</span></button></>;
  const link = (id: View, label: string, icon: NavEntry['icon']): NavEntry => ({ id, label, icon, href: `#${id}`, active: view === id });
  // Owner mode (Admin and Usage pages): the menu holds only the admin work (owner 2026-11-28: "an admin
  // is only for doing administrative work"). No builds, stores, credits or New build here.
  if (isOwner && (view === 'admin' || view === 'usage')) {
    const page = hash.replace(/^#\/?/, '').split(/[/?]/)[1] ?? '';
    const adminLink = (id: string, label: string, icon: NavEntry['icon'], href: string, active: boolean): NavEntry => ({ id, label, icon, href, active });
    const home = adminLink('a-home', 'Home', Home, '#admin', view === 'admin' && page === '');
    const customers = adminLink('a-customers', 'Customers', Users, '#admin/customers', view === 'admin' && page === 'customers');
    const purchases = adminLink('a-purchases', 'Purchases', Receipt, '#admin/purchases', view === 'admin' && page === 'purchases');
    const invites = adminLink('a-invites', 'Invite codes', Ticket, '#admin/invites', view === 'admin' && page === 'invites');
    const activity = adminLink('a-activity', 'Activity', History, '#admin/activity', view === 'admin' && page === 'activity');
    const security = adminLink('a-security', 'Security', ShieldAlert, '#admin/security', view === 'admin' && page === 'security');
    const buildStores = adminLink('a-build-stores', 'Build stores', Warehouse, '#admin/build-stores', view === 'admin' && page === 'build-stores');
    const buildsUsage = adminLink('a-builds', 'Builds & usage', Layers, '#admin/builds', view === 'admin' && page === 'builds');
    const aiUsage = adminLink('a-usage', 'AI usage', BarChart3, '#usage', view === 'usage');
    const adminSettings = adminLink('a-settings', 'Settings', Settings, '#admin/settings', view === 'admin' && page === 'settings');
    const aiEngine = adminLink('a-ai-engine', 'AI engine', Cpu, '#admin/ai-engine', view === 'admin' && page === 'ai-engine');
    const creditRequests = adminLink('a-credit-requests', openRequests > 0 ? `Credit requests (${openRequests})` : 'Credit requests', HandCoins, '#admin/credit-requests', view === 'admin' && page === 'credit-requests');
    // The way back to the owner's own builds, at the top of the admin menu.
    const workspace = adminLink('a-workspace', 'Back to workspace', ArrowLeft, '#builds', false);
    return (
      <>
        <Sidebar
          groups={[
            { label: 'Workspace', entries: [workspace] },
            { label: 'Admin', entries: [home, customers, creditRequests, buildsUsage, buildStores, purchases, invites, activity, security, aiUsage] },
            { label: 'Settings', entries: [aiEngine, adminSettings] },
          ]}
          dark={dark}
          onToggleTheme={onToggleTheme}
        />
        <MobileTabBar
          tabs={[home, customers, purchases]}
          more={[workspace, creditRequests, buildsUsage, activity, security, aiUsage, aiEngine, adminSettings]}
          moreExtra={signOutRow}
          dark={dark}
          onToggleTheme={onToggleTheme}
          newBuild={{ href: '#admin/invites', active: view === 'admin' && page === 'invites', label: 'Invite' }}
        />
      </>
    );
  }
  const builds = link('builds', 'Builds', Layers);
  const stores = link('store', 'Stores', Store);
  const usage = link('usage', 'Usage', BarChart3);
  const admin = link('admin', 'Admin', ShieldCheck);
  const settings = link('settings', 'Settings', Settings);
  return (
    <>
      <Sidebar
        groups={[
          { label: 'Workspace', entries: [builds, stores] },
          ...(isOwner ? [{ label: 'Owner', entries: [{ ...admin, label: 'Back to admin' }, usage] }] : []),
          { label: 'Settings', entries: [settings] },
        ]}
        dark={dark}
        onToggleTheme={onToggleTheme}
      />
      <MobileTabBar
        tabs={[builds, stores, settings]}
        more={isOwner ? [usage, admin] : []}
        moreExtra={signOutRow}
        dark={dark}
        onToggleTheme={onToggleTheme}
        newBuild={{ href: '#new', active: view === 'new' }}
      />
    </>
  );
}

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
  // Opened without a page (app.manasites.com/): owners land on Admin once /me says who they are.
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
  // Usage and Admin are the owner's pages: anyone else who opens them lands on Builds, and the address says so.
  const isOwner = Boolean(me?.isOwner);
  useEffect(() => { if (me?.signedIn && OWNER_VIEWS.includes(view) && !isOwner) go('builds', true); }, [me?.signedIn, isOwner, view, go]);
  useEffect(() => { if (me?.signedIn && isOwner && startedBare.current) { startedBare.current = false; go('admin', true); } }, [me?.signedIn, isOwner, go]);
  // Every page opens at its top (the scrolling area is shared by all pages).
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }); }, [view]);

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

  return (
    <div className="glass-shell" data-hosted="1">
      <div className="glass-window">
        <HostedNav view={view} hash={hash} isOwner={Boolean(me.isOwner)} email={me.account?.email} openRequests={me.openCreditRequests ?? 0} dark={dark} onToggleTheme={toggleTheme} onSignOut={() => void signOut()} />
        <main className="glass-main" ref={mainRef}>
          <header className="glass-topbar hosted-topbar">
            <span className="mm-topbar-brand"><BrandLockup size={24} /></span>
            {reconnecting && <span className="glass-pill hosted-offline" role="status" title="Your builds keep running. This page reconnects by itself."><WifiOff size={14} /> Reconnecting…</span>}
            {(me.demo || demo) && <span className="glass-pill hosted-demo" title="No Shopify store is contacted and the AI is a scripted stand-in">Local demo</span>}
            {!(me.isOwner && (view === 'admin' || view === 'usage')) && <CreditsPill credits={credits} holds={me.holds} request={me.creditRequest} dark={dark} onOpenSettings={() => go('settings')} onChanged={() => void load(true)} />}
            <span className="glass-pill hosted-email" title="Signed in">{me.account?.email}</span>
            <button type="button" className="gbtn gbtn--outline hosted-signout" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={14} /> <span>Sign out</span></button>
          </header>

          {view === 'builds' && <FactoryApp tab="dashboard" focusJobId={focusJobId} onTabChange={tabChange} banner={me.account && !me.isOwner ? <WelcomeCard accountId={me.account.id} /> : null} />}
          {view === 'new' && <FactoryApp tab="new" onTabChange={(tab) => { tabChange(tab); void load(); }} />}
          {view === 'store' && <PageFrame title="Stores" description="Optional. Connect a Shopify store and Manasites builds your themes right in it. Without one, you download each theme as a zip."><StorePage onBuild={() => go('new')} /></PageFrame>}
          {view === 'settings' && <PageFrame title="Settings" description="How builds run and what they may cost."><HostedSettingsPage onChanged={() => void load()} /></PageFrame>}
          {view === 'admin' && me.isOwner && <Suspense fallback={<div className="app-boot"><LoaderCircle className="spin" size={26} /></div>}><AdminApp dark={dark} /></Suspense>}
          {view === 'usage' && me.isOwner && <PageFrame title="Usage" description="Every AI call and what it cost: per build, per customer, per model, plus internal calls."><UsagePage /></PageFrame>}
        </main>
      </div>
    </div>
  );
}
