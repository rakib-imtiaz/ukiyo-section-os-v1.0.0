// Build stores: the pool of Manasites dev stores that web "download" builds run on
// (docs/STORE-OPTIONAL-PLAN.md). One build per store at a time; more stores = more builds at once.
// Data: GET/POST/PATCH/DELETE /api/hosted/admin/build-stores (server/hosted/admin-build-stores.ts).
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Power, RotateCw, Store, Trash2, Wrench } from 'lucide-react';
import { Button, Field, Input } from '../../factory/ui';
import { HostedError } from '../api';
import { Empty, LoadError, Modal, PageHeader, Panel, Pill, RowsSkeleton, Spin, TableScroll, agoText, plural, useConfirm, useRun } from './parts';

export interface BuildStoreRow {
  id: string; label: string; shop_domain: string; enabled: boolean; healthy: boolean; health_note: string | null;
  busy: boolean; leased_job_id: string | null; leased_at: string | null; dirty: boolean; last_reset_at: string | null; builds_count: number; has_password: boolean;
}
export interface BuildStorePool { total: number; free: number; stores: BuildStoreRow[] }

/** The permissions the builder app needs on every build store (the server checks them too). */
export const BUILDER_SCOPES = 'read_themes,write_themes,write_content,write_online_store_navigation,write_products,write_publications,write_files';

async function call(method: string, path = '', body?: unknown): Promise<BuildStorePool> {
  const response = await fetch(`/api/hosted/admin/build-stores${path}`, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const answer = await response.json().catch(() => ({})) as BuildStorePool & { error?: string; code?: string };
  if (!response.ok) throw new HostedError(answer.error ?? `HTTP ${response.status}`, response.status, answer.code ?? null);
  return answer;
}

/** One word for where a store is: free, busy, needs a reset first, off, or broken. */
export function storeState(store: BuildStoreRow): { word: string; tone: 'ok' | 'warn' | 'danger' | 'neutral' | 'info' } {
  if (!store.healthy) return { word: 'Needs attention', tone: 'danger' };
  if (!store.enabled) return { word: 'Off', tone: 'neutral' };
  if (store.busy) return { word: 'Building', tone: 'info' };
  return store.dirty ? { word: 'Free (resets before next build)', tone: 'ok' } : { word: 'Free', tone: 'ok' };
}

export function BuildStoresPage() {
  const [pool, setPool] = useState<BuildStorePool | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const load = useCallback(async () => {
    try { setPool(await call('GET')); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (key: string, action: () => Promise<BuildStorePool>, done: string) => { const next = await run(key, action, done); if (next) setPool(next); };

  return (
    <div className="adm-page">
      <PageHeader title="Build stores" count={pool ? pool.total : null}
        sentence="Free Shopify dev stores that web builds run on when the customer downloads the theme instead of connecting a store. One build per store at a time, so more stores means more builds at once."
        actions={<>
          <Button variant="outline" onClick={() => void load()}><RotateCw /> Refresh</Button>
          <Button onClick={() => setAdding(true)}><Plus /> Add a store</Button>
        </>} />
      <Panel sub={pool ? `${plural(pool.free, 'store')} free of ${pool.total}.` : undefined}>
        {error && !pool ? <LoadError what="The build stores" error={error} onRetry={() => void load()} />
          : !pool ? <RowsSkeleton rows={3} />
          : !pool.stores.length ? <Empty icon={<Store />} title="No build stores yet" why="Until you add one, web customers who choose “Download a theme zip” wait in the queue." action={<Button onClick={() => setAdding(true)}><Plus /> Add a store</Button>} />
          : (
            <TableScroll>
              <table className="adm-table">
                <thead><tr><th>Store</th><th>State</th><th>Builds</th><th>Last reset</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {pool.stores.map((store) => {
                    const state = storeState(store);
                    return (
                      <tr key={store.id}>
                        <td data-label="Store"><b>{store.label}</b><br /><small className="text-muted-foreground">{store.shop_domain}{store.has_password ? '' : ' · no storefront password'}</small></td>
                        <td data-label="State"><Pill tone={state.tone}>{state.word}</Pill>{store.health_note && <><br /><small className="text-destructive">{store.health_note}</small></>}{store.busy && store.leased_at && <><br /><small className="text-muted-foreground">since {agoText(store.leased_at)}</small></>}</td>
                        <td data-label="Builds">{store.builds_count}</td>
                        <td data-label="Last reset">{store.last_reset_at ? agoText(store.last_reset_at) : 'Never'}</td>
                        <td data-label="Actions">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {!store.healthy && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act(`fix-${store.id}`, () => call('PATCH', `/${store.id}`, { healthy: true }), 'Back in the pool')}><Wrench /> Fixed</Button>}
                            <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void act(`power-${store.id}`, () => call('PATCH', `/${store.id}`, { enabled: !store.enabled }), store.enabled ? 'Store turned off' : 'Store turned on')}><Power /> {store.enabled ? 'Turn off' : 'Turn on'}</Button>
                            <Button size="sm" variant="outline" disabled={busy !== null || store.busy} title="Delete its draft themes, pages, products, blogs and extra menus now" onClick={() => void (async () => {
                              if (await confirm({ title: `Reset ${store.label}?`, body: 'This deletes the draft themes, pages, products, collections, blog posts and extra menus on this build store. Images stay. Only do this on a Manasites build store.', confirmLabel: 'Reset the store', destructive: true })) await act(`reset-${store.id}`, () => call('POST', `/${store.id}/reset`), 'Store reset');
                            })()}>{busy === `reset-${store.id}` ? <Spin /> : <RotateCw />} Reset</Button>
                            <Button size="sm" variant="outline" disabled={busy !== null || store.busy} onClick={() => void (async () => {
                              if (await confirm({ title: `Remove ${store.label} from the pool?`, body: 'Manasites stops using it. Nothing in the store is deleted.', confirmLabel: 'Remove', destructive: true })) await act(`delete-${store.id}`, () => call('DELETE', `/${store.id}`), 'Store removed');
                            })()}><Trash2 /> Remove</Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          )}
      </Panel>
      <AddStoreModal open={adding} onClose={() => setAdding(false)} onAdded={(next) => { setPool(next); setAdding(false); }} />
    </div>
  );
}

function AddStoreModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (pool: BuildStorePool) => void }) {
  const blank = { label: '', storeUrl: '', clientId: '', clientSecret: '', storefrontPassword: '' };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof blank) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const close = () => { if (!saving) { setForm(blank); setError(null); onClose(); } };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setError(null);
    try { onAdded(await call('POST', '', form)); setForm(blank); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not add the store.'); }
    finally { setSaving(false); }
  };
  return (
    <Modal open={open} onClose={close} busy={saving} wide title="Add a build store"
      description={<>Use a free <b>development store</b> in the Manasites Dev Dashboard organization, never a customer’s store. Install the builder app on it with these permissions: <code className="break-all">{BUILDER_SCOPES}</code>. Manasites tests the keys before it saves them.</>}>
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <Field label="Name"><Input value={form.label} onChange={set('label')} maxLength={80} placeholder="Manasites Build 1" /></Field>
        <Field label="Store address"><Input value={form.storeUrl} onChange={set('storeUrl')} placeholder="manasites-build-1.myshopify.com" required /></Field>
        <Field label="Client ID"><Input value={form.clientId} onChange={set('clientId')} autoComplete="off" spellCheck={false} required /></Field>
        <Field label="Client secret"><Input type="password" value={form.clientSecret} onChange={set('clientSecret')} autoComplete="new-password" spellCheck={false} required /></Field>
        <div className="adm-span"><Field label="Storefront password" help="Dev stores always have one. The build's checks need it to open the pages."><Input type="password" value={form.storefrontPassword} onChange={set('storefrontPassword')} autoComplete="new-password" /></Field></div>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={close} disabled={saving}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? <Spin /> : <Plus />} Test and add</Button>
        </div>
      </form>
    </Modal>
  );
}
