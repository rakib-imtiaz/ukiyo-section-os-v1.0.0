// Invite codes for early users: "New invite code" (who it's for, plan, users, access days, web
// credits, uses, valid days, private note) → a link card to copy; the table (Code, For, Plan, Days,
// Uses, State, Created) with Copy link / Revoke, and the sign-ups under each row.
// Edit (all fields, on/off) and Delete (never-used codes only; a used code gets "Turn off").
// Data: GET/POST /api/hosted/admin/invites, POST /invites/:id/revoke, PATCH|DELETE /invites/:id. Both roles
// (server/hosted/roles.ts); for an admin, sign-ups are plain text and nothing says who in the team made a code.
import { useState, type FormEvent } from 'react';
import { Ban, ChevronDown, Copy, Link2, Pencil, Plus, Power, Ticket, Trash2 } from 'lucide-react';
import { Button, Field, Input, Select } from '../../factory/ui';
import { PLANS, planLabel, staffApi as adminApi, type InviteRow } from './staff-api';
import { Chips, CopyButton, Empty, LoadError, Modal, PageHeader, Pager, Panel, RowsSkeleton, SearchBox, Spin, TableScroll, agoText, copyText, dateText, plural, useConfirm, useDebounced, usePaged, useRun, usdText } from './parts';
import { InviteState } from './staff-words';
import { CustomerName, useConsole } from './console';
import { useToast } from '../../factory/ui';

const CHIPS = [{ id: 'open', label: 'Open' }, { id: 'used', label: 'Used' }, { id: 'expired', label: 'Expired' }, { id: 'revoked', label: 'Revoked' }, { id: 'all', label: 'All' }];
export const inviteLink = (row: Pick<InviteRow, 'code' | 'link'>) => row.link || `${window.location.origin}/#signin?code=${encodeURIComponent(row.code)}`;

export function InvitesPage() {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const [status, setStatus] = useState('open');
  const [creating, setCreating] = useState(false);
  const [made, setMade] = useState<InviteRow | null>(null);
  const list = usePaged(adminApi.invites, { q: query || undefined, status });
  const items = list.items ?? [];
  const none = list.items !== null && !list.error && (list.counts.all ?? list.total) === 0 && !query && status === 'all';
  return (
    <div className="adm-page">
      <PageHeader title="Invite codes" count={list.items === null ? null : list.counts.open ?? null} countTone="ok" sentence="A code gives one early user a plan for a set time, and can make their account. Send them the link."
        actions={<Button onClick={() => setCreating(true)}><Plus /> New invite code</Button>} />
      {made && (
        <div className="adm-linkcard" role="status">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="adm-h2">Send this link to {made.label}</p><p className="adm-panel__sub">Or give them the code <b className="adm-code">{made.code}</b>. It works until {dateText(made.expiresAt)}{made.maxUses > 1 ? `, for ${plural(made.maxUses, 'person', 'people')}` : ''}.</p></div>
            <Button variant="ghost" size="sm" onClick={() => setMade(null)}>Done</Button>
          </div>
          <code className="adm-linkcard__url">{inviteLink(made)}</code>
          <div className="flex flex-wrap gap-2"><CopyButton text={inviteLink(made)} label="Copy link" done="Link copied" variant="default" /><CopyButton text={made.code} label="Copy code" done="Code copied" /></div>
        </div>
      )}
      <Panel>
        {none ? <Empty icon={<Ticket />} title="No codes yet" why="Make a code for someone you're inviting, then send them the sign-in link." action={<Button size="sm" onClick={() => setCreating(true)}><Plus /> New invite code</Button>} /> : (
          <>
            <div className="adm-toolbar">
              <div className="adm-toolbar__row"><SearchBox value={q} onChange={setQ} placeholder="Search who it's for, the code or a sign-up's email" /></div>
              <Chips chips={CHIPS} value={status} onChange={setStatus} counts={list.counts} />
              <p className="adm-num" role="status">{list.items === null ? 'Loading…' : `${plural(list.total, 'code')}${list.busy ? ' · loading…' : ''}`}</p>
            </div>
            {list.error ? <LoadError what="Invite codes" error={list.error} onRetry={() => void list.reload()} />
              : list.items === null ? <RowsSkeleton />
              : items.length === 0 ? <Empty title={query ? 'No code matches' : status === 'open' ? 'No open codes' : 'None here'} why={query ? `Nothing matches “${query}”.` : 'Pick another filter, or make a new code.'} action={<Button size="sm" variant="outline" onClick={() => { setQ(''); setStatus('all'); }}>Show all codes</Button>} />
              : <><InviteTable rows={items} onChanged={() => void list.reload()} /><Pager page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.goTo} busy={list.busy} /></>}
          </>
        )}
      </Panel>
      <NewInviteDialog open={creating} onClose={() => setCreating(false)} onMade={(row) => { setMade(row); setStatus('open'); void list.reload(); }} />
    </div>
  );
}

export function InviteTable({ rows, onChanged, openId = null }: { rows: InviteRow[]; onChanged: () => void; openId?: string | null }) {
  // Who in the team made a code: the super admin's view only.
  const showActors = useConsole().role === 'super_admin';
  const [open, setOpen] = useState<string | null>(openId);
  const [editing, setEditing] = useState<InviteRow | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const { busy, run } = useRun();
  const revoke = async (row: InviteRow) => {
    if (!(await confirm({ title: `Turn off the code for ${row.label}?`, body: 'Nobody can use it any more. People who already joined with it keep their access.', confirmLabel: 'Turn off', destructive: true }))) return;
    if (await run(row.id, () => adminApi.revokeInvite(row.id), 'Code turned off')) onChanged();
  };
  const turnOn = async (row: InviteRow) => {
    if (await run(row.id, () => adminApi.updateInvite(row.id, { active: true }), 'Code turned on')) onChanged();
  };
  const remove = async (row: InviteRow) => {
    if (!(await confirm({ title: `Delete the code for ${row.label}?`, body: 'Nobody has used this code, so it is removed for good. A code that people used can only be turned off, so their sign-up history stays with their purchase records.', confirmLabel: 'Delete code', destructive: true }))) return;
    if (await run(row.id, () => adminApi.deleteInvite(row.id), 'Code deleted')) onChanged();
  };
  const copy = async (row: InviteRow) => { const ok = await copyText(inviteLink(row)); toast.push({ title: ok ? 'Link copied' : 'Could not copy', variant: ok ? 'success' : 'warning' }); };
  return (
    <>
    <TableScroll stickyMenu>
      <table className="adm-table">
        <thead><tr><th>Code</th><th>For</th><th>Plan</th><th className="is-num">Days</th><th>Uses</th><th>State</th><th>Created</th><th className="adm-menu-col adm-menu-col--wide !w-auto"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.flatMap((row) => {
            const used = row.redemptions ?? [];
            const expanded = open === row.id;
            return [
              <tr key={row.id}>
                <td className="is-nowrap"><span className="adm-code">{row.code}</span></td>
                <td className="is-name">
                  {row.label}
                  <button type="button" className="adm-link is-sub mt-0.5 inline-flex items-center gap-1 !text-[12.5px]" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : row.id)}>
                    {used.length ? plural(used.length, 'sign-up') : 'Details'}<ChevronDown className="size-3.5" style={{ transform: expanded ? 'rotate(180deg)' : undefined }} aria-hidden />
                  </button>
                </td>
                <td className="is-nowrap">{planLabel(row.plan)}{row.seats > 1 ? ` · ${row.seats} users` : ''}{row.creditsUsd ? <span className="is-sub">+{usdText(row.creditsUsd)} credits</span> : null}</td>
                <td className="is-num">{row.days}</td>
                <td className="is-nowrap adm-num">{row.uses} / {row.maxUses}</td>
                <td><InviteState state={row.state} /></td>
                <td className="is-nowrap adm-num" title={row.createdAt ?? undefined}>{agoText(row.createdAt)}<span className="is-sub">{row.state === 'open' ? `Valid until ${dateText(row.expiresAt)}` : row.state === 'revoked' ? `Revoked ${dateText(row.revokedAt)}` : row.state === 'expired' ? `Expired ${dateText(row.expiresAt)}` : 'Used up'}</span></td>
                <td className="adm-menu-col adm-menu-col--wide !w-auto">
                  <div className="flex flex-wrap items-center justify-end gap-2 whitespace-nowrap">
                    {row.state === 'open' && <Button size="sm" variant="outline" onClick={() => void copy(row)}><Link2 /> Copy link</Button>}
                    <Button size="sm" variant="outline" onClick={() => setEditing(row)}><Pencil /> Edit</Button>
                    {row.state === 'revoked' && <Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => void turnOn(row)}>{busy === row.id ? <Spin /> : <Power />} Turn on</Button>}
                    {row.state !== 'revoked' && row.uses > 0 && <Button size="sm" variant="ghost" className="text-destructive" disabled={busy === row.id} onClick={() => void revoke(row)}>{busy === row.id ? <Spin /> : <Ban />} Turn off</Button>}
                    {row.uses === 0 && <Button size="sm" variant="ghost" className="text-destructive" disabled={busy === row.id} onClick={() => void remove(row)}>{busy === row.id ? <Spin /> : <Trash2 />} Delete</Button>}
                  </div>
                </td>
              </tr>,
              expanded ? (
                <tr key={`${row.id}-detail`} className="adm-detail-row">
                  <td colSpan={8}>
                    <div className="flex flex-col gap-2 rounded-lg p-3 text-[13.5px]" style={{ background: 'var(--mm-surface-2)' }}>
                      <p className="adm-muted">Made {agoText(row.createdAt)}{row.createdBy && showActors ? ` by ${row.createdBy}` : ''}. <button type="button" className="adm-link inline-flex items-center gap-1" onClick={() => void copyText(row.code)}><Copy className="size-3.5" /> Copy code</button></p>
                      {row.note && <p style={{ overflowWrap: 'anywhere' }}>{row.note}</p>}
                      {used.length === 0 ? <p className="adm-muted">No sign-ups yet.</p> : (
                        <ul className="adm-rows m-0 list-none p-0">{used.map((entry) => (
                          <li key={`${entry.email}-${entry.at}`}>
                            <CustomerName id={entry.accountId}>{entry.email}</CustomerName>
                            <span className="adm-when">{agoText(entry.at)}</span>
                          </li>
                        ))}</ul>
                      )}
                    </div>
                  </td>
                </tr>
              ) : null,
            ];
          })}
        </tbody>
      </table>
    </TableScroll>
    <EditInviteDialog row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />
    </>
  );
}

const DAY_CHOICES = [7, 14, 30];

function NewInviteDialog({ open, onClose, onMade }: { open: boolean; onClose: () => void; onMade: (row: InviteRow) => void }) {
  const blank = { label: '', plan: 'desktop_studio', seats: '1', days: '30', other: false, credits: '0', maxUses: '1', validDays: '14', note: '' };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useRun();
  const set = (key: keyof typeof blank) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const close = () => { if (busy !== 'make') { setForm(blank); setError(null); onClose(); } };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const numbers = { seats: Number(form.seats), days: Number(form.days), credits: Number(form.credits || 0), maxUses: Number(form.maxUses), validDays: Number(form.validDays) };
    if (!form.label.trim()) { setError('Say who it is for.'); return; }
    if (!Number.isInteger(numbers.days) || numbers.days < 1 || numbers.days > 365) { setError('Access is 1 to 365 days.'); return; }
    if (!Number.isInteger(numbers.seats) || numbers.seats < 1 || numbers.seats > 1000) { setError('Users is a whole number from 1.'); return; }
    if (!Number.isFinite(numbers.credits) || numbers.credits < 0 || numbers.credits > 500) { setError('Web credits are $0 to $500.'); return; }
    if (!Number.isInteger(numbers.maxUses) || numbers.maxUses < 1 || numbers.maxUses > 50) { setError('Uses is 1 to 50.'); return; }
    if (!Number.isInteger(numbers.validDays) || numbers.validDays < 1 || numbers.validDays > 365) { setError('Valid for 1 to 365 days.'); return; }
    setError(null);
    const answer = await run('make', () => adminApi.createInvite({ label: form.label.trim(), note: form.note.trim() || undefined, plan: form.plan, seats: numbers.seats, days: numbers.days, creditsUsd: numbers.credits || undefined, maxUses: numbers.maxUses, validDays: numbers.validDays }), `Code made for ${form.label.trim()}`);
    if (answer) {
      const row = { ...(answer.invite ?? answer), link: answer.link ?? answer.invite?.link ?? answer.link } as InviteRow;
      setForm(blank); onClose(); onMade(row);
    }
  };
  return (
    <Modal open={open} onClose={close} busy={busy === 'make'} wide title="New invite code" description="One code for the person you invite. Signing in with it gives them this plan for the days you pick.">
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <div className="adm-span"><Field label="Who it's for"><Input value={form.label} onChange={set('label')} maxLength={80} placeholder="Vivien, Huya Studio" required /></Field></div>
        <Field label="Plan"><Select value={form.plan} onChange={set('plan')}>{PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.label}</option>)}</Select></Field>
        <Field label="Users"><Input type="number" min={1} max={1000} value={form.seats} onChange={set('seats')} /></Field>
        <div className="adm-span flex flex-col gap-2">
          <span className="adm-field-label" id="invite-days">Access</span>
          <div className="flex flex-wrap items-center gap-3" aria-labelledby="invite-days">
            <div className="adm-seg" role="group" aria-label="Access length">
              {DAY_CHOICES.map((days) => <button key={days} type="button" aria-pressed={!form.other && form.days === String(days)} onClick={() => setForm((current) => ({ ...current, days: String(days), other: false }))}>{days} days</button>)}
              <button type="button" aria-pressed={form.other} onClick={() => setForm((current) => ({ ...current, other: true }))}>Other</button>
            </div>
            {form.other && <label className="flex items-center gap-2 text-[13.5px]"><Input type="number" min={1} max={365} value={form.days} onChange={set('days')} className="w-24" aria-label="Access in days" /> days (1 to 365)</label>}
          </div>
        </div>
        <Field label="Web credits ($)" help="Credits for web builds, 0 to 500."><Input type="number" min={0} max={500} step={1} value={form.credits} onChange={set('credits')} /></Field>
        <Field label="Uses" help="Up to 50. Each use is one person."><Input type="number" min={1} max={50} value={form.maxUses} onChange={set('maxUses')} /></Field>
        <Field label="Valid for (days)" help="Then the unused code stops working."><Input type="number" min={1} max={365} value={form.validDays} onChange={set('validDays')} /></Field>
        <Field label="Private note"><Input value={form.note} onChange={set('note')} maxLength={300} placeholder="Met at the summit" /></Field>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={close} disabled={busy === 'make'}>Cancel</Button>
          <Button type="submit" disabled={busy === 'make'}>{busy === 'make' ? <Spin /> : <Plus />} Make the code</Button>
        </div>
      </form>
    </Modal>
  );
}

/** The date input shows the end date in the viewer's own time zone (the same day the table shows). */
const dayInput = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

function EditInviteDialog({ row, onClose, onSaved }: { row: InviteRow | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const { busy, run } = useRun();
  if (row && seen !== row.id) {
    setSeen(row.id); setError(null); setActive(row.state !== 'revoked');
    setForm({ label: row.label, note: row.note ?? '', plan: row.plan, seats: String(row.seats), days: String(row.days), credits: String(row.creditsUsd ?? 0), maxUses: String(row.maxUses), expires: dayInput(row.expiresAt) });
  }
  if (!row && seen !== null) setSeen(null);
  const set = (key: string) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!row) return;
    const n = { seats: Number(form.seats), days: Number(form.days), credits: Number(form.credits || 0), maxUses: Number(form.maxUses) };
    if (!form.label.trim()) { setError('Say who it is for.'); return; }
    if (!Number.isInteger(n.seats) || n.seats < 1 || n.seats > 1000) { setError('Users is a whole number from 1.'); return; }
    if (!Number.isInteger(n.days) || n.days < 1 || n.days > 365) { setError('Access is 1 to 365 days.'); return; }
    if (!Number.isFinite(n.credits) || n.credits < 0 || n.credits > 500) { setError('Web credits are $0 to $500.'); return; }
    if (!Number.isInteger(n.maxUses) || n.maxUses < 1 || n.maxUses > 50) { setError('Uses is 1 to 50.'); return; }
    if (n.maxUses < row.uses) { setError(`Uses cannot be below ${row.uses}, the number already made.`); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expires)) { setError('Pick an end date.'); return; }
    setError(null);
    // A changed end date runs to the end of the picked day (viewer's time zone).
    const expiresAt = dayInput(row.expiresAt) === form.expires ? undefined : new Date(`${form.expires}T23:59:59`).toISOString();
    const answer = await run('edit', () => adminApi.updateInvite(row.id, { label: form.label.trim(), note: form.note.trim(), plan: form.plan, seats: n.seats, days: n.days, creditsUsd: n.credits, maxUses: n.maxUses, ...(expiresAt ? { expiresAt } : {}), active }), 'Code saved');
    if (answer) onSaved();
  };
  return (
    <Modal open={Boolean(row)} onClose={() => { if (busy !== 'edit') onClose(); }} busy={busy === 'edit'} wide title="Edit invite code" description={row ? `${row.code} stays the same. Changes count for people who use it from now on.` : undefined}>
      <form className="adm-form" onSubmit={(event) => void submit(event)}>
        <div className="adm-span"><Field label="Who it's for"><Input value={form.label ?? ''} onChange={set('label')} maxLength={80} required /></Field></div>
        <Field label="Plan"><Select value={form.plan ?? ''} onChange={set('plan')}>{PLANS.map((plan) => <option key={plan.id} value={plan.id}>{plan.label}</option>)}</Select></Field>
        <Field label="Users"><Input type="number" min={1} max={1000} value={form.seats ?? ''} onChange={set('seats')} /></Field>
        <Field label="Access (days)"><Input type="number" min={1} max={365} value={form.days ?? ''} onChange={set('days')} /></Field>
        <Field label="Web credits ($)" help="0 to 500."><Input type="number" min={0} max={500} step={1} value={form.credits ?? ''} onChange={set('credits')} /></Field>
        <Field label="Uses" help={row?.uses ? `${row.uses} already made. Up to 50.` : 'Up to 50.'}><Input type="number" min={Math.max(1, row?.uses ?? 1)} max={50} value={form.maxUses ?? ''} onChange={set('maxUses')} /></Field>
        <Field label="Works until"><Input type="date" value={form.expires ?? ''} onChange={set('expires')} /></Field>
        <div className="adm-span"><Field label="Private note"><Input value={form.note ?? ''} onChange={set('note')} maxLength={300} /></Field></div>
        <div className="adm-span flex flex-col gap-2">
          <span className="adm-field-label" id="invite-active">Code is</span>
          <div className="adm-seg" role="group" aria-labelledby="invite-active">
            <button type="button" aria-pressed={active} onClick={() => setActive(true)}>On</button>
            <button type="button" aria-pressed={!active} onClick={() => setActive(false)}>Off</button>
          </div>
        </div>
        {error && <p className="adm-span text-[13px] font-semibold text-destructive" role="alert">{error}</p>}
        <div className="adm-span flex flex-wrap justify-end gap-2.5 pt-1">
          <Button variant="outline" onClick={onClose} disabled={busy === 'edit'}>Cancel</Button>
          <Button type="submit" disabled={busy === 'edit'}>{busy === 'edit' ? <Spin /> : <Pencil />} Save changes</Button>
        </div>
      </form>
    </Modal>
  );
}
