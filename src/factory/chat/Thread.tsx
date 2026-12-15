// The build chat's thread (BuildChat.tsx): the person's messages as grey bubbles on the right, short
// AI engine replies, a one-line "what it changed" row, plan cards, version cards (V1 as built, V2, V3…),
// undo and rollback rows and the theme files card. Pure rendering: the container owns every action.
import { AlertTriangle, Check, CircleDashed, Code2, Copy, Crosshair, Eye, FileCode2, FolderOpen, Layers, Lock, RotateCcw, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { ReplyText } from '../chatText';
import type { ChatChange, ChatMessage, ChatPart, ChatProposal, ChatView, RunCost } from '../chatTypes';
import { matchText, shotOf, undoLine, type ChatVersion } from './versions';

export const money = (usd: number) => `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export interface ThreadActions {
  onApply: (proposal: ChatProposal) => void;
  onCancel: (proposal: ChatProposal) => void;
  onRevise: (proposal: ChatProposal) => void;
  onUndo: (change: ChatChange) => void;
  onRollBack: (version: ChatVersion) => void;
  onUndoRollback: (change: ChatChange) => void;
  onView: (version: ChatVersion) => void;
  onCode: (file?: string) => void;
  onCopy: (text: string) => void;
  onAskAgain: (text: string, part: ChatPart | null) => void;
}

export interface ThreadProps extends ThreadActions {
  view: ChatView;
  versions: ChatVersion[];
  /** A request runs, or a message is being sent: Apply, Undo and Roll back wait. */
  busy: boolean;
  /** The id of the plan, change or version an action is being sent for. */
  acting: string | null;
  /** The version shown in the page pane (null: the current one). */
  shown: string | null;
  costWord: string;
  cost: (aiUsd: number) => number;
  spentOf: (run: RunCost) => number;
  /** The person pays in credits (web app, not an owner account). */
  credits: boolean;
  zip: { url: string; name: string } | null;
  /** Shown while the thread is empty. */
  intro: ReactNode;
}

export function Activity({ lines, fallback }: { lines: string[]; fallback: string }) {
  const shown = lines.slice(-3);
  return (
    <div className="bc-working">
      <i className="bc-live" aria-hidden />
      <div>{shown.length ? shown.map((line, index) => <p key={index}>{line}</p>) : <p>{fallback}</p>}</div>
    </div>
  );
}

const STATUS_WORD: Partial<Record<ChatProposal['status'], string>> = {
  cancelled: 'Cancelled', superseded: 'Replaced by a newer request', expired: 'Old plan: the files changed or 24 hours passed. Ask again.',
};

export function Thread(props: ThreadProps) {
  const { view, versions } = props;
  const firstAiFor = new Map<string, string>();
  for (const message of view.messages) if (message.role === 'ai' && message.proposalId && !message.changeId && !firstAiFor.has(message.proposalId)) firstAiFor.set(message.proposalId, message.id);
  const planning = view.running?.kind === 'plan' ? view.proposals[view.running.id] : null;
  // A rollback or undo that is uploading: its record is not in the changes yet.
  const undoing = view.running?.kind === 'undo' && !view.changes[view.running.id] ? view.running : null;
  const byId = new Map(versions.map((version) => [version.id, version]));

  const item = (message: ChatMessage) => {
    if (message.role === 'user') {
      const request = message.request;
      return (
        <div key={message.id} className="bc-msg">
          {request?.part && <span className="bc-part"><Crosshair />{[request.pageName, request.part.label, request.screen === 'mobile' ? 'phone' : null].filter(Boolean).join(' · ')}</span>}
          <p>{message.text}</p>
        </div>
      );
    }
    const change = message.changeId ? view.changes[message.changeId] : null;
    if (change?.status === 'undo') return <UndoRow key={message.id} change={change} text={message.text} {...props} />;
    const proposal = message.proposalId ? view.proposals[message.proposalId] : null;
    const version = change ? byId.get(change.id) : null;
    const request = proposal?.request ?? null;
    let body: ReactNode;
    if (change && version) {
      body = <><Did change={change} /><ReplyText text={message.text} /><VersionCard version={version} {...props} /></>;
    } else if (proposal && firstAiFor.get(proposal.id) === message.id) {
      if (proposal.status === 'question') body = <><span className="bc-tag">Question</span><ReplyText text={message.text} /><p className="bc-sub">Answer in the box below.</p></>;
      else if (proposal.status === 'failed' && !proposal.files.length) body = <><span className="bc-tag bc-tag--bad">No plan</span><ReplyText text={message.text} /></>;
      else if (proposal.status === 'proposed' || proposal.status === 'applying') body = <><ReplyText text={message.text} /><PlanCard proposal={proposal} {...props} /></>;
      else body = <><ReplyText text={message.text} /><PlanLine proposal={proposal} {...props} /></>;
    } else body = <ReplyText text={message.text} />;
    return (
      <div key={message.id} className="bc-ai">
        <div className="bc-who">AI engine</div>
        {body}
        <div className="bc-tools">
          <button type="button" className="bc-icon" aria-label="Copy the reply" title="Copy" onClick={() => props.onCopy(message.text)}><Copy /></button>
          {request && <button type="button" className="bc-icon" aria-label="Ask again" title="Ask again: puts the request back in the box" onClick={() => props.onAskAgain(request.text, request.part)}><RotateCcw /></button>}
        </div>
      </div>
    );
  };

  const base = versions[0];
  return (
    <>
      {view.demo && <p className="bc-note">Demo: changes stay in the build’s files. The draft theme is not updated and the page is not checked again.</p>}
      {!view.messages.length && props.intro}
      {base && <div className="bc-ai"><VersionCard version={base} {...props} /></div>}
      {view.messages.map(item)}
      {planning && !firstAiFor.has(planning.id) && (
        <div className="bc-ai">
          <div className="bc-who">AI engine</div>
          <div className="bc-row is-live"><span className="bc-tag bc-tag--now"><CircleDashed className="bc-spin" />Planning · nothing changes yet</span></div>
          <Activity lines={view.running?.activity ?? []} fallback="Reading the theme files for this part." />
        </div>
      )}
      {undoing && (
        <div className="bc-ai">
          <div className="bc-row is-live"><span className="bc-tag bc-tag--now"><CircleDashed className="bc-spin" />Putting the files back · free</span></div>
          <Activity lines={undoing.activity} fallback="Restoring the theme files and sending them to the draft theme." />
        </div>
      )}
      <FilesCard {...props} />
    </>
  );
}

/** One quiet line: what the change touched. Opens to the file list. */
function Did({ change }: { change: ChatChange }) {
  const names = change.files.map((file) => file.path.split('/').pop() ?? file.path);
  return (
    <details className="bc-did">
      <summary><FileCode2 aria-hidden /><span>{change.files.length ? `Changed ${names.join(', ')}` : 'No files changed'}</span></summary>
      <div className="bc-files">{change.files.map((file) => <code key={file.path}>{file.path}{file.action === 'created' ? ' (new)' : ''}</code>)}</div>
    </details>
  );
}

function PlanCard({ proposal, busy, acting, costWord, cost, spentOf, view, onApply, onCancel, onRevise }: { proposal: ChatProposal } & ThreadProps) {
  const open = proposal.status === 'proposed';
  const applying = proposal.status === 'applying';
  const working = acting === proposal.id;
  return (
    <div className="bc-card">
      <div className="bc-card__head">
        {applying
          ? <span className="bc-tag bc-tag--now"><CircleDashed className="bc-spin" />Applying</span>
          : <span className="bc-tag">Plan · nothing changed yet</span>}
        {proposal.planCost && <span className="bc-meta">Plan {money(spentOf(proposal.planCost))}</span>}
      </div>
      <div className="bc-card__body">
        {proposal.summary && <p className="bc-card__title">{proposal.summary}</p>}
        {proposal.steps.length > 0 && <ol className="bc-steps">{proposal.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>}
        {proposal.files.length > 0 && (
          <details className="bc-did">
            <summary><FileCode2 aria-hidden /><span>{proposal.files.length} file{proposal.files.length === 1 ? '' : 's'}</span></summary>
            <div className="bc-files">{proposal.files.map((file) => <code key={file.path} title={file.why}>{file.path}{file.action === 'create' ? ' (new)' : ''}</code>)}</div>
          </details>
        )}
        {proposal.warnings.map((warning, index) => <p key={index} className="bc-warn"><AlertTriangle />{warning}</p>)}
        {open && <div className="bc-cost"><span>{costWord}</span><span>about <b>{money(cost(proposal.estimate.aiUsd))}</b> · at most <b>{money(cost(proposal.estimate.maxAiUsd))}</b></span></div>}
        {applying && <Activity lines={view.running?.id === proposal.id ? view.running.activity : []} fallback="Changing the planned files." />}
        {open && (
          <div className="bc-actions">
            <button type="button" className="bc-btn bc-btn--main" disabled={busy || working} onClick={() => onApply(proposal)}><Check />{working ? 'Starting…' : 'Apply change'}</button>
            <button type="button" className="bc-link" disabled={busy || working} onClick={() => onRevise(proposal)}>Change the plan</button>
            <button type="button" className="bc-link" disabled={working} onClick={() => onCancel(proposal)}>Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A plan that is no longer open: one quiet line with its state and its cost. */
function PlanLine({ proposal, versions, view, spentOf, credits }: { proposal: ChatProposal } & ThreadProps) {
  const cost = proposal.planCost ? spentOf(proposal.planCost) : null;
  if (proposal.status === 'failed') {
    const charged = !proposal.waived && proposal.applyCost && credits ? proposal.applyCost.chargedUsd : 0;
    return (
      <div className="bc-row is-bad">
        <AlertTriangle aria-hidden />
        <span>Not applied. The files were put back.{proposal.error ? ` ${proposal.error}` : ''}</span>
        <span className="bc-meta">{charged > 0 ? `Charged ${money(charged)}` : 'Not charged'}</span>
      </div>
    );
  }
  const version = proposal.status === 'applied' && proposal.changeId ? versions.find((entry) => entry.id === proposal.changeId) : null;
  return (
    <div className="bc-row">
      {proposal.status === 'applied' ? <Check aria-hidden /> : <CircleDashed aria-hidden />}
      <span>{proposal.status === 'applied' ? `Applied${version ? ` → V${version.n}` : ''}` : STATUS_WORD[proposal.status] ?? proposal.status}</span>
      {cost != null && cost > 0 && <span className="bc-meta">Plan {money(cost)}</span>}
    </div>
  );
}

function VersionCard({ version, view, busy, acting, shown, costWord, spentOf, onUndo, onRollBack, onView, onCode }: { version: ChatVersion } & ThreadProps) {
  const change = version.change;
  const undone = version.state === 'reverted';
  const check = change?.check ?? null;
  const proposal = change?.proposalId ? view.proposals[change.proposalId] : null;
  // Undo: the current version only, which is the newest applied change (the server refuses any other).
  const canUndo = Boolean(change) && version.current;
  const spent = change?.cost ? spentOf(change.cost) : null;
  const sub = change
    ? [proposal?.request.pageName ?? (check?.route === '/' ? 'Home' : check?.route), `${change.files.length} file${change.files.length === 1 ? '' : 's'}`, spent != null && spent > 0 ? `${costWord} ${money(spent)}` : null, clock(change.at)].filter(Boolean).join(' · ')
    : 'The theme before any chat change';
  const picture = shotOf(change, 'desktop');
  const working = acting === version.id;
  return (
    <div className={`bc-ver${version.current ? ' is-current' : ''}${undone ? ' is-undone' : ''}${shown === version.id ? ' is-shown' : ''}`} data-version={version.n}>
      <span className="bc-ver__icon" aria-hidden><Layers /></span>
      <div className="bc-ver__main">
        <p className="bc-ver__name">
          <span className="bc-ver__title" title={version.name}>{version.name}</span>
          <span className="bc-vtag">V{version.n}</span>
          {version.current && <span className="bc-now">Current</span>}
          {undone && <span className="bc-tag">Undone</span>}
        </p>
        <p className="bc-ver__sub">{sub}</p>
        {check?.status === 'running' && !undone && <p className="bc-ver__line"><CircleDashed className="bc-spin" />Checking the page…</p>}
        {check?.status === 'done' && <p className="bc-ver__line bc-result">Match <b>{matchText(check.before)}</b> → <b>{matchText(check.after)}</b></p>}
        {check && check.status !== 'done' && check.status !== 'running' && check.note && <p className="bc-ver__line">{check.note}</p>}
        {change?.upload.note && <p className="bc-ver__line">{change.upload.note}</p>}
        {change && change.upload.failed.length > 0 && <p className="bc-warn"><AlertTriangle />{change.upload.failed.length} file{change.upload.failed.length === 1 ? '' : 's'} did not reach the draft theme. Run a check, then try again.</p>}
        {version.lock && <p className="bc-ver__lock"><Lock aria-hidden />{version.lock}</p>}
        <div className="bc-actions">
          {canUndo && <button type="button" className="bc-btn" disabled={busy || working} onClick={() => onUndo(change!)}><Undo2 />{working ? 'Undoing…' : 'Undo'}<small>Free</small></button>}
          {version.canRollBack && <button type="button" className="bc-btn" disabled={busy || working} onClick={() => onRollBack(version)}><RotateCcw />{working ? 'Rolling back…' : `Roll back to V${version.n}`}<small>Free</small></button>}
          {picture && !version.current && <button type="button" className="bc-link" aria-pressed={shown === version.id} onClick={() => onView(version)}><Eye />View</button>}
          {change && change.files.length > 0 && <button type="button" className="bc-link" onClick={() => onCode(change.files[0].path)}><Code2 />See the code</button>}
        </div>
      </div>
    </div>
  );
}

function UndoRow({ change, text, versions, view, busy, acting, onUndoRollback }: { change: ChatChange; text: string } & ThreadProps) {
  // The newest undo or rollback can be taken back, free, while no file changed after it. A rollback
  // over several versions says "Undo rollback"; a single undo brings that one version back ("Redo V5").
  const canUndo = view.versions?.undoRollback === change.id;
  const undid = change.undid ?? [];
  const one = undid.length === 1 ? versions.find((version) => version.id === undid[0]) : null;
  const label = undid.length > 1 ? 'Undo rollback' : one ? `Redo V${one.n}` : 'Redo';
  return (
    <div className="bc-undo" role="note">
      <Undo2 aria-hidden />
      <span>{text.trim() || undoLine(change, versions)}</span>
      {canUndo && undid.length > 0 && <button type="button" className="bc-link" disabled={busy || acting === change.id} onClick={() => onUndoRollback(change)}>{acting === change.id ? 'Working…' : label}</button>}
    </div>
  );
}

function FilesCard({ zip, onCode }: ThreadProps) {
  return (
    <div className="bc-ver bc-ver--files">
      <span className="bc-ver__icon" aria-hidden><FolderOpen /></span>
      <div className="bc-ver__main">
        <p className="bc-ver__name"><span className="bc-ver__title">Theme files</span></p>
        <p className="bc-ver__sub">View the code{zip ? ' or download the theme zip' : ''}</p>
        <div className="bc-actions">
          <button type="button" className="bc-btn" onClick={() => onCode()}><Code2 />View code</button>
          {zip && <a className="bc-link" href={zip.url} download={zip.name}>Download theme zip</a>}
        </div>
      </div>
    </div>
  );
}
