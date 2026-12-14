// The app version at the bottom of the desktop rail (owner notes 2026-12-13: "Version 1.0.12 · Up to
// date"; a click checks for updates; lime "Update to 1.0.13" when one is found). It replaces the
// separate lime update row and the Connections "Manasites app" row. Desktop app only: the web app is
// always the newest version. The update work itself stays in desktop/updater.ts (useAppUpdate).
import { CircleAlert, CircleArrowDown, CircleCheck, RefreshCw, RotateCw } from 'lucide-react';
import { useAppUpdate, type UpdateAction } from '../app-update';
import type { AppUpdateState } from '../desktop-bridge';

export interface VersionLineView {
  text: string;
  /** What a click does; null while busy (checking, downloading, preparing). */
  action: UpdateAction;
  /** Lime: a new version is found, downloading or ready. */
  fresh: boolean;
  /** The screen reader name: the line, then what a click does. */
  label: string;
  /** More detail on hover (the error of a failed check). */
  title?: string;
  icon: 'ok' | 'check' | 'spin' | 'down' | 'restart' | 'alert';
}

export function versionLine(state: AppUpdateState, version: string | null): VersionLineView {
  const name = version ? `Version ${version}` : 'Manasites app';
  // The quiet notes are short, so "Version 1.0.12 · …" fits the open rail on one line (about 160 px).
  const quiet = (note: string, action: UpdateAction, icon: VersionLineView['icon'], does: string, title?: string): VersionLineView =>
    ({ text: `${name} · ${note}`, action, fresh: false, label: `${name}, ${note.toLowerCase()}.${does ? ` ${does}` : ''}`, title, icon });
  const fresh = (text: string, action: UpdateAction, icon: VersionLineView['icon']): VersionLineView =>
    ({ text, action, fresh: true, label: action ? text : `${text}. Please wait.`, icon });
  switch (state.kind) {
    case 'checking': return quiet('Checking', null, 'spin', 'Please wait.');
    case 'latest': return quiet('Up to date', 'check', 'ok', 'Check for updates.');
    case 'available': return fresh(`Update to ${state.version}`, 'check', 'down');
    case 'downloading': return fresh(`Downloading ${state.percent}%`, null, 'down');
    case 'preparing': return fresh('Preparing the update', null, 'down');
    case 'ready': return fresh('Restart to update', 'install', 'restart');
    case 'manual': return fresh('Open the installer', 'install', 'down');
    case 'unsupported': return quiet('Downloads', 'install', 'down', 'Open the download page.');
    case 'failed': return quiet('Check failed', 'check', 'alert', 'Try again.', state.message);
    default: return quiet('Check now', 'check', 'check', 'Check for updates.');
  }
}

const ICONS = { ok: CircleCheck, check: RefreshCw, spin: RefreshCw, down: CircleArrowDown, restart: RotateCw, alert: CircleAlert };

/** `tip`: the rail's folded tooltip (useRail). Renders nothing outside the desktop app. */
export function VersionLine({ tip }: { tip: (label: string) => string | undefined }) {
  const update = useAppUpdate();
  if (!update) return null;
  const line = versionLine(update.state, update.version);
  const Icon = ICONS[line.icon];
  // Open rail: the whole line on hover, in case a long version number cuts it (folded: the tip shows it).
  const title = line.title ?? (tip(line.text) ? undefined : line.text);
  return (
    <button type="button" className={`cs-rail__ver${line.fresh ? ' is-new' : ''}${line.action ? '' : ' is-busy'}${line.icon === 'spin' ? ' is-spin' : ''}`}
      aria-disabled={line.action ? undefined : true} aria-label={line.label} aria-live="polite" data-tip={tip(line.text)} title={title}
      onClick={() => update.run(line.action)}>
      <Icon aria-hidden strokeWidth={1.8} /><span>{line.text}</span>
    </button>
  );
}
