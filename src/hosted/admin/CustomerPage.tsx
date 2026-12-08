// One customer: breadcrumb, name + status, facts strip (Plan, Users, Computers, Expires, Paid total,
// Credits), the "Send the installers" box, and tabs whose address is the hash (#admin/customers/<id>/<tab>):
// Plan & access, Computers, Purchases, Credits, Builds, Notes, Activity.
// Data: GET /api/hosted/admin/customers/:id and the write routes in server/hosted/admin.ts.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Download, Laptop, Plus, Power, Receipt, Save, Trash2, Undo2, Wallet } from 'lucide-react';
import { Button, Field, Input, Select, Tabs } from '../../factory/ui';
import { HostedError } from '../api';
import { PLANS, adminApi, downloadsOf, field, planLabel, type CustomerDetail, type Downloads, type Purchase, type TopupPurchase } from './api';
import { Callout, CopyButton, Empty, Facts, LoadError, Modal, PageHeader, Panel, RowsSkeleton, Spin, TableScroll, agoText, centsText, dateText, dateTimeText, plural, useConfirm, useRun, usdText } from './parts';
import { CUSTOMER_TABS, adminHash, type CustomerTab } from './route';
import { CustomerState, METHOD_WORD, SOURCE_WORD, actionWord, tagsOf } from './words';
import { AccountBuilds } from './AccountBuilds';
import { PurchaseRows } from './purchase-rows';

export { PurchaseRows };

/** "2026-11-28" in the owner's own time zone (what a date field shows and means). */
const localDay = (value: string | Date) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const balanceOf = (detail: CustomerDetail) => {
  const raw = detail.credits?.balance;
  if (typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object') return raw.availableUsd ?? raw.balanceUsd;
  return detail.account.credits?.availableUsd ?? detail.account.creditsUsd ?? null;
};
const paidOf = (detail: CustomerDetail) => detail.account.totalPaidCents ?? (detail.purchases?.length ? detail.purchases.reduce((sum, row) => sum + (row.amountCents ?? 0), 0) : null);

export function CustomerPage({ id, tab }: { id: string; tab: CustomerTab }) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [gone, setGone] = useState(false);
  const load = useCallback(async () => {
    try { setDetail(await adminApi.customer(id)); setError(null); }
    catch (caught) { if (caught instanceof HostedError && caught.status === 404 && caught.code === 'NOT_FOUND') setGone(true); else setError(caught); }
  }, [id]);
  useEffect(() => { setDetail(null); setGone(false); void load(); }, [load]);
  const pick = (next: string) => { window.location.hash = adminHash({ page: 'customers', customerId: id, tab: next as CustomerTab }); };

  const crumb = (name: string) => (
    <nav aria-label="Breadcrumb" className="adm-breadcrumb"><a href={adminHash({ page: 'customers' })}>Customers</a><span aria-hidden>/</span><span aria-current="page">{name}</span></nav>
  );
  if (gone) return <div className="adm-page">{crumb('Not found')}<Panel><Empty title="That customer isn't here" why="The link is wrong, or the account was removed." action={<a className="adm-link" href={adminHash({ page: 'customers' })}>All customers</a>} /></Panel></div>;
  if (!detail) return <div className="adm-page">{crumb('…')}{error ? <LoadError what="This customer" error={error} onRetry={() => void load()} /> : <RowsSkeleton rows={6} label="Loading the customer" />}</div>;

  const account = detail.account;
  const active = detail.devices?.filter((device) => device.active).length ?? account.devicesActive ?? 0;
  const tags = tagsOf(account.tags);
  return (
    <div className="adm-page">
      {crumb(account.name || account.email)}
      <PageHeader title={account.name || account.email} pill={<CustomerState status={account.status} revoked={account.revoked} />}
        sentence={<>{account.name ? <>{account.email} · </> : null}{account.company ? <>{account.company} · </> : null}Joined {dateText(account.createdAt)}{account.source ? ` · ${SOURCE_WORD[account.source] ?? account.source}` : ''}{detail.invite ? ` · invite ${detail.invite.code}` : ''}{tags.length ? ` · ${tags.join(', ')}` : ''}</>} />
      <Facts cells={[
        { label: 'Plan', value: planLabel(account.plan) },
        { label: 'Users', value: account.seats ?? '—' },
        { label: 'Computers', value: `${active} of ${account.seats ?? '—'}` },
        { label: 'Expires', value: account.expiresAt ? dateText(account.expiresAt) : 'No end date' },
        { label: 'Paid total', value: centsText(paidOf(detail)) },
        { label: 'Credits', value: usdText(balanceOf(detail)) },
      ]} />
      <SendInstallers detail={detail} />
      <div>
        <div className="hidden sm:block"><Tabs tabs={CUSTOMER_TABS.map((entry) => ({ id: entry.id, label: entry.label }))} value={tab} onChange={pick} className="max-w-full overflow-x-auto" /></div>
        <label className="block sm:hidden"><span className="sr-only">Section</span>
          <select className="adm-tabselect" value={tab} onChange={(event) => pick(event.target.value)}>{CUSTOMER_TABS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select>
        </label>
      </div>
      <div role="tabpanel" aria-label={CUSTOMER_TABS.find((entry) => entry.id === tab)?.label}>
        {tab === 'plan' && <PlanTab detail={detail} onChanged={load} />}
        {tab === 'computers' && <ComputersTab detail={detail} onChanged={load} />}
        {tab === 'purchases' && <PurchasesTab detail={detail} onChanged={load} />}
        {tab === 'credits' && <CreditsTab detail={detail} onChanged={load} />}
        {tab === 'builds' && <BuildsTab detail={detail} />}
        {tab === 'notes' && <NotesTab detail={detail} onChanged={load} />}
        {tab === 'activity' && <ActivityTab detail={detail} />}
      </div>
    </div>
  );
}

/* ---------- Onboarding: the installers and a message to send ---------- */

export function installersMessage(detail: CustomerDetail, downloads: Downloads) {
  const account = detail.account;
  const first = (account.name ?? '').trim().split(/\s+/)[0];
  const links = [
    downloads.windows.url && `- Windows: ${downloads.windows.url}`,
    downloads.macArm.url && `- Mac with Apple silicon (M1 or newer): ${downloads.macArm.url}`,
    downloads.macIntel.url && `- Mac with Intel: ${downloads.macIntel.url}`,
  ].filter(Boolean).join('\n');
  const access = `${planLabel(account.plan)} plan, ${plural(account.seats ?? 1, 'user')}${account.expiresAt ? `, until ${dateText(account.expiresAt)}` : ''}`;
  return [
    `Hi${first ? ` ${first}` : ''},`,
    '',
    'Your Manasites account is ready. To start:',
    '',
    '1. Download the app for your computer:',
    links,
    '2. Open it and sign in with this email address: ' + account.email,
    '3. Enter the 6-digit code we email you. That is all.',
    '',
    `Your access: ${access}.`,
    ...(downloads.note.trim() ? ['', downloads.note.trim()] : []),
    '',
    'If something doesn\'t work, reply to this email.',
  ].join('\n');
}

function SendInstallers({ detail }: { detail: CustomerDetail }) {
  const [downloads, setDownloads] = useState<Downloads | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { adminApi.downloads().then((answer) => setDownloads(downloadsOf(answer))).catch(setError); }, []);
  const message = useMemo(() => (downloads ? installersMessage(detail, downloads) : ''), [detail, downloads]);
  const hasLinks = downloads && [downloads.windows, downloads.macArm, downloads.macIntel].some((link) => link.url);
  const [shown, setShown] = useState(false);
  return (
    <Panel title="Send the installers" sub="Copy the message into an email to the customer. It has the download links and how to sign in."
      right={hasLinks ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" aria-expanded={shown} onClick={() => setShown((value) => !value)}>{shown ? 'Hide the message' : 'Show the message'}</Button>
          <CopyButton text={message} label="Copy the message" done="Message copied" variant="default" />
        </div>
      ) : undefined}>
      {error ? <LoadError what="The download links" error={error} />
        : !downloads ? <RowsSkeleton rows={2} label="Loading the download links" />
        : !hasLinks ? <Callout tone="warn" title="No download links yet" action={<a className="adm-link" href={adminHash({ page: 'settings' })}>Add them in Settings</a>}>Paste the Windows and Mac installer links in Admin › Settings first; then this box writes the message for you.</Callout>
        : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {([['Windows', downloads.windows], ['Mac (Apple silicon)', downloads.macArm], ['Mac (Intel)', downloads.macIntel]] as const).filter(([, link]) => link.url).map(([label, link]) => (
                <a key={label} className="adm-chip" href={link.url} target="_blank" rel="noreferrer"><Download className="size-4" /> {label}{link.version ? <span className="adm-chip__n">{link.version}</span> : null}</a>
              ))}
            </div>
            {shown && <textarea className="adm-message" readOnly value={message} aria-label="Message to send" rows={message.split('\n').length + 1} />}
          </div>
        )}
    </Panel>
  );
}

/* ---------- Plan & access ---------- */

function PlanTab({ detail, onChanged }: { detail: CustomerDetail; onChanged: () => Promise<void> }) {
  const account = detail.account;
  const initial = { name: account.name ?? '', company: account.company ?? '', plan: account.plan, seats: String(account.seats ?? 1), expiresAt: account.expiresAt ? localDay(account.expiresAt) : '', tags: tagsOf(account.tags).join(', ') };
  const [form, setForm] = useState(initial);
  const [days, setDays] = useState('30');
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const off = account.revoked ?? account.status === 'revoked';
  const set = (key: keyof typeof initial) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const seats = Number(form.seats);
    const answer = await run('save', () => adminApi.updateCustomer(account.id, {
      name: form.name.trim(), company: form.company.trim(), plan: form.plan, seats,
      expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : null, tags: form.tags,
    }), 'Saved');
    if (answer) await onChanged();
  };
  const extend = async (count: number) => { if (await run(`extend-${count}`, () => adminApi.extend(account.id, count), `Extended by ${plural(count, 'day')}`)) await onChanged(); };
  const toggle = async () => {
    if (!off && !(await confirm({ title: `Turn off access for ${account.email}?`, body: 'Their computers and web sign-in stop working at the next check (within minutes). Nothing is deleted; you can turn it back on.', confirmLabel: 'Turn off access', destructive: true, typed: account.email }))) return;
    if (await run('access', () => (off ? adminApi.restore(account.id) : adminApi.revoke(account.id)), off ? 'Access is back on' : 'Access turned off')) await onChanged();
  };
  const customDays = Number(days);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
      <Panel title="Plan and details" sub="What they have and who they are. Changes apply at their next check.">
        <form className="adm-form" onSubmit={(event) => void save(event)}>
          <Field label="Name"><Input value={form.name} onChange={set('name')} maxLength={120} /></Field>
          <Field label="Company"><Input value={form.company} onChange={set('company')} maxLength={120} /></Field>
          <Field label="Plan"><Select value={form.plan} onChange={set('plan')}>
            {!PLANS.some((plan) => plan.id === form.plan) && <option value={form.plan}>{planLabel(form.plan)}</option>}
            {PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.label}</option>)}
          </Select></Field>
          <Field label="Users"><Input type="number" min={1} max={1000} value={form.seats} onChange={set('seats')} /></Field>
          <Field label="Access ends" help="Empty = no end date."><Input type="date" value={form.expiresAt} onChange={set('expiresAt')} /></Field>
          <Field label="Tags"><Input value={form.tags} onChange={set('tags')} maxLength={200} placeholder="beta, agency" /></Field>
          <div className="adm-span flex flex-wrap gap-2.5 pt-1">
            <Button type="submit" disabled={!dirty || busy === 'save'}>{busy === 'save' ? <Spin /> : <Save />} Save changes</Button>
            {dirty && <Button variant="ghost" onClick={() => setForm(initial)}>Undo changes</Button>}
          </div>
        </form>
      </Panel>
      <div className="flex flex-col gap-4">
        <Panel title="Extend access" sub={account.expiresAt ? `Now ends ${dateText(account.expiresAt)}. Days are added to that date (or to today, if it has passed).` : 'No end date, so there is nothing to extend. To set one, use "Access ends" beside this.'}>
          <div className="flex flex-wrap items-end gap-2">
            {[7, 30, 90].map((count) => <Button key={count} variant="outline" size="sm" disabled={Boolean(busy) || !account.expiresAt} onClick={() => void extend(count)}>{busy === `extend-${count}` ? <Spin /> : <CalendarPlus />} +{count} days</Button>)}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="w-28"><Field label="Other (days)"><Input type="number" min={1} max={3650} value={days} onChange={(event) => setDays(event.target.value)} /></Field></div>
            <Button size="sm" disabled={Boolean(busy) || !account.expiresAt || !Number.isInteger(customDays) || customDays < 1 || customDays > 3650} onClick={() => void extend(customDays)}>Extend</Button>
          </div>
        </Panel>
        <Panel title={off ? 'Access is turned off' : 'Turn off access'} sub={off ? 'Their computers and web sign-in are refused. Turning it back on keeps everything as it was.' : 'For a refund, a dispute or misuse. Nothing is deleted.'}>
          <Button variant={off ? 'default' : 'destructive'} onClick={() => void toggle()} disabled={busy === 'access'}>{busy === 'access' ? <Spin /> : <Power />} {off ? 'Turn access back on' : 'Turn off access'}</Button>
        </Panel>
      </div>
    </div>
  );
}

/* ---------- Computers ---------- */

function ComputersTab({ detail, onChanged }: { detail: CustomerDetail; onChanged: () => Promise<void> }) {
  const confirm = useConfirm();
  const { busy, run } = useRun();
  const devices = detail.devices ?? [];
  const release = async (deviceId: string, name: string) => {
    if (!(await confirm({ title: `Release ${name}?`, body: 'That computer is signed out now and its seat is free. The customer can sign in again on it, or on another computer.', confirmLabel: 'Release the seat', destructive: true }))) return;
    if (await run(deviceId, () => adminApi.releaseDevice(deviceId), 'Seat released')) await onChanged();
  };
  return (
    <Panel title="Computers" sub={`${devices.filter((device) => device.active).length} of ${detail.account.seats ?? '—'} seats in use. Release a seat when someone changes computer.`}>
      {devices.length === 0 ? <Empty icon={<Laptop />} title="No computers yet" why="A computer shows here after the customer signs in to the desktop app." /> : (
        <TableScroll>
          <table className="adm-table">
            <thead><tr><th>Computer</th><th>System</th><th>App version</th><th>Last seen</th><th>State</th><th className="is-num"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{devices.map((device) => (
              <tr key={device.id}>
                <td className="is-name">{device.name || 'Unnamed computer'}<span className="is-sub">Added {dateText(device.createdAt)}</span></td>
                <td className="is-nowrap">{device.platform ?? '—'}</td>
                <td className="is-nowrap mm-mono">{device.appVersion ?? '—'}</td>
                <td className="is-nowrap adm-num" title={device.lastSeen ?? undefined}>{agoText(device.lastSeen)}</td>
                <td>{device.active ? <CustomerState status="active" /> : <span className="adm-muted">{device.signedOut ? 'Signed out' : 'Not active'}</span>}</td>
                <td className="is-num">{device.active && <Button size="sm" variant="outline" disabled={busy === device.id} onClick={() => void release(device.id, device.name || 'this computer')}>{busy === device.id ? <Spin /> : null} Release</Button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableScroll>
      )}
    </Panel>
  );
}

/* ---------- Purchases ---------- */


/** "Record a payment": money that didn't come through Stripe (an invoice, a bank transfer, cash). */
export function RecordPaymentDialog({ open, onClose, accountId, email, onDone }: { open: boolean; onClose: () => void; accountId: string; email: string; onDone: () => void }) {
  const blank = { item: 'studio-monthly', amount: '', method: 'invoice', at: localDay(new Date()), note: '' };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useRun();
  const set = (key: keyof typeof blank) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100_000) { setError('Enter the amount in US dollars (negative for a refund).'); return; }
    if (!form.item.trim()) { setError('Say what it was for.'); return; }
    setError(null);
    const answer = await run('record', () => adminApi.recordPayment({ accountId, item: form.item.trim(), amountUsd: Math.round(amount * 100) / 100, currency: 'usd', method: form.method, at: form.at ? new Date(`${form.at}T12:00:00`).toISOString() : undefined, note: form.note.trim() || undefined }), 'Payment recorded');
    if (answer) { setForm(blank); onClose(); onDone(); }
  };
  return (
    <Modal open={open} onClose={onClose} busy={busy === 'record'} title="Record a payment" description={`For ${email}. Use this for money that didn't come through Stripe. It only records it; it doesn't charge anyone.`}>
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <div className="adm-span"><Field label="What it was for"><Input value={form.item} onChange={set('item')} maxLength={120} placeholder="studio-monthly" /></Field></div>
        <Field label="Amount (USD)"><Input type="number" step="0.01" value={form.amount} onChange={set('amount')} placeholder="49.00" required /></Field>
        <Field label="How they paid"><Select value={form.method} onChange={set('method')}>{Object.entries(METHOD_WORD).map(([key, word]) => <option key={key} value={key}>{word}</option>)}</Select></Field>
        <Field label="Date"><Input type="date" value={form.at} onChange={set('at')} /></Field>
        <Field label="Note"><Input value={form.note} onChange={set('note')} maxLength={300} placeholder="Invoice #1042" /></Field>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={onClose} disabled={busy === 'record'}>Cancel</Button>
          <Button type="submit" disabled={busy === 'record'}>{busy === 'record' ? <Spin /> : <Receipt />} Record the payment</Button>
        </div>
      </form>
    </Modal>
  );
}

function PurchasesTab({ detail, onChanged }: { detail: CustomerDetail; onChanged: () => Promise<void> }) {
  const [recording, setRecording] = useState(false);
  const rows = detail.purchases ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Purchases" sub="Every money event for this customer: Stripe, Lemon Squeezy, and payments recorded by hand." right={<Button size="sm" onClick={() => setRecording(true)}><Plus /> Record a payment</Button>}>
        {rows.length === 0 ? <Empty icon={<Receipt />} title="No purchases yet" why="Stripe payments show here by themselves. Record an invoice or a bank transfer by hand." /> : <PurchaseRows rows={rows} />}
        <RecordPaymentDialog open={recording} onClose={() => setRecording(false)} accountId={detail.account.id} email={detail.account.email} onDone={() => void onChanged()} />
      </Panel>
      <CreditRefunds accountId={detail.account.id} email={detail.account.email} onChanged={onChanged} />
    </div>
  );
}

const TOPUP_WORD: Record<string, string> = { topup: 'Credits bought', auto_recharge: 'Auto-recharge' };
const TOPUP_STATUS: Record<string, { word: string; tone: string }> = {
  paid: { word: 'Paid', tone: 'ok' }, refunded: { word: 'Refunded', tone: 'neutral' }, disputed: { word: 'Disputed', tone: 'danger' },
  'dispute won': { word: 'Dispute won', tone: 'ok' }, 'disputed, cleared by admin': { word: 'Dispute cleared', tone: 'neutral' },
};

/**
 * Credit purchases by card, each with "Refund" for its unused credits (the Cloud's billing/topups.ts
 * refundTopup: the money goes back to the same card, in proportion to what was paid; Stripe keeps its
 * fee). The "Refunds" row on Purchases comes later, from Stripe's charge.refunded webhook.
 */
function CreditRefunds({ accountId, email, onChanged }: { accountId: string; email: string; onChanged: () => Promise<void> }) {
  const [data, setData] = useState<{ purchases: TopupPurchase[]; paused: boolean } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [picked, setPicked] = useState<TopupPurchase | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    try { setData(await adminApi.topups(accountId)); setError(null); } catch (caught) { setError(caught); }
  }, [accountId]);
  useEffect(() => { setData(null); void load(); }, [load]);
  if (error) return <LoadError what="The credit purchases" error={error} onRetry={() => void load()} />;
  if (!data) return <Panel title="Refund unused credits"><RowsSkeleton rows={2} label="Loading the credit purchases" /></Panel>;
  if (data.purchases.length === 0) return null;
  const done = async () => { setOpen(false); await Promise.all([load(), onChanged()]); };
  return (
    <Panel title="Refund unused credits" sub="Credits bought by card. A refund takes back credits that are not used yet and pays them back to the same card.">
      {data.paused && <div className="mb-3"><Callout tone="warn" title="A payment is disputed">Buying credits and auto-recharge are paused for this customer. A disputed payment can't be refunded here: the card company has the money now.</Callout></div>}
      <TableScroll>
        <table className="adm-table">
          <thead><tr><th>When</th><th>What</th><th className="is-num">Credits</th><th className="is-num">Taken back</th><th className="is-num">Can refund</th><th>Status</th><th><span className="sr-only">Refund</span></th></tr></thead>
          <tbody>{data.purchases.map((row) => {
            const status = TOPUP_STATUS[row.status] ?? { word: row.status, tone: 'neutral' };
            return (
              <tr key={row.sessionId}>
                <td className="is-nowrap adm-num">{dateTimeText(row.at)}</td>
                <td className="is-name">{TOPUP_WORD[row.item] ?? row.item}{row.test ? <> <span className="adm-pill" data-tone="warn" title="Stripe test mode: no real money"><i />Test</span></> : null}</td>
                <td className="is-num">{usdText(row.creditsUsd)}</td>
                <td className="is-num">{row.takenBackUsd > 0 ? usdText(row.takenBackUsd) : '—'}</td>
                <td className="is-num">{usdText(row.refundableUsd)}</td>
                <td><span className="adm-pill" data-tone={status.tone}><i />{status.word}</span></td>
                <td className="is-nowrap"><Button size="sm" variant="outline" disabled={row.refundableUsd < 0.01} onClick={() => { setPicked(row); setOpen(true); }} aria-label={`Refund credits bought ${dateTimeText(row.at)}`}><Undo2 /> Refund</Button></td>
              </tr>
            );
          })}</tbody>
        </table>
      </TableScroll>
      <RefundDialog open={open} purchase={picked} accountId={accountId} email={email} onClose={() => setOpen(false)} onDone={() => void done()} />
    </Panel>
  );
}

function RefundDialog({ open, purchase, accountId, email, onClose, onDone }: { open: boolean; purchase: TopupPurchase | null; accountId: string; email: string; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useRun();
  const max = purchase?.refundableUsd ?? 0;
  useEffect(() => { if (open && purchase) { setAmount(purchase.refundableUsd.toFixed(2)); setError(null); } }, [open, purchase]);
  const value = Number(amount);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!purchase) return;
    if (!Number.isFinite(value) || value < 0.01 || value > max + 0.005) { setError(`Enter an amount from $0.01 to ${usdText(max)}.`); return; }
    setError(null);
    // All of it: send no amount, so the Cloud refunds what is free at that moment.
    const all = Math.abs(value - max) < 0.005;
    const answer = await run('refund', () => adminApi.refundTopup(accountId, purchase.sessionId, all ? undefined : Math.round(value * 100) / 100),
      (result) => `${usdText(result.refundedCreditsUsd)} of credits refunded: ${usdText(result.refundUsd)} back to the card`);
    if (answer) onDone();
  };
  return (
    <Modal open={open} onClose={onClose} busy={busy === 'refund'} title="Refund unused credits"
      description={purchase ? <>For {email}: {TOPUP_WORD[purchase.item]?.toLowerCase() ?? purchase.item} on {dateTimeText(purchase.at)}, {usdText(purchase.creditsUsd)} of credits.{purchase.test ? ' Test mode: no real money moves.' : ''}</> : null}>
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <div className="adm-span"><Field label="Credits to refund (USD)" help={`Up to ${usdText(max)}: the unused credits of this purchase.`}>
          <Input type="number" step="0.01" min={0.01} max={max} value={amount} onChange={(event) => setAmount(event.target.value)} required />
        </Field></div>
        <p className="adm-span text-[13px] text-muted-foreground">The balance goes down by this amount now. The card gets back the same share of what they paid (tax included); Stripe keeps its fee. A refund can't be undone.</p>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={onClose} disabled={busy === 'refund'}>Cancel</Button>
          <Button type="submit" variant="destructive" disabled={busy === 'refund'}>{busy === 'refund' ? <Spin /> : <Undo2 />} Refund {Number.isFinite(value) && value > 0 ? usdText(value) : ''}</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Credits ---------- */

function CreditsTab({ detail, onChanged }: { detail: CustomerDetail; onChanged: () => Promise<void> }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const value = Number(amount);
  const valid = Number.isFinite(value) && value !== 0 && Math.abs(value) <= 10_000;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    if (value < 0 && !(await confirm({ title: `Remove ${usdText(-value)} of credits?`, body: 'The balance goes down by this amount. Builds already running keep what they hold.', confirmLabel: 'Remove credits', destructive: true }))) return;
    if (await run('credits', () => adminApi.addCredits(detail.account.id, Math.round(value * 100) / 100, note.trim()), value > 0 ? `${usdText(value)} added` : `${usdText(-value)} removed`)) { setAmount(''); setNote(''); await onChanged(); }
  };
  const ledger = detail.credits?.ledger ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_3fr]">
      <Panel title="Add or remove credits" sub={`Web builds spend credits. Balance now: ${usdText(balanceOf(detail))}.${(detail.account.credits?.testUsd ?? 0) > 0 ? ` Of it, ${usdText(detail.account.credits!.testUsd!)} are test credits (Stripe test mode).` : ''}${detail.account.autoRecharge?.enabled ? ` Auto-recharge is on${detail.account.autoRecharge.card?.last4 ? ` (card •••• ${detail.account.autoRecharge.card.last4})` : ''}.` : ''}`}>
        <form className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
          <Field label="Amount (USD)" help="Negative to remove, for example -5."><Input type="number" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="20" /></Field>
          <Field label="Note (the customer sees it)"><Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} placeholder="Welcome credits" /></Field>
          <div><Button type="submit" disabled={!valid || busy === 'credits'}>{busy === 'credits' ? <Spin /> : <Wallet />} {value < 0 ? 'Remove credits' : 'Add credits'}</Button></div>
        </form>
      </Panel>
      <Panel title="Credit history" sub="Newest first.">
        {ledger.length === 0 ? <Empty title="No credit movements yet" /> : (
          <TableScroll>
            <table className="adm-table">
              <thead><tr><th>When</th><th>What</th><th className="is-num">Amount</th></tr></thead>
              <tbody>{ledger.map((row) => (
                <tr key={row.id}><td className="is-nowrap adm-num">{dateTimeText(row.at)}</td><td className="is-name">{row.note || row.kind}{row.test ? <> <span className="adm-pill" data-tone="warn" title="Stripe test mode: no real money"><i />Test</span></> : null}<span className="is-sub">{row.kind}</span></td>
                  <td className="is-num" style={row.amountUsd < 0 ? { color: 'var(--mm-red)' } : undefined}>{row.amountUsd > 0 ? '+' : ''}{usdText(row.amountUsd)}</td></tr>
              ))}</tbody>
            </table>
          </TableScroll>
        )}
      </Panel>
    </div>
  );
}

/* ---------- Builds, notes, activity ---------- */

function BuildsTab({ detail }: { detail: CustomerDetail }) {
  const runs = detail.runs ?? [];
  const builds = detail.builds ?? [];
  return (
    <div className="flex flex-col gap-4">
      <AccountBuilds accountId={detail.account.id} />
      <Panel title="Web builds" sub="Their last 20 web build runs: credits held while it ran, and what it charged.">
        {runs.length === 0 ? <Empty title="No web builds yet" /> : (
          <TableScroll>
            <table className="adm-table">
              <thead><tr><th>Started</th><th>Build</th><th>Status</th><th className="is-num">Held</th><th className="is-num">Charged</th></tr></thead>
              <tbody>{runs.map((run) => (
                <tr key={run.ref}>
                  <td className="is-nowrap adm-num">{dateTimeText(run.startedAt)}</td>
                  <td className="is-name">{run.build || run.ref}</td>
                  <td className="is-nowrap">{run.status}</td>
                  <td className="is-num">{usdText(run.heldUsd)}</td>
                  <td className="is-num">{run.chargedUsd == null ? '—' : usdText(run.chargedUsd)}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableScroll>
        )}
      </Panel>
      <Panel title="Desktop builds" sub="Builds the desktop app ran on their computer (the last 20). No charge per build.">
        {builds.length === 0 ? <Empty title="No desktop builds yet" /> : (
          <TableScroll>
            <table className="adm-table">
              <thead><tr><th>Started</th><th>Build</th><th>Status</th><th className="is-num">Steps</th></tr></thead>
              <tbody>{builds.map((build, index) => (
                <tr key={String(build.id ?? index)}>
                  <td className="is-nowrap adm-num">{dateTimeText(field<string>(build, 'createdAt') ?? null)}</td>
                  <td className="is-name mm-mono">{String(build.id ?? '—')}{build.recipeVersion ? <span className="is-sub">Recipe {String(build.recipeVersion)}</span> : null}</td>
                  <td className="is-nowrap">{String(build.status ?? '—')}</td>
                  <td className="is-num">{String(build.steps ?? '—')}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableScroll>
        )}
      </Panel>
    </div>
  );
}

function NotesTab({ detail, onChanged }: { detail: CustomerDetail; onChanged: () => Promise<void> }) {
  const [body, setBody] = useState('');
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim()) return;
    if (await run('add', () => adminApi.addNote(detail.account.id, body.trim()), 'Note added')) { setBody(''); await onChanged(); }
  };
  const remove = async (noteId: string) => {
    if (!(await confirm({ title: 'Delete this note?', body: 'It is removed for good. The activity log keeps a line that a note was deleted.', confirmLabel: 'Delete note', destructive: true }))) return;
    if (await run(noteId, () => adminApi.deleteNote(noteId), 'Note deleted')) await onChanged();
  };
  const notes = detail.notes ?? [];
  return (
    <Panel title="Notes" sub="Only you see these. Calls, promises, special prices.">
      <form className="flex flex-col gap-2" onSubmit={(event) => void add(event)}>
        <textarea className="adm-textarea" value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} placeholder="Promised the Agency plan at the Studio price until March." aria-label="New note" />
        <div><Button type="submit" size="sm" disabled={!body.trim() || busy === 'add'}>{busy === 'add' ? <Spin /> : <Plus />} Add note</Button></div>
      </form>
      <div className="adm-rows mt-4">
        {notes.length === 0 ? <Empty title="No notes yet" /> : notes.map((note) => (
          <div key={note.id} className="!items-start">
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed" style={{ overflowWrap: 'anywhere' }}>{note.body}</p>
              <p className="adm-when mt-1">{dateTimeText(note.at)}{note.by ? ` · ${note.by}` : ''}</p>
            </div>
            <button type="button" className="adm-icon-btn" aria-label="Delete this note" disabled={busy === note.id} onClick={() => void remove(note.id)}><Trash2 aria-hidden /></button>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function ActivityTab({ detail }: { detail: CustomerDetail }) {
  const rows = detail.audit ?? [];
  return (
    <Panel title="Activity" sub="The last 50 things that happened to this account, newest first.">
      {rows.length === 0 ? <Empty title="Nothing yet" /> : (
        <div className="adm-rows">{rows.map((row) => (
          <div key={row.id}>
            <span className="adm-when w-36">{dateTimeText(row.at)}</span>
            <span className="min-w-0 flex-1 text-[14px] font-semibold">{actionWord(row.action)}</span>
            <span className="adm-muted text-[13px]">{String(row.by ?? row.detail?.by ?? row.actor ?? '')}</span>
          </div>
        ))}</div>
      )}
    </Panel>
  );
}

