// "Live code": the build's full-screen workspace (owner 2026-12-16: "when I click the live code it
// takes the full screen space … so that users do full fledged work on it", web and desktop). It covers
// the whole app window.
//
// Chat v2 (2026-12-16, plan _deliverables/2026-12-16_chat-workspace-v2/Chat-Workspace-v2-Plan.md, sections
// 4, 5 and 7; the shell is agent B's): this file is the join. It loads and polls the view, holds the state
// (the open chat, the composer's text, part, pictures and model, the edit, the rail, the dialogs) and makes
// every API call except the picture upload. It renders the top bar (TopBar), the chat list (ChatRail), the
// thread and the composer (agent C, through the props in chat/contract.ts) and the right pane
// (PreviewPane: the page picture with clickable parts, an older version, or the code).
//
// Motion (plan 5.9): the workspace fades and scales in (220 ms) and out (160 ms) on Back and Esc. The
// build page under it stays mounted (JobDetail.tsx), so Back shows it at once with no second animation.
// None under Calm or reduced motion.
//
// A v1 server (an older desktop app) sends no chat list: the chat list, Stop, Try again, edit in place,
// thumbs and "New picture" stay hidden. A route the server has not built yet answers 501 NOT_BUILT: the
// feature says so once and turns off; nothing pretends to work.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { SquarePen } from 'lucide-react';
import { api, errorCode } from './api';
import { groupDifferences, type PlainDifference } from './differences';
import { ConfirmDialog, Skeleton, useToast } from './ui';
import { copyText } from '../copy-text';
import { isHosted, money } from '../hosted/mode';
import { motionOff } from '../motion';
import type { ChatAskInput, ChatChange, ChatFeedbackInput, ChatList, ChatMessage, ChatModel, ChatPageView, ChatPart, ChatProposal, ChatSummary, ChatView, RunCost } from './chatTypes';
import type { SectionsReport } from './types';
import { Thread } from './chat/Thread';
import { Composer } from './chat/Composer';
import { PreviewPane } from './chat/PreviewPane';
import { TopBar } from './chat/TopBar';
import { ChatRail } from './chat/ChatRail';
import { PublishDialog } from './chat/PublishDialog';
import { ShellDialog, ONE_PANE, WIDE_RAIL, useWindowWidth } from './chat/shellParts';
import { isMac, isTyping, shortcutFor, shortcutList, type ShortcutAction } from './chat/shortcuts';
import { appKind, DEFAULT_MODEL, editRule, type ComposerPicture, type ComposerProps, type EditNote, type PaneMode, type Pricing, type ThreadProps } from './chat/contract';
import { chatTotal, undoneBy, versionList, versionsOf, type ChatVersion } from './chat/versions';
import './build-chat.css';
import './chat/chat-thread.css';

function latestSectionsRound(reports: string[]): number | null {
  let latest: number | null = null;
  for (const name of reports) {
    const match = /^factory\/sections-(\d+)\.json$/.exec(name);
    if (match) latest = Math.max(latest ?? 0, Number(match[1]));
  }
  return latest;
}

/** Typed text and picture chips survive closing and opening the workspace and a chat switch (per build
 *  and chat, this visit only). */
const drafts = new Map<string, string>();
const pictureDrafts = new Map<string, ComposerPicture[]>();
const draftKey = (jobId: string, chatId: string | null) => (chatId ? `${jobId}:${chatId}` : jobId);

const WIDTH_KEY = 'manasites-chat-width';
const RAIL_KEY = 'manasites-chat-rail';
const MODEL_KEY = 'manasites-chat-model';
/** The chat column: 360 to 560 px when dragged (plan 5.1). */
export const CHAT_MIN = 360;
export const CHAT_MAX = 560;
const readWidth = () => { try { const value = Number(localStorage.getItem(WIDTH_KEY)); return Number.isFinite(value) && value >= 320 ? Math.min(CHAT_MAX, Math.max(CHAT_MIN, value)) : null; } catch { return null; } };
const readRail = () => { try { return localStorage.getItem(RAIL_KEY) !== 'closed'; } catch { return true; } };
const readModel = (): ChatModel | null => { try { const value = localStorage.getItem(MODEL_KEY); return value === 'haiku' || value === 'sonnet' || value === 'opus' ? value : null; } catch { return null; } };

export const NOT_READY_HINT = 'You can ask for changes once the theme is built and checked.';

/** The rail's place at this window width (plan 5.1). */
export const railLayoutFor = (width: number): 'column' | 'overlay' | 'sheet' => (width >= WIDE_RAIL ? 'column' : width >= ONE_PANE ? 'overlay' : 'sheet');

// The view is often loaded already when the workspace opens: JobDetail asks for it when the pointer
// enters the "Live code" tab (plan 5.9, step 7). An answer older than 15 s is not used.
const early = new Map<string, { at: number; view: Promise<ChatView> }>();
export function prefetchChat(jobId: string) {
  const known = early.get(jobId);
  if (known && Date.now() - known.at < 15_000) return;
  const view = api.chat(jobId, true);
  view.catch(() => early.delete(jobId));
  early.set(jobId, { at: Date.now(), view });
}
function takeEarly(jobId: string): Promise<ChatView> | null {
  const known = early.get(jobId);
  early.delete(jobId);
  return known && Date.now() - known.at < 15_000 ? known.view : null;
}

/** A route the server has not built yet (501 NOT_BUILT). */
const notBuiltError = (error: unknown) => errorCode(error) === 'NOT_BUILT' || (error as { status?: number } | null)?.status === 501;
const statusOf = (error: unknown) => (error as { status?: number } | null)?.status ?? 0;
const reason = (error: unknown) => (error instanceof TypeError ? 'No connection. Try again.' : error instanceof Error ? error.message : undefined);

type Feature = 'chats' | 'stop' | 'edit' | 'retry' | 'feedback' | 'check' | 'model' | 'pictures';

export function BuildChat({ jobId, name, host, reports, running, ready, match, previewUrl, zip, onClose, initial, initialMode, delivery, themeName = null, onOpenThemes }: {
  jobId: string;
  /** The build's name, in the top bar. */
  name: string;
  /** The store host for the picture's caption ("my-store.myshopify.com"); null for a theme zip build. */
  host: string | null;
  reports: string[];
  /** The build runs now: the code is being written and the chat waits. */
  running: boolean;
  /** The theme is built and checked: the chat can take requests. */
  ready: boolean;
  /** The build's match, 0–1, or null before the first check. */
  match: number | null;
  /** "Open draft theme" and "Copy preview link" (store builds, once the draft theme's id is known). */
  previewUrl: string | null;
  zip: { url: string; name: string } | null;
  onClose: () => void;
  /** Tests only: the first view, before the first load. */
  initial?: ChatView;
  initialMode?: PaneMode;
  /** A theme zip build has no store: no Publish, Share has the zip only. Default: from `host`. */
  delivery?: 'store' | 'download';
  /** The draft theme's name in Shopify (the Publish dialog). */
  themeName?: string | null;
  /** Opens the store's themes page in Shopify (the Publish dialog). */
  onOpenThemes?: () => void;
}) {
  const toast = useToast();
  const app = appKind();
  const kind = delivery ?? (host ? 'store' : 'download');
  const [view, setView] = useState<ChatView | null>(initial ?? null);
  const [pages, setPages] = useState<ChatPageView[]>(initial?.pages ?? []);
  const [route, setRoute] = useState<string | null>(initial?.pages?.[0]?.route ?? null);
  // While the build runs (or before its first check) the code leads; afterwards the page picture.
  const [mode, setMode] = useState<PaneMode>(initialMode ?? (ready ? 'desktop' : 'code'));
  const [codeFile, setCodeFile] = useState<string | null>(null);
  const [part, setPart] = useState<ChatPart | null>(null);
  const chatId = view?.chatId ?? null;
  const chatRef = useRef<string | null>(chatId);
  chatRef.current = chatId;
  const [text, setTextState] = useState(() => drafts.get(draftKey(jobId, initial?.chatId ?? null)) ?? '');
  const setText = useCallback((value: string) => { setTextState(value); drafts.set(draftKey(jobId, chatRef.current), value); }, [jobId]);
  const [pictures, setPictures] = useState<ComposerPicture[]>(() => pictureDrafts.get(draftKey(jobId, initial?.chatId ?? null)) ?? []);
  const [modelChoice, setModelChoice] = useState<ChatModel | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editNote, setEditNote] = useState<EditNote | null>(null);
  const [sending, setSending] = useState(false);
  const [acting, setActing] = useState<string | null>(null);
  const [stopFor, setStopFor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [pane, setPane] = useState<'chat' | 'page'>('chat');
  const [shown, setShown] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ChatVersion | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [width, setWidth] = useState<number | null>(readWidth);
  const [notBuilt, setNotBuilt] = useState<ReadonlySet<Feature>>(() => new Set());
  const [publishOpen, setPublishOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const [closing, setClosing] = useState(false);
  const windowWidth = useWindowWidth();
  const railLayout = railLayoutFor(windowWidth);
  const [railOpen, setRailOpen] = useState(() => railLayoutFor(typeof window === 'undefined' ? 1440 : window.innerWidth) === 'column' && readRail());
  const [searchNonce, setSearchNonce] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const chatColumn = useRef<HTMLElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const off = (feature: Feature) => setNotBuilt((now) => (now.has(feature) ? now : new Set([...now, feature])));
  const notReady = (feature: Feature, title: string) => { off(feature); toast.push({ title, detail: 'This part of the chat is not ready on this server yet.', variant: 'warning' }); };

  // --- Loading -------------------------------------------------------------------------------------
  const apply = useCallback((next: ChatView) => {
    setView(next);
    if (next.pages) setPages(next.pages);
    setLoadError(null);
  }, []);
  const load = useCallback(async (withPages: boolean, chat?: string | null) => {
    const wanted = chat === undefined ? chatRef.current : chat;
    try {
      apply(await api.chat(jobId, withPages, wanted ?? undefined));
    } catch (error) {
      // The open chat was deleted in another tab: open the last used one.
      if (wanted && statusOf(error) === 404) { try { apply(await api.chat(jobId, withPages)); return; } catch { /* below */ } }
      setLoadError(error instanceof Error ? error.message : 'Could not load the chat.');
    }
  }, [jobId, apply]);

  useEffect(() => {
    if (initial) return;
    const waiting = takeEarly(jobId);
    if (waiting) void waiting.then(apply, () => load(true));
    else void load(true);
  }, [jobId]); // eslint-disable-line react-hooks/exhaustive-deps

  // While a run goes (in any chat of the build): every 2 s. When it ends: once more with the new page
  // pictures. When the build stops running (it may now be checked), once more too. On window focus
  // (another tab may have changed the chats): once.
  const chatRunning = Boolean(view?.running);
  useEffect(() => {
    if (!chatRunning) return;
    const timer = window.setInterval(() => void load(false), 2000);
    return () => window.clearInterval(timer);
  }, [chatRunning, load]);
  const wasRunning = useRef({ chat: chatRunning, build: running });
  useEffect(() => {
    if ((wasRunning.current.chat && !chatRunning) || (wasRunning.current.build && !running)) void load(true);
    wasRunning.current = { chat: chatRunning, build: running };
  }, [chatRunning, running, load]);
  useEffect(() => {
    if (initial) return;
    const seen = () => { if (!document.hidden) void load(false); };
    window.addEventListener('focus', seen);
    return () => window.removeEventListener('focus', seen);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps
  // The theme became ready while the workspace is open: show the page.
  const wasReady = useRef(ready);
  useEffect(() => { if (!wasReady.current && ready && mode === 'code' && !codeFile) setMode('desktop'); wasReady.current = ready; }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // A chat switch (or the first load): keep the old chat's text and pictures, bring back the new one's.
  const lastChat = useRef<string | null>(initial?.chatId ?? null);
  const textRef = useRef(text);
  textRef.current = text;
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  useEffect(() => {
    const before = lastChat.current;
    lastChat.current = chatId;
    if (before === chatId || !chatId) return;
    if (before) {
      drafts.set(draftKey(jobId, before), textRef.current);
      pictureDrafts.set(draftKey(jobId, before), picturesRef.current);
      setTextState(drafts.get(draftKey(jobId, chatId)) ?? '');
      setPictures(pictureDrafts.get(draftKey(jobId, chatId)) ?? []);
      setPart(null);
    } else {
      // First load: text typed before the chat was known belongs to this chat.
      const saved = drafts.get(draftKey(jobId, chatId));
      if (saved && !textRef.current) setTextState(saved);
      else drafts.set(draftKey(jobId, chatId), textRef.current);
    }
    setEditing(null);
    setEditNote(null);
    setModelChoice(null);
    setShown(null);
  }, [chatId, jobId]);
  useEffect(() => { pictureDrafts.set(draftKey(jobId, chatRef.current), pictures); }, [pictures, jobId]);

  const page = pages.find((entry) => entry.route === route) ?? pages[0] ?? null;
  useEffect(() => { if (!route && pages[0]) setRoute(pages[0].route); }, [pages, route]);

  // Newest message in view (and at the bottom after a chat switch).
  const messageCount = view?.messages.length ?? 0;
  useLayoutEffect(() => { const box = thread.current; if (box) box.scrollTop = box.scrollHeight; }, [chatId, messageCount, view?.running?.kind, view?.running?.activity.length]);

  // "From the last check": up to 3 open differences on this page.
  const round = useMemo(() => latestSectionsRound(reports), [reports]);
  const [differences, setDifferences] = useState<PlainDifference[]>([]);
  useEffect(() => {
    if (round == null || !page) { setDifferences([]); return; }
    let alive = true;
    void Promise.all([
      api.reportJson<SectionsReport>(jobId, `factory/sections-${round}.json`).catch(() => null),
      api.acceptedIssues(jobId).catch(() => ({ issues: [] })),
    ]).then(([report, accepted]) => {
      if (!alive) return;
      const groups = groupDifferences(report?.issues ?? [], new Set(accepted.issues.map((entry) => entry.key)));
      setDifferences(groups.find((group) => group.page === page.route)?.open.slice(0, 3) ?? []);
    });
    return () => { alive = false; };
  }, [jobId, round, page?.route]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Open and close (plan 5.9) -------------------------------------------------------------------
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closed = useRef(false);
  const finishClose = () => { if (closed.current) return; closed.current = true; onCloseRef.current(); };
  /** Back and Esc: the exit animation runs, then the workspace closes. A second Back does nothing. */
  const requestClose = () => {
    if (closed.current || closing) return;
    quietIcons();
    if (motionOff()) { finishClose(); return; }
    setClosing(true);
    window.setTimeout(finishClose, 220); // the safety net if the animation end is missed
  };
  // The workspace is drawn into the app's .factory-root (its colours), outside the build page: a parent
  // with a transform (the page's own fade-in) would otherwise hold a fixed box inside it (seen 2026-12-16
  // at 1920 px: the workspace sat inside the page instead of over the window).
  const anchor = useRef<HTMLSpanElement>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { setMount(anchor.current?.closest<HTMLElement>('.factory-root') ?? document.body); }, []);
  useLayoutEffect(() => {
    if (!mount) return;
    (ready && composer.current && !composer.current.disabled ? composer.current : back.current)?.focus({ preventScroll: true });
  }, [mount]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    calmIcons?.();
    document.documentElement.classList.add('cw-open');
    return () => { document.documentElement.classList.remove('cw-open'); quietIcons(); };
  }, []);

  // The rail: its own column at 1680 px and wider (open as the person left it), else closed at start.
  const lastLayout = useRef(railLayout);
  useEffect(() => {
    if (lastLayout.current === railLayout) return;
    lastLayout.current = railLayout;
    setRailOpen(railLayout === 'column' ? readRail() : false);
  }, [railLayout]);
  const toggleRail = (next?: boolean) => setRailOpen((now) => {
    const value = next ?? !now;
    if (railLayout === 'column') { try { localStorage.setItem(RAIL_KEY, value ? 'open' : 'closed'); } catch { /* this visit only */ } }
    return value;
  });

  // --- Money ---------------------------------------------------------------------------------------
  const pricingView = view?.pricing;
  const credits = Boolean(pricingView?.credits && !pricingView.owner);
  const pricing: Pricing = useMemo(() => ({
    costWord: pricingView?.credits ? 'Cost' : 'AI cost',
    cost: (aiUsd: number) => (pricingView?.credits && !pricingView.owner ? aiUsd * (pricingView.markup ?? 1) : aiUsd),
    /** What a finished run cost the person: the credits charged (web app), or the AI cost (owner, desktop). */
    spentOf: (run: RunCost) => (pricingView?.credits && !run.owner ? run.chargedUsd : run.aiUsd),
    credits: Boolean(pricingView?.credits && !pricingView.owner),
    owner: Boolean(pricingView?.owner && isHosted()),
  }), [pricingView?.credits, pricingView?.owner, pricingView?.markup]);

  const versions = useMemo(() => (view ? versionsOf(view) : []), [view]);
  const current = versions.find((version) => version.current) ?? null;
  const shownVersion = shown ? versions.find((version) => version.id === shown && !version.current) ?? null : null;
  const total = view ? chatTotal(view, pricing.spentOf) : 0;
  const totalText = total > 0 ? `${pricingView?.credits && !pricingView.owner ? 'Spent' : 'AI cost'} ${money(total)}` : null;

  // --- The chats (v2) ------------------------------------------------------------------------------
  const v2 = Boolean(view?.chats);
  const chatsOn = v2 && !notBuilt.has('chats');
  const chats: ChatSummary[] = view?.chats ?? [];
  const openChat = chats.find((chat) => chat.id === chatId) ?? null;
  const runningChatId = view?.runningChatId ?? view?.running?.chatId ?? null;
  const busyElsewhere = view?.running && runningChatId && chatId && runningChatId !== chatId
    ? { chatId: runningChatId, title: chats.find((chat) => chat.id === runningChatId)?.title ?? 'another chat' } : null;
  const maxChats = view?.limits.chats ?? 50;
  const maxTitle = view?.limits.title ?? 60;
  const chatTitleOf = (id: string) => chats.find((chat) => chat.id === id)?.title ?? null;
  const madeIn = (id: string) => versions.filter((version) => version.change?.chatId === id).map((version) => version.n);

  const mergeList = (list: ChatList) => setView((now) => (now ? { ...now, chats: list.chats, runningChatId: list.runningChatId } : now));
  const openChatById = async (id: string, force = false) => {
    if (railLayout !== 'column') setRailOpen(false);
    if (!force && id === chatRef.current) { focusBox(); return; }
    setSwitching(true);
    try { apply(await api.chat(jobId, false, id)); }
    catch (error) { toast.push({ title: 'Could not open that chat', detail: reason(error), variant: 'destructive' }); }
    finally { setSwitching(false); }
  };
  const newChat = async () => {
    if (!chatsOn || creating) return;
    if (chats.length >= maxChats) { toast.push({ title: `This build has ${maxChats} chats.`, detail: 'Delete one to start a new chat.', variant: 'warning' }); return; }
    // The open chat is still empty: it is the new chat.
    if (openChat && openChat.messages === 0 && (view?.messages.length ?? 0) === 0) { if (railLayout !== 'column') setRailOpen(false); focusBox(); return; }
    setCreating(true);
    setSwitching(true);
    try { apply(await api.chatCreate(jobId)); if (railLayout !== 'column') setRailOpen(false); focusBox(); }
    catch (error) {
      if (notBuiltError(error)) notReady('chats', 'New chats are not ready yet');
      else if (errorCode(error) === 'CHAT_LIMIT') toast.push({ title: `This build has ${maxChats} chats.`, detail: 'Delete one to start a new chat.', variant: 'warning' });
      else toast.push({ title: 'Could not start a new chat', detail: reason(error), variant: 'destructive' });
    }
    finally { setCreating(false); setSwitching(false); }
  };
  const renameChat = async (id: string, title: string) => {
    try { mergeList(await api.chatUpdate(jobId, id, { title })); }
    catch (error) {
      toast.push({ title: 'Could not rename the chat', detail: notBuiltError(error) ? 'Renaming is not ready on this server yet.' : reason(error), variant: notBuiltError(error) ? 'warning' : 'destructive' });
      throw error;
    }
  };
  const deleteChat = async (id: string) => {
    let list: ChatList;
    try { list = await api.chatDelete(jobId, id); }
    catch (error) {
      if (statusOf(error) === 409) throw new Error('Stop the run first. Then delete the chat.');
      if (notBuiltError(error)) throw new Error('Deleting chats is not ready on this server yet.');
      throw new Error(reason(error) ?? 'The chat could not be deleted.');
    }
    drafts.delete(draftKey(jobId, id));
    pictureDrafts.delete(draftKey(jobId, id));
    mergeList(list);
    if (id === chatRef.current) await openChatById(list.lastChatId, true);
    toast.push({ title: 'Chat deleted', variant: 'default' });
  };
  const searchChats = (q: string) => api.chats(jobId, q).then((list) => list.chats);

  // --- Composer ------------------------------------------------------------------------------------
  const models = useMemo(() => (notBuilt.has('model') ? [] : view?.models ?? []), [view?.models, notBuilt]);
  const model: ChatModel = modelChoice ?? openChat?.model ?? readModel() ?? view?.defaultModel ?? DEFAULT_MODEL;
  const onModel = (next: ChatModel) => {
    setModelChoice(next);
    try { localStorage.setItem(MODEL_KEY, next); } catch { /* this visit only */ }
    // The choice goes with each request; the server also keeps it as the chat's choice.
    if (chatId && chatsOn) void api.chatUpdate(jobId, chatId, { model: next }).then(mergeList, () => { /* kept in the browser */ });
  };
  const focusBox = () => requestAnimationFrame(() => composer.current?.focus());
  const pick = (box: ChatPart | null) => { setPart(box); setPane('chat'); focusBox(); };

  const act = async (key: string, failTitle: string, call: () => Promise<ChatView>) => {
    setActing(key);
    try { apply(await call()); }
    catch (error) { toast.push({ title: failTitle, detail: reason(error), variant: 'destructive' }); }
    finally { setActing(null); }
  };

  const busy = Boolean(view?.running) || sending;
  const notice = !ready ? NOT_READY_HINT : view?.blocked ?? null;
  const locked = !ready || !view || Boolean(view.blocked);
  const uploading = pictures.some((picture) => picture.status === 'uploading');
  const readyPictures = pictures.filter((picture) => picture.status === 'ready' && picture.attachment);
  const canSend = !locked && !busy && !busyElsewhere && !uploading && Boolean(text.trim());
  const openPlan = view ? Object.values(view.proposals).some((proposal) => proposal.status === 'proposed' && (proposal.chatId ?? chatId) === chatId) : false;
  const option = models.find((entry) => entry.id === model);
  const planCap = (option?.planAiUsd ?? view?.limits.planAiUsd ?? 0) + readyPictures.length * (option?.pictureAiUsd ?? 0);
  const withPictures = readyPictures.length ? ` with ${readyPictures.length} picture${readyPictures.length === 1 ? '' : 's'}` : '';
  const hint = !view || locked ? '' : pricing.owner ? 'Owner account: no credits are used.'
    : openPlan && text.trim() ? 'A new request replaces the open plan.'
    : pricingView?.credits ? `A plan${withPictures} costs at most ${money(pricing.cost(planCap))}.`
    : `A plan’s AI cost${withPictures} is at most ${money(planCap)}.`;

  const send = async () => {
    const value = text.trim();
    if (!value || sending || locked || uploading || busyElsewhere) return;
    setSending(true);
    try {
      const ids = readyPictures.map((picture) => picture.attachment!.id);
      const body: ChatAskInput = {
        text: value, page: page?.route ?? null, pageName: page?.name ?? null, part, screen: mode === 'mobile' ? 'mobile' : 'desktop',
        ...(chatId && chatsOn ? { chatId } : {}), ...(models.length ? { model } : {}), ...(ids.length ? { attachments: ids } : {}),
      };
      apply(await api.chatAsk(jobId, body));
      setText('');
      setPart(null);
      setPictures([]);
      setEditNote(null);
    } catch (error) {
      const detail = error instanceof TypeError ? 'No connection. Your text is kept.'
        : notBuiltError(error) && readyPictures.length ? 'Sending pictures is not ready on this server yet. Remove the pictures to send the text.'
        : reason(error);
      toast.push({ title: 'Could not send that', detail, variant: 'destructive' });
    } finally { setSending(false); }
  };

  const running0 = view?.running ?? null;
  const stoppable = Boolean(v2 && !notBuilt.has('stop') && running0 && (running0.kind === 'plan' || running0.kind === 'apply') && (running0.chatId ?? chatId) === chatId);
  const stopping = Boolean(running0 && stopFor === running0.id);
  const stop = async () => {
    if (!running0 || stopping) return;
    setStopFor(running0.id);
    // The server can take up to 8 s to answer: the button says "Stopping…" until then (and until the run
    // is gone from the view). 409 NOT_RUNNING (it ended anyway) and NOT_STOPPABLE are normal answers.
    try { apply(await api.chatStop(jobId)); }
    catch (error) {
      setStopFor(null);
      if (notBuiltError(error)) notReady('stop', 'Stop is not ready yet');
      else if (errorCode(error) === 'NOT_STOPPABLE') { toast.push({ title: 'This step cannot be stopped', detail: reason(error), variant: 'warning' }); void load(false); }
      else if (statusOf(error) === 409) void load(false);
      else toast.push({ title: 'Could not stop the AI engine', detail: reason(error), variant: 'destructive' });
    }
  };

  // --- Edit, Try again, thumbs (v2) ----------------------------------------------------------------
  const prefill = (message: ChatMessage, textOverride?: string) => {
    const request = message.request;
    if (!request || !view) return;
    setText(textOverride ?? request.text);
    setPart(request.part);
    setPictures((request.attachments ?? []).map((picture) => ({
      key: `stored-${picture.id}`, name: picture.name, thumb: api.chatAttachmentUrl(jobId, picture.id), status: 'ready' as const, progress: 1, attachment: picture, error: null,
    })));
    const proposal = message.proposalId ? view.proposals[message.proposalId] : undefined;
    const made = proposal?.status === 'applied' && proposal.changeId ? versions.find((version) => version.id === proposal.changeId) ?? null : null;
    if (made) {
      const before = [...versions].filter((version) => version.n < made.n && version.state !== 'reverted').pop() ?? null;
      setEditNote({ text: `This request already made V${made.n}. Your edit is sent as a new request. To remove V${made.n}, roll back first.`, rollBack: before?.canRollBack ? before : null });
    } else {
      setEditNote({ text: 'Your edit is sent as a new request. The earlier request stays in the chat.', rollBack: null });
    }
    setPane('chat');
    focusBox();
  };
  const onEdit = (message: ChatMessage) => {
    if (!view || busy) return;
    const rule = v2 && !notBuilt.has('edit') ? editRule(view, message) : message.request ? 'prefill' as const : null;
    if (rule === 'inline') { setEditNote(null); setEditing(message.id); }
    else if (rule === 'prefill') { setEditing(null); prefill(message); }
  };
  const onEditSend = async (message: ChatMessage, change: { text: string; attachments: string[] }) => {
    const request = message.request;
    if (!request || !view) return;
    const value = change.text.trim();
    if (!value) { toast.push({ title: 'Say what to change.', variant: 'warning' }); return; }
    setActing(message.id);
    try {
      apply(await api.chatEdit(jobId, message.id, {
        ...(chatId ? { chatId } : {}), text: value, page: request.page, pageName: request.pageName, part: request.part, screen: request.screen,
        ...(models.length ? { model: request.model ?? model } : {}), attachments: change.attachments,
      }));
      setEditing(null);
    } catch (error) {
      if (errorCode(error) === 'EDIT_NOT_NEWEST') {
        setEditing(null);
        prefill(message, value);
        toast.push({ title: 'This request can no longer be edited in place', detail: 'Your text is in the box below. It goes out as a new request.', variant: 'warning' });
      } else if (notBuiltError(error)) {
        off('edit');
        setEditing(null);
        prefill(message, value);
        toast.push({ title: 'Edit in place is not ready yet', detail: 'Your text is in the box below. Send it as a new request.', variant: 'warning' });
      } else toast.push({ title: 'Could not send the edit', detail: reason(error), variant: 'destructive' });
    } finally { setActing(null); }
  };
  const onEditLast = () => {
    if (!view) return;
    const last = [...view.messages].reverse().find((message) => message.role === 'user' && message.request);
    if (last) onEdit(last);
  };
  const onRetry = (request: ChatMessage, retryModel?: ChatModel) => {
    if (!request.request) return;
    if (!v2 || notBuilt.has('retry')) { setText(request.request.text); pick(request.request.part); return; }
    setActing(request.id);
    void api.chatRetry(jobId, request.id, retryModel).then(apply, (error) => {
      if (notBuiltError(error)) { off('retry'); setText(request.request!.text); pick(request.request!.part); toast.push({ title: 'Try again is not ready yet', detail: 'The request is in the box below. Send it again.', variant: 'warning' }); }
      else toast.push({ title: 'Could not try again', detail: reason(error), variant: 'destructive' });
    }).finally(() => setActing(null));
  };
  // Thread shows the words of a refused vote itself (MessageActions actionError): the API error goes back
  // as it is, with its status and code. Off here (a v1 server, or NOT_BUILT once): the same NOT_BUILT error.
  const onFeedback = async (reply: ChatMessage, feedback: ChatFeedbackInput) => {
    if (!v2 || notBuilt.has('feedback')) throw Object.assign(new Error('Not built yet'), { status: 501, code: 'NOT_BUILT' });
    try { apply(await api.chatFeedback(jobId, reply.id, feedback)); }
    catch (error) {
      if (notBuiltError(error)) off('feedback');
      throw error;
    }
  };

  // --- Right pane ----------------------------------------------------------------------------------
  const showCode = (file?: string) => { setCodeFile(file ?? null); setMode('code'); setPane('page'); };
  const viewVersion = (version: ChatVersion) => { setShown(version.id); if (mode === 'code') setMode('desktop'); setPane('page'); };
  const rollBack = (version: ChatVersion) => setConfirm(version);
  const doRollBack = (version: ChatVersion) => {
    setConfirm(null);
    setShown(null);
    setEditNote(null);
    void act(version.id, 'Could not roll back', () => api.chatRollback(jobId, version.id));
  };
  const switchMode = (next: PaneMode) => { setMode(next); if (next !== 'code') setCodeFile(null); setPane('page'); };
  const takePicture = async () => {
    if (!page) return;
    setActing('picture');
    try { apply(await api.chatCheck(jobId, page.route)); }
    catch (error) {
      if (notBuiltError(error)) notReady('check', 'New pictures are not ready yet');
      // 409 DEMO / NO_STORE and 429 PICTURE_RATE carry their own plain words (server/factory/chat.ts).
      else toast.push({ title: 'Could not take a new picture', detail: reason(error), variant: statusOf(error) === 409 || statusOf(error) === 429 ? 'warning' : 'destructive' });
    } finally { setActing(null); }
  };
  const taking = view?.running?.kind === 'check' || acting === 'picture';
  const newPicture = v2 && !notBuilt.has('check') && kind === 'store' ? {
    onTake: () => void takePicture(), taking,
    off: running ? 'Wait for the build to finish.' : busy && !taking ? 'Wait for the AI engine to finish.' : !ready ? NOT_READY_HINT : null,
  } : null;

  const copyPreview = (url: string) => void copyText(url).then((ok) => toast.push(ok ? { title: 'Preview link copied', detail: 'It opens the draft theme. People who can open this store can see it.', variant: 'default' } : { title: 'Could not copy the link', detail: url, variant: 'warning' }));

  // --- Keys: Esc and the shortcuts of F20 ----------------------------------------------------------
  const keyState = useRef({ requestClose, railOverlay: false, dialog: false, run: (_action: ShortcutAction) => {} });
  keyState.current.requestClose = requestClose;
  keyState.current.railOverlay = railOpen && railLayout !== 'column' && chatsOn;
  keyState.current.dialog = publishOpen || helpOpen || confirm != null;
  keyState.current.run = (action: ShortcutAction) => {
    if (action === 'focusBox') { setPane('chat'); focusBox(); }
    else if (action === 'newChat') void newChat();
    else if (action === 'toggleRail') { if (chatsOn) toggleRail(); }
    else if (action === 'searchChats') { if (chatsOn) { toggleRail(true); setSearchNonce((n) => n + 1); } }
    else if (action === 'toggleChat') setFullPreview((value) => !value);
    else if (action === 'desktop') switchMode('desktop');
    else if (action === 'phone') switchMode('mobile');
    else if (action === 'code') switchMode('code');
    else if (action === 'help') setHelpOpen(true);
  };
  useEffect(() => {
    const mac = isMac();
    const key = (event: KeyboardEvent) => {
      const state = keyState.current;
      // Esc goes back (menus and dialogs inside close first: they take the key in the capture phase).
      if (event.key === 'Escape' && !event.defaultPrevented) {
        // A layer still on screen (it closes on this key itself): never a second close.
        if (root.current?.querySelector('.cw-pop, .cw-hist__pop, .cw-dlg, [role="alertdialog"]')) return;
        if (state.railOverlay) { event.preventDefault(); setRailOpen(false); focusBox(); return; }
        state.requestClose();
        return;
      }
      if (event.defaultPrevented || event.repeat) return;
      const dialog = state.dialog || Boolean(root.current?.querySelector('.cw-dlg[data-state="open"], [role="alertdialog"]'));
      const action = shortcutFor(event, { mac, typing: isTyping(event.target), dialog });
      if (!action) return;
      event.preventDefault();
      state.run(action);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The divider between the chat and the right pane: drag it, or use the arrow keys (360–560 px).
  const clampWidth = (value: number) => {
    const all = body.current?.clientWidth ?? 1440;
    return Math.round(Math.min(Math.max(CHAT_MIN, value), Math.max(CHAT_MIN, Math.min(CHAT_MAX, all - 420))));
  };
  const saveWidth = (value: number) => { setWidth(value); try { localStorage.setItem(WIDTH_KEY, String(value)); } catch { /* this visit only */ } };
  const drag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = body.current;
    const column = chatColumn.current;
    if (!box || !column || event.button !== 0) return;
    event.preventDefault();
    const left = column.getBoundingClientRect().left;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    box.classList.add('is-dragging');
    const move = (next: PointerEvent) => setWidth(clampWidth(next.clientX - left));
    const up = (next: PointerEvent) => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
      box.classList.remove('is-dragging');
      saveWidth(clampWidth(next.clientX - left));
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  };

  const changing = view?.running?.kind === 'apply' ? new Set(view.proposals[view.running.id]?.files.map((file) => file.path)) : new Set<string>();

  // --- The thread and the composer (agent C's parts, through chat/contract.ts) ---------------------
  const threadActions = {
    onApply: (proposal: ChatProposal) => void act(proposal.id, 'Could not apply the change', () => api.chatApply(jobId, proposal.id)),
    onCancel: (proposal: ChatProposal) => void act(proposal.id, 'Could not cancel', () => api.chatCancel(jobId, proposal.id)),
    onRevise: (proposal: ChatProposal) => { setText(`${proposal.request.text}\n`); pick(proposal.request.part); },
    onUndo: (change: ChatChange) => void act(change.id, 'Could not undo', () => api.chatUndo(jobId, change.id)),
    onRollBack: rollBack,
    onUndoRollback: (change: ChatChange) => void act(change.id, 'Could not undo the rollback', () => api.chatUndoRollback(jobId, change.id)),
    onView: viewVersion,
    onCode: showCode,
    onSuggest: (value: string) => { setText(value); setPane('chat'); focusBox(); },
    onEdit,
    onEditSend: (message: ChatMessage, change: { text: string; attachments: string[] }) => void onEditSend(message, change),
    onEditCancel: () => setEditing(null),
    onRetry,
    onFeedback,
    // Not used by Thread (the composer's strip has "Open that chat"); kept for the contract.
    onOpenChat: (id: string) => void openChatById(id),
  };
  const threadProps: ThreadProps | null = view ? {
    jobId, app, view, versions, busy, acting, shown: shownVersion?.id ?? null, pricing, zip, differences, locked, editing, ...threadActions,
  } : null;
  const composerProps: ComposerProps = {
    jobId, chatId, app, text, onText: setText, part, pageName: page?.name ?? null, phone: mode === 'mobile', onClearPart: () => setPart(null),
    pictures, setPictures, maxPictures: notBuilt.has('pictures') ? 0 : view?.limits.pictures ?? (v2 ? 4 : 0), maxPictureBytes: view?.limits.pictureBytes ?? 2 * 1024 * 1024,
    model, models, onModel, pricing, notice, locked, canSend, sending, hint, onSend: () => void send(),
    stoppable, stopping, onStop: () => void stop(), busyElsewhere, onOpenChat: (id: string) => void openChatById(id),
    editNote, onRollBack: rollBack, onDismissEditNote: () => setEditNote(null), onEditLast,
    differences, onPickDifference: (item: PlainDifference) => { setText(`Fix this: ${item.text}`); focusBox(); },
    onPoint: () => { if (mode === 'code') setMode('desktop'); setShown(null); setPane('page'); },
    box: composer, dropZone: chatColumn,
  };

  const phone = windowWidth < ONE_PANE;
  const railProps = {
    chats, openId: chatId, runningChatId, open: railOpen, onClose: () => toggleRail(false),
    onOpen: (id: string) => void openChatById(id), onNew: () => void newChat(), onRename: renameChat, onDelete: deleteChat, onSearch: searchChats,
    maxChats, maxTitle, busy: creating || Boolean(acting), madeIn, searchNonce,
  };
  const railColumn = chatsOn && railLayout === 'column' && railOpen && !fullPreview;
  const helpRows = useMemo(() => shortcutList(isMac()), []);

  const workspace = (
    <div ref={root} className="cw" role="dialog" aria-modal="true" aria-label={`Live code: ${name}`} data-state={closing ? 'closing' : 'open'}
      data-pane={pane} data-mode={mode} data-full={fullPreview && !phone ? 'true' : undefined}
      onAnimationEnd={(event) => { if (event.target === event.currentTarget && event.animationName === 'cw-out') finishClose(); }}
      onKeyDown={(event) => {
        // Tab stays inside the workspace (aria-modal): from the last control to the first and back.
        if (event.key !== 'Tab' || event.defaultPrevented || !root.current) return;
        const focusable = [...root.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
          .filter((element) => element.offsetParent !== null || element === document.activeElement);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }}>
      <TopBar
        name={name} match={match} building={running} chatTitle={openChat?.title ?? null}
        railOpen={railOpen} onToggleRail={() => toggleRail()}
        versions={view ? versions : []} busy={busy || Boolean(acting)} total={totalText} onRollBack={rollBack} onView={viewVersion}
        mode={mode} onMode={switchMode} pane={pane} onPane={setPane}
        previewUrl={previewUrl} zip={zip} delivery={kind} onPublish={() => setPublishOpen(true)}
        fullPreview={fullPreview} onToggleFullPreview={() => setFullPreview((value) => !value)}
        onBack={requestClose} backRef={back} onShortcuts={() => setHelpOpen(true)}
        width={windowWidth} chatsOn={chatsOn} onCopyPreview={copyPreview} chatTitleOf={chatTitleOf} openChatId={chatId}
        pageUrl={previewUrl}
      />

      <div className="cw-body" ref={body} data-railcol={railColumn ? 'open' : undefined}
        style={width ? { ['--cw-chat' as string]: `${width}px` } : undefined}>
        {railColumn && <ChatRail layout="column" {...railProps} />}
        <aside className="cw-chat" aria-label="Chat" ref={chatColumn} data-switching={switching ? 'true' : undefined}>
          <div className="cw-chat__head">
            {chatsOn && railLayout === 'overlay' ? (
              <button type="button" className="cw-chat__title is-button" onClick={() => toggleRail(true)} title={`${openChat?.title ?? 'Chat'} · show all chats (Ctrl+B)`} aria-label={`Chat: ${openChat?.title ?? 'Chat'}. Show all chats`}>
                <span>{openChat?.title ?? 'Chat'}</span>
              </button>
            ) : <h3 className="cw-chat__title" title={openChat?.title ?? undefined}><span>{openChat?.title ?? 'Chat'}</span></h3>}
            {totalText && <span className="cw-chat__spent" title="What the chats of this build cost so far">{totalText}</span>}
            {chatsOn && (
              <button type="button" className="cw-icon" onClick={() => void newChat()} disabled={creating} aria-label="New chat" title="New chat (Alt+N)"><SquarePen aria-hidden /></button>
            )}
          </div>
          {chatsOn && railLayout === 'overlay' && <ChatRail layout="overlay" {...railProps} />}
          <div className="bc-thread" ref={thread} role="log" aria-label="Chat messages" aria-live="polite">
            {!view
              ? (loadError
                ? <div className="bc-empty"><p>The chat could not load. {loadError}</p><button type="button" className="bc-btn" onClick={() => void load(true)}>Try again</button></div>
                : <div className="cw-wait" aria-label="Loading the chat"><Skeleton className="cw-wait__a" /><Skeleton className="cw-wait__b" /><Skeleton className="cw-wait__c" /></div>)
              : <Thread {...threadProps!} />}
          </div>
          <Composer {...composerProps} />
        </aside>
        <div className="cw-divider" role="separator" aria-orientation="vertical" aria-label="Resize the chat" tabIndex={0}
          aria-valuenow={width ?? undefined} aria-valuemin={CHAT_MIN} aria-valuemax={CHAT_MAX}
          onPointerDown={drag}
          onDoubleClick={() => { setWidth(null); try { localStorage.removeItem(WIDTH_KEY); } catch { /* fine */ } }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const now = chatColumn.current?.offsetWidth ?? 420;
            saveWidth(clampWidth(now + (event.key === 'ArrowLeft' ? -24 : 24)));
          }} />
        <section className="cw-right" aria-label={mode === 'code' ? 'Theme code' : 'Draft theme'}>
          <PreviewPane
            jobId={jobId} running={running} host={host} pages={pages} page={page}
            onRoute={(next) => { setRoute(next); setPart(null); setShown(null); }}
            mode={mode} onMode={switchMode} compact={phone} picked={part?.sectionId ?? null} changing={changing} onPick={pick}
            version={shownVersion} currentN={current?.n ?? 1} versions={versions} busy={busy || Boolean(acting)}
            onBack={() => setShown(null)} onRollBack={rollBack}
            codeFile={codeFile} onShowCode={() => showCode()}
            previewUrl={previewUrl} newPicture={newPicture} loading={!view && !loadError}
          />
        </section>
      </div>
      {chatsOn && railLayout === 'sheet' && <ChatRail layout="sheet" {...railProps} />}

      <ConfirmDialog
        open={confirm != null}
        title={confirm ? `Roll back to V${confirm.n}?` : ''}
        description={confirm ? rollbackText(confirm, versions, credits) : ''}
        confirmLabel={confirm ? `Roll back to V${confirm.n}` : 'Roll back'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => { if (confirm) doRollBack(confirm); }}
      />
      {kind === 'store' && (
        <PublishDialog open={publishOpen} onClose={() => setPublishOpen(false)} themeName={themeName}
          onOpenThemes={() => { if (onOpenThemes) onOpenThemes(); else if (host) window.open(`https://${host}/admin/themes`, '_blank', 'noopener'); }} />
      )}
      <ShellDialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Keyboard shortcuts" size="lg"
        foot={<button type="button" className="cw-dbtn" onClick={() => setHelpOpen(false)}>Close</button>}>
        <dl className="cw-keys">
          {helpRows.map((row) => (
            <div key={row.what}><dt>{row.keys.map((key, index) => <kbd key={index}>{key}</kbd>)}</dt><dd>{row.what}</dd></div>
          ))}
        </dl>
        <p className="cw-dlg__note">Keys with no Ctrl or Alt work when the cursor is not in a text field. No key applies a plan, publishes or stops a run.</p>
      </ShellDialog>
    </div>
  );
  // Server render (tests): in place. In the browser: an empty marker here, the workspace in the app root.
  if (typeof document === 'undefined') return workspace;
  return <><span ref={anchor} hidden />{mount && createPortal(workspace, mount)}</>;
}

/** Plan 5.9: no second animation on the build page. While the workspace fades out, the icon under the
 *  pointer (the Live code tab) or the focus would redraw at once (vivid.css "pen"). It waits for the
 *  person's next move instead (e2e check 2026-12-16). */
let calmIcons: (() => void) | null = null;
function quietIcons() {
  const html = document.documentElement;
  calmIcons?.();
  html.classList.add('cw-just-closed');
  // The listeners start after this event (the Esc that closed the workspace does not count).
  const timer = window.setTimeout(() => { window.addEventListener('pointermove', calm); window.addEventListener('keydown', calm); }, 0);
  const calm = () => {
    window.clearTimeout(timer);
    html.classList.remove('cw-just-closed');
    window.removeEventListener('pointermove', calm);
    window.removeEventListener('keydown', calm);
    if (calmIcons === calm) calmIcons = null;
  };
  calmIcons = calm;
}

/** The rollback confirm: what is undone, that it is free, and that it restores theme files only. */
export function rollbackText(target: ChatVersion, versions: ChatVersion[], credits: boolean): string {
  const undone = undoneBy(versions, target).map((version) => version.n);
  const what = undone.length ? `${versionList(undone)} will be undone${credits ? ` and stay${undone.length === 1 ? 's' : ''} charged` : ''}. ` : '';
  return `${what}Free: no AI is used. This puts back the theme files the chat changed. It does not restore store data or edits made in Shopify’s theme editor.`;
}
