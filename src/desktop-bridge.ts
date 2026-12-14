// The desktop app (Electron) exposes a few native helpers to the page through its preload script
// (desktop/preload.ts). In a normal browser this is null and the UI falls back to its web versions.
export interface ManasitesDesktop {
  isDesktop: true;
  platform: string;
  version(): Promise<string>;
  /** Native folder picker; resolves to the chosen absolute path or null when cancelled. */
  pickFolder(defaultPath?: string): Promise<string | null>;
  /** Opens a folder in Explorer / Finder / the file manager; resolves to '' on success. */
  openPath(target: string): Promise<string>;
  /** Writes text to the clipboard (write only). Missing in apps before 1.0.13: use copyText() in src/copy-text.ts. */
  copyText?(text: string): Promise<boolean>;
  /** Sign out of Manasites on this computer (asks first). Missing in apps before 1.0.12. */
  signOut?(): Promise<void>;
  /** App updates (desktop/updater.ts). Missing in apps before 1.0.12. */
  updates?: {
    get(): Promise<AppUpdateState | null>;
    /** Checks now; when there is a new version, its download starts. */
    check(): Promise<AppUpdateState | null>;
    /** Restart into the new version, or open the installer / the download page. */
    install(): Promise<void>;
    /** The update window's "Later": no more asking in this run. Missing in apps before 1.0.13. */
    later?(): Promise<void>;
    onChange(listener: (state: AppUpdateState) => void): () => void;
  };
}

/** The same states as UpdateState in desktop/updater.ts. */
export type AppUpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'latest'; checkedAt: string }
  | { kind: 'available'; version: string }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'preparing'; version: string }
  | { kind: 'ready'; version: string; notes?: string[]; later?: boolean }
  | { kind: 'manual'; version: string; notes?: string[]; later?: boolean }
  | { kind: 'unsupported' }
  | { kind: 'failed'; message: string };

export const desktopBridge: ManasitesDesktop | null =
  typeof window !== 'undefined' ? (window as unknown as { manasitesDesktop?: ManasitesDesktop }).manasitesDesktop ?? null : null;
