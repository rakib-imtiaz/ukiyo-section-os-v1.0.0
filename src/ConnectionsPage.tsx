// Connections: what Manasites is signed in to, one row each, and the stores it can update.
// Owner 2026-12-10 ("is it looking overwhelming?? why the build a new store here also??"): one list of
// rows instead of five boxed cards full of text; one short status and one action per row; no "Build a
// new store" (the rail's New build does that). Plain language — no API versions or database internals.
import { useEffect, useState, type ReactNode } from 'react';
import { Cpu, ExternalLink, FolderOpen, LogOut, RefreshCw, Sparkles, Store, TerminalSquare, Trash2 } from 'lucide-react';
import { api } from './factory/api';
import type { FactoryStore } from './factory/types';
import { desktopBridge } from './desktop-bridge';
import { useAppUpdate } from './app-update';

interface Props {
  claudeConnected: boolean;
  workspaceName: string | null;
  developerMode: boolean;
  /** False in the customer edition: the terminal and browser tools aren't shipped there. */
  showDeveloperTools?: boolean;
  /** The Manasites account this computer is signed in with (desktop builds that require one), else null. */
  account?: { email: string | null; signedIn: boolean } | null;
  onDeveloperMode: (on: boolean) => void;
  onSwitchWorkspace: () => void;
  onLogoutClaude: () => void;
  confirm: (options: { title: string; body?: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
}

type Tone = 'ok' | 'off' | 'wait' | 'idle';

function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`cx-status is-${tone}`}><i aria-hidden />{children}</span>;
}

/** One row: icon, name with a one-line note, the value (an e-mail, a folder…), a status and the actions. */
function Row({ icon, title, note, value, status, children }: { icon: ReactNode; title: string; note: string; value?: string | null; status?: ReactNode; children?: ReactNode }) {
  return (
    <li className="cx-row">
      <span className="cx-row__icon" aria-hidden>{icon}</span>
      <div className="cx-row__main"><b>{title}</b><small>{note}</small></div>
      <span className="cx-row__value" title={value ?? undefined}>{value}</span>
      <span className="cx-row__status">{status}</span>
      <div className="cx-row__act">{children}</div>
    </li>
  );
}

const handleOf = (domain: string) => domain.replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '');

export default function ConnectionsPage(props: Props) {
  const [stores, setStores] = useState<FactoryStore[] | null>(null);
  const [busyShops, setBusyShops] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<string | null>(null);
  const [storeError, setStoreError] = useState('');

  useEffect(() => {
    api.listStores().then((data) => setStores(data.stores)).catch(() => setStores([]));
    // Stores with a build in progress can't be removed (the build still needs their keys).
    api.listJobs().then(({ jobs }) => setBusyShops(new Set(jobs
      .filter((job) => job.running || ['queued', 'scaffolding', 'cloning', 'qa_running', 'fixing'].includes(job.status))
      .map((job) => handleOf(job.store_url))))).catch(() => {});
  }, []);

  const removeStore = async (store: FactoryStore) => {
    const name = store.label || handleOf(store.shop_domain);
    const ok = await props.confirm({
      title: `Remove ${name} from Manasites?`,
      body: `Manasites forgets this store's keys, so it can no longer update its theme. The store and its themes stay on Shopify. To delete the store, do that in Shopify.`,
      confirmLabel: 'Remove', danger: true,
    });
    if (!ok) return;
    setRemoving(store.id); setStoreError('');
    try { await api.purgeKeys(store.shop_domain); setStores((list) => list?.filter((entry) => entry.shop_domain !== store.shop_domain) ?? list); }
    catch (error) { setStoreError(error instanceof Error ? error.message : 'Could not remove the store.'); }
    finally { setRemoving(null); }
  };

  const signOut = desktopBridge?.signOut;
  const update = useAppUpdate();

  return (
    <section className="page-pad settings-page cx-page">
      <div className="glass-heading"><div><h2>Connections</h2><p>Your account, the AI engine, and the stores Manasites can update.</p></div></div>

      <ul className="cx-list" aria-label="Connections">
        {props.account && (
          <Row icon={<Sparkles />} title="Manasites account" note="Your plan. Stay online while a build starts." value={props.account.email ?? 'Checking…'}
            status={<Status tone={props.account.signedIn ? 'ok' : 'off'}>{props.account.signedIn ? 'Signed in' : 'Offline'}</Status>}>
            {signOut && <button type="button" className="gbtn gbtn--outline" onClick={() => void signOut()}><LogOut size={14} /> Sign out</button>}
          </Row>
        )}
        <Row icon={<Cpu />} title="AI engine" note="Builds your themes and checks them against your website."
          status={<Status tone={props.claudeConnected ? 'ok' : 'off'}>{props.claudeConnected ? 'Connected' : 'Not connected'}</Status>}>
          <button type="button" className="gbtn gbtn--outline" onClick={() => window.dispatchEvent(new Event('manasites:open-engines'))}>Manage</button>
        </Row>
        <Row icon={<FolderOpen />} title="Build folder" note="Where your builds are saved on this computer." value={props.workspaceName ?? 'No folder chosen'}>
          <button type="button" className="gbtn gbtn--outline" onClick={props.onSwitchWorkspace}>Change</button>
        </Row>
        {props.showDeveloperTools !== false && (
          <Row icon={<TerminalSquare />} title="Developer tools" note="Terminal and Browser in the side rail. Not needed to build stores."
            status={<Status tone={props.developerMode ? 'ok' : 'idle'}>{props.developerMode ? 'Shown' : 'Hidden'}</Status>}>
            <button type="button" className="gbtn gbtn--outline" onClick={() => props.onDeveloperMode(!props.developerMode)}>{props.developerMode ? 'Hide' : 'Show'}</button>
          </Row>
        )}
        {update && (
          <Row icon={<RefreshCw />} title="Manasites app" note="Checks for new versions every few hours." value={update.version ? `Version ${update.version}` : null}
            status={<span title={update.view.status.title}><Status tone={update.view.status.tone}>{update.view.status.text}</Status></span>}>
            <button type="button" className={`gbtn ${update.view.button.primary ? 'gbtn--primary' : 'gbtn--outline'}`} disabled={!update.view.button.action}
              aria-live="polite" onClick={() => update.run(update.view.button.action)}>{update.view.button.label}</button>
          </Row>
        )}
      </ul>

      <div className="cx-head">
        <h3>Stores</h3>
        {stores && <span>{stores.length}</span>}
        <p>Each store has its own keys, saved encrypted on this computer.</p>
      </div>
      <ul className="cx-list" aria-label="Stores">
        {stores == null && <li className="cx-empty">Checking…</li>}
        {stores?.length === 0 && <li className="cx-empty">No stores yet. You connect a store with its two app keys when you start a build.</li>}
        {stores?.map((store) => {
          const handle = handleOf(store.shop_domain);
          const busy = busyShops.has(handle);
          return (
            <Row key={store.id} icon={<Store />} title={store.label || handle} note="Keys saved" value={store.shop_domain}
              status={busy ? <Status tone="wait">Building</Status> : <Status tone="ok">Connected</Status>}>
              <a className="gbtn gbtn--outline" href={`https://admin.shopify.com/store/${handle}`} target="_blank" rel="noreferrer">Store admin <ExternalLink size={13} /></a>
              <button type="button" className="gbtn gbtn--outline cx-icon cx-remove" disabled={removing != null || busy}
                title={busy ? 'A build is using this store right now' : 'Remove from Manasites'} aria-label={`Remove ${store.label || store.shop_domain}`}
                onClick={() => void removeStore(store)}>
                <Trash2 size={14} />
              </button>
            </Row>
          );
        })}
      </ul>
      {storeError && <p className="cx-error" role="alert">{storeError}</p>}
    </section>
  );
}
