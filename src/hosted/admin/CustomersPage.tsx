// Customers: state chips with counts, search, the staff table (Customer, Plan, Users, Computers,
// Status, Expires, Paid total, Joined, row menu), "New customer" and "Export CSV".
// Data: GET /api/hosted/admin/customers (paged), POST /customers.
import { useState, type FormEvent } from 'react';
import { CalendarPlus, Download, ExternalLink, Mail, Power, Plus, Users } from 'lucide-react';
import { Button, Field, Input, Select, useToast } from '../../factory/ui';
import { HostedError } from '../api';
import { PLANS, adminApi, planLabel, type CustomerRow } from './api';
import { Chips, Empty, LoadError, Modal, PageHeader, Pager, Panel, RowMenu as Menu, RowsSkeleton, SearchBox, Spin, TableScroll, agoText, centsText, copyText, dateText, errorText, fetchAll, saveCsv, useConfirm, useDebounced, usePaged, useRun } from './parts';
import { CustomerLink, CustomerState, customerHref, tagsOf } from './words';

const CHIPS = [
  { id: 'all', label: 'All' }, { id: 'active', label: 'Active' }, { id: 'trial', label: 'Trial' }, { id: 'expiring', label: 'Ends soon' },
  { id: 'inactive', label: 'Inactive' }, { id: 'web', label: 'Web' }, { id: 'desktop', label: 'Desktop' },
];

export function CustomersPage() {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const [status, setStatus] = useState('all');
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();
  const list = usePaged(adminApi.customers, { q: query || undefined, status: status === 'all' ? undefined : status });
  const items = list.items ?? [];
  const total = list.counts.all ?? list.total;

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows = await fetchAll(adminApi.customers, { q: query || undefined, status: status === 'all' ? undefined : status });
      saveCsv('customers', ['Email', 'Name', 'Company', 'Plan', 'Users', 'Computers', 'Status', 'Expires', 'Paid total (USD)', 'Credits (USD)', 'Source', 'Joined', 'Last seen', 'Tags'],
        rows.map((row) => [row.email, row.name, row.company, planLabel(row.plan), row.seats, row.devicesActive, row.status, row.expiresAt, row.totalPaidCents == null ? '' : (row.totalPaidCents / 100).toFixed(2), row.creditsUsd, row.source, row.createdAt, row.lastSeenAt, tagsOf(row.tags).join('; ')]));
    } catch (error) { toast.push({ title: 'Export didn’t work', detail: errorText(error), variant: 'destructive' }); }
    finally { setExporting(false); }
  };

  return (
    <div className="adm-page">
      <PageHeader title="Customers" count={list.items === null ? null : total} sentence="Everyone with a Manasites account: their plan, computers, what they paid and when access ends."
        actions={<>
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting || !items.length}>{exporting ? <Spin /> : <Download />} Export CSV</Button>
          <Button onClick={() => setCreating(true)}><Plus /> New customer</Button>
        </>} />
      <Panel>
        <div className="adm-toolbar">
          <div className="adm-toolbar__row"><SearchBox value={q} onChange={setQ} placeholder="Search email, name, company or tag" /></div>
          <Chips chips={CHIPS} value={status} onChange={setStatus} counts={list.counts} />
          <p className="adm-num" role="status">{list.items === null ? 'Loading…' : `${list.total.toLocaleString('en-US')} ${list.total === 1 ? 'customer' : 'customers'}${list.busy ? ' · loading…' : ''}`}</p>
        </div>
        {list.error ? <LoadError what="Customers" error={list.error} onRetry={() => void list.reload()} />
          : list.items === null ? <RowsSkeleton />
          : items.length === 0 ? (
            query || status !== 'all'
              ? <Empty title="No customer matches" why={query ? `Nothing matches “${query}” here.` : 'Nobody is in this group right now.'} action={<Button size="sm" variant="outline" onClick={() => { setQ(''); setStatus('all'); }}>Show all customers</Button>} />
              : <Empty icon={<Users />} title="No customers yet" why="Add the first one by hand, or make an invite code and send them the link." action={<Button size="sm" onClick={() => setCreating(true)}><Plus /> New customer</Button>} />
          ) : (
            <>
              <CustomerTable rows={items} onChanged={() => void list.reload()} />
              <Pager page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.goTo} busy={list.busy} />
            </>
          )}
      </Panel>
      <NewCustomerDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function CustomerTable({ rows, onChanged }: { rows: CustomerRow[]; onChanged: () => void }) {
  return (
    <TableScroll stickyMenu>
      <table className="adm-table">
        <thead>
          <tr>
            <th>Customer</th><th>Plan</th><th className="is-num">Users</th><th className="is-num">Computers</th><th>Status</th><th>Expires</th>
            <th className="is-num">Paid total</th><th>Joined</th><th className="adm-menu-col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="is-name">
                <CustomerLink id={row.id} className="adm-trunc" title={row.name ? `${row.name} · ${row.email}` : row.email}>{row.name || row.email}</CustomerLink>
                {(row.name || row.company) && <span className="is-sub adm-trunc" title={[row.name ? row.email : null, row.company].filter(Boolean).join(' · ')}>{[row.name ? row.email : null, row.company].filter(Boolean).join(' · ')}</span>}
              </td>
              <td className="is-nowrap">{planLabel(row.plan)}</td>
              <td className="is-num">{row.seats ?? '—'}</td>
              <td className="is-num">{row.devicesActive ?? '—'}</td>
              <td><CustomerState status={row.status} /></td>
              <td className="is-nowrap adm-num">{row.expiresAt ? dateText(row.expiresAt) : 'No end date'}</td>
              <td className="is-num">{centsText(row.totalPaidCents)}</td>
              <td className="is-nowrap adm-num" title={row.createdAt ?? undefined}>{agoText(row.createdAt)}</td>
              <td className="adm-menu-col"><RowMenu row={row} onChanged={onChanged} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

function RowMenu({ row, onChanged }: { row: CustomerRow; onChanged: () => void }) {
  const confirm = useConfirm();
  const { run } = useRun();
  const toast = useToast();
  // Turning access back on is on the customer's page, where "turned off" and "plan ended" are told apart.
  const turnOff = async () => {
    if (!(await confirm({ title: `Turn off access for ${row.email}?`, body: 'Their computers and web sign-in stop working at the next check. Nothing is deleted; you can turn it back on from their page.', confirmLabel: 'Turn off access', destructive: true, typed: row.email }))) return;
    if (await run('access', () => adminApi.revoke(row.id), 'Access turned off')) onChanged();
  };
  return (
    <Menu label={`Actions for ${row.email}`} items={[
      { label: 'Open', icon: <ExternalLink />, onSelect: () => { window.location.hash = customerHref(row.id); } },
      { label: 'Extend 30 days', icon: <CalendarPlus />, disabled: !row.expiresAt, onSelect: () => { void run('extend', () => adminApi.extend(row.id, 30), 'Extended by 30 days').then((answer) => { if (answer) onChanged(); }); } },
      { label: 'Copy email', icon: <Mail />, onSelect: () => { void copyText(row.email).then((ok) => toast.push({ title: ok ? 'Email copied' : 'Could not copy', variant: ok ? 'success' : 'warning' })); } },
      ...(row.status === 'inactive' ? [] : [{ label: 'Turn off access', icon: <Power />, destructive: true, divider: true, onSelect: () => void turnOff() }]),
    ]} />
  );
}

/** "New customer": email, name, company, plan, users, access days, credits, tags, a private note. */
export function NewCustomerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const blank = { email: '', name: '', company: '', plan: 'desktop_studio', seats: '1', days: '30', credits: '0', tags: '', note: '' };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const set = (key: keyof typeof blank) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const close = () => { if (!busy) { setForm(blank); setError(null); onClose(); } };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setError('Enter their email address.'); return; }
    const seats = Number(form.seats); const days = form.days.trim() === '' ? undefined : Number(form.days); const credits = Number(form.credits || 0);
    if (!Number.isInteger(seats) || seats < 1 || seats > 1000) { setError('Users is a whole number from 1 to 1000.'); return; }
    if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 3650)) { setError('Access is a number of days, or empty for no end date.'); return; }
    setBusy(true); setError(null);
    try {
      const answer = await adminApi.createCustomer({ email: form.email.trim(), name: form.name.trim() || undefined, company: form.company.trim() || undefined, plan: form.plan, seats, days, creditsUsd: credits || undefined, tags: form.tags.trim() || undefined, note: form.note.trim() || undefined });
      const id = answer.account?.id ?? answer.customer?.id ?? answer.id;
      toast.push({ title: `${form.email.trim()} added`, detail: 'Next: send them the installers from their page.', variant: 'success' });
      setForm(blank); setBusy(false); onClose();
      if (id) window.location.hash = customerHref(id);
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof HostedError && caught.status === 409 ? 'This email already has an account. Search for it on Customers.' : errorText(caught));
    }
  };
  return (
    <Modal open={open} onClose={close} busy={busy} wide title="New customer" description="Makes their account now. They sign in with this email; send them the installers from their page next.">
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <div className="adm-span"><Field label="Email"><Input type="email" value={form.email} onChange={set('email')} placeholder="name@company.com" autoComplete="off" required /></Field></div>
        <Field label="Name"><Input value={form.name} onChange={set('name')} placeholder="Vivien Huya" maxLength={120} /></Field>
        <Field label="Company"><Input value={form.company} onChange={set('company')} placeholder="Huya Studio" maxLength={120} /></Field>
        <Field label="Plan"><Select value={form.plan} onChange={set('plan')}>{PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.label}</option>)}</Select></Field>
        <Field label="Users"><Input type="number" min={1} max={1000} value={form.seats} onChange={set('seats')} /></Field>
        <Field label="Access (days)" help="Empty = no end date."><Input type="number" min={1} max={3650} value={form.days} onChange={set('days')} /></Field>
        <Field label="Web credits ($)"><Input type="number" min={0} max={500} step={1} value={form.credits} onChange={set('credits')} /></Field>
        <div className="adm-span"><Field label="Tags" help="Comma-separated, for your own search."><Input value={form.tags} onChange={set('tags')} placeholder="beta, agency" maxLength={200} /></Field></div>
        <div className="adm-span"><Field label="Note (only you see it)"><textarea className="adm-textarea" value={form.note} onChange={set('note')} maxLength={2000} placeholder="Met at the summit; wants the Agency plan later." /></Field></div>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? <Spin /> : <Plus />} Add customer</Button>
        </div>
      </form>
    </Modal>
  );
}
