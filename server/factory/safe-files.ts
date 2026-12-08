// SEC-06 (2026-12-06): symlink-safe reads from a build's workspace.
//
// A build's commands can put a link in their own folder, for example `assets/x.txt` that points at a
// server file. The server must never follow such a link when it reads a workspace file for a
// customer, a push or an export. After the build sandbox (SEC-02) the server process is the only
// part that can still see the server's files, so every server read from a workspace goes through
// these helpers. The rules:
//   - the path stays inside the workspace (text check, before anything touches the disk);
//   - no part of the path below the workspace is a link (lstat on each part, so a link with no
//     target counts as a link too);
//   - the file is a plain file with one name (a hard link to another file is refused);
//   - its real path is the expected path inside the workspace's real path;
//   - the file that is opened is the file that was checked (same device and inode).
// A refused file reads as "not found" for the browser. The caller decides what else to do (a push
// stops: theme-sync.ts).
import { randomBytes } from 'node:crypto';
import { constants, type Dirent, type Stats } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename, rm, writeFile, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';

/** A workspace path the server refuses to read (a link, a non-file, outside the folder …). */
export class UnsafeWorkspacePath extends Error {
  constructor(readonly relative: string, readonly reason: string) {
    super(`Refused: ${relative} ${reason}.`);
    this.name = 'UnsafeWorkspacePath';
  }
}

const fold = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
/** True when `target` is strictly below `root` (not the root itself). */
function below(root: string, target: string): boolean {
  const relative = path.relative(fold(root), fold(target));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** True for "the file is not there" errors (as opposed to a refused file). */
export function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

/**
 * Checks one workspace file before a read. Returns its absolute path and its lstat. Throws
 * UnsafeWorkspacePath for a refused path, or the file system's own error (ENOENT …) when the file is
 * not there.
 */
export async function checkWorkspaceFile(root: string, relative: string): Promise<{ full: string; stats: Stats }> {
  const base = path.resolve(root);
  const full = path.resolve(base, String(relative).replace(/\\/g, '/'));
  if (!below(base, full)) throw new UnsafeWorkspacePath(String(relative), 'is outside the build folder');
  const parts = path.relative(base, full).split(path.sep);
  let current = base;
  let stats: Stats | null = null;
  for (const part of parts) {
    current = path.join(current, part);
    stats = await lstat(current);
    if (stats.isSymbolicLink()) throw new UnsafeWorkspacePath(String(relative), 'is a link or goes through a link');
  }
  if (!stats || !stats.isFile()) throw new UnsafeWorkspacePath(String(relative), 'is not a plain file');
  if (stats.nlink > 1) throw new UnsafeWorkspacePath(String(relative), 'has more than one name (a hard link)');
  const [realRoot, realFile] = await Promise.all([realpath(base), realpath(full)]);
  if (fold(realFile) !== fold(path.join(realRoot, ...parts))) throw new UnsafeWorkspacePath(String(relative), 'leads outside the build folder');
  return { full, stats };
}

/** Opens a checked workspace file for reading. The caller closes the handle. */
export async function openWorkspaceFile(root: string, relative: string): Promise<{ handle: FileHandle; stats: Stats; full: string }> {
  const { full, stats } = await checkWorkspaceFile(root, relative);
  // O_NOFOLLOW where the system has it (not on Windows): the last part must not be a link at open time.
  const handle = await open(full, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== stats.dev || opened.ino !== stats.ino) throw new UnsafeWorkspacePath(String(relative), 'changed while it was opened');
    return { handle, stats: opened, full };
  } catch (error) {
    await handle.close().catch(() => {});
    throw error;
  }
}

/** The bytes of a checked workspace file. `maxBytes`: a larger file is refused. */
export async function readWorkspaceFile(root: string, relative: string, options: { maxBytes?: number } = {}): Promise<Buffer> {
  const { handle, stats } = await openWorkspaceFile(root, relative);
  try {
    if (options.maxBytes != null && stats.size > options.maxBytes) throw new UnsafeWorkspacePath(String(relative), `is larger than ${options.maxBytes} bytes`);
    return await handle.readFile();
  } finally {
    await handle.close().catch(() => {});
  }
}

/** The text of a checked workspace file (UTF-8). */
export async function readWorkspaceText(root: string, relative: string, options: { maxBytes?: number } = {}): Promise<string> {
  return (await readWorkspaceFile(root, relative, options)).toString('utf8');
}

/** A workspace JSON file, or null when it is missing, refused or not JSON. */
export async function readWorkspaceJson<T>(root: string, relative: string, maxBytes = 5 * 1024 * 1024): Promise<T | null> {
  try { return JSON.parse(await readWorkspaceText(root, relative, { maxBytes })) as T; } catch { return null; }
}

/** The last `bytes` of a checked workspace file, as text (for log tails). */
export async function tailWorkspaceText(root: string, relative: string, bytes = 128 * 1024): Promise<string> {
  const { handle, stats } = await openWorkspaceFile(root, relative);
  try {
    const length = Math.min(bytes, stats.size);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, Math.max(0, stats.size - length));
    return buffer.toString('utf8');
  } finally {
    await handle.close().catch(() => {});
  }
}

/** The entries of a workspace folder, without links (their names are not listed and never walked). */
export async function listWorkspaceDir(root: string, relative: string): Promise<Dirent[]> {
  const base = path.resolve(root);
  const dir = path.resolve(base, relative);
  if (dir !== base && !below(base, dir)) return [];
  // The folder itself and every folder above it (up to the root) must be real folders.
  let current = base;
  for (const part of path.relative(base, dir).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { if (!(await lstat(current)).isDirectory()) return []; } catch { return []; }
  }
  try { return (await readdir(dir, { withFileTypes: true })).filter((entry) => !entry.isSymbolicLink()); } catch { return []; }
}

/**
 * Writes a server file into a workspace without following links (the theme export, SEC-06). Every
 * folder on the way must be a real folder (missing ones are made). The data goes to a new temporary
 * file (opened with O_EXCL, which never follows a link), then a rename puts it in place. A rename
 * replaces a link at the target; it does not write through it.
 */
export async function writeWorkspaceFile(root: string, relative: string, data: string | Buffer): Promise<string> {
  const base = path.resolve(root);
  const full = path.resolve(base, String(relative).replace(/\\/g, '/'));
  if (!below(base, full)) throw new UnsafeWorkspacePath(String(relative), 'is outside the build folder');
  let current = base;
  for (const part of path.relative(base, path.dirname(full)).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    let stats: Stats | null = null;
    try { stats = await lstat(current); } catch (error) { if (!isMissing(error)) throw error; }
    if (!stats) { await mkdir(current); continue; }
    if (!stats.isDirectory() || stats.isSymbolicLink()) throw new UnsafeWorkspacePath(String(relative), 'goes through a link or a file');
  }
  const temporary = `${full}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    await writeFile(temporary, data, { flag: 'wx' });
    await rename(temporary, full);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
  return full;
}

/**
 * Sends a checked workspace file. A missing or refused file answers 404 with `notFound`. `type`: the
 * Content-Type; `download`: the file name for "Save as". Always sends `nosniff`.
 */
export async function sendWorkspaceFile(response: Response, root: string, relative: string, options: { type: string; download?: string; notFound: string; noStore?: boolean }): Promise<void> {
  let opened: Awaited<ReturnType<typeof openWorkspaceFile>>;
  try { opened = await openWorkspaceFile(root, relative); }
  catch { response.status(404).json({ error: options.notFound }); return; }
  const { handle, stats } = opened;
  response.setHeader('Content-Type', options.type);
  response.setHeader('Content-Length', String(stats.size));
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (options.noStore) response.setHeader('Cache-Control', 'no-store');
  if (options.download) response.attachment(options.download);
  await new Promise<void>((resolve) => {
    const stream = handle.createReadStream({ start: 0, end: Math.max(0, stats.size - 1), autoClose: true });
    const done = () => { void handle.close().catch(() => {}); resolve(); };
    stream.on('error', () => { if (!response.headersSent) response.status(500).end(); else response.destroy(); done(); });
    response.on('close', done);
    if (stats.size === 0) { stream.destroy(); response.end(); done(); return; }
    stream.pipe(response);
  });
}
