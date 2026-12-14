// The only bridge between the Manasites window and the desktop app. The page runs sandboxed with
// no Node access; it can ask for these few native things and nothing else.
import { contextBridge, ipcRenderer } from 'electron';

/** What the sign-in calls resolve to; on failure `message` is ready to show as-is. */
type SigninResult = { ok: true } | { ok: false; code: string; message: string; devices?: Array<{ name: string; platform: string; lastSeen: string | null }> };

contextBridge.exposeInMainWorld('manasitesDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: (): Promise<string> => ipcRenderer.invoke('manasites:version'),
  /** Native folder picker; resolves to the chosen absolute path or null. */
  pickFolder: (defaultPath?: string): Promise<string | null> => ipcRenderer.invoke('manasites:pick-folder', defaultPath),
  /** Opens a folder in Explorer / Finder / the Linux file manager. */
  openPath: (target: string): Promise<string> => ipcRenderer.invoke('manasites:open-path', target),
  /** Sign-in screen: emails a 6-digit sign-in code. */
  signinStart: (email: string): Promise<SigninResult> => ipcRenderer.invoke('manasites:signin-start', email),
  /** Sign-in screen: checks the code; on success the window moves on to Manasites by itself. */
  signinVerify: (email: string, code: string): Promise<SigninResult> => ipcRenderer.invoke('manasites:signin-verify', email, code),
  /** Sign-in / update screens: try opening Manasites again (signed out elsewhere, renewed, updated). */
  signinRetry: (): Promise<void> => ipcRenderer.invoke('manasites:signin-retry'),
  /** Update screen: starts downloading the latest version; false when this build can't self-update. */
  checkForUpdates: (): Promise<boolean> => ipcRenderer.invoke('manasites:check-updates'),
  /** Connections → "Manasites app" and the side rail: the update state, "Check for updates", and the restart
   *  (or "Open the installer" / the download page when this copy can't update itself). Since 1.0.12. */
  updates: {
    get: (): Promise<unknown> => ipcRenderer.invoke('manasites:update-get'),
    check: (): Promise<unknown> => ipcRenderer.invoke('manasites:update-check'),
    install: (): Promise<void> => ipcRenderer.invoke('manasites:update-install'),
    /** The update window's "Later": no more asking in this run (since 1.0.13). */
    later: (): Promise<void> => ipcRenderer.invoke('manasites:update-later'),
    onChange: (listener: (state: unknown) => void): (() => void) => {
      const forward = (_event: unknown, state: unknown) => listener(state);
      ipcRenderer.on('manasites:update-state', forward);
      return () => { ipcRenderer.removeListener('manasites:update-state', forward); };
    },
  },
  /** Copy buttons (src/copy-text.ts): writes text to the clipboard. Write only: the page can never read it. */
  copyText: (text: string): Promise<boolean> => ipcRenderer.invoke('manasites:copy-text', text),
  /** The side rail's "Sign out of this computer": asks first, then shows the sign-in screen. */
  signOut: (): Promise<void> => ipcRenderer.invoke('manasites:sign-out'),
});
