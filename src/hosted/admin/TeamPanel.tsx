// Settings → Team (super admin only): who may use the Admin console. Super admins come from the server
// (MANASITES_ADMIN_EMAILS) and see everything. Admins see only Purchases, Invite codes and Build stores,
// and pay for their own builds like customers. Add or remove admins here; each change adds a history line.
// Data: GET/POST /api/hosted/admin/team, DELETE /team/:email (server/hosted/admin-team.ts).
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Field, Input } from '../../factory/ui';
import { HostedError } from '../api';
import { adminApi, type TeamView } from './api';
import { Empty, LoadError, Panel, Pill, RowsSkeleton, Spin, dateTimeText, useConfirm, useRun } from './parts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why an email can't be added, before asking the server (it checks the same). */
export function teamEmailProblem(raw: string, team: Pick<TeamView, 'superAdmins' | 'admins'>): string | null {
  const email = raw.trim().toLowerCase();
  if (!EMAIL.test(email)) return 'Enter a valid email address.';
  if (team.superAdmins.some((entry) => entry.email === email)) return 'This email is a super admin already.';
  if (team.admins.some((entry) => entry.email === email)) return `${email} is an admin already.`;
  return null;
}

export function TeamPanel() {
  const [team, setTeam] = useState<TeamView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useRun();
  const confirm = useConfirm();
  const load = useCallback(async () => {
    try { setTeam(await adminApi.team()); setError(null); } catch (caught) { setError(caught); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const sub = 'Admins see only Purchases, Invite codes and Build stores. They pay for their own builds like customers.';
  if (error && !team) return <Panel title="Team" sub={sub}><LoadError what="The team" error={error} onRetry={() => void load()} /></Panel>;
  if (!team) return <Panel title="Team" sub={sub}><RowsSkeleton rows={3} /></Panel>;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const found = teamEmailProblem(email, team);
    setProblem(found);
    if (found) return;
    setAdding(true);
    try { setTeam(await adminApi.addTeamAdmin(email.trim())); setEmail(''); }
    catch (caught) { setProblem(caught instanceof HostedError ? caught.message : 'Could not add this admin.'); }
    finally { setAdding(false); }
  };
  const remove = async (address: string) => {
    if (!(await confirm({ title: `Remove ${address} from the team?`, body: 'They lose the admin pages at once. Their own account, builds and credits stay.', confirmLabel: 'Remove', destructive: true }))) return;
    const next = await run(`remove-${address}`, () => adminApi.removeTeamAdmin(address), 'Admin removed');
    if (next) setTeam(next);
  };

  return (
    <Panel title="Team" sub={sub}>
      <div className="flex flex-col gap-5">
        <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
          {team.superAdmins.map((entry) => (
            <li key={`s-${entry.email}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1 break-all text-[14px] font-semibold">{entry.email}</span>
              <Pill tone="info">Super admin</Pill>
              <span className="adm-muted text-[12.5px]">Set on the server</span>
            </li>
          ))}
          {team.admins.map((entry) => (
            <li key={`a-${entry.email}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 flex-1 break-all text-[14px] font-semibold">{entry.email}</span>
              <Pill tone="ok">Admin</Pill>
              {entry.source === 'env'
                ? <span className="adm-muted text-[12.5px]">Set on the server (MANASITES_STAFF_EMAILS)</span>
                : <Button size="sm" variant="ghost" className="text-destructive" disabled={busy !== null} onClick={() => void remove(entry.email)}>{busy === `remove-${entry.email}` ? <Spin /> : <Trash2 />} Remove</Button>}
            </li>
          ))}
        </ul>
        {team.admins.length === 0 && <p className="adm-muted text-[13.5px]">No admins yet. Add one below.</p>}
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void add(event)} noValidate>
          <div className="min-w-0 flex-1">
            <Field label="Add an admin" error={problem}>
              <Input type="email" value={email} onChange={(event) => { setEmail(event.target.value); setProblem(null); }} placeholder="name@company.com" autoComplete="off" spellCheck={false} aria-label="Admin email" />
            </Field>
          </div>
          <Button type="submit" disabled={adding || !email.trim()}>{adding ? <Spin /> : <Plus />} Add admin</Button>
        </form>
        <div className="flex flex-col gap-1">
          <p className="adm-h2 text-[14px]">Changes</p>
          {team.history.length === 0 ? <Empty title="No changes yet" why="Adding or removing an admin adds a line here." /> : (
            <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
              {team.history.map((line) => (
                <li key={`${line.at}-${line.action}-${line.email}`} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="adm-muted shrink-0 text-[12.5px] sm:w-40">{dateTimeText(line.at)}</span>
                  <span className="adm-body-text min-w-0 flex-1 break-all">{line.action === 'added' ? 'Added' : 'Removed'} {line.email}</span>
                  <span className="adm-muted shrink-0 text-[12.5px]">{line.by ?? 'owner'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}
