// Unpack an uploaded project zip without trusting it. Node only (no unzip tool, no npm package):
//
//   * every entry name is checked first: no absolute paths, no drive letters, no "..", no ":" (NTFS
//     streams), no control characters. Every file lands inside the target folder (no zip-slip).
//   * symlink entries are refused (a link to /etc/passwd would let the reference server read it).
//   * size limits: entry count, and the unpacked total. Both the sizes the zip declares and the
//     bytes really written are counted, so a zip bomb stops at the limit.
//   * encrypted entries are refused.
//
// Stored (0) and deflate (8) entries are unpacked here. Any other method (Deflate64 from Windows'
// "Send to → Compressed folder" for very big files, bzip2, LZMA) throws an UnsupportedZipMethod
// error AFTER the names were checked, so a caller may fall back to the OS tool on a desktop.
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, open, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createInflateRaw } from 'node:zlib';

export interface ZipLimits { maxEntries: number; maxTotalBytes: number }
/** The web version takes uploads from anyone with an account: tighter limits there. */
export const HOSTED_ZIP_LIMITS: ZipLimits = { maxEntries: 60_000, maxTotalBytes: 1024 ** 3 };
export const DESKTOP_ZIP_LIMITS: ZipLimits = { maxEntries: 300_000, maxTotalBytes: 4 * 1024 ** 3 };

export class ZipError extends Error {
  constructor(message: string, readonly code: 'BAD_ZIP' | 'UNSAFE_PATH' | 'SYMLINK' | 'TOO_BIG' | 'ENCRYPTED' | 'UNSUPPORTED_METHOD') { super(message); this.name = 'ZipError'; }
}

export interface ZipEntry {
  name: string;            // cleaned, "/"-separated, relative
  directory: boolean;
  method: number;
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const S_IFMT = 0o170000;
const S_IFLNK = 0o120000;

/** Junk that archivers add; never unpacked. */
const JUNK = /^(__MACOSX\/|.*(^|\/)\.DS_Store$|.*(^|\/)Thumbs\.db$)/i;

/** The entry name as a safe relative path, or a ZipError. Exported for tests. */
export function cleanEntryName(raw: string): string {
  if (/[\x00-\x1f]/.test(raw)) throw new ZipError(`The zip has a file name with control characters: ${JSON.stringify(raw.slice(0, 80))}`, 'UNSAFE_PATH');
  const name = raw.replace(/\\/g, '/');
  if (name.startsWith('/') || /^[a-z]:/i.test(name)) throw new ZipError(`The zip has a file with an absolute path: ${name.slice(0, 120)}`, 'UNSAFE_PATH');
  if (name.includes(':')) throw new ZipError(`The zip has a file name with ":" in it: ${name.slice(0, 120)}`, 'UNSAFE_PATH');
  const parts = name.split('/').filter((part) => part !== '' && part !== '.');
  if (parts.some((part) => part === '..')) throw new ZipError(`The zip has a file that points outside its folder: ${name.slice(0, 120)}`, 'UNSAFE_PATH');
  return parts.join('/') + (name.endsWith('/') && parts.length ? '/' : '');
}

async function readAt(handle: Awaited<ReturnType<typeof open>>, position: number, length: number) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, position);
  return buffer.subarray(0, bytesRead);
}

/** Read the central directory and check every entry. Throws a ZipError on anything unsafe. */
export async function scanZip(zipPath: string, limits: ZipLimits = DESKTOP_ZIP_LIMITS): Promise<ZipEntry[]> {
  const handle = await open(zipPath, 'r');
  try {
    const fileSize = (await handle.stat()).size;
    const tailLength = Math.min(fileSize, 22 + 0xffff);
    const tail = await readAt(handle, fileSize - tailLength, tailLength);
    let eocd = -1;
    for (let index = tail.length - 22; index >= 0; index--) { if (tail.readUInt32LE(index) === SIG_EOCD) { eocd = index; break; } }
    if (eocd < 0) throw new ZipError('This file is not a zip archive (or it is damaged).', 'BAD_ZIP');
    let total = tail.readUInt16LE(eocd + 10);
    let cdSize = tail.readUInt32LE(eocd + 12);
    let cdOffset = tail.readUInt32LE(eocd + 16);
    if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      const locatorAt = eocd - 20;
      if (locatorAt < 0 || tail.readUInt32LE(locatorAt) !== SIG_ZIP64_LOCATOR) throw new ZipError('This zip archive is damaged (zip64 record missing).', 'BAD_ZIP');
      const zip64At = Number(tail.readBigUInt64LE(locatorAt + 8));
      const zip64 = await readAt(handle, zip64At, 56);
      if (zip64.length < 56 || zip64.readUInt32LE(0) !== SIG_ZIP64_EOCD) throw new ZipError('This zip archive is damaged (zip64 record unreadable).', 'BAD_ZIP');
      total = Number(zip64.readBigUInt64LE(32));
      cdSize = Number(zip64.readBigUInt64LE(40));
      cdOffset = Number(zip64.readBigUInt64LE(48));
    }
    if (total > limits.maxEntries) throw new ZipError(`The zip holds ${total} files; the most we take is ${limits.maxEntries}. Leave out node_modules and build folders, then zip it again.`, 'TOO_BIG');
    if (cdOffset + cdSize > fileSize) throw new ZipError('This zip archive is damaged (its file list is cut off).', 'BAD_ZIP');
    const cd = await readAt(handle, cdOffset, cdSize);
    const entries: ZipEntry[] = [];
    let declared = 0;
    let at = 0;
    for (let index = 0; index < total; index++) {
      if (at + 46 > cd.length || cd.readUInt32LE(at) !== SIG_CENTRAL) throw new ZipError('This zip archive is damaged (bad file list).', 'BAD_ZIP');
      const madeBy = cd.readUInt16LE(at + 4) >> 8;
      const flags = cd.readUInt16LE(at + 8);
      const method = cd.readUInt16LE(at + 10);
      let compressedSize = cd.readUInt32LE(at + 20);
      let size = cd.readUInt32LE(at + 24);
      const nameLength = cd.readUInt16LE(at + 28);
      const extraLength = cd.readUInt16LE(at + 30);
      const commentLength = cd.readUInt16LE(at + 32);
      const externalAttrs = cd.readUInt32LE(at + 38);
      let localHeaderOffset = cd.readUInt32LE(at + 42);
      const nameBytes = cd.subarray(at + 46, at + 46 + nameLength);
      const rawName = flags & 0x800 ? nameBytes.toString('utf8') : nameBytes.toString('latin1');
      // Zip64 sizes/offset live in extra field 0x0001, in this order, only for the maxed-out fields.
      const extra = cd.subarray(at + 46 + nameLength, at + 46 + nameLength + extraLength);
      for (let x = 0; x + 4 <= extra.length;) {
        const id = extra.readUInt16LE(x);
        const length = extra.readUInt16LE(x + 2);
        if (id === 0x0001) {
          let y = x + 4;
          if (size === 0xffffffff && y + 8 <= x + 4 + length) { size = Number(extra.readBigUInt64LE(y)); y += 8; }
          if (compressedSize === 0xffffffff && y + 8 <= x + 4 + length) { compressedSize = Number(extra.readBigUInt64LE(y)); y += 8; }
          if (localHeaderOffset === 0xffffffff && y + 8 <= x + 4 + length) { localHeaderOffset = Number(extra.readBigUInt64LE(y)); }
        }
        x += 4 + length;
      }
      at += 46 + nameLength + extraLength + commentLength;

      const name = cleanEntryName(rawName);
      if (!name || JUNK.test(name)) continue;
      if (madeBy === 3 && ((externalAttrs >>> 16) & S_IFMT) === S_IFLNK) throw new ZipError(`The zip holds a link (${name.slice(0, 120)}). Zip the real files instead of links.`, 'SYMLINK');
      if (flags & 0x1) throw new ZipError('The zip is password-protected. Zip the project again without a password.', 'ENCRYPTED');
      const directory = name.endsWith('/');
      declared += directory ? 0 : size;
      if (declared > limits.maxTotalBytes) throw new ZipError(`Unpacked, the zip is bigger than ${Math.round(limits.maxTotalBytes / 1024 ** 2)} MB. Leave out node_modules and build folders, then zip it again.`, 'TOO_BIG');
      entries.push({ name: directory ? name.slice(0, -1) : name, directory, method, compressedSize, size, localHeaderOffset });
    }
    return entries;
  } finally {
    await handle.close();
  }
}

/** Counts bytes on their way to disk and stops at the limit (the declared size can lie). */
function byteCap(cap: number, onBytes: (count: number) => ZipError | null) {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      seen += chunk.length;
      const overall = onBytes(chunk.length);
      if (overall) { callback(overall); return; }
      if (seen > cap) { callback(new ZipError('A file in the zip is bigger than the zip says. The zip may be damaged or unsafe.', 'TOO_BIG')); return; }
      callback(null, chunk);
    },
  });
}

/** `target` must be inside `root`, and nothing on the way to it may be a link. */
async function assertInside(root: string, target: string) {
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new ZipError(`Unsafe path in the zip: ${relative}`, 'UNSAFE_PATH');
  let current = root;
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    const info = await lstat(current).catch(() => null);
    if (!info) return;
    if (info.isSymbolicLink()) throw new ZipError(`Unsafe path in the zip: ${relative}`, 'SYMLINK');
  }
}

/**
 * Unpack `zipPath` into `destDir` (created if missing). Checks everything first (scanZip), then
 * writes. On an unsupported method it throws ZipError('UNSUPPORTED_METHOD') before writing anything.
 */
export async function extractZipSafe(zipPath: string, destDir: string, limits: ZipLimits = DESKTOP_ZIP_LIMITS): Promise<{ files: number; bytes: number }> {
  const entries = await scanZip(zipPath, limits);
  const odd = entries.find((entry) => !entry.directory && entry.method !== 0 && entry.method !== 8);
  if (odd) throw new ZipError(`The zip uses a compression type Manasites cannot unpack (method ${odd.method}, in ${odd.name.slice(0, 80)}). Zip the project again with normal compression.`, 'UNSUPPORTED_METHOD');
  const root = path.resolve(destDir);
  await mkdir(root, { recursive: true });
  let written = 0;
  let files = 0;
  const handle = await open(zipPath, 'r');
  try {
    for (const entry of entries) {
      const target = path.resolve(root, ...entry.name.split('/'));
      await assertInside(root, target);
      if (entry.directory) { await mkdir(target, { recursive: true }); continue; }
      await mkdir(path.dirname(target), { recursive: true });
      const header = await readAt(handle, entry.localHeaderOffset, 30);
      if (header.length < 30 || header.readUInt32LE(0) !== SIG_LOCAL) throw new ZipError('This zip archive is damaged (bad file header).', 'BAD_ZIP');
      const dataStart = entry.localHeaderOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
      // A file written earlier under the same name is replaced, never followed if it is a link.
      await rm(target, { force: true });
      const source = entry.compressedSize > 0
        ? createReadStream('', { fd: handle.fd, start: dataStart, end: dataStart + entry.compressedSize - 1, autoClose: false })
        : null;
      const cap = byteCap(entry.size, (count) => {
        written += count;
        return written > limits.maxTotalBytes ? new ZipError(`Unpacked, the zip is bigger than ${Math.round(limits.maxTotalBytes / 1024 ** 2)} MB.`, 'TOO_BIG') : null;
      });
      const output = createWriteStream(target, { flags: 'wx' });
      if (!source) { output.end(); await new Promise<void>((resolve, reject) => { output.on('finish', () => resolve()); output.on('error', reject); }); }
      else if (entry.method === 0) await pipeline(source, cap, output);
      else await pipeline(source, createInflateRaw(), cap, output);
      files++;
    }
  } finally {
    await handle.close();
  }
  return { files, bytes: written };
}

/** After an OS tool unpacked a zip (desktop fallback): remove every link it made. Returns how many. */
export async function removeLinks(root: string, depth = 0): Promise<number> {
  if (depth > 64) return 0;
  let removed = 0;
  let entries: Array<import('node:fs').Dirent> = [];
  try { entries = await readdir(root, { withFileTypes: true }); } catch { return 0; }
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isSymbolicLink()) { await rm(full, { force: true }); removed++; }
    else if (entry.isDirectory()) removed += await removeLinks(full, depth + 1);
  }
  return removed;
}
