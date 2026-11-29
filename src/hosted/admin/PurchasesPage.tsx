// Purchases: every money event (Stripe, Lemon Squeezy, recorded by hand). Chips, a date range, the
// table (When, Customer, What, Amount, How, Status, Stripe link) and a CSV of the same filter.
// Data: GET /api/hosted/admin/purchases (paged; ?format=csv). Both roles (server/hosted/roles.ts); for an
// admin the customer is plain text and the server leaves out who in the team recorded a payment.
import { useState } from 'react';
import { Download, Receipt } from 'lucide-react';
import { csvHref, staffApi } from './staff-api';
import { Chips, Empty, LoadError, PageHeader, Pager, Panel, RowsSkeleton, SearchBox, useDebounced, usePaged } from './parts';
import { PurchaseRows } from './purchase-rows';
import { useConsole } from './console';

const CHIPS = [{ id: 'all', label: 'All' }, { id: 'new', label: 'New' }, { id: 'renewal', label: 'Renewals' }, { id: 'refund', label: 'Refunds' }, { id: 'manual', label: 'By hand' }];

export function PurchasesPage() {
  // Recording a payment by hand is on the customer's page: only the super admin has it.
  const recordHint = useConsole().customerHref ? " Record an invoice or a bank transfer from the customer's page." : '';
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const params = { q: query || undefined, status: status === 'all' ? undefined : status, from: from || undefined, to: to || undefined };
  const list = usePaged(staffApi.purchases, params);
  const items = list.items ?? [];
  const filtered = Boolean(query || status !== 'all' || from || to);
  return (
    <div className="adm-page">
      <PageHeader title="Purchases" count={list.items === null ? null : list.counts.all ?? list.total} sentence="What each customer bought: what, when, how and how much. Refunds show as negative amounts."
        actions={<a className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-[14px] font-semibold text-foreground hover:bg-accent" href={csvHref('/purchases', params)} download><Download className="size-4" /> Export CSV</a>} />
      <Panel>
        <div className="adm-toolbar">
          <div className="adm-toolbar__row">
            <SearchBox value={q} onChange={setQ} placeholder="Search customer email, item or note" />
            <label className="flex items-center gap-2 text-[13px] font-semibold">From <input type="date" className="adm-date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From date" /></label>
            <label className="flex items-center gap-2 text-[13px] font-semibold">To <input type="date" className="adm-date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To date" /></label>
          </div>
          <Chips chips={CHIPS} value={status} onChange={setStatus} counts={list.counts} />
          <p className="adm-num" role="status">{list.items === null ? 'Loading…' : `${list.total.toLocaleString('en-US')} ${list.total === 1 ? 'purchase' : 'purchases'}${list.busy ? ' · loading…' : ''}`}</p>
        </div>
        {list.error ? <LoadError what="Purchases" error={list.error} onRetry={() => void list.reload()} />
          : list.items === null ? <RowsSkeleton />
          : items.length === 0 ? (filtered
            ? <Empty title="No purchase matches" why="Try another filter or a wider date range." />
            : <Empty icon={<Receipt />} title="No purchases yet" why={`Stripe payments show here by themselves.${recordHint}`} />)
          : <><PurchaseRows rows={items} showCustomer /><Pager page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.goTo} busy={list.busy} /></>}
      </Panel>
    </div>
  );
}
