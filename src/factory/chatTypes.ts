// The build chat's data as the browser gets it (GET /api/factory/jobs/:id/chat). Mirrors
// server/factory/chat.ts ChatView; kept here so no server code goes into the browser bundle.
//
// v2 (chat workspace v2, 2026-12-16; _deliverables/2026-12-16_chat-workspace-v2/Chat-Workspace-v2-Plan.md
// section 6): many chats per build, pictures, a model per request, Stop, edit, Try again and thumbs.
// Every v1 field stays. The v2 fields are optional: a v1 server does not send them. A v2 server
// always sends them. Words: a "chat" is one thread; a "version" belongs to the build, not to a chat.

/** The model tier of a request. Fastest = 'haiku', Balanced = 'sonnet' (the default), Best quality = 'opus'.
 *  The web app shows the plain labels only; the desktop app also shows the model word. */
export type ChatModel = 'haiku' | 'sonnet' | 'opus';
/** Picture types the chat accepts (the server checks the first bytes, never the name). */
export type PictureType = 'image/png' | 'image/jpeg' | 'image/webp';
/** A picture the owner attached. `name`: the file name, null for a pasted screenshot (the chip says
 *  "Screenshot"). Show it with api.chatAttachmentUrl(jobId, id). */
export interface ChatAttachment { id: string; type: PictureType; bytes: number; width: number; height: number; name: string | null }

export interface ChatPart { label: string; sectionId: string | null; file: string | null }
export interface ChatRequest {
  text: string; page: string | null; pageName: string | null; part: ChatPart | null;
  /** The picture the person looked at: a phone request changes only the phone layout. */
  screen?: 'desktop' | 'mobile';
  /** v2: the model of the request (absent = 'sonnet'). */
  model?: ChatModel;
  /** v2: the pictures sent with the request, in order (at most limits.pictures). */
  attachments?: ChatAttachment[];
}
export interface RunCost { aiUsd: number; chargedUsd: number; owner: boolean }
/** v2 adds 'stopped': the owner pressed Stop during the plan run. A stopped apply puts the plan back to 'proposed'. */
export type ProposalStatus = 'planning' | 'proposed' | 'applying' | 'applied' | 'cancelled' | 'superseded' | 'expired' | 'failed' | 'question' | 'stopped';
export interface ChatProposal {
  id: string; status: ProposalStatus; createdAt: string; expiresAt: string; request: ChatRequest;
  summary: string; steps: string[]; files: Array<{ path: string; action: 'change' | 'create'; why: string }>;
  question: string | null; warnings: string[]; estimate: { aiUsd: number; maxAiUsd: number };
  planCost: RunCost | null; applyCost?: RunCost | null; error: string | null; changeId: string | null;
  /** An apply that ended 'failed' and was not charged (waived). */
  waived?: boolean;
  /** v2: the chat of the plan. */
  chatId?: string;
  /** v2: a plan replaced by a newer request in another chat: that chat's id ("Replaced by a newer request in <chat>"). */
  supersededIn?: string;
  /** v2: a stopped run's cost (the web charges the AI cost up to the stop). */
  stoppedCost?: RunCost | null;
  /** v2: the model of the plan run. Apply uses the same model. The plan card shows its label. */
  model?: ChatModel;
  /** v2: the plan of a later try of the same request (Try again, or an edit of the newest request).
   *  The server leaves the AI messages of a replaced plan out of the view. */
  replacedBy?: string;
}
export interface PageMatch { matched: number; total: number; textScore: number | null }
export interface PageCheck { status: 'running' | 'done' | 'failed' | 'skipped'; tag: string | null; route: string | null; note: string | null; before: PageMatch | null; after: PageMatch | null }
export interface ChatChange {
  id: string; proposalId: string | null; undoOf: string | null; at: string; status: 'applied' | 'reverted' | 'undo';
  files: Array<{ path: string; action: 'changed' | 'created' }>;
  upload: { sent: string[]; failed: Array<{ key: string; error: string }>; note: string | null };
  check: PageCheck | null; cost: RunCost | null; reply: string | null;
  /** Version number (V2, V3…; V1 is the theme as built). Set on applied changes only; never reused. */
  n?: number;
  /** A rollback record (status 'undo'): the change ids it undid, newest first, and the version it went back to ('base' = V1). */
  undid?: string[]; backTo?: string;
  /** Old field: the server puts `waived` on the proposal (a failed apply has no change). Never set. */
  waived?: boolean;
  /** v2: the chat the change was made in. A version from another chat shows "Made in "{title}"". */
  chatId?: string;
  /** v2: the model of the apply run. */
  model?: ChatModel;
}

/** v2: why a reply was not good (the thumbs-down box). Labels: "Wrong part of the page", "Did not do
 *  what I asked", "Broke the layout", "Too slow", "Other". */
export type FeedbackReason = 'wrong-part' | 'not-what-i-asked' | 'broke-layout' | 'too-slow' | 'other';
export interface ChatFeedback { vote: 'up' | 'down'; reason?: FeedbackReason; note?: string; at: string }

export interface ChatMessage {
  id: string; at: string; role: 'user' | 'ai'; text: string; request?: ChatRequest;
  /** User message: the plan of its newest try. AI message: the plan it is about. */
  proposalId?: string;
  changeId?: string;
  /** v2: the chat of the message. */
  chatId?: string;
  /** v2: when the text was last edited (the bubble shows "Edited"), and up to 5 old texts. */
  edited?: string;
  edits?: Array<{ text: string; at: string }>;
  /** v2: how many plan runs this request had (absent = 1). */
  tries?: number;
  /** v2: a fixed quick answer, no AI used (label "Quick answer · no AI used"). */
  free?: boolean;
  /** v2: the owner's thumbs on an AI reply. */
  feedback?: ChatFeedback;
}
export interface ChatSectionBox { id: string; top: number; height: number; label: string; file: string | null }
export interface ChatLayout { width: number; height: number; sections: ChatSectionBox[] }
export interface ChatPageView {
  route: string; name: string; template: string | null;
  shots: { desktop: string | null; mobile: string | null };
  layout: { desktop: ChatLayout | null; mobile: ChatLayout | null };
  match: PageMatch | null;
  source: { kind: 'check' | 'change'; round: number | null; at: string | null };
  /** v2 (F16): each picture file's time (ms): pass it to api.screenshotUrl as `version`, so a new
   *  check gets a new address. */
  shotVersion?: { desktop: number | null; mobile: number | null };
}

/** v2: one row of the chat list. `running`: a run of the build is in this chat (lime dot).
 *  `match`: one line of the matching text, only in a search answer. */
export interface ChatSummary { id: string; title: string; createdAt: string; updatedAt: string; messages: number; running: boolean; model?: ChatModel; match?: string }
/** v2: a model the composer offers and its caps in AI dollars (× pricing.markup on the web for credits). */
export interface ChatModelOption { id: ChatModel; planAiUsd: number; applyAiUsd: number; pictureAiUsd: number }
/** v2: the chat list (GET …/chats, rename, delete). `lastChatId`: the chat to open when the open one is gone. */
export interface ChatList { chats: ChatSummary[]; lastChatId: string; runningChatId: string | null }

/** The run of the build now (one at a time, in all chats together). */
export interface ChatRunning {
  kind: 'plan' | 'apply' | 'undo' | 'check'; id: string; runId: string | null; startedAt: string; activity: string[];
  /** v2: the chat the run belongs to. */
  chatId?: string;
}

export interface ChatView {
  /** The open chat's messages (v1: the build's one thread). */
  messages: ChatMessage[];
  /** The open chat's plans, plus (v2) every plan that made a version, from any chat. */
  proposals: Record<string, ChatProposal>;
  /** Every change of the build, from all chats. */
  changes: Record<string, ChatChange>;
  running: ChatRunning | null;
  blocked: string | null;
  pages?: ChatPageView[];
  pricing: { markup: number; owner: boolean; credits: boolean };
  demo: boolean;
  /**
   * v1: the default plan and apply caps (AI dollars) and the files per plan. v2 adds: `pictures` per
   * message (4), `pictureBytes` (2 MB), `pictureSide` (4096 px), `chatPictures` per chat (40),
   * `chats` per build (50), `title` characters (60).
   */
  limits: {
    planAiUsd: number; applyAiUsd: number; maxFiles: number;
    pictures?: number; pictureBytes?: number; pictureSide?: number; chatPictures?: number; chats?: number; title?: number;
  };
  /**
   * Versions (server/factory/chat.ts). `oldestTarget`: the oldest version a rollback can still go to
   * (a change id, or 'base' for V1); null = no rollback possible. `lockReason`: why older versions are locked
   * (e.g. "The build changed these files later."). `undoRollback`: id of the newest rollback that can still be undone.
   */
  versions?: { oldestTarget: string | null; lockReason: string | null; undoRollback: string | null };
  /** v2: the open chat. */
  chatId?: string;
  /** v2: every chat of the build, newest first. */
  chats?: ChatSummary[];
  /** v2: the chat with the run now; null when nothing runs. */
  runningChatId?: string | null;
  /** v2: the three models with their caps, and the default ('sonnet'). */
  models?: ChatModelOption[];
  defaultModel?: ChatModel;
  /** v2: what all chats of the build cost so far (the versions menu total). */
  spent?: RunCost;
}

// --- v2 request bodies (src/factory/api.ts) -----------------------------------------------------------

/** A request as the browser sends it (POST …/chat/messages; the same body edits a message). */
export interface ChatAskInput {
  /** v2: the chat to ask in (absent = the last used chat). */
  chatId?: string;
  text: string; page: string | null; pageName: string | null; part: ChatPart | null;
  screen?: 'desktop' | 'mobile';
  /** v2: absent = the chat's model, else the default. */
  model?: ChatModel;
  /** v2: ids from api.chatAttach (uploaded, not sent yet), in order. */
  attachments?: string[];
}
/** Thumbs: `vote` null removes the vote. `note`: plain text, at most 300 characters. */
export interface ChatFeedbackInput { vote: 'up' | 'down' | null; reason?: FeedbackReason; note?: string }
/** The widths of the smaller page pictures (F16). The server refuses any other width (400); no width = the original PNG. */
export type ShotWidth = 480 | 960 | 1440;
