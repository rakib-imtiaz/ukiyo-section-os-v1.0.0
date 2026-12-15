import { useCallback, useEffect, useRef, useState } from 'react';
import { isHosted } from '../hosted/mode';
import type { ThemeExportState, Job, Iteration, SchedulerStatus, SettingsResponse, FactorySettings, QaSelftestResult, CredCheckResult, FactoryStore, LoginStatus, UploadResult, ProjectInfo, PreviewRun, BuildSpeed } from './types';
import type { ChatAskInput, ChatAttachment, ChatFeedbackInput, ChatList, ChatModel, ChatView, ShotWidth } from './chatTypes';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/factory${path}`, {
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const { error, field, code } = body as { error?: string; field?: string; code?: string };
    throw Object.assign(new Error(error ?? `HTTP ${response.status}`), { status: response.status, field: typeof field === 'string' ? field : undefined, code: typeof code === 'string' ? code : undefined });
  }
  return body as T;
}

/** The form field a refusal is about (`{ error, field }`, e.g. 422 field 'storefrontPassword' for a
 *  locked store with no password: server/factory/routes.ts), or null. */
export function errorField(error: unknown): string | null {
  const field = (error as { field?: unknown } | null)?.field;
  return typeof field === 'string' && field ? field : null;
}

/** The refusal's code (`{ error, code }`, e.g. 'STORE_PASSWORD_MISSING' or 'STORE_PASSWORD_WRONG'), or null. */
export function errorCode(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code ? code : null;
}

export const api = {
  listJobs: () => request<{ jobs: Job[]; scheduler: SchedulerStatus }>('/jobs'),
  getJob: (id: string) => request<{ job: Job; iterations: Iteration[]; reports: string[] }>(`/jobs/${id}`),
  createJob: (input: Record<string, unknown>) => request<{ job: Job }>('/jobs', { method: 'POST', body: JSON.stringify(input) }),
  retry: (id: string) => request<{ job: Job }>(`/jobs/${id}/retry`, { method: 'POST' }),
  buildSpeed: (id: string) => request<BuildSpeed>(`/jobs/${id}/speed`),
  setBuildSpeed: (id: string, pages: number) => request<BuildSpeed>(`/jobs/${id}/speed`, { method: 'PUT', body: JSON.stringify({ pages }) }),
  speedOptions: () => request<Pick<BuildSpeed, 'defaultPages' | 'max' | 'memory'>>('/speed'),
  start: (id: string) => request<{ job: Job }>(`/jobs/${id}/start`, { method: 'POST' }),
  check: (id: string) => request<{ job: Job }>(`/jobs/${id}/check`, { method: 'POST' }),
  /** Saves the store's password on the build (and on its saved store) for the check. */
  storefrontPassword: (id: string, password: string) => request<{ ok: boolean }>(`/jobs/${id}/storefront-password`, { method: 'POST', body: JSON.stringify({ password }) }),
  fix: (id: string, rounds: number) => request<{ job: Job }>(`/jobs/${id}/fix`, { method: 'POST', body: JSON.stringify({ rounds }) }),
  syncStatus: (id: string, force = false) => request<{ ok: boolean; error?: string; themeId: number | null; missing: string[]; changed: string[]; total: number }>(`/jobs/${id}/sync${force ? '?force=1' : ''}`),
  syncUpload: (id: string) => request<{ uploaded: string[]; failed: Array<{ key: string; error: string }> }>(`/jobs/${id}/sync`, { method: 'POST' }),
  /** Theme zip: how far the export is; start one; the file itself is GET /jobs/:id/theme.zip. */
  exportStatus: (id: string) => request<ThemeExportState>(`/jobs/${id}/export`),
  exportTheme: (id: string) => request<{ state: string }>(`/jobs/${id}/export`, { method: 'POST' }),
  themeZipUrl: (id: string) => `/api/factory/jobs/${id}/theme.zip`,
  setupZipUrl: (id: string) => `/api/factory/jobs/${id}/setup.zip`,
  rebuild: (id: string) => request<{ job: Job; alreadyBuilt?: { done: number; total: number } }>(`/jobs/${id}/rebuild`, { method: 'POST' }),
  pause: (id: string) => request<{ job: Job }>(`/jobs/${id}/pause`, { method: 'POST' }),
  cancel: (id: string) => request<{ job: Job }>(`/jobs/${id}/cancel`, { method: 'POST' }),
  /** Stop where it is and count the build as finished (what is built stays on the draft theme). */
  finishNow: (id: string) => request<{ job: Job }>(`/jobs/${id}/finish-now`, { method: 'POST' }),
  /** A stuck build: stop its session and carry on in the same AI session. */
  restartSession: (id: string) => request<{ job: Job }>(`/jobs/${id}/restart-session`, { method: 'POST' }),
  remove: (id: string, purge: boolean) => fetch(`/api/factory/jobs/${id}${purge ? '?purgeWorkspace=1' : ''}`, { method: 'DELETE' }).then((response) => { if (!response.ok && response.status !== 204) throw new Error(`HTTP ${response.status}`); }),
  codeFile: (id: string, file: string) => request<import('./types').LiveCodeResponse>(`/jobs/${id}/code?file=${encodeURIComponent(file)}`),
  progress: (id: string) => request<import('./types').BuildProgress>(`/jobs/${id}/progress`),
  code: (id: string, since = 0) => request<import('./types').LiveCodeResponse>(`/jobs/${id}/code?since=${since}`),
  activity: (id: string) => request<{ events: import('./types').ActivityEvent[]; streaming: boolean }>(`/jobs/${id}/activity`),
  log: (id: string, kind: string, iter: number, tail = 300) => request<{ log: string; exists: boolean }>(`/jobs/${id}/log?kind=${kind}&iter=${iter}&tail=${tail}`),
  report: async (id: string, name: string) => {
    const response = await fetch(`/api/factory/jobs/${id}/reports/${name}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  },
  /** Fetch a QA report that contains JSON (the route serves everything as text/markdown). */
  reportJson: async <T>(id: string, name: string): Promise<T> => {
    const response = await fetch(`/api/factory/jobs/${id}/reports/${name}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return JSON.parse(await response.text()) as T;
  },
  /** "It's fine": differences the owner accepted (the fixer skips them). */
  acceptedIssues: (id: string) => request<{ issues: Array<{ key: string; kind: string; page: string; title: string; at: string }> }>(`/jobs/${id}/accepted-issues`),
  setAcceptedIssues: (id: string, change: { accept?: Array<{ kind: string; page: string; title: string }>; undo?: string[] }) =>
    request<{ issues: Array<{ key: string; kind: string; page: string; title: string; at: string }> }>(`/jobs/${id}/accepted-issues`, { method: 'POST', body: JSON.stringify(change) }),
  listScreenshots: (id: string) => request<{ screenshots: string[] }>(`/jobs/${id}/screenshots`),
  /** Build chat (server/factory/chat.ts): the thread, plans, changes and the page pictures. v2:
   *  `chatId` opens that chat; absent = the last used chat (an old client still works). */
  chat: (id: string, pages = false, chatId?: string) => {
    const query = [pages ? 'pages=1' : '', chatId ? `chat=${encodeURIComponent(chatId)}` : ''].filter(Boolean).join('&');
    return request<ChatView>(`/jobs/${id}/chat${query ? `?${query}` : ''}`);
  },
  /** v2: the chat list; `q` searches titles and message text (at most 80 characters). */
  chats: (id: string, q?: string) => request<ChatList>(`/jobs/${id}/chats${q ? `?q=${encodeURIComponent(q.slice(0, 80))}` : ''}`),
  /** v2: a new, empty chat. Answers with its view (the new chat is open). */
  chatCreate: (id: string) => request<ChatView>(`/jobs/${id}/chats`, { method: 'POST' }),
  /** v2: rename a chat (plain text, at most 60 characters) or set its model. */
  chatUpdate: (id: string, chatId: string, change: { title?: string; model?: ChatModel }) =>
    request<ChatList>(`/jobs/${id}/chats/${encodeURIComponent(chatId)}`, { method: 'POST', body: JSON.stringify(change) }),
  /** v2: delete a chat with its messages and pictures (versions stay). 409 while it runs. Deleting the
   *  last chat makes a new empty one: open `lastChatId` of the answer. */
  chatDelete: (id: string, chatId: string) => request<ChatList>(`/jobs/${id}/chats/${encodeURIComponent(chatId)}`, { method: 'DELETE' }),
  chatAsk: (id: string, body: ChatAskInput) =>
    request<ChatView>(`/jobs/${id}/chat/messages`, { method: 'POST', body: JSON.stringify(body) }),
  /** v2: edit the newest request and plan again (rule A). An older request answers 409 EDIT_NOT_NEWEST
   *  (rule B: put its text in the composer instead). */
  chatEdit: (id: string, messageId: string, body: ChatAskInput) =>
    request<ChatView>(`/jobs/${id}/chat/messages/${encodeURIComponent(messageId)}/edit`, { method: 'POST', body: JSON.stringify(body) }),
  /** v2: Try again: the same request (text, page, part, pictures) makes a new plan; optional other model. */
  chatRetry: (id: string, messageId: string, model?: ChatModel) =>
    request<ChatView>(`/jobs/${id}/chat/messages/${encodeURIComponent(messageId)}/retry`, { method: 'POST', body: JSON.stringify(model ? { model } : {}) }),
  /** v2: thumbs up or down on an AI reply (vote null removes it). */
  chatFeedback: (id: string, messageId: string, feedback: ChatFeedbackInput) =>
    request<ChatView>(`/jobs/${id}/chat/messages/${encodeURIComponent(messageId)}/feedback`, { method: 'POST', body: JSON.stringify(feedback) }),
  /** v2: stop the plan or apply run of the build. 409 when nothing runs. */
  chatStop: (id: string) => request<ChatView>(`/jobs/${id}/chat/stop`, { method: 'POST' }),
  /** v2: a new picture of one page of the current version (free, no AI; takes the build's one run slot). */
  chatCheck: (id: string, page: string) => request<ChatView>(`/jobs/${id}/chat/check`, { method: 'POST', body: JSON.stringify({ page }) }),
  /**
   * v2: upload one picture for a chat (raw body, made smaller in the browser first). Answers with the
   * stored picture; send its id with the request. A File's name goes along (a pasted picture has none).
   * Errors carry `status` and `code` (413 too large, 415 wrong type, 429 too many uploads).
   * `signal` stops the upload (the chip's "×" while it uploads).
   */
  chatAttach: (id: string, chatId: string, blob: Blob, onProgress?: (fraction: number) => void, signal?: AbortSignal) => new Promise<ChatAttachment>((resolve, reject) => {
    const name = typeof File !== 'undefined' && blob instanceof File && blob.name ? `&name=${encodeURIComponent(blob.name.slice(0, 120))}` : '';
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/factory/jobs/${id}/chat/attachments?chat=${encodeURIComponent(chatId)}${name}`);
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => { if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total); };
    const fail = (message: string, status = 0, code?: string) => reject(Object.assign(new Error(message), { status, code }));
    xhr.onerror = () => fail(isHosted() ? 'No connection. Try again.' : 'The upload failed — check that Manasites is still running.');
    xhr.onabort = () => fail('Upload stopped.', 0, 'ABORTED');
    xhr.onload = () => {
      let body: { error?: string; code?: string } & Partial<ChatAttachment> = {};
      try { body = JSON.parse(xhr.responseText) as typeof body; } catch { /* non-JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as ChatAttachment);
      else fail(body.error ?? `Upload failed (HTTP ${xhr.status}).`, xhr.status, typeof body.code === 'string' ? body.code : undefined);
    };
    if (signal) {
      if (signal.aborted) { fail('Upload stopped.', 0, 'ABORTED'); return; }
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(blob);
  }),
  /** v2: remove an uploaded picture that was not sent yet. */
  chatDetach: (id: string, attachmentId: string) => fetch(`/api/factory/jobs/${id}/chat/attachments/${encodeURIComponent(attachmentId)}`, { method: 'DELETE' })
    .then((response) => { if (!response.ok && response.status !== 204 && response.status !== 404) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status }); }),
  /** v2: the address of a stored picture (for <img src>). */
  chatAttachmentUrl: (id: string, attachmentId: string) => `/api/factory/jobs/${id}/chat/attachments/${encodeURIComponent(attachmentId)}`,
  chatApply: (id: string, proposalId: string) => request<import('./chatTypes').ChatView>(`/jobs/${id}/chat/proposals/${encodeURIComponent(proposalId)}/apply`, { method: 'POST' }),
  chatCancel: (id: string, proposalId: string) => request<import('./chatTypes').ChatView>(`/jobs/${id}/chat/proposals/${encodeURIComponent(proposalId)}/cancel`, { method: 'POST' }),
  chatUndo: (id: string, changeId: string) => request<import('./chatTypes').ChatView>(`/jobs/${id}/chat/changes/${encodeURIComponent(changeId)}/undo`, { method: 'POST' }),
  /** Roll the draft theme back to a version (a change id, or 'base' = V1 as built). Free: no AI call. */
  chatRollback: (id: string, versionId: string) => request<import('./chatTypes').ChatView>(`/jobs/${id}/chat/versions/${encodeURIComponent(versionId)}/rollback`, { method: 'POST' }),
  chatUndoRollback: (id: string, rollbackId: string) => request<import('./chatTypes').ChatView>(`/jobs/${id}/chat/rollbacks/${encodeURIComponent(rollbackId)}/undo`, { method: 'POST' }),
  /** A check picture. v2 (F16): `width` asks for a smaller JPEG copy (480, 960 or 1440 px);
   *  `version` (ChatPageView.shotVersion) makes a new picture get a new address. */
  screenshotUrl: (id: string, name: string, width?: ShotWidth, version?: number | string | null) => {
    const query = [width ? `w=${width}` : '', version != null && version !== '' ? `v=${encodeURIComponent(String(version))}` : ''].filter(Boolean).join('&');
    return `/api/factory/jobs/${id}/screenshots/${name}${query ? `?${query}` : ''}`;
  },
  /** The build's picture on the Builds home (web app): its website's home page, a small JPEG. */
  thumbUrl: (id: string) => `/api/factory/jobs/${encodeURIComponent(id)}/thumb`,
  settings: () => request<SettingsResponse>('/settings'),
  saveSettings: (patch: Partial<FactorySettings>) => request<SettingsResponse>('/settings', { method: 'PUT', body: JSON.stringify(patch) }),
  pauseQueue: () => request<{ scheduler: SchedulerStatus }>('/queue/pause', { method: 'POST' }),
  resumeQueue: () => request<{ scheduler: SchedulerStatus }>('/queue/resume', { method: 'POST' }),
  browserStatus: () => request<{ hasPlaywright: boolean; hasChromium: boolean; ready: boolean; playwrightRoot: string; installing: boolean }>('/browser'),
  /** Detection for the wizard's "use your own Chrome" credential helper. */
  chromeStatus: () => request<{ chrome: { installed: boolean }; edge: { installed: boolean }; claudeExtension: { installed: boolean } }>('/chrome-status'),
  /** Open a Shopify admin/accounts page in the user's real Chrome/Edge (their profile, their logins). */
  openInChrome: (url: string) => request<{ ok: boolean; opened: string; browser: string }>('/open-in-chrome', { method: 'POST', body: JSON.stringify({ url }) }),
  /** Remove a store's credentials from everywhere: saved stores, job ciphers, API.txt, collector memory. */
  purgeKeys: (storeUrl: string) => request<{ ok: boolean; stores: number; jobs: number; files: number }>('/keys/purge', { method: 'POST', body: JSON.stringify({ storeUrl }) }),
  installBrowser: () => request<{ installing: boolean; detail?: string }>('/browser/install', { method: 'POST' }),
  /** Long-running (up to ~5 min server-side) — runs the QA calibration fixture through the full scoring pipeline. */
  qaSelftest: () => request<QaSelftestResult>('/qa-selftest', { method: 'POST' }),
  validate: (kind: string, value: string) => request<{ ok: boolean; detail?: string }>('/validate', { method: 'POST', body: JSON.stringify({ kind, value }) }),
  validateCreds: (storeUrl: string, clientId: string, clientSecret: string, canary = false) =>
    request<CredCheckResult>('/validate-creds', { method: 'POST', body: JSON.stringify({ storeUrl, clientId, clientSecret, canary }) }),
  // Saved stores (lazy onboarding): credentials entered once, reused on every job.
  listStores: () => request<{ stores: FactoryStore[] }>('/stores'),
  saveStore: (input: { label?: string; storeUrl: string; clientId: string; clientSecret: string; storefrontPassword?: string }) =>
    request<{ store: FactoryStore }>('/stores', { method: 'POST', body: JSON.stringify(input) }),
  deleteStore: (id: string) => fetch(`/api/factory/stores/${id}`, { method: 'DELETE' }).then((response) => { if (!response.ok && response.status !== 204) throw new Error(`HTTP ${response.status}`); }),
  /** Test a saved store using its server-side stored secret (never round-trips to the browser). */
  testStore: (id: string, canary = false) => request<CredCheckResult>(`/stores/${id}/test`, { method: 'POST', body: JSON.stringify({ canary }) }),

  /** Is the built-in browser signed in to Shopify? (`fresh` skips the 45s server cache.) */
  shopifyLogin: (fresh = false) => request<LoginStatus>(`/shopify-login${fresh ? '?fresh=1' : ''}`),
  /** Open the Shopify sign-in page in a visible tab of the built-in browser. */
  openShopifySignIn: () => request<{ ok: boolean }>('/shopify-login/open', { method: 'POST' }),
  /** Upload a project .zip (raw body, with progress) — the server extracts + inspects it. */
  uploadProject: (file: File, onProgress?: (fraction: number) => void) => new Promise<UploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/factory/intake/upload?name=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader('Content-Type', 'application/zip');
    xhr.upload.onprogress = (event) => { if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total); };
    xhr.onerror = () => reject(new Error(isHosted() ? 'The upload failed — check your internet connection and try again.' : 'The upload failed — check that Manasites is still running.'));
    xhr.onload = () => {
      let body: { error?: string } & Partial<UploadResult> = {};
      try { body = JSON.parse(xhr.responseText) as typeof body; } catch { /* non-JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as UploadResult);
      else reject(new Error(body.error ?? `Upload failed (HTTP ${xhr.status}).`));
    };
    xhr.send(file);
  }),
  inspectProject: (path: string) => request<{ reactFilesPath: string; info: ProjectInfo }>('/intake/inspect', { method: 'POST', body: JSON.stringify({ path }) }),
  /** Same files or link again: the server gives back the run still going or the last picture (30 min). `fresh`: a new picture. */
  startPreview: (source: { path?: string; url?: string; fresh?: boolean }) => request<{ preview: PreviewRun; reused?: boolean }>('/intake/preview', { method: 'POST', body: JSON.stringify(source) }),
  previewStatus: (id: string) => request<{ preview: PreviewRun }>(`/intake/preview/${id}`),
  previewScreenshotUrl: (id: string) => `/api/factory/intake/preview/${id}/screenshot?t=${Date.now()}`,
  stopPreview: (id: string) => request<{ stopped: boolean }>(`/intake/preview/${id}/stop`, { method: 'POST' }),
};

/** Poll a fetcher on an interval while the component is mounted (and the tab visible). */
/** How often a hidden page still asks (usePoll). */
export const HIDDEN_POLL_MS = 10_000;
/** A request that has not answered after this long no longer holds the next one back (usePoll). */
export const POLL_HANG_MS = 20_000;

/** usePoll's rule: ask now? `force`: the page was just seen again or got focus. */
export function pollDue(state: { busySince: number; last: number }, now: number, hidden: boolean, intervalMs: number, force = false): boolean {
  if (state.busySince && now - state.busySince < POLL_HANG_MS) return false;
  if (force || !hidden) return true;
  return now - state.last >= Math.max(intervalMs, HIDDEN_POLL_MS);
}

export function usePoll<T>(fetcher: () => Promise<T>, intervalMs: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const savedFetcher = useRef(fetcher);
  savedFetcher.current = fetcher;

  // Only the newest request's answer is used (2026-12-15: after Rebuild, an older answer that came in
  // late put "Stopped by you" back on the card for a few seconds).
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await savedFetcher.current();
      if (mine === latest.current) { setData(next); setError(null); }
    } catch (caught) {
      if (mine === latest.current) setError(caught instanceof Error ? caught.message : 'Request failed');
    } finally { if (mine === latest.current) setLoading(false); }
  }, []);

  // 2026-12-15 (owner: a build page kept "Building · 3:24 so far" for 4 minutes after the build had
  // stopped, and changed only after a click): a page that counted as hidden never asked again. Now
  // it asks at once when it is seen again or gets focus, and while hidden it still asks every
  // HIDDEN_POLL_MS. One request at a time (a slow answer is not asked for twice).
  useEffect(() => {
    const state = { busySince: 0, last: 0 };
    const tick = (force = false) => {
      const now = Date.now();
      if (!pollDue(state, now, document.hidden, intervalMs, force)) return;
      state.busySince = now;
      state.last = now;
      void refresh().finally(() => { state.busySince = 0; });
    };
    tick(true);
    const timer = setInterval(() => tick(), intervalMs);
    const onSeen = () => { if (!document.hidden) tick(true); };
    document.addEventListener('visibilitychange', onSeen);
    window.addEventListener('focus', onSeen);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onSeen); window.removeEventListener('focus', onSeen); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, refresh, ...deps]);

  return { data, error, loading, refresh };
}
