// The build chat's data as the browser gets it (GET /api/factory/jobs/:id/chat). Mirrors
// server/factory/chat.ts ChatView; kept here so no server code goes into the browser bundle.
export interface ChatPart { label: string; sectionId: string | null; file: string | null }
export interface ChatRequest {
  text: string; page: string | null; pageName: string | null; part: ChatPart | null;
  /** The picture the person looked at: a phone request changes only the phone layout. */
  screen?: 'desktop' | 'mobile';
}
export interface RunCost { aiUsd: number; chargedUsd: number; owner: boolean }
export type ProposalStatus = 'planning' | 'proposed' | 'applying' | 'applied' | 'cancelled' | 'superseded' | 'expired' | 'failed' | 'question';
export interface ChatProposal {
  id: string; status: ProposalStatus; createdAt: string; expiresAt: string; request: ChatRequest;
  summary: string; steps: string[]; files: Array<{ path: string; action: 'change' | 'create'; why: string }>;
  question: string | null; warnings: string[]; estimate: { aiUsd: number; maxAiUsd: number };
  planCost: RunCost | null; applyCost?: RunCost | null; error: string | null; changeId: string | null;
  /** An apply that ended 'failed' and was not charged (waived). */
  waived?: boolean;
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
}
export interface ChatMessage { id: string; at: string; role: 'user' | 'ai'; text: string; request?: ChatRequest; proposalId?: string; changeId?: string }
export interface ChatSectionBox { id: string; top: number; height: number; label: string; file: string | null }
export interface ChatLayout { width: number; height: number; sections: ChatSectionBox[] }
export interface ChatPageView {
  route: string; name: string; template: string | null;
  shots: { desktop: string | null; mobile: string | null };
  layout: { desktop: ChatLayout | null; mobile: ChatLayout | null };
  match: PageMatch | null;
  source: { kind: 'check' | 'change'; round: number | null; at: string | null };
}
export interface ChatView {
  messages: ChatMessage[];
  proposals: Record<string, ChatProposal>;
  changes: Record<string, ChatChange>;
  running: { kind: 'plan' | 'apply' | 'undo' | 'check'; id: string; runId: string | null; startedAt: string; activity: string[] } | null;
  blocked: string | null;
  pages?: ChatPageView[];
  pricing: { markup: number; owner: boolean; credits: boolean };
  demo: boolean;
  limits: { planAiUsd: number; applyAiUsd: number; maxFiles: number };
  /**
   * Versions (server/factory/chat.ts). `oldestTarget`: the oldest version a rollback can still go to
   * (a change id, or 'base' for V1); null = no rollback possible. `lockReason`: why older versions are locked
   * (e.g. "The build changed these files later."). `undoRollback`: id of the newest rollback that can still be undone.
   */
  versions?: { oldestTarget: string | null; lockReason: string | null; undoRollback: string | null };
}
