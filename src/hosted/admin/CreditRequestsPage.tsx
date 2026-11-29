// Admin → Credit requests (server/hosted/credit-requests.ts): customers ask for credits from the
// credits button; approve adds them (with a ledger note), decline sends a note. The customer sees
// the answer under the credits button and in Settings. No card payment yet.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, HandCoins, X } from 'lucide-react';
import { Button, Field, Input } from '../../factory/ui';
import { adminApi, type AdminCreditRequest } from './api';
import { Chips, Empty, LoadError, Modal, PageHeader, Panel, Pill, RowsSkeleton, Spin, TableScroll, agoText, dateTimeText, usdText, useRun } from './parts';

const STATUS: Record<AdminCreditRequest['status'], { word: string; tone: 'warn' | 'ok' | 'neutral' }> = {
  open: { word: 'Waiting', tone: 'warn' }, approved: { word: 'Approved', tone: 'ok' }, declined: { word: 'Declined', tone: 'neutral' },
};

export function CreditRequestsPage() {
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [rows, setRows] = useState<AdminCreditRequest[] | null>(null);
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [answering, setAnswering] = useState<{ request: AdminCreditRequest; kind: 'approve' | 'decline' } | null>(null);
  const load = useCallback(async () => {
    try { const answer = await adminApi.creditRequests(filter); setRows(answer.requests); setOpenCount(answer.openCount); setError(null); } catch (caught) { setError(caught); }
  }, [filter]);
  useEffect(() => { setRows(null); void load(); }, [load]);
  return (
    <div className="adm-page">
      <PageHeader title="Credit requests" count={openCount} countTone={openCount ? 'warn' : 'neutral'} sentence="Customers ask for credits from the credits button. Approve to add them, or decline with a note. They see your answer." />
      <Panel right={<Chips chips={[{ id: 'open', label: 'Waiting' }, { id: 'all', label: 'All' }]} value={filter} onChange={(id) => setFilter(id as 'open' | 'all')} />}>
        {error ? <LoadError what="Credit requests" error={error} onRetry={() => void load()} />
          : !rows ? <RowsSkeleton rows={4} />
            : rows.length === 0 ? <Empty icon={<HandCoins />} title={filter === 'open' ? 'Nothing waiting' : 'No requests yet'} why="When a customer asks for credits, the request shows here." />
              : (
                <TableScroll>
                  <table className="adm-table">
                    <thead><tr><th>Customer</th><th className="is-num">Asked for</th><th>Note</th><th>Asked</th><th>Status</th><th aria-label="Actions" /></tr></thead>
                    <tbody>{rows.map((row) => (
                      <tr key={row.id}>
                        <td className="is-name"><a className="adm-link font-semibold" href={`#admin/customers/${encodeURIComponent(row.accountId)}/credits`}>{row.email}</a></td>
                        <td className="is-num adm-num">{usdText(row.amountUsd)}</td>
                        <td><span className="adm-body-text">{row.note ?? '—'}</span></td>
                        <td className="is-nowrap" title={dateTimeText(row.createdAt)}>{agoText(row.createdAt)}</td>
                        <td className="is-nowrap">
                          <Pill tone={STATUS[row.status].tone}>{STATUS[row.status].word}</Pill>
                          {row.status === 'approved' && row.grantedUsd != null && row.grantedUsd !== row.amountUsd && <p className="adm-muted text-[12px]">{usdText(row.grantedUsd)} added</p>}
                          {row.reply && <p className="adm-muted text-[12px]">“{row.reply}”</p>}
                        </td>
                        <td className="is-nowrap">
                          {row.status === 'open' && (
                            <div className="flex gap-2">
                              <Button size="sm" onClick={() => setAnswering({ request: row, kind: 'approve' })}><Check /> Approve</Button>
                              <Button size="sm" variant="outline" onClick={() => setAnswering({ request: row, kind: 'decline' })}><X /> Decline</Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </TableScroll>
              )}
      </Panel>
      <AnswerDialog answering={answering} onClose={() => setAnswering(null)} onDone={(count) => { setAnswering(null); setOpenCount(count); void load(); }} />
    </div>
  );
}

function AnswerDialog({ answering, onClose, onDone }: { answering: { request: AdminCreditRequest; kind: 'approve' | 'decline' } | null; onClose: () => void; onDone: (openCount: number) => void }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useRun();
  useEffect(() => { if (answering) { setAmount(String(answering.request.amountUsd)); setNote(''); } }, [answering]);
  const approve = answering?.kind === 'approve';
  const value = Number(amount);
  const valid = !approve || (Number.isFinite(value) && value >= 1 && value <= 500);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!answering || !valid) return;
    const id = answering.request.id;
    const answer = await run('answer', () => (approve ? adminApi.approveCreditRequest(id, Math.round(value * 100) / 100, note.trim()) : adminApi.declineCreditRequest(id, note.trim())), approve ? `${usdText(value)} of credits added` : 'Request declined');
    if (answer) onDone(answer.openCount);
  };
  return (
    <Modal open={Boolean(answering)} onClose={onClose} busy={busy === 'answer'} title={approve ? 'Approve and add credits' : 'Decline the request'}
      description={answering ? `${answering.request.email} asked for ${usdText(answering.request.amountUsd)}${answering.request.note ? `: “${answering.request.note}”` : '.'}` : undefined}>
      <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        {approve && (
          <Field label="Credits to add (USD)" help="The customer’s credits go up by this much at once, with a note in their credit history." error={valid ? null : 'From $1 to $500.'}>
            <Input type="number" min={1} max={500} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Credits to add" />
          </Field>
        )}
        <Field label={approve ? 'Note to the customer (optional)' : 'Why (the customer sees this)'}>
          <Input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} aria-label="Note to the customer" />
        </Field>
        {approve && <p className="adm-muted text-[12.5px]">No card payment yet: approving adds the credits for free.</p>}
        <div className="flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={approve ? 'default' : 'destructive'} disabled={!valid || busy === 'answer'}>{busy === 'answer' ? <Spin /> : approve ? <Check /> : <X />} {approve ? 'Approve' : 'Decline'}</Button>
        </div>
      </form>
    </Modal>
  );
}
