// Self-update for the Mac app (owner 2026-12-11: "add a button for check updates and it will check
// for updates and update it if we click").
//
// The Mac app is not signed, so electron-updater (Squirrel.Mac) can't install updates there. Instead:
//   1. Ask the Cloud which Mac installer is newest (GET <cloud>/v1/downloads, the same list as the
//      download page on manasites.com).
//   2. Download that .dmg over HTTPS from manasites.com, with progress.
//   3. Open it out of sight (hdiutil), check that the app inside has the same bundle id as this app
//      and the expected version, and copy it next to the running app (".Manasites-<version>-update.app").
//   4. When Manasites quits, a small shell script waits for it to exit, swaps the two folders and, for
//      "Restart now", opens the new app. If a step fails, the old app stays where it was.
// When this copy can't replace itself (it runs from the .dmg, from a "translocated" copy, or from a
// folder the user can't write to), the downloaded installer opens in Finder instead.
//
// Mac paths only, so the helpers use path.posix (the tests run them on Windows too).
import { execFile, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, mkdtempSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const P = path.posix;

export interface MacRelease { version: string; url: string }

/** True when version `a` is newer than `b` ("1.0.12" > "1.0.9"). A pre-release tail is ignored. */
export function isNewer(a: string, b: string): boolean {
  const parts = (v: string) => v.replace(/^v/, '').split(/[-+]/)[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/** True for https addresses on manasites.com (the only place the app downloads itself from). */
export function isOurDownloadHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (parsed.hostname === 'manasites.com' || parsed.hostname.endsWith('.manasites.com'));
  } catch { return false; }
}

/**
 * The Mac installer for this processor from the Cloud's download list, or null when the entry is
 * missing or doesn't look like ours (wrong host, wrong file name, or the name and version disagree).
 */
export function pickMacRelease(list: unknown, arch: string): MacRelease | null {
  const chip = arch === 'arm64' ? 'arm64' : 'x64';
  const entry = (list as Record<string, { url?: unknown; version?: unknown } | undefined> | null)?.[chip === 'arm64' ? 'macArm' : 'macIntel'];
  const url = typeof entry?.url === 'string' ? entry.url : '';
  const version = typeof entry?.version === 'string' ? entry.version : '';
  if (!/^\d+\.\d+\.\d+$/.test(version) || !isOurDownloadHost(url)) return null;
  const file = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
  return file === `Manasites-${version}-${chip}.dmg` ? { version, url } : null;
}

/** The running .app folder, from the path of its program (…/Manasites.app/Contents/MacOS/Manasites). */
export function bundleOf(exe: string): string | null {
  const bundle = P.resolve(exe, '..', '..', '..');
  return bundle.endsWith('.app') ? bundle : null;
}

export type CannotReplace = 'not-a-bundle' | 'runs-from-installer' | 'translocated' | 'folder-locked';

/** Why this copy can't replace itself, or null when it can. */
export function cannotReplace(bundle: string | null, canWrite: (dir: string) => boolean): CannotReplace | null {
  if (!bundle) return 'not-a-bundle';
  if (bundle.startsWith('/Volumes/')) return 'runs-from-installer';
  if (bundle.includes('/AppTranslocation/')) return 'translocated';
  if (!canWrite(P.dirname(bundle))) return 'folder-locked';
  return null;
}

/** Where the new copy waits, and where the old copy goes for a moment during the swap. */
export function stagingPaths(bundle: string, version: string) {
  const dir = P.dirname(bundle);
  const name = P.basename(bundle, '.app');
  return { staged: P.join(dir, `.${name}-${version}-update.app`), old: P.join(dir, `.${name}-old.app`) };
}

/** Leftovers of an earlier update next to the app (a staged copy, or the old copy after a failed swap). */
export function leftovers(bundle: string, entries: string[]): string[] {
  const name = P.basename(bundle, '.app').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ours = new RegExp(`^\\.${name}-(\\d+\\.\\d+\\.\\d+-update|old)\\.app$`);
  return entries.filter((entry) => ours.test(entry)).map((entry) => P.join(P.dirname(bundle), entry));
}

/**
 * 1.0.13 ("Later" asks again at the next start): of the leftovers next to the app, keep the newest staged
 * copy that is newer than the running app (it is checked again before use) and remove all the rest.
 */
export function keepStaged(found: string[], current: string): { keep: { path: string; version: string } | null; remove: string[] } {
  let keep: { path: string; version: string } | null = null;
  for (const entry of found) {
    const version = /-(\d+\.\d+\.\d+)-update\.app$/.exec(entry)?.[1];
    if (version && isNewer(version, current) && (!keep || isNewer(version, keep.version))) keep = { path: entry, version };
  }
  return { keep, remove: found.filter((entry) => entry !== keep?.path) };
}

/**
 * Runs after Manasites has quit. Arguments: $1 the app's process id, $2 the app folder, $3 the new
 * copy, $4 the place for the old copy, $5 "1" to open the new app, $6 the log file. Each path is
 * checked against its expected name before anything is moved or deleted.
 */
export const SWAP_SCRIPT = `
pid="$1"; cur="$2"; new="$3"; old="$4"; again="$5"; log="$6"
say() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [update] $1" >> "$log"; }
case "$cur" in *.app) ;; *) say "not an app folder: $cur"; exit 1 ;; esac
case "$new" in */.*-update.app) ;; *) say "unexpected new copy: $new"; exit 1 ;; esac
case "$old" in */.*-old.app) ;; *) say "unexpected old path: $old"; exit 1 ;; esac
i=0
while kill -0 "$pid" 2>/dev/null; do
  i=$((i + 1))
  if [ "$i" -gt 600 ]; then say "Manasites is still running after 2 minutes: update skipped"; exit 1; fi
  sleep 0.2
done
if [ ! -d "$new" ]; then say "the new copy is missing: update skipped"; exit 1; fi
rm -rf "$old"
if mv "$cur" "$old"; then
  if mv "$new" "$cur"; then
    rm -rf "$old"
    say "installed $cur"
  else
    mv "$old" "$cur"
    say "could not move the new copy in: the old app is kept"
  fi
else
  say "could not move the old app aside: update skipped"
fi
if [ "$again" = "1" ]; then open "$cur"; fi
`;

/** Starts the swap script, detached, so it outlives the app. */
export function swapOnExit(options: { pid: number; bundle: string; staged: string; old: string; reopen: boolean; log: string }) {
  const child = spawn('/bin/sh', ['-c', SWAP_SCRIPT, 'manasites-update', String(options.pid), options.bundle, options.staged, options.old, options.reopen ? '1' : '0', options.log], { detached: true, stdio: 'ignore' });
  child.unref();
}

const run = (command: string, args: string[]) => new Promise<string>((resolve, reject) => {
  execFile(command, args, { maxBuffer: 8 * 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) reject(new Error(`${P.basename(command)}: ${String(stderr || error.message).trim()}`));
    else resolve(String(stdout));
  });
});

/** Asks the Cloud for the newest Mac installer for this processor. */
export async function findMacRelease(downloadsUrl: string, arch: string): Promise<MacRelease | null> {
  const response = await fetch(downloadsUrl, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`the download list answered ${response.status}`);
  return pickMacRelease(await response.json(), arch);
}

/** Downloads the installer to `file`, telling `onProgress` each new whole percent. */
export async function downloadInstaller(url: string, file: string, onProgress: (percent: number) => void): Promise<void> {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`the download answered ${response.status}`);
  if (!isOurDownloadHost(response.url || url)) throw new Error('the download was sent to another site');
  const total = Number(response.headers.get('content-length')) || 0;
  let done = 0;
  let last = -1;
  const count = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      done += chunk.length;
      const percent = total ? Math.min(99, Math.floor((done * 100) / total)) : 0;
      if (percent !== last) { last = percent; onProgress(percent); }
      callback(null, chunk);
    },
  });
  mkdirSync(P.dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(response.body as never), count, createWriteStream(file));
  if (total && done !== total) throw new Error('the download stopped early');
  onProgress(100);
}

/** The bundle id and version of an .app folder, from its Info.plist. */
export async function readBundleInfo(bundle: string): Promise<{ id: string; version: string }> {
  const json = JSON.parse(await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', P.join(bundle, 'Contents', 'Info.plist')])) as Record<string, unknown>;
  return { id: String(json.CFBundleIdentifier ?? ''), version: String(json.CFBundleShortVersionString ?? '') };
}

/** Opens the installer out of sight, checks the app in it, and copies it to `staged`. */
export async function stageFromInstaller(dmg: string, expect: { id: string; version: string }, staged: string, tempDir: string): Promise<void> {
  const mount = mkdtempSync(P.join(tempDir, 'manasites-mount-'));
  await run('/usr/bin/hdiutil', ['attach', '-nobrowse', '-noautoopen', '-readonly', '-mountpoint', mount, dmg]);
  try {
    const name = readdirSync(mount).find((entry) => entry.endsWith('.app') && !entry.startsWith('.'));
    if (!name) throw new Error('the installer holds no app');
    const info = await readBundleInfo(P.join(mount, name));
    if (info.id !== expect.id) throw new Error(`the installer holds ${info.id || 'an unknown app'}, not ${expect.id}`);
    if (info.version !== expect.version) throw new Error(`the installer holds version ${info.version || '?'}, not ${expect.version}`);
    rmSync(staged, { recursive: true, force: true });
    await run('/usr/bin/ditto', [P.join(mount, name), staged]);
  } finally {
    await run('/usr/bin/hdiutil', ['detach', mount, '-force']).catch(() => undefined);
    try { rmdirSync(mount); } catch { /* still mounted or already gone: the system cleans its temp folder */ }
  }
  // The copy came from our own download, not from a browser: no quarantine flag should be on it.
  await run('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', staged]).catch(() => undefined);
}
