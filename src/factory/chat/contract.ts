// Chat workspace v2: the join between the shell (agent B: BuildChat.tsx, TopBar, ChatRail, PreviewPane,
// Versions) and the thread (agent C: Thread.tsx, Composer.tsx and their parts). Frozen after step 0
// (2026-12-16): a change goes through the coordinator. Plan:
// _deliverables/2026-12-16_chat-workspace-v2/Chat-Workspace-v2-Plan.md, sections 4, 5 and 7.
//
// Rules for both sides:
// - BuildChat.tsx (B) owns the data: the view, the open chat, the composer's text, part, pictures and
//   model, and every API call that changes the build. Thread and Composer (C) render and call back.
// - C may call the API itself only for: picture upload and removal (api.chatAttach, api.chatDetach),
//   and nothing else. Copy, read aloud, the mic and the picture viewer need no API.
// - The UI says "AI engine". The web app shows the plain model labels only; the desktop app also
//   shows the model word (MODEL_LABELS[id].word).
// - CSS: B edits build-chat.css (shell, right pane). C edits chat/chat-thread.css (thread, composer,
//   shared .bc-* parts). B uses the shared parts (.bc-btn, .bc-link, .bc-tag, .bc-icon …) as they are.
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { isHosted } from '../../hosted/mode';
import type { ChatAttachment, ChatFeedbackInput, ChatMessage, ChatModel, ChatModelOption, ChatPart, ChatProposal, ChatChange, ChatSummary, ChatView, RunCost } from '../chatTypes';
import type { PlainDifference } from '../differences';
import type { ChatVersion, Screen } from './versions';

// --- Shared words and helpers ------------------------------------------------------------------------

/** 'web': the web app (credits, plain model labels, browser speech for the mic). 'desktop': the desktop
 *  app or a local run (the owner's own AI engine, no credits, model words, system dictation). */
export type AppKind = 'web' | 'desktop';
export const appKind = (): AppKind => (isHosted() ? 'web' : 'desktop');

/** The right pane: the page picture (desktop or phone) or the theme code. */
export type PaneMode = Screen | 'code';

export const DEFAULT_MODEL: ChatModel = 'sonnet';
/** The words of the model picker (F6). `word` shows on the desktop app only. */
export const MODEL_LABELS: Record<ChatModel, { label: string; note: string; word: string }> = {
  haiku: { label: 'Fastest', note: 'Small text and colour changes.', word: 'Haiku' },
  sonnet: { label: 'Balanced', note: 'Good for most changes.', word: 'Sonnet' },
  opus: { label: 'Best quality', note: 'Layout work and hard problems. Slower.', word: 'Opus' },
};
/** The order of the picker rows. */
export const MODEL_ORDER: ChatModel[] = ['haiku', 'sonnet', 'opus'];

/** Money, computed once by the shell from view.pricing and passed down. */
export interface Pricing {
  /** 'Cost' (web credits) or 'AI cost'. */
  costWord: string;
  /** AI dollars → what the person pays (× markup in web credits; as is for owners and the desktop). */
  cost: (aiUsd: number) => number;
  /** What a finished run cost the person (credits charged, or the AI cost). */
  spentOf: (run: RunCost) => number;
  /** The person pays in credits (web app, not an owner account). */
  credits: boolean;
  /** An owner account on the web: "Owner account: no credits are used." */
  owner: boolean;
}

/**
 * How "Edit" works for a request (F3). 'inline': rule A, the newest request of the chat and nothing
 * applied from it: the text is edited in place and a new plan runs (api.chatEdit). 'prefill': rule B,
 * an older request or one that made a version: its text, pictures and chips go into the composer as a
 * new request, with a note. null: not a request. The server checks rule A again (409 EDIT_NOT_NEWEST).
 * The pencil is off while a run is active (busy), whatever the rule.
 */
export function editRule(view: Pick<ChatView, 'messages' | 'proposals'>, message: ChatMessage): 'inline' | 'prefill' | null {
  if (message.role !== 'user' || !message.request) return null;
  const newest = [...view.messages].reverse().find((entry) => entry.role === 'user');
  if (newest?.id !== message.id) return 'prefill';
  // A version was made (or is being made). Not `changeId`: a failed apply keeps its changeId and made nothing.
  const proposal = message.proposalId ? view.proposals[message.proposalId] : undefined;
  if (proposal && (proposal.status === 'applied' || proposal.status === 'applying')) return 'prefill';
  return 'inline';
}

// --- Thread (agent C builds, agent B renders it in BuildChat.tsx) ------------------------------------

export interface ThreadActions {
  // Plans and versions (as v1).
  onApply: (proposal: ChatProposal) => void;
  onCancel: (proposal: ChatProposal) => void;
  /** "Change the plan": the request goes back into the composer. */
  onRevise: (proposal: ChatProposal) => void;
  onUndo: (change: ChatChange) => void;
  /** Opens the shell's rollback confirm (free). Also the thumbs-down next step "Roll back to V{n}". */
  onRollBack: (version: ChatVersion) => void;
  onUndoRollback: (change: ChatChange) => void;
  /** Shows that version's picture in the right pane. */
  onView: (version: ChatVersion) => void;
  /** Opens the code view, at that file when given. */
  onCode: (file?: string) => void;
  // v2.
  /** An empty chat's suggestion row: fills the composer (does not send). */
  onSuggest: (text: string) => void;
  /** The pencil (or Up arrow in an empty box): the shell applies editRule and either sets `editing`
   *  (inline) or fills the composer and shows the edit note (prefill). */
  onEdit: (message: ChatMessage) => void;
  /** Inline edit sent: the new text, and the ids of the pictures kept (in-place edit can remove
   *  pictures, not add them). The shell calls api.chatEdit with the request's page, part and screen. */
  onEditSend: (message: ChatMessage, change: { text: string; attachments: string[] }) => void;
  onEditCancel: () => void;
  /** Try again (F8). `request` is the USER message that holds the request (find it by proposalId
   *  from the reply). `model` absent = the request's own model. */
  onRetry: (request: ChatMessage, model?: ChatModel) => void;
  /** Thumbs on an AI reply (F11). The promise ends when the server saved it (the box shows "Saved."). */
  onFeedback: (reply: ChatMessage, feedback: ChatFeedbackInput) => Promise<void>;
  /** The note "The AI engine is working in "{title}"": opens that chat. */
  onOpenChat: (chatId: string) => void;
}

export interface ThreadProps extends ThreadActions {
  /** For picture addresses (api.chatAttachmentUrl). */
  jobId: string;
  app: AppKind;
  /** The open chat's view. view.chats gives the titles for "Made in "{title}"" (change.chatId). */
  view: ChatView;
  /** All versions of the build (versionsOf(view)), V1 first. */
  versions: ChatVersion[];
  /** A run is active, or a message is being sent: Apply, Undo, Roll back, Edit and Try again wait. */
  busy: boolean;
  /** The id of the plan, change, version or message an action is being sent for. */
  acting: string | null;
  /** The version shown in the page pane (null: the current one). */
  shown: string | null;
  pricing: Pricing;
  /** The theme zip (the files line under the thread head), or null. */
  zip: { url: string; name: string } | null;
  /** Empty chat: up to 3 open differences of this page from the last check, as rows that fill the box.
   *  No differences: the three fixed examples of F21. */
  differences: PlainDifference[];
  /** The composer is off (not ready, a run in another chat, a live theme): suggestion rows are off too. */
  locked: boolean;
  /** The request being edited in place (rule A), or null. */
  editing: string | null;
}

// --- Composer (agent C builds, agent B renders it in BuildChat.tsx) ----------------------------------

/** One picture chip in the composer. The shell keeps the list (it survives a chat switch per chat and
 *  is filled by an edit under rule B); the composer adds, uploads and removes chips through setPictures. */
export interface ComposerPicture {
  /** A local key, stable while the chip lives. */
  key: string;
  /** The file name; null for a pasted screenshot (the chip says "Screenshot"). */
  name: string | null;
  /** The 64 × 64 chip picture: a small data: URL from the canvas, or the server address of a stored picture. */
  thumb: string;
  status: 'uploading' | 'ready' | 'failed';
  /** 0–1 while it uploads. */
  progress: number;
  /** The stored picture once uploaded: its id goes with the request. */
  attachment: ChatAttachment | null;
  /** Why the upload failed (the chip turns red and offers "Try again"). */
  error: string | null;
  /** The made-smaller picture, kept for "Try again". Absent for a picture that is already stored. */
  blob?: Blob;
}

/** The note above the composer after "Edit" under rule B (F3). */
export interface EditNote {
  /** e.g. "This request already made V4. Your edit is sent as a new request. To remove V4, roll back first." */
  text: string;
  /** The version before the one the request made ("Roll back to V3"), or null for no button. */
  rollBack: ChatVersion | null;
}

export interface ComposerProps {
  /** For picture uploads (api.chatAttach). */
  jobId: string;
  /** The open chat: uploads go to it. Null before the first load (adding pictures is off). */
  chatId: string | null;
  app: AppKind;
  text: string;
  onText: (value: string) => void;
  /** The page part the request is about, and the page's name (chips). */
  part: ChatPart | null;
  pageName: string | null;
  /** The person looks at the phone picture ("Home · phone"). */
  phone: boolean;
  onClearPart: () => void;
  pictures: ComposerPicture[];
  setPictures: Dispatch<SetStateAction<ComposerPicture[]>>;
  /** view.limits.pictures (4) and view.limits.pictureBytes (2 MB, after the shrink). */
  maxPictures: number;
  maxPictureBytes: number;
  /** The model pill (F6): the chat's model, the choices with their caps, and the change. */
  model: ChatModel;
  models: ChatModelOption[];
  onModel: (model: ChatModel) => void;
  pricing: Pricing;
  /** Why nothing can be sent now (not ready, a live theme …), shown in the hint line. */
  notice: string | null;
  /** The box itself is off, not only the send button. */
  locked: boolean;
  /** Text present, not locked, no picture uploading, no run. */
  canSend: boolean;
  sending: boolean;
  /** The cost line under the box ("A plan costs at most $0.75."), made by the shell from model + pictures. */
  hint: string;
  onSend: () => void;
  /** A plan or apply run of this build is active: the send button is the Stop button (F7). Not for
   *  undo, rollback or a page check: those must end. */
  stoppable: boolean;
  /** The stop was sent and the run has not ended yet. */
  stopping: boolean;
  onStop: () => void;
  /** A run works in another chat of this build: the box is off and says where, with "Open that chat". */
  busyElsewhere: { chatId: string; title: string } | null;
  onOpenChat: (chatId: string) => void;
  /** The rule-B edit note, or null. */
  editNote: EditNote | null;
  onRollBack: (version: ChatVersion) => void;
  onDismissEditNote: () => void;
  /** Up arrow in an empty box: edit the last request (the shell applies editRule). */
  onEditLast: () => void;
  /** "+" menu: differences from the last check, and "Point at a part of the page". */
  differences: PlainDifference[];
  onPickDifference: (item: PlainDifference) => void;
  onPoint: () => void;
  /** The text box (the shell focuses it: "/" key, after a pick, at open). */
  box: RefObject<HTMLTextAreaElement | null>;
  /** The chat column: a picture dropped anywhere on it is added. The composer listens on it and sets
   *  `data-dropping="true"` on it while a file is over it (chat-thread.css draws the outline). */
  dropZone: RefObject<HTMLElement | null>;
}

// --- Shell parts (agent B builds and renders them; fixed here so the shell's pieces fit) -------------

export interface ChatRailProps {
  chats: ChatSummary[];
  /** The open chat. */
  openId: string | null;
  /** The chat with the run now (lime dot), or null. */
  runningChatId: string | null;
  /** 'column': its own column (1680 px and wider). 'overlay': over the chat column (1100–1679 px).
   *  'sheet': from the left on phones. The open or closed choice stays in `manasites-chat-rail`. */
  layout: 'column' | 'overlay' | 'sheet';
  open: boolean;
  onClose: () => void;
  onOpen: (chatId: string) => void;
  onNew: () => void;
  /** Rename in the row: Enter saves, Esc cancels; plain text, trimmed, at most `maxTitle` characters. */
  onRename: (chatId: string, title: string) => Promise<void>;
  /** After the "Delete this chat?" dialog. The server refuses while the chat runs (409). */
  onDelete: (chatId: string) => Promise<void>;
  /** "Search chats" (shown with 6 or more chats): titles and message text, at most 80 characters.
   *  Each hit has `match`, one line of the matching text. */
  onSearch: (q: string) => Promise<ChatSummary[]>;
  /** view.limits.chats (50) and view.limits.title (60). */
  maxChats: number;
  maxTitle: number;
  /** An action or a run is in progress: New chat waits; Delete of the running chat is off. */
  busy: boolean;
}

export interface TopBarProps {
  /** The build's name (cut with "…", whole in the tooltip) and its match, 0–1, or null. */
  name: string;
  match: number | null;
  /** The build itself runs ("Building"). */
  building: boolean;
  /** The open chat's title (phones show it in the bar; a tap opens the chat list). */
  chatTitle: string | null;
  railOpen: boolean;
  onToggleRail: () => void;
  /** The "V5" versions menu. `total`: "Chat $2.10" or "AI cost $0.70", null when nothing was spent. */
  versions: ChatVersion[];
  busy: boolean;
  total: string | null;
  onRollBack: (version: ChatVersion) => void;
  onView: (version: ChatVersion) => void;
  /** Desktop / Phone / Code, and on narrow windows the Chat / Page / Code switch. */
  mode: PaneMode;
  onMode: (mode: PaneMode) => void;
  pane: 'chat' | 'page';
  onPane: (pane: 'chat' | 'page') => void;
  /** Share: "Copy preview link" (null: the draft theme is not ready, the item is off) and the zip. */
  previewUrl: string | null;
  zip: { url: string; name: string } | null;
  /** A theme zip build has no store: no Publish, Share has the zip only. */
  delivery: 'store' | 'download';
  /** "Publish…": opens the hand-off dialog only. Manasites never publishes a theme. */
  onPublish: () => void;
  /** The chat column hidden (Ctrl+\): the preview takes the whole width. */
  fullPreview: boolean;
  onToggleFullPreview: () => void;
  /** Back (and Esc): the shell runs the exit animation, then closes. */
  onBack: () => void;
  backRef: RefObject<HTMLButtonElement | null>;
  onShortcuts: () => void;
}
