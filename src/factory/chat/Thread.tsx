// The build chat's thread (chat workspace v2; props: contract.ts ThreadProps). Rendered by the shell
// (BuildChat.tsx) inside its `.bc-thread` scroll box. Pure rendering: every action that changes the
// build goes up through the ThreadActions; Copy, Read aloud and the picture viewer need no server.
//
// What it shows, top to bottom: a quiet "Theme files" line, V1 "As built" in the build's first chat,
// the empty state, then the turns: the person's requests as soft bubbles on the right (pictures, a
// grey meta line, Edit and Copy), the AI engine's short replies on the left (Read aloud, Copy, Try
// again, thumbs), and three kinds of cards: a plan (needs a decision: 1 px ink line), a version (a
// fact: grey fill, V badge, one meta line of real data) and notes (stopped, failed, replaced: one line).
// Motion: the first load fades the whole thread once; later rows fade and rise 6 px (180 ms); none
// under Calm or reduced motion (chat-thread.css).
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowUpRight, Check, CircleDashed, Code2, Crosshair, Eye, FolderOpen, ImagePlus, Lock, RotateCcw, Undo2 } from 'lucide-react';
import type { ChatAttachment, ChatChange, ChatMessage, ChatModel, ChatProposal, ChatView } from '../chatTypes';
import { matchPct } from '../match';
import { StoredThumb, useViewer } from './Attachments';
import { elapsed, modelName, plainText, ReplyText, speechText, when } from './chatText';
import { DEFAULT_MODEL, MODEL_LABELS, type ThreadProps } from './contract';
import { ReplyActions, RequestActions, type NextSteps } from './MessageActions';
import { stopSpeaking } from './speech';
import { matchText, shotOf, undoLine, type ChatVersion } from './versions';

export const money = (usd: number) => `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The empty chat's rows when the last check found no difference (F21). The third is a tip, not a row. */
export const START_ROWS = ['Make the header stay at the top on phones', 'Change the button colour in the footer'];
export const START_TIP = 'Paste a screenshot and say what is wrong.';

const STATUS_NOTE: Partial<Record<ChatProposal['status'], string>> = {
  cancelled: 'Cancelled. Nothing changed.',
  superseded: 'Replaced by a newer request.',
  expired: 'Old plan: the files changed or 24 hours passed. Ask again.',
  stopped: 'Stopped. Nothing changed.',
};
/** The server's reply after a stopped apply ("Stopped. No file changed. The plan is still here."). */
const STOPPED_REPLY = /^Stopped\. No file changed\./;

/** A re-render every `ms` while it is set (the run's clock). */
function useNow(ms: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (ms == null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

/** The run's line: the pulsing lime dot, the real current step, the time so far. */
export function Activity({ lines, fallback, since, now }: { lines: string[]; fallback: string; since?: string; now?: number }) {
  const step = lines[lines.length - 1] ?? fallback;
  const start = since ? Date.parse(since) : NaN;
  return (
    <div className="bc-working">
      <i className="bc-live" aria-hidden />
      <span className="bc-working__step" title={lines.slice(-3).join('\n') || fallback}>{step}</span>
      {Number.isFinite(start) && now != null && <span className="bc-working__time">{elapsed(now - start)}</span>}
    </div>
  );
}

const sameText = (a: string, b: string) => plainText(a).replace(/[.\s]+$/, '').trim().toLowerCase() === plainText(b).replace(/[.\s]+$/, '').trim().toLowerCase();

export function Thread(props: ThreadProps) {
  const { view, versions, app, jobId, busy, acting, pricing } = props;
  const viewer = useViewer();
  const running = view.running;
  const now = useNow(running ? 1000 : null);

  // Read aloud stops when the chat changes or the thread closes.
  useEffect(() => () => stopSpeaking(), [view.chatId]);

  // Row motion: each row keeps the class it got when it first showed. Rows of the first render of a
  // chat fade together once ('is-first'); rows that come later fade and rise ('is-new').
  const motion = useRef<{ chat: string | undefined; rows: Map<string, string>; ready: boolean }>({ chat: undefined, rows: new Map(), ready: false });
  if (motion.current.chat !== view.chatId) motion.current = { chat: view.chatId, rows: new Map(), ready: false };
  useEffect(() => { motion.current.ready = true; });
  const enter = (key: string) => {
    const rows = motion.current.rows;
    let kind = rows.get(key);
    if (kind == null) { kind = motion.current.ready ? 'is-new' : 'is-first'; rows.set(key, kind); }
    return kind;
  };

  const byId = new Map(versions.map((version) => [version.id, version]));
  const models = view.models ?? [];
  const firstAi = new Map<string, string>();
  const lastAi = new Map<string, string>();
  for (const message of view.messages) {
    if (message.role !== 'ai' || !message.proposalId || message.changeId) continue;
    if (!firstAi.has(message.proposalId)) firstAi.set(message.proposalId, message.id);
    lastAi.set(message.proposalId, message.id);
  }
  const replies = view.messages.filter((message) => message.role === 'ai' && !(message.changeId && view.changes[message.changeId]?.status === 'undo'));
  const newestReply = replies[replies.length - 1] ?? null;
  const requests = view.messages.filter((message) => message.role === 'user');
  const newestRequest = requests[requests.length - 1] ?? null;
  const planning = running?.kind === 'plan' ? view.proposals[running.id] ?? null : null;
  // A rollback or undo that is uploading: its record is not in the changes yet.
  const undoing = running?.kind === 'undo' && !view.changes[running.id] ? running : null;
  // V1 "As built" shows in the build's first chat (and in a v1 view, which has one thread).
  const oldestChat = view.chats?.length ? [...view.chats].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0].id : null;
  const showBase = !view.chatId || !oldestChat || oldestChat === view.chatId;

  /** The plan cap of a request's model, with its pictures (the Try again and Edit tips). */
  const planCap = (model: ChatModel | undefined, pictures: number) => {
    const option = models.find((entry) => entry.id === (model ?? DEFAULT_MODEL));
    return money(pricing.cost(option ? option.planAiUsd + pictures * option.pictureAiUsd : view.limits.planAiUsd));
  };
  const capWords = (model: ChatModel | undefined, pictures: number) => `${pricing.credits ? 'Costs' : pricing.costWord} up to ${planCap(model, pictures)}.`;
  /** The person's message that holds a reply's request. */
  const requestOf = (reply: ChatMessage): ChatMessage | null => {
    if (reply.proposalId) {
      const holder = view.messages.find((message) => message.role === 'user' && message.proposalId === reply.proposalId);
      if (holder) return holder;
    }
    const at = view.messages.indexOf(reply);
    for (let index = at - 1; index >= 0; index -= 1) if (view.messages[index].role === 'user') return view.messages[index];
    return null;
  };
  const openPicture = (src: string, name: string) => viewer.open({ src, name });

  const replyRow = (message: ChatMessage, index: number): ReactNode => {
    const change = message.changeId ? view.changes[message.changeId] : null;
    // An undo or rollback record keeps its quiet note row after "Undo rollback" too (status 'reverted'),
    // and so does the "Rollback undone" reply: they are not versions (e2e check 2026-12-16).
    if (change && (change.status === 'undo' || change.undid || change.undoOf)) return <UndoRow key={message.id} className={enter(message.id)} change={change} text={message.text} {...props} />;
    const proposal = message.proposalId ? view.proposals[message.proposalId] ?? null : null;
    const version = change ? byId.get(change.id) ?? null : null;
    const isFirst = proposal ? firstAi.get(proposal.id) === message.id : false;
    const isLast = proposal ? lastAi.get(proposal.id) === message.id : false;
    const charged = (run: ChatProposal['planCost'] | undefined) => (run && pricing.credits ? pricing.spentOf(run) : 0);
    let body: ReactNode;
    let plan: { summary: string; steps: string[] } | null = null;
    /** The row shows only a status line (no words of the reply): it gets no actions, unless Try again applies. */
    let lineOnly = false;
    if (change && version) {
      body = <>{!sameText(message.text, version.name) && <ReplyText text={message.text} />}<VersionCard version={version} {...props} /></>;
    } else if (proposal && proposal.status === 'failed' && proposal.files.length) {
      // A failed apply: the plan stays as one quiet line, the failure is a red note on the last reply.
      const own = sameText(message.text, 'Here is the plan.') ? '' : message.text.trim();
      const detail = isFirst ? proposal.error || (isLast ? own : null) : own || proposal.error;
      const fail = <FailNote proposal={proposal} app={app} charged={charged(proposal.applyCost)} text={detail} />;
      if (isFirst) { body = <><PlanLine proposal={proposal} versions={versions} spentOf={pricing.spentOf} />{isLast && fail}</>; lineOnly = !isLast; }
      else body = isLast ? fail : <ReplyText text={message.text} />;
    } else if (proposal && isFirst) {
      plan = proposal.summary || proposal.steps.length ? { summary: proposal.summary, steps: proposal.steps } : null;
      if (proposal.status === 'question') body = <><span className="bc-tag">Question</span><ReplyText text={message.text} /><p className="bc-sub">Answer in the box below.</p></>;
      else if (proposal.status === 'failed') body = <NoteLine bad icon={<AlertTriangle />} text={message.text.trim() || proposal.error || 'The AI engine could not make a plan. Nothing changed.'} meta={app === 'desktop' ? null : charged(proposal.planCost) > 0 ? `Charged ${money(charged(proposal.planCost))}` : 'Not charged'} />;
      else if (proposal.status === 'proposed' || proposal.status === 'applying') body = <><ReplyText text={message.text} /><PlanCard proposal={proposal} now={now} {...props} /></>;
      else if (proposal.status === 'applied') {
        lineOnly = sameText(message.text, 'Here is the plan.');
        body = <>{!lineOnly && <ReplyText text={message.text} />}<PlanLine proposal={proposal} versions={versions} spentOf={pricing.spentOf} /></>;
      }
      else if (proposal.status === 'stopped') {
        const paid = charged(proposal.planCost);
        body = <NoteLine icon={<CircleDashed />} text={STATUS_NOTE.stopped!}>{paid > 0 && <span className="bc-noteline__sub">You paid {money(paid)} for the work before the stop.</span>}</NoteLine>;
      } else body = <>{!sameText(message.text, 'Here is the plan.') && <ReplyText text={message.text} />}<NoteLine icon={<CircleDashed />} text={STATUS_NOTE[proposal.status] ?? proposal.status} /></>;
    } else if (proposal && STOPPED_REPLY.test(message.text)) {
      // A stopped apply (the server's STOPPED_APPLY, maybe with "You paid …"): a note line, as a stopped plan.
      const [said, paid] = message.text.trim().split(/(?= You paid )/);
      body = <NoteLine icon={<CircleDashed />} text={said}>{paid && <span className="bc-noteline__sub">{paid.trim()}</span>}</NoteLine>;
    } else body = <ReplyText text={message.text} />;

    const request = proposal ? requestOf(message) : null;
    const requestModel = proposal?.model ?? request?.request?.model;
    const pictures = request?.request?.attachments?.length ?? 0;
    const canRetry = Boolean(proposal && request && message.id === newestReply?.id && !message.changeId
      && !['applied', 'applying', 'planning'].includes(proposal.status));
    const made = version && version.state === 'applied' ? version : null;
    const target = made ? [...versions].reverse().find((entry) => entry.n < made.n && entry.state !== 'reverted') ?? null : null;
    const next: NextSteps = {
      retry: canRetry && request ? () => props.onRetry(request) : null,
      retryBest: canRetry && request && requestModel !== 'opus' && models.some((entry) => entry.id === 'opus') ? () => props.onRetry(request, 'opus') : null,
      rollBack: target?.canRollBack ? { label: `Roll back to V${target.n}`, run: () => props.onRollBack(target) } : null,
    };
    const previous = view.messages[index - 1];
    const label = !previous || previous.role !== 'ai' || message.free;
    return (
      <div key={message.id} className={`bc-turn bc-turn--ai ${enter(message.id)}${message.id === newestReply?.id ? ' is-newest' : ''}`}>
        {label && (
          <p className="bc-who">
            <i aria-hidden /><span>AI engine</span><time dateTime={message.at}>{when(message.at, new Date(now))}</time>
            {message.free && <span className="bc-free">Quick answer · no AI used</span>}
          </p>
        )}
        {body}
        {(!lineOnly || canRetry) && <ReplyActions
          reply={message} app={app} busy={busy || acting === message.id} next={next}
          speech={speechText(message.text, plan)}
          retry={canRetry && request ? { tip: `Makes a new plan. ${capWords(requestModel, pictures)}`, models: models.map((entry) => entry.id), run: (model) => props.onRetry(request, model) } : null}
          onFeedback={message.free ? null : props.onFeedback}
        />}
      </div>
    );
  };

  const requestRow = (message: ChatMessage): ReactNode => {
    const request = message.request;
    const pictures = request?.attachments ?? [];
    const editing = props.editing === message.id;
    const meta = [request?.pageName, request?.part?.label, request?.screen === 'mobile' ? 'phone' : null, request?.model ? modelName(request.model, app) : null].filter(Boolean) as string[];
    return (
      <div key={message.id} className={`bc-turn bc-turn--user ${enter(message.id)}${message.id === newestRequest?.id ? ' is-newest' : ''}${editing ? ' is-editing' : ''}`}>
        {editing && request ? (
          <InlineEdit key={message.id} message={message} jobId={jobId} busy={busy} acting={acting === message.id}
            tip={(kept) => `Sends a new plan. ${capWords(request.model, kept)}`}
            onOpen={openPicture} onSend={props.onEditSend} onCancel={props.onEditCancel} />
        ) : (
          <>
            {pictures.length > 0 && <div className="bc-shots">{pictures.map((attachment) => <StoredThumb key={attachment.id} jobId={jobId} attachment={attachment} onOpen={openPicture} />)}</div>}
            <Bubble text={message.text} />
            {(meta.length > 0 || message.edited) && (
              <p className="bc-turn__meta">
                {request?.part && <Crosshair aria-hidden />}
                <span>{meta.join(' · ')}</span>
                {message.edited && <span className="bc-edited" title={message.edits?.length ? `Before: ${message.edits[message.edits.length - 1].text}` : undefined}>Edited</span>}
              </p>
            )}
            <RequestActions message={message} busy={busy} editable={Boolean(request)} onEdit={props.onEdit} />
          </>
        )}
      </div>
    );
  };

  const base = versions[0];
  const empty = !view.messages.length;
  const startRows = props.differences.length ? props.differences.slice(0, 3).map((item) => item.text) : START_ROWS;
  return (
    <>
      {view.demo && <p key="demo" className={`bc-note ${enter('demo')}`}>Demo: changes stay in the build’s files. The draft theme is not updated and the page is not checked again.</p>}
      <div key="files" className={`bc-filesline ${enter('files')}`}>
        <FolderOpen aria-hidden />
        <span>Theme files</span>
        <button type="button" className="bc-link" onClick={() => props.onCode()}><Code2 />View code</button>
        {props.zip && <a className="bc-link" href={props.zip.url} download={props.zip.name}>Download zip</a>}
      </div>
      {showBase && base && <div key="base" className={`bc-turn bc-turn--card ${enter('base')}`}><VersionCard version={base} {...props} /></div>}
      {empty && (
        <div key="start" className={`bc-start ${enter('start')}`}>
          <h3>What do you want to change?</h3>
          <p>Ask in plain words. You see a plan and its cost before anything changes.</p>
          {props.differences.length > 0 && <p className="bc-start__label">From the last check</p>}
          <div className="bc-start__rows">
            {startRows.map((text) => (
              <button key={text} type="button" disabled={props.locked} title={text} onClick={() => props.onSuggest(text)}>
                <span>{text}</span><ArrowUpRight aria-hidden />
              </button>
            ))}
          </div>
          <p className="bc-start__tip"><ImagePlus aria-hidden />{START_TIP}</p>
        </div>
      )}
      {view.messages.map((message, index) => (message.role === 'user' ? requestRow(message) : replyRow(message, index)))}
      {planning && !firstAi.has(planning.id) && (
        <div key={`plan-${planning.id}`} className={`bc-turn bc-turn--ai is-live ${enter(`plan-${planning.id}`)}`}>
          <p className="bc-who"><i aria-hidden /><span>AI engine</span><span className="bc-who__state">Planning · nothing changes yet</span></p>
          <Activity lines={running?.activity ?? []} fallback="Reading the theme files for this part." since={running?.startedAt} now={now} />
        </div>
      )}
      {undoing && (
        <div key={`undo-${undoing.id}`} className={`bc-turn bc-turn--ai is-live ${enter(`undo-${undoing.id}`)}`}>
          <p className="bc-who"><i aria-hidden /><span>Putting the files back · free</span></p>
          <Activity lines={undoing.activity} fallback="Restoring the theme files and sending them to the draft theme." since={undoing.startedAt} now={now} />
        </div>
      )}
      {viewer.node}
    </>
  );
}

// --- Notes -----------------------------------------------------------------------------------------

/** A request longer than about 12 lines shows its start, with "Show all". */
export const LONG_REQUEST = 600;
function Bubble({ text }: { text: string }) {
  const long = text.length > LONG_REQUEST || text.split('\n').length > 12;
  const [all, setAll] = useState(false);
  return (
    <div className={`bc-bubble${long && !all ? ' is-clamped' : ''}`}>
      <p>{text}</p>
      {long && <button type="button" className="bc-bubble__more" aria-expanded={all} onClick={() => setAll((value) => !value)}>{all ? 'Show less' : 'Show all'}</button>}
    </div>
  );
}

/** A note: no box, one line with an icon. `bad`: red text on a soft red fill. */
function NoteLine({ icon, text, meta, bad, children }: { icon: ReactNode; text: string; meta?: string | null; bad?: boolean; children?: ReactNode }) {
  return (
    <div className={`bc-noteline${bad ? ' is-bad' : ''}`} role={bad ? 'alert' : undefined}>
      <span className="bc-noteline__icon" aria-hidden>{icon}</span>
      <span className="bc-noteline__text">{text}{children}</span>
      {meta && <span className="bc-noteline__meta">{meta}</span>}
    </div>
  );
}

/** The words of a failed apply: always "Not applied" and always that the files were put back, once. */
export function failWords(detail: string | null | undefined): string {
  const text = detail?.trim();
  if (!text) return 'Not applied. The files were put back.';
  const lead = /^not applied/i.test(text) ? text : `Not applied. ${text}`;
  return /put back/i.test(text) ? lead : `${lead} The files were put back.`;
}

/** "Match 63% → 75%", or "Match 88%" when the check did not change it. */
export function matchWords(before: { matched: number; total: number }, after: { matched: number; total: number }): string {
  const from = matchPct(before.matched / before.total);
  const to = matchPct(after.matched / after.total);
  return from === to ? `Match ${to}%` : `Match ${from}% → ${to}%`;
}

function FailNote({ proposal, app, charged, text }: { proposal: ChatProposal; app: ThreadProps['app']; charged: number; text: string | null | undefined }) {
  return (
    <NoteLine bad icon={<AlertTriangle />} text={failWords(text)}
      meta={app === 'desktop' ? null : charged > 0 && !proposal.waived ? `Charged ${money(charged)}` : 'Not charged'} />
  );
}

/** A plan that is no longer open (applied, or a failed apply): one quiet line with its state and cost. */
function PlanLine({ proposal, versions, spentOf }: { proposal: ChatProposal; versions: ChatVersion[]; spentOf: ThreadProps['pricing']['spentOf'] }) {
  const cost = proposal.planCost ? spentOf(proposal.planCost) : null;
  const version = proposal.status === 'applied' && proposal.changeId ? versions.find((entry) => entry.id === proposal.changeId) : null;
  return (
    <div className="bc-planline">
      {proposal.status === 'applied' ? <Check aria-hidden /> : <CircleDashed aria-hidden />}
      <span className="bc-planline__text" title={proposal.summary}>
        {version ? `Plan applied → V${version.n}` : `${proposal.status === 'applied' ? 'Plan applied' : 'Plan'}${proposal.summary ? `: ${proposal.summary}` : ''}`}
      </span>
      {cost != null && cost > 0 && <span className="bc-meta">Plan {money(cost)}</span>}
    </div>
  );
}

// --- Cards -----------------------------------------------------------------------------------------

function PlanCard({ proposal, now, app, busy, acting, view, pricing, onApply, onCancel, onRevise }: { proposal: ChatProposal; now: number } & ThreadProps) {
  const open = proposal.status === 'proposed';
  const applying = proposal.status === 'applying';
  const working = acting === proposal.id;
  const run = view.running?.id === proposal.id ? view.running : null;
  return (
    <div className={`bc-plan${applying ? ' is-applying' : ''}`}>
      <div className="bc-plan__head">
        {applying
          ? <span className="bc-plan__kicker is-now">Applying · changing the planned files</span>
          : <span className="bc-plan__kicker">Plan · nothing changed yet</span>}
        {proposal.planCost && pricing.spentOf(proposal.planCost) > 0 && <span className="bc-meta" title={`${pricing.costWord} of the plan`}>Plan {money(pricing.spentOf(proposal.planCost))}</span>}
      </div>
      {proposal.summary && <p className="bc-plan__title">{proposal.summary}</p>}
      {proposal.steps.length > 0 && <ol className="bc-steps">{proposal.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>}
      {proposal.files.length > 0 && (
        <div className="bc-files" aria-label={`${proposal.files.length} file${proposal.files.length === 1 ? '' : 's'}`}>
          {proposal.files.map((file) => <code key={file.path} title={file.why || file.path}>{file.path}{file.action === 'create' ? ' (new)' : ''}</code>)}
        </div>
      )}
      {proposal.warnings.map((warning, index) => <p key={index} className="bc-warn"><AlertTriangle />{warning}</p>)}
      <div className="bc-plan__foot">
        {applying && <Activity lines={run?.activity ?? []} fallback="Changing the planned files." since={run?.startedAt} now={now} />}
        {open && (
          <>
            <p className="bc-plan__cost">
              {/* Three parts that never break inside; each dot stays at the end of a line (no-break space before it),
                  so a narrow card shows "… $0.11 ·" / "at most $1.00 · Balanced", never a lone "· Balanced". */}
              <span>Apply {pricing.costWord.replace(/^[A-Z][a-z]/, (start) => start.toLowerCase())} about <b>{money(pricing.cost(proposal.estimate.aiUsd))}</b></span>
              {'\u00a0· '}<span>at most <b>{money(pricing.cost(proposal.estimate.maxAiUsd))}</b></span>
              {proposal.model && <>{'\u00a0· '}<span>{modelName(proposal.model, app)}</span></>}
            </p>
            <div className="bc-actions">
              <button type="button" className="bc-btn bc-btn--main" disabled={busy || working} onClick={() => onApply(proposal)}><Check />{working ? 'Starting…' : 'Apply change'}</button>
              <button type="button" className="bc-btn bc-btn--quiet" disabled={busy || working} onClick={() => onRevise(proposal)}>Change the plan</button>
              <button type="button" className="bc-btn bc-btn--quiet" disabled={working} onClick={() => onCancel(proposal)}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function VersionCard({ version, view, app, busy, acting, shown, pricing, onUndo, onRollBack, onView, onCode }: { version: ChatVersion } & ThreadProps) {
  const [files, setFiles] = useState(false);
  const change = version.change;
  const undone = version.state === 'reverted';
  const check = change?.check ?? null;
  const proposal = change?.proposalId ? view.proposals[change.proposalId] : null;
  // Undo: the current version only, which is the newest applied change (the server refuses any other).
  const canUndo = Boolean(change) && version.current;
  const spent = change?.cost ? pricing.spentOf(change.cost) : null;
  const model = change?.model ?? proposal?.model;
  const page = proposal?.request.pageName ?? (check?.route === '/' ? 'Home' : check?.route ?? null);
  const done = check?.status === 'done' && check.before && check.after && check.before.total > 0 && check.after.total > 0;
  const picture = shotOf(change, 'desktop');
  const working = acting === version.id;
  const otherChat = change?.chatId && view.chatId && change.chatId !== view.chatId ? view.chats?.find((chat) => chat.id === change.chatId)?.title ?? null : null;
  return (
    <div className={`bc-ver${version.current ? ' is-current' : ''}${undone ? ' is-undone' : ''}${shown === version.id ? ' is-shown' : ''}`} data-version={version.n}>
      <div className="bc-ver__main">
        <p className="bc-ver__name">
          <span className="bc-ver__badge" aria-label={`Version ${version.n}`}>V{version.n}</span>
          <span className="bc-ver__title" title={version.name}>{version.name}</span>
          {version.current && <span className="bc-now">Current</span>}
          {undone && <span className="bc-tag">Undone</span>}
        </p>
        {change ? (
          <p className="bc-ver__meta">
            {page && <span className="bc-ver__page" title={page}>{page}</span>}
            <button type="button" className="bc-ver__files" aria-expanded={files} onClick={() => setFiles((value) => !value)}><span>{change.files.length} file{change.files.length === 1 ? '' : 's'}</span></button>
            {done && <span title={`${matchText(check!.before)} → ${matchText(check!.after)}`}>{matchWords(check!.before!, check!.after!)}</span>}
            <span>{when(change.at)}</span>
            {spent != null && spent > 0 && <span title={`${pricing.costWord} of this change`}>{money(spent)}</span>}
            {model && <span>{modelName(model, app)}</span>}
          </p>
        ) : <p className="bc-ver__meta"><span>The theme before any chat change</span></p>}
        {otherChat && <p className="bc-ver__line">Made in “{otherChat}”</p>}
        {files && change && <div className="bc-files">{change.files.map((file) => <code key={file.path}>{file.path}{file.action === 'created' ? ' (new)' : ''}</code>)}</div>}
        {check?.status === 'running' && !undone && <p className="bc-ver__line"><CircleDashed className="bc-spin" />Checking the page…</p>}
        {check && check.status !== 'done' && check.status !== 'running' && check.note && <p className="bc-ver__line">{check.note}</p>}
        {change?.upload.note && <p className="bc-ver__line">{change.upload.note}</p>}
        {change && change.upload.failed.length > 0 && <p className="bc-warn"><AlertTriangle />{change.upload.failed.length} file{change.upload.failed.length === 1 ? '' : 's'} did not reach the draft theme. Run a check, then try again.</p>}
        {version.lock && <p className="bc-ver__line"><Lock aria-hidden />{version.lock}</p>}
        {(canUndo || version.canRollBack || (picture && !version.current) || (change && change.files.length > 0)) && (
          <div className="bc-actions">
            {canUndo && <button type="button" className="bc-btn" disabled={busy || working} onClick={() => onUndo(change!)}><Undo2 />{working ? 'Undoing…' : 'Undo'}<small>Free</small></button>}
            {version.canRollBack && <button type="button" className="bc-btn" disabled={busy || working} onClick={() => onRollBack(version)}><RotateCcw />{working ? 'Rolling back…' : `Roll back to V${version.n}`}<small>Free</small></button>}
            {picture && !version.current && <button type="button" className="bc-link" aria-pressed={shown === version.id} onClick={() => onView(version)}><Eye />View</button>}
            {change && change.files.length > 0 && <button type="button" className="bc-link" onClick={() => onCode(change.files[0].path)}><Code2 />See the code</button>}
          </div>
        )}
      </div>
    </div>
  );
}

function UndoRow({ change, text, className, versions, view, busy, acting, onUndoRollback }: { change: ChatChange; text: string; className: string } & ThreadProps) {
  // The newest undo or rollback can be taken back, free, while no file changed after it. A rollback
  // over several versions says "Undo rollback"; a single undo brings that one version back ("Redo V5").
  const canUndo = view.versions?.undoRollback === change.id;
  const undid = change.undid ?? [];
  const one = undid.length === 1 ? versions.find((version) => version.id === undid[0]) : null;
  const label = undid.length > 1 ? 'Undo rollback' : one ? `Redo V${one.n}` : 'Redo';
  return (
    <div className={`bc-undo ${className}`} role="note">
      <Undo2 aria-hidden />
      <span>{text.trim() || undoLine(change, versions)}</span>
      {canUndo && undid.length > 0 && <button type="button" className="bc-link" disabled={busy || acting === change.id} onClick={() => onUndoRollback(change)}>{acting === change.id ? 'Working…' : label}</button>}
    </div>
  );
}

// --- Edit in place (rule A) ------------------------------------------------------------------------

function InlineEdit({ message, jobId, busy, acting, tip, onOpen, onSend, onCancel }: {
  message: ChatMessage; jobId: string; busy: boolean; acting: boolean;
  /** "Sends a new plan. Costs up to $0.93." for the pictures kept. */
  tip: (pictures: number) => string;
  onOpen: (src: string, name: string) => void;
  onSend: ThreadProps['onEditSend'];
  onCancel: () => void;
}) {
  const request = message.request!;
  const [text, setText] = useState(message.text);
  const [kept, setKept] = useState<ChatAttachment[]>(request.attachments ?? []);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const area = box.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
    // Esc cancels the edit, and only the edit (taken first, so the workspace does not go Back).
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && area.contains(document.activeElement)) { event.preventDefault(); event.stopPropagation(); cancel.current(); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  useEffect(() => {
    const area = box.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(240, area.scrollHeight)}px`;
  }, [text]);
  const send = () => {
    const clean = text.trim();
    if (!clean) { setError('Say what to change.'); box.current?.focus(); return; }
    setError(null);
    onSend(message, { text: clean, attachments: kept.map((attachment) => attachment.id) });
  };
  const keys = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!busy && !acting) send(); }
  };
  const where = [request.pageName, request.part?.label, request.screen === 'mobile' ? 'phone' : null].filter(Boolean).join(' · ');
  return (
    <div className="bc-edit">
      {kept.length > 0 && (
        <div className="bc-shots">
          {kept.map((attachment) => <StoredThumb key={attachment.id} jobId={jobId} attachment={attachment} onOpen={onOpen} onRemove={() => setKept((list) => list.filter((entry) => entry.id !== attachment.id))} />)}
        </div>
      )}
      <textarea ref={box} rows={2} value={text} maxLength={2000} aria-label="Edit your request" onChange={(event) => { setText(event.target.value); if (error) setError(null); }} onKeyDown={keys} />
      {where && <p className="bc-edit__where">{request.part && <Crosshair aria-hidden />}{where}</p>}
      {error && <p className="bc-edit__error" role="alert">{error}</p>}
      <div className="bc-edit__row">
        <span className="bc-edit__tip">{tip(kept.length)}</span>
        <button type="button" className="bc-btn bc-btn--quiet" onClick={onCancel}>Cancel</button>
        <button type="button" className="bc-btn bc-btn--main" disabled={busy || acting} onClick={send}>{acting ? 'Sending…' : 'Send'}</button>
      </div>
    </div>
  );
}

/** The model label of a request or plan (re-exported for the shell's tests and labels). */
export const modelLabel = (model: ChatModel | undefined) => MODEL_LABELS[model ?? DEFAULT_MODEL].label;
