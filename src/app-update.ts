// "Check for updates" in the desktop app (owner 2026-12-11: "add a button for check updates and it will
// check for updates and update it if we click"). Connections → "Manasites app" has the button; the side
// rail shows a row while a new version is found, downloading or ready. The work happens in the app
// (desktop/updater.ts); this file only turns its state into words.
import { useEffect, useState } from 'react';
import { desktopBridge, type AppUpdateState } from './desktop-bridge';

export type UpdateAction = 'check' | 'install' | null;
export type UpdateTone = 'ok' | 'off' | 'wait' | 'idle';

export interface UpdateView {
  status: { tone: UpdateTone; text: string; title?: string };
  /** The Connections button. `primary` when pressing it updates the app. */
  button: { label: string; action: UpdateAction; primary: boolean };
  /** The side-rail row, only while there is something to do or to watch. */
  rail: { label: string; action: UpdateAction } | null;
}

export function updateView(state: AppUpdateState): UpdateView {
  const check = { label: 'Check for updates', action: 'check' as const, primary: false };
  switch (state.kind) {
    case 'checking':
      return { status: { tone: 'wait', text: 'Checking…' }, button: { label: 'Checking…', action: null, primary: false }, rail: null };
    case 'latest':
      return { status: { tone: 'ok', text: 'Up to date' }, button: check, rail: null };
    case 'available':
      return { status: { tone: 'wait', text: `${state.version} available` }, button: { label: `Update to ${state.version}`, action: 'check', primary: true }, rail: { label: `Update to ${state.version}`, action: 'check' } };
    case 'downloading':
      return { status: { tone: 'wait', text: `Getting ${state.version}` }, button: { label: `Downloading ${state.percent}%`, action: null, primary: false }, rail: { label: `Downloading ${state.percent}%`, action: null } };
    case 'preparing':
      return { status: { tone: 'wait', text: 'Almost ready' }, button: { label: 'Preparing…', action: null, primary: false }, rail: { label: 'Preparing the update', action: null } };
    case 'ready':
      return { status: { tone: 'ok', text: `${state.version} ready` }, button: { label: 'Restart to update', action: 'install', primary: true }, rail: { label: 'Restart to update', action: 'install' } };
    case 'manual':
      return { status: { tone: 'wait', text: `${state.version} downloaded` }, button: { label: 'Open the installer', action: 'install', primary: true }, rail: { label: 'Open the installer', action: 'install' } };
    case 'unsupported':
      return { status: { tone: 'idle', text: 'Updates by download' }, button: { label: 'Download page', action: 'install', primary: false }, rail: null };
    case 'failed':
      return { status: { tone: 'off', text: 'Check failed', title: state.message }, button: { label: 'Try again', action: 'check', primary: false }, rail: null };
    default:
      return { status: { tone: 'idle', text: 'Not checked yet' }, button: check, rail: null };
  }
}

/** The app's update state and its two actions; null outside the desktop app or in apps before 1.0.12. */
export function useAppUpdate() {
  const updates = desktopBridge?.updates;
  const [state, setState] = useState<AppUpdateState>({ kind: 'idle' });
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (!updates) return undefined;
    let live = true;
    void updates.get().then((next) => { if (live && next) setState(next); }).catch(() => {});
    void desktopBridge?.version().then((value) => { if (live) setVersion(value); }).catch(() => {});
    const stop = updates.onChange((next) => setState(next));
    return () => { live = false; stop(); };
  }, [updates]);
  if (!updates) return null;
  const run = (action: UpdateAction) => {
    if (action === 'check') void updates.check().then((next) => { if (next) setState(next); }).catch(() => {});
    if (action === 'install') void updates.install().catch(() => {});
  };
  return { state, version, view: updateView(state), run };
}
