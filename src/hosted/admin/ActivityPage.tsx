// Activity: the audit feed (When, Who, What, Customer), newest first, with filters and "Load more".
// Data: GET /api/hosted/admin/activity (paged; account, action prefix, from, to).
import { useState } from 'react';
import { ChevronDown, Download, History } from 'lucide-react';
import { Button, useToast } from '../../factory/ui';
import { adminApi } from './api';
import { Chips, Empty, LoadError, PageHeader, Panel, RowsSkeleton, Spin, TableScroll, dateTimeText, errorText, fetchAll, saveCsv, usePaged } from './parts';
import { actionWord, customerHref } from './words';

const CHIPS = [
  { id: '', label: 'All' }, { id: 'customer.', label: 'Customers' }, { id: 'account.', label: 'Access' }, { id: 'invite.', label: 'Invite codes' },
  { id: 'purchase.', label: 'Purchases' }, { id: 'credits.', label: 'Credits' }, { id: 'settings.', label: 'Settings' },
];
const detailText = (detail: Record<string, unknown> | null | undefined) => {
  if (!detail) return '';
  return Object.entries(detail).filter(([key, value]) => key !== 'by' && key !== 'email' && value != null && typeof value !== 'object').slice(0, 4).map(([key, value]) => `${key}: ${String(value)}`).join(' · ');
};

export function ActivityPage() {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const params = { action: action || undefined, from: from || undefined, to: to || undefined };
  const list = usePaged(adminApi.activity, params);
  const items = list.items ?? [];
  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAll(adminApi.activity, params);
      saveCsv('activity', ['When', 'Who', 'What', 'Customer', 'Details'], rows.map((row) => [row.at, String(row.by ?? row.detail?.by ?? row.actor ?? ''), actionWord(row.action), row.email ?? row.accountId ?? row.account ?? '', JSON.stringify(row.detail ?? {})]));
    } catch (error) { toast.push({ title: 'Export didn’t work', detail: errorText(error), variant: 'destructive' }); }
    finally { setExporting(false); }
  };
  return (
    <div className="adm-page">
      <PageHeader title="Activity" sentence="Everything that changed: sign-ups, payments, invite codes, and what you and the system did. Newest first."
        actions={<Button variant="outline" onClick={() => void exportCsv()} disabled={exporting || !items.length}>{exporting ? <Spin /> : <Download />} Export CSV</Button>} />
      <Panel>
        <div className="adm-toolbar">
          <div className="adm-toolbar__row">
            <label className="flex items-center gap-2 text-[13px] font-semibold">From <input type="date" className="adm-date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From date" /></label>
            <label className="flex items-center gap-2 text-[13px] font-semibold">To <input type="date" className="adm-date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To date" /></label>
          </div>
          <Chips chips={CHIPS} value={action} onChange={setAction} />
        </div>
        {list.error && !items.length ? <LoadError what="Activity" error={list.error} onRetry={() => void list.reload()} />
          : list.items === null ? <RowsSkeleton />
          : items.length === 0 ? <Empty icon={<History />} title={action || from || to ? 'Nothing matches' : 'No activity yet'} why={action || from || to ? 'Try another filter or a wider date range.' : 'Sign-ups, payments, invite codes and your own changes show here.'} />
          : (
            <>
              <TableScroll>
                <table className="adm-table">
                  <thead><tr><th>When</th><th>Who</th><th>What</th><th>Customer</th></tr></thead>
                  <tbody>{items.map((row) => {
                    const accountId = row.accountId ?? row.account ?? null;
                    return (
                      <tr key={row.id}>
                        <td className="is-nowrap adm-num">{dateTimeText(row.at)}</td>
                        <td className="is-nowrap">{String(row.by ?? row.detail?.by ?? row.actor ?? '—')}</td>
                        <td className="is-name"><b className="font-semibold">{actionWord(row.action)}</b>{detailText(row.detail) && <span className="is-sub">{detailText(row.detail)}</span>}</td>
                        <td className="is-name">{accountId ? <a className="adm-row-link" href={customerHref(accountId)}>{row.email ?? accountId}</a> : row.email ? <span title="No account with this address">{row.email}</span> : <span className="adm-muted">—</span>}</td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </TableScroll>
              <div className="adm-pager">
                <p className="adm-num">1–{items.length.toLocaleString('en-US')} of {list.total.toLocaleString('en-US')}</p>
                {items.length < list.total && <Button size="sm" variant="outline" disabled={list.busy} onClick={list.more}>{list.busy ? <Spin /> : <ChevronDown />} Load more</Button>}
              </div>
            </>
          )}
      </Panel>
    </div>
  );
}
