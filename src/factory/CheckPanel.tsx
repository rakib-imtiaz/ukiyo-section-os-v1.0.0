// Match card + check controls. "Run check" compares the store's draft theme with the website (a
// scripted comparison — no AI, no tokens). "Fix differences" spends AI on what the last check
// found, then checks again. Before a check it makes sure the draft theme actually has the files
// on disk, so the score is about the real theme — uploads go to the unpublished draft theme only.
import { useEffect, useState } from 'react';
import { ChevronDown, CloudUpload, Loader2, ScanSearch, Square, Wand2 } from 'lucide-react';
import { DropdownMenu, useToast } from './ui';
import { api } from './api';
import { isDownloadJob, plainDetail, type Job } from './types';
import { checkStageText, friendlyError } from './panelModel';
import { brandText, isHosted, isHostedDemo } from '../hosted/mode';

interface Sync { ok: boolean; error?: string; missing: string[]; changed: string[]; total: number }
interface FixCost { usd: number; minutes: number }

export function CheckPanel({ job, running, busy, onChanged, onDraftTheme }: { job: Job; running: boolean; busy: boolean; onChanged: () => void; onDraftTheme?: (themeId: number | null) => void }) {
  const toast = useToast();
  const [sync, setSync] = useState<Sync | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [askUpload, setAskUpload] = useState(false);
  const [acting, setActing] = useState(false);
  const [fixCost, setFixCost] = useState<FixCost | null>(null);
  const checking = job.status === 'qa_running';
  const fixing = job.status === 'fixing';
  const idle = !running && !['draft', 'queued'].includes(job.status);
  const outOfDate = (sync?.missing.length ?? 0) + (sync?.changed.length ?? 0);
  // A download build's draft theme lives on a Manasites build store, not on the customer's store.
  const draftName = isDownloadJob(job) ? 'the build’s draft theme' : 'the draft theme';

  // Draft-theme sync status whenever the build is resting. It also names the draft theme, which the
  // panel's "what next" box links to as a preview.
  useEffect(() => {
    if (!idle) return;
    let alive = true;
    void api.syncStatus(job.id).then((value) => { if (alive) { setSync(value); onDraftTheme?.(value.ok ? value.themeId : null); } }).catch(() => {});
    return () => { alive = false; };
  }, [job.id, idle, job.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // What a fix round has cost so far (average of past fix sessions). The usage feed is the operator's
  // (every build on this machine), so online it is never asked for.
  useEffect(() => {
    if (isHosted()) return;
    void fetch('/api/factory/engines/usage').then((r) => r.json()).then((data: { entries: Array<{ type: string; kind?: string; costUsd?: number | null; estUsd?: number | null; durationMs?: number | null; sessionId?: string | null }> }) => {
      const fixes = new Map<string, { usd: number; ms: number }>();
      for (const entry of data.entries) {
        if (entry.type !== 'session' || !/^fix/.test(entry.kind ?? '')) continue;
        const key = entry.sessionId ?? String(Math.random());
        const row = fixes.get(key) ?? { usd: 0, ms: 0 };
        row.usd += entry.costUsd ?? entry.estUsd ?? 0; row.ms = Math.max(row.ms, entry.durationMs ?? 0);
        fixes.set(key, row);
      }
      if (fixes.size) {
        const list = [...fixes.values()];
        setFixCost({ usd: list.reduce((s, r) => s + r.usd, 0) / list.length, minutes: Math.max(1, Math.round(list.reduce((s, r) => s + r.ms, 0) / list.length / 60_000)) });
      }
    }).catch(() => {});
  }, []);

  /** `failed` is the whole toast title: "Could not start the check". */
  const run = async (failed: string, action: () => Promise<unknown>) => {
    if (acting) return;
    setActing(true);
    try { await action(); onChanged(); }
    catch (error) { toast.push({ title: failed, detail: error instanceof Error ? friendlyError(error.message) : undefined, variant: 'destructive' }); }
    finally { setActing(false); }
  };
  const upload = async () => {
    setSyncing(true);
    try {
      const result = await api.syncUpload(job.id);
      const failedNote = isHosted() ? `${result.failed.length} could not be uploaded — press upload again to retry them` : `${result.failed.length} could not be uploaded — see factory/logs/sync.log`;
      toast.push({ title: `Uploaded ${result.uploaded.length} file${result.uploaded.length === 1 ? '' : 's'} to ${draftName}`, detail: result.failed.length ? failedNote : undefined, variant: result.failed.length ? 'warning' : 'default' });
      setSync(await api.syncStatus(job.id, true));
      return result.failed.length === 0;
    } catch (error) {
      toast.push({ title: 'Upload failed', detail: error instanceof Error ? friendlyError(error.message) : undefined, variant: 'destructive' });
      return false;
    } finally { setSyncing(false); }
  };
  const startCheck = () => run('Could not start the check', () => api.check(job.id));
  const onRunCheck = () => { if (outOfDate > 0) setAskUpload(true); else void startCheck(); };
  const fix = (rounds: number) => run('Could not start fixing', () => api.fix(job.id, rounds));
  const costNote = (rounds: number) => fixCost ? ` · ~$${(fixCost.usd * rounds).toFixed(2)}, ~${fixCost.minutes * rounds} min` : '';

  const score = job.last_score;
  // While it checks: the stage and counts when the server sends them ("Comparing sections: 9 of 16 pages").
  const stage = checking ? checkStageText(job.checkProgress) : null;
  const round = job.iteration > 0 ? `Round ${job.iteration}: ` : '';
  const status = checking ? (stage ? `${round}${stage}` : `${round}checking against your website…`)
    : fixing ? plainDetail(job.status_detail) || 'Fixing differences…'
    : score == null ? 'Not checked yet — run a check to see how close it is'
    : score >= job.score_threshold ? `Good enough to move forward (goal ${Math.round(job.score_threshold * 100)}%)`
    : `Goal ${Math.round(job.score_threshold * 100)}% — ${Math.round((job.score_threshold - score) * 100)} points to go`;

  return (
    // The score itself is the ruler in the panel header (MatchRuler); this bar says where it stands
    // and holds the check / fix controls.
    <div className="jd-match jd-match--check mm-check">
      <div className="jd-match__text">
        <b>Match with your website</b>
        <span>{(checking || fixing) && <Loader2 className="jd-spin" />}{status}</span>
      </div>

      <div className="jd-check">
        {(checking || fixing) ? (
          // Ends this check (or these fix rounds) only — the panel's own Stop ends the whole build.
          <button type="button" className="jd-check__btn" disabled={busy} onClick={() => void run(checking ? 'Could not stop the check' : 'Could not stop fixing', () => api.pause(job.id))}><Square /> {checking ? 'Stop checking' : 'Stop fixing'}</button>
        ) : (
          <>
            <button type="button" className="jd-check__btn jd-check__btn--primary" disabled={!idle || acting || syncing || isHostedDemo()} onClick={onRunCheck} title={isHostedDemo() ? 'The local demo has no real store to check' : `Compare ${draftName} with your website — a scripted check, no AI cost`}>
              <ScanSearch /> Run check <small>free</small>
            </button>
            <DropdownMenu
              label="Fix differences"
              triggerClassName={`jd-check__btn${!idle || score == null ? ' is-disabled' : ''}`}
              trigger={<><Wand2 /> Fix differences <ChevronDown className="size-3.5" /></>}
              items={score == null || !idle ? [{ label: 'Run a check first — fixes work from its report', onSelect: () => undefined, disabled: true }] : [
                { label: `1 round${costNote(1)}`, title: 'One AI round on what the last check found, then check again', onSelect: () => void fix(1) },
                { label: `Up to 3 rounds (recommended)${costNote(3)}`, title: 'Check and fix until the goal, at most 3 rounds', onSelect: () => void fix(3) },
                { label: `Up to 5 rounds${costNote(5)}`, title: 'Check and fix until the goal, at most 5 rounds', onSelect: () => void fix(5) },
              ]}
            />
          </>
        )}
        {idle && sync?.ok && outOfDate > 0 && !askUpload && (
          // Which files and why: the build changed them after its last upload, so a check (and, on a
          // theme-zip build, the zip) would still use the old version until they are uploaded.
          <button type="button" className="jd-check__sync" disabled={syncing} onClick={() => void upload()}
            title={`These files changed after the last upload, so a check${isDownloadJob(job) ? ' and the theme zip' : ''} would use the old version:\n${[...sync.missing, ...sync.changed].slice(0, 12).join('\n')}${outOfDate > 12 ? `\n…and ${outOfDate - 12} more` : ''}`}>
            {syncing ? <Loader2 className="jd-spin" /> : <CloudUpload />} {isDownloadJob(job) ? `Add ${outOfDate} newer file${outOfDate === 1 ? '' : 's'} to the theme` : `${outOfDate} file${outOfDate === 1 ? '' : 's'} not on ${draftName} yet — upload`}
          </button>
        )}
        {idle && sync?.ok && outOfDate === 0 && <span className="jd-check__ok">{isDownloadJob(job) ? 'The theme has every file' : 'Draft theme is up to date'}</span>}
        {idle && sync && !sync.ok && <span className="jd-check__warn">{friendlyError(brandText(sync.error ?? ''), 'sync')}</span>}
      </div>

      {askUpload && (
        <div className="jd-ask">
          <p><b>{outOfDate} theme file{outOfDate === 1 ? " isn't" : "s aren't"} on {draftName} yet.</b> A check now would test the old version. {isDownloadJob(job) ? 'Uploads go to the build’s draft theme only, not to your store.' : 'Uploads go to the unpublished draft theme only — your current theme stays live until you publish.'}</p>
          <div>
            <button type="button" className="jd-check__btn jd-check__btn--primary" disabled={syncing} onClick={() => void (async () => { if (await upload()) { setAskUpload(false); void startCheck(); } })()}>
              {syncing ? <Loader2 className="jd-spin" /> : <CloudUpload />} Upload &amp; check
            </button>
            <button type="button" className="jd-check__btn" disabled={syncing} onClick={() => { setAskUpload(false); void startCheck(); }}>Check anyway</button>
            <button type="button" className="jd-check__link" onClick={() => setAskUpload(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
