// Stores (desktop app): the stores Manasites can update, one row each. Owner notes 2026-12-13 ("put what
// is on Connections into the side rail"): this list was the bottom half of the Connections page; it is
// now its own rail item with the count. The rest of Connections moved too: the account and the app
// version to the rail's bottom, the build folder and developer tools to Settings (BuildFolderCard.tsx).
// The old address (#settings) opens this page (App.tsx viewFromHash). The web app has its own Stores
// page (hosted/StorePage.tsx). Row styles: glass.css ".cx-".
import { useEffect, useState, type ReactNode } from 'react';
import { ExternalLink, Plus, Store, Trash2 } from 'lucide-react';
import { api } from './factory/api';
import type { FactoryStore } from './factory/types';
import { announceStoreCount } from './rail/account';

interface Props {
  onNewBuild: () => void;
  confirm: (options: { title: string; body?: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
}

type Tone = 'ok' | 'wait';

function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`cx-status is-${tone}`}><i aria-hidden />{children}</span>;
}

const handleOf = (domain: string) => domain.replace(/^https?:\/\//, '').replace(/\.myshopify\.com.*$/, '');

export default function StoresPage({ onNewBuild, confirm }: Props) {
  const [stores, setStores] = useState<FactoryStore[] | null>(null);
  const [busyShops, setBusyShops] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<string | null>(null);
  const [storeError, setStoreError] = useState('');

  const show = (list: FactoryStore[]) => { setStores(list); announceStoreCount(list.length); };
  useEffect(() => {
    api.listStores().then((data) => show(data.stores)).catch(() => setStores([]));
    // Stores with a build in progress can't be removed (the build still needs their keys).
    api.listJobs().then(({ jobs }) => setBusyShops(new Set(jobs
      .filter((job) => job.running || ['queued', 'scaffolding', 'cloning', 'qa_running', 'fixing'].includes(job.status))
      .map((job) => handleOf(job.store_url))))).catch(() => {});
  }, []);

  const removeStore = async (store: FactoryStore) => {
    const name = store.label || handleOf(store.shop_domain);
    const ok = await confirm({
      title: `Remove ${name} from Manasites?`,
      body: `Manasites forgets this store's keys, so it can no longer update its theme. The store and its themes stay on Shopify. To delete the store, do that in Shopify.`,
      confirmLabel: 'Remove', danger: true,
    });
    if (!ok) return;
    setRemoving(store.id); setStoreError('');
    try { await api.purgeKeys(store.shop_domain); show((stores ?? []).filter((entry) => entry.shop_domain !== store.shop_domain)); }
    catch (error) { setStoreError(error instanceof Error ? error.message : 'Could not remove the store.'); }
    finally { setRemoving(null); }
  };

  return (
    <section className="page-pad settings-page cx-page">
      <div className="glass-heading"><div><h2>Stores</h2><p>The stores Manasites can update. Each store has its own keys, saved encrypted on this computer.</p></div></div>
      <ul className="cx-list" aria-label="Stores">
        {stores == null && <li className="cx-empty">Checking…</li>}
        {stores?.length === 0 && (
          <li className="cx-empty cx-empty--act">
            <span>No stores yet. You connect a store with its two app keys when you start a build.</span>
            <button type="button" className="gbtn gbtn--outline" onClick={onNewBuild}><Plus size={14} /> New build</button>
          </li>
        )}
        {stores?.map((store) => {
          const handle = handleOf(store.shop_domain);
          const busy = busyShops.has(handle);
          return (
            <li key={store.id} className="cx-row">
              <span className="cx-row__icon" aria-hidden><Store /></span>
              <div className="cx-row__main"><b title={store.label || handle}>{store.label || handle}</b><small>Keys saved</small></div>
              <span className="cx-row__value" title={store.shop_domain}>{store.shop_domain}</span>
              <span className="cx-row__status">{busy ? <Status tone="wait">Building</Status> : <Status tone="ok">Connected</Status>}</span>
              <div className="cx-row__act">
                <a className="gbtn gbtn--outline" href={`https://admin.shopify.com/store/${handle}`} target="_blank" rel="noreferrer">Store admin <ExternalLink size={13} /></a>
                <button type="button" className="gbtn gbtn--outline cx-icon cx-remove" disabled={removing != null || busy}
                  title={busy ? 'A build is using this store right now' : 'Remove from Manasites'} aria-label={`Remove ${store.label || store.shop_domain}`}
                  onClick={() => void removeStore(store)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {storeError && <p className="cx-error" role="alert">{storeError}</p>}
    </section>
  );
}
