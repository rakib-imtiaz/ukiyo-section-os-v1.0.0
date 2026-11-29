// The "local reference": a copy of the customer's website that Manasites serves from the uploaded
// files, for a build that has no live link. Every check compares the Shopify draft with the website,
// so without a link the build needs the website somewhere: here, on 127.0.0.1, for the whole build.
//
//   plain HTML/CSS/JS (an index.html, no package.json build script)
//       → the files are served as they are. No customer code runs on the server.
//   a JS project (package.json with a "build" script: Vite, CRA, Next export, …)
//       → built once, locked down (below), then the output folder (dist/build/out) is served.
//
// The locked-down build: install with scripts off (`npm ci --ignore-scripts`), the public registry
// only, project .npmrc files removed, an empty environment (PATH plus a HOME inside the build
// folder, no app secrets), 5 minutes for the install and 5 for the build, a Node heap cap and (Linux,
// macOS) a CPU-time cap, `nice`. On Linux, when bubblewrap (`bwrap`) works for the app's user, the
// build also runs with no network, its own process list, and the app's secrets and the other builds
// hidden. It runs as the app's own user (on the server: manasites-app, or vibeport-app before the server move, under its systemd sandbox).
//
// Lifecycle (scheduler.ts): prepareForRun() before each run starts (build once, cached in
// <workspace>/.reference/, then serve on a free port and write that address into the job), and
// stopLocalReference() when the run ends or the build is deleted. After a server restart the next
// run serves it again (the same port when it is free).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import { access, appendFile, cp, lstat, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { config } from '../config';
import { db, type FactoryJobRecord } from '../db';
import { killTree, ownProcessGroup } from '../platform/proc';
import { envAny } from '../../engine/src/env-names';

/** react_url of a build without a link, until its reference first runs (never opened). */
export const LOCAL_REFERENCE_PENDING_URL = 'http://local-reference.invalid';
export const BUILD_FAILED_MESSAGE = 'We couldn\'t build your project\'s files. Add your website\'s link, or upload a project that builds with "npm run build".';
export const NO_SITE_MESSAGE = 'We couldn\'t find a website in your files. Add your website\'s link, or upload a zip that holds an index.html or a project with a "build" script.';
export const NO_SOURCE_MESSAGE = "Add your website's link, or upload your project's files.";
/** Web version without the build sandbox: JS projects are not built on the server at all. */
export const NEEDS_LINK_MESSAGE = "Projects that need building (React, Vite …) need your website's link for now. Add the link, or upload a plain HTML/CSS site.";
/** Shown on a files-only build where its website would be (the address is a local one). */
export const REFERENCE_LABEL = 'Your uploaded files';
/** A files-only build's react_url: the placeholder, or the 127.0.0.1 address it is served on. */
export const isLocalReferenceUrl = (url: string) => url === LOCAL_REFERENCE_PENDING_URL || /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(url);

const INSTALL_TIMEOUT_MS = 5 * 60_000;
const BUILD_TIMEOUT_MS = 5 * 60_000;
const CPU_SECONDS = 600;
const HEAP_MB = 2048;
const MAX_PARALLEL_BUILDS = 2;

/** A problem the customer can act on: its message is shown as is. */
export class ReferenceProblem extends Error { constructor(message: string) { super(message); this.name = 'ReferenceProblem'; } }

async function exists(target: string) { return access(target).then(() => true, () => false); }

// ---------------------------------------------------------------------------------------------
// Which source a new build compares against (job intake)
// ---------------------------------------------------------------------------------------------

export type SourceChoice = { kind: 'link'; url: string } | { kind: 'files' } | { kind: 'error'; message: string };

/** A link when there is one; otherwise the uploaded files (served by the local reference). */
export function chooseReactSource(reactUrl: unknown, reactFilesPath: unknown): SourceChoice {
  const link = typeof reactUrl === 'string' ? reactUrl.trim() : '';
  const files = typeof reactFilesPath === 'string' && reactFilesPath.trim() !== '';
  if (link) {
    try {
      const url = new URL(link);
      if (!/^https?:$/.test(url.protocol)) throw new Error('not http');
      return { kind: 'link', url: url.toString().replace(/\/$/, '') };
    } catch { return { kind: 'error', message: 'The website link must start with http:// or https://' }; }
  }
  return files ? { kind: 'files' } : { kind: 'error', message: NO_SOURCE_MESSAGE };
}

// ---------------------------------------------------------------------------------------------
// What the files are
// ---------------------------------------------------------------------------------------------

export interface ReferencePlan {
  kind: 'static' | 'build';
  /** static: the folder with index.html. build: the folder with package.json. */
  root: string;
  buildScript: string | null;
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.reference', '__MACOSX']);

/** The shallowest folder (depth ≤ 3) that holds `file`. */
async function findShallowest(root: string, file: string, depth = 3): Promise<string | null> {
  let level = [root];
  for (let current = 0; current <= depth && level.length; current++) {
    const next: string[] = [];
    for (const dir of level) {
      if (await exists(path.join(dir, file))) return dir;
      try {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          if (entry.isDirectory() && !SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) next.push(path.join(dir, entry.name));
        }
      } catch { /* unreadable */ }
    }
    level = next.sort();
  }
  return null;
}

/** Static site or JS project? Throws a ReferenceProblem when the folder holds no website. */
export async function planReference(projectDir: string): Promise<ReferencePlan> {
  const pkgRoot = await findShallowest(projectDir, 'package.json');
  if (pkgRoot) {
    let scripts: Record<string, unknown> = {};
    try { scripts = (JSON.parse(await readFile(path.join(pkgRoot, 'package.json'), 'utf8')) as { scripts?: Record<string, unknown> }).scripts ?? {}; } catch { /* unreadable → no scripts */ }
    if (typeof scripts.build === 'string' && scripts.build.trim()) return { kind: 'build', root: pkgRoot, buildScript: 'build' };
  }
  const htmlRoot = await findShallowest(projectDir, 'index.html');
  if (htmlRoot) return { kind: 'static', root: htmlRoot, buildScript: null };
  throw new ReferenceProblem(NO_SITE_MESSAGE);
}

/** HTML files under `dir` (depth ≤ 3, at most `limit`), as paths relative to it. */
export async function listHtml(dir: string, limit = 50): Promise<string[]> {
  const found: string[] = [];
  const walk = async (current: string, rel: string, depth: number) => {
    if (depth > 3 || found.length >= limit) return;
    let entries: Array<import('node:fs').Dirent> = [];
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (found.length >= limit) return;
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path.join(current, entry.name), childRel, depth + 1);
      else if (entry.isFile() && /\.html?$/i.test(entry.name)) found.push(childRel);
    }
  };
  await walk(dir, '', 0);
  return found.sort();
}

/** One HTML page that loads scripts: a single-page app, so unknown paths get index.html. */
export async function looksLikeSpa(dir: string): Promise<boolean> {
  const pages = await listHtml(dir, 2);
  if (pages.length !== 1 || !/^index\.html?$/i.test(pages[0])) return false;
  const html = await readFile(path.join(dir, pages[0]), 'utf8').catch(() => '');
  return /<script\b/i.test(html);
}

// ---------------------------------------------------------------------------------------------
// The static server (127.0.0.1 only, GET/HEAD only, never outside its folder)
// ---------------------------------------------------------------------------------------------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.bmp': 'image/bmp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

export interface StaticSite { url: string; port: number; root: string; close(): Promise<void> }

const inside = (root: string, target: string) => target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** The real file for a URL path, or null. Dot files and anything outside `root` are never served. */
async function resolveFile(root: string, urlPath: string): Promise<string | null> {
  const parts = urlPath.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part.startsWith('.') || part.includes('\\') || part.includes(':'))) return null;
  const base = path.join(root, ...parts);
  const candidates = urlPath.endsWith('/') || parts.length === 0 ? [path.join(base, 'index.html')] : [base, `${base}.html`, path.join(base, 'index.html')];
  for (const candidate of candidates) {
    if (!inside(root, candidate)) continue;
    let real: string;
    try { real = await realpath(candidate); } catch { continue; }
    if (!inside(root, real)) continue;   // a link pointing out of the folder
    const info = await stat(real).catch(() => null);
    if (info?.isFile()) return real;
  }
  return null;
}

/** Serve `dir` on 127.0.0.1. `port`: try this one first (0 or busy → any free port). */
export async function serveStatic(dir: string, options: { spa?: boolean; port?: number } = {}): Promise<StaticSite> {
  const root = await realpath(dir);
  const spa = Boolean(options.spa);
  let port = 0;
  const server: Server = createServer((request, response) => {
    void (async () => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cache-Control', 'no-store');
      // Only this machine, by its own address (no DNS-rebinding page can talk to it).
      const host = String(request.headers.host ?? '').toLowerCase();
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) { response.writeHead(403).end(); return; }
      if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
      let urlPath: string;
      try { urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://local').pathname); } catch { response.writeHead(400).end(); return; }
      if (urlPath.includes('\0')) { response.writeHead(400).end(); return; }
      let file = await resolveFile(root, urlPath);
      // A single-page app routes in the browser: a path without a file extension gets index.html.
      if (!file && spa && !path.extname(urlPath)) file = await resolveFile(root, '/');
      if (!file) { response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Not found</title><h1>Not found</h1>'); return; }
      const info = await stat(file);
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': info.size });
      if (request.method === 'HEAD') { response.end(); return; }
      createReadStream(file).on('error', () => response.destroy()).pipe(response);
    })().catch(() => { if (!response.headersSent) response.writeHead(500); response.end(); });
  });
  const listen = (wanted: number) => new Promise<number>((resolve, reject) => {
    const onError = (error: Error) => { server.off('listening', onListening); reject(error); };
    const onListening = () => { server.off('error', onError); resolve((server.address() as AddressInfo).port); };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(wanted, '127.0.0.1');
  });
  try { port = await listen(options.port ?? 0); }
  catch (error) { if (!options.port) throw error; port = await listen(0); }
  server.keepAliveTimeout = 5000;
  return {
    url: `http://127.0.0.1:${port}`, port, root,
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

// ---------------------------------------------------------------------------------------------
// The locked-down build
// ---------------------------------------------------------------------------------------------

export type ReferenceLog = (line: string, kind?: 'step' | 'cmd' | 'out' | 'ok' | 'err' | 'info') => void;

export interface BuiltReference { kind: 'static' | 'build'; serveDir: string; spa: boolean }

let activeBuilds = 0;
const buildQueue: Array<() => void> = [];
async function buildSlot(): Promise<() => void> {
  if (activeBuilds >= MAX_PARALLEL_BUILDS) await new Promise<void>((resolve) => buildQueue.push(resolve));
  activeBuilds++;
  return () => { activeBuilds--; buildQueue.shift()?.(); };
}

/** An environment with nothing of the app's: no keys, no database address, no tokens. */
export function lockedEnv(workDir: string): NodeJS.ProcessEnv {
  const home = path.join(workDir, '.home');
  const tmp = path.join(workDir, '.tmp');
  // Two empty files: npm refuses one file as both its user and its global config.
  const userRc = path.join(workDir, '.npmrc-user');
  const globalRc = path.join(workDir, '.npmrc-global');
  const nodeDir = /^node(\.exe)?$/i.test(path.basename(process.execPath)) ? path.dirname(process.execPath) : null;
  const env: NodeJS.ProcessEnv = {
    PATH: [nodeDir, process.env.PATH ?? process.env.Path ?? ''].filter(Boolean).join(path.delimiter),
    HOME: home, USERPROFILE: home, TMPDIR: tmp, TEMP: tmp, TMP: tmp,
    CI: '1', FORCE_COLOR: '0', NO_UPDATE_NOTIFIER: '1', NEXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1', BROWSERSLIST_IGNORE_OLD_DATA: '1',
    NODE_OPTIONS: `--max-old-space-size=${HEAP_MB}`,
    npm_config_cache: path.join(workDir, '.npm-cache'),
    npm_config_userconfig: userRc, npm_config_globalconfig: globalRc,
    npm_config_registry: 'https://registry.npmjs.org/',
    // `npm run build` still runs "build" itself, but no install script and no pre/post script.
    npm_config_ignore_scripts: 'true',
    npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false',
  };
  if (process.platform === 'win32') {
    for (const key of ['SystemRoot', 'SYSTEMROOT', 'windir', 'ComSpec', 'PATHEXT', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE']) if (process.env[key]) env[key] = process.env[key];
    env.APPDATA = path.join(home, 'AppData', 'Roaming');
    env.LOCALAPPDATA = path.join(home, 'AppData', 'Local');
  }
  return env;
}

let bwrapWorks: boolean | null = null;
let bwrapForTests: boolean | null = null;
/** Tests only: pretend the bubblewrap probe passed (true) or failed (false); null = really probe. */
export function setBubblewrapProbeForTests(value: boolean | null) { bwrapForTests = value; }
/** Linux: can this user run bubblewrap with every namespace? (Checked once.) */
function bubblewrapAvailable(): boolean {
  if (bwrapForTests !== null) return bwrapForTests;
  if (process.platform !== 'linux' || process.env.VITEST) return false;
  if (bwrapWorks === null) {
    const probe = spawnSync('bwrap', ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--unshare-all', '--die-with-parent', '--', '/bin/true'], { stdio: 'ignore', timeout: 10_000 });
    bwrapWorks = probe.status === 0;
  }
  return bwrapWorks;
}

/** bubblewrap arguments: the whole system read-only, the build folder writable, no network, its own
 *  process list (so /proc/<server>/environ is out of reach), the app's secrets and other builds hidden. */
export function bwrapArgs(givenWorkDir: string, givenCwd: string): string[] {
  // Real paths only. After the server move the old folders (/etc/vibeport-app, /var/lib/vibeport-app …)
  // are links to the new ones, and a build stored before it keeps an old path: binding that path
  // after its real parent was hidden would show an empty folder, and two names for one folder would
  // hide it twice.
  const real = (dir: string) => { try { return realpathSync(dir); } catch { return dir; } };
  const workDir = real(givenWorkDir);
  const cwd = real(givenCwd);
  // Hidden behind an empty folder (the build folder itself is mounted back in after).
  // Server secrets in both layouts: after the server move (manasites-*) and before it (vibeport-app,
  // themebot-cloud), so a build never sees them whichever layout the server has.
  const hidden = [...new Set(['/etc/manasites-app', '/etc/manasites-cloud', '/etc/vibeport-app', '/etc/themebot-cloud', homedir(), config.factory.workspaceRoot, envAny('MANASITES_DATA_DIR') ?? '']
    .filter((dir) => dir && existsSync(dir)).map(real))]
    .filter((dir) => dir !== '/' && !inside(workDir, dir));
  const args = ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp'];
  for (const dir of hidden) args.push('--tmpfs', dir);
  args.push('--bind', workDir, workDir, '--unshare-all', '--die-with-parent', '--new-session', '--chdir', cwd);
  return args;
}

/**
 * May a JS project be built here? Desktop: yes (the user's own computer). Web version: only inside
 * bubblewrap — without it a customer's build script could read the app's secrets — unless
 * MANASITES_HOSTED_UNSANDBOXED_BUILDS=1 (unsafe, local testing only; ignored in production).
 */
export function projectBuildsAllowed(): boolean {
  if (!config.hosted) return true;
  if (bubblewrapAvailable()) return true;
  return !config.production && envAny('MANASITES_HOSTED_UNSANDBOXED_BUILDS') === '1';
}

/** Job intake / upload: null when these files can be the build's website, else the plain reason. */
export async function referenceProblem(projectDir: string): Promise<string | null> {
  try {
    const plan = await planReference(projectDir);
    return plan.kind === 'build' && !projectBuildsAllowed() ? NEEDS_LINK_MESSAGE : null;
  } catch (error) { return error instanceof Error ? error.message : NO_SITE_MESSAGE; }
}

interface RunOptions { cwd: string; workDir: string; timeoutMs: number; log: ReferenceLog; signal?: AbortSignal; sandbox: boolean }

/** Run one fixed npm command (never text from the upload) with the locked environment. */
function runLocked(args: string, options: RunOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    const { cwd, workDir, timeoutMs, log, signal } = options;
    if (signal?.aborted) { reject(new Error('Stopped.')); return; }
    const posix = process.platform !== 'win32';
    // CPU-time cap and lower priority where the shell has them (Windows: the time limit only).
    const inner = posix ? `ulimit -t ${CPU_SECONDS} 2>/dev/null; exec nice -n 10 npm ${args}` : `npm ${args}`;
    log(`$ npm ${args}`, 'cmd');
    let child: ChildProcess;
    const env = lockedEnv(workDir);
    if (options.sandbox && posix && bubblewrapAvailable()) {
      child = spawn('bwrap', [...bwrapArgs(workDir, cwd), '--', '/bin/sh', '-c', inner], { cwd, env, shell: false, windowsHide: true, detached: ownProcessGroup });
    } else {
      child = spawn(inner, { cwd, env, shell: true, windowsHide: true, detached: ownProcessGroup });
    }
    let tail: string[] = [];
    const onData = (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        const clean = line.replace(/\x1b\[[0-9;]*m/g, '').trim();
        if (!clean) continue;
        tail.push(clean);
        if (tail.length > 40) tail = tail.slice(-40);
        log(clean.slice(0, 300), /\b(ERR!|error)\b/i.test(clean) ? 'err' : 'out');
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    let settled = false;
    const finish = (error: Error | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) { void killTree(child); reject(error); } else resolve();
    };
    const onAbort = () => finish(new Error('Stopped.'));
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => finish(new Error(`npm ${args} took longer than ${Math.round(timeoutMs / 60_000)} minutes.`)), timeoutMs);
    child.on('error', (error) => finish(error));
    child.on('exit', (code) => finish(code === 0 ? null : new Error(`npm ${args} stopped with code ${code ?? 'n/a'}.`)));
  });
}

/** True when the lockfile only points at the public npm registry. */
async function publicLockfile(file: string): Promise<boolean> {
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text == null) return false;
  for (const match of text.matchAll(/"resolved":\s*"(https?:\/\/[^/"]+)/g)) if (!/^https:\/\/registry\.npmjs\.org$/i.test(match[1])) return false;
  return true;
}

/** Copy a project, without links, .git or (on the web version) its node_modules. */
async function copyProject(from: string, to: string, keepNodeModules: boolean) {
  await rm(to, { recursive: true, force: true });
  await cp(from, to, {
    recursive: true,
    verbatimSymlinks: true,
    filter: async (source) => {
      const name = path.basename(source);
      if (source !== from && (name === '.git' || name === '.reference' || (!keepNodeModules && name === 'node_modules' && path.dirname(source) === from))) return false;
      // Links inside an installed node_modules/.bin are npm's own; any other link is dropped.
      const info = await lstat(source).catch(() => null);
      if (info?.isSymbolicLink()) return keepNodeModules && source.includes(`${path.sep}node_modules${path.sep}`);
      return true;
    },
  });
}

async function hasDependencies(projectDir: string): Promise<boolean> {
  try {
    const pkg = JSON.parse(await readFile(path.join(projectDir, 'package.json'), 'utf8')) as { dependencies?: object; devDependencies?: object; optionalDependencies?: object };
    return [pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies].some((deps) => deps && Object.keys(deps).length > 0);
  } catch { return false; }
}
const installedHere = async (projectDir: string) => (await exists(path.join(projectDir, 'node_modules', '.package-lock.json'))) || (await exists(path.join(projectDir, 'node_modules', '.bin')));

const OUTPUT_DIRS = ['dist', 'build', 'out', path.join('dist', 'client'), path.join('.output', 'public'), 'public_html', 'www'];

/** Where the build put the site: the usual folders first, then any new top-level folder with an index.html. */
async function findOutput(projectDir: string, since: number): Promise<string | null> {
  for (const dir of OUTPUT_DIRS) if (await exists(path.join(projectDir, dir, 'index.html'))) return path.join(projectDir, dir);
  let entries: Array<import('node:fs').Dirent> = [];
  try { entries = await readdir(projectDir, { withFileTypes: true }); } catch { return null; }
  for (const entry of entries) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name) || ['src', 'public', 'app', 'pages'].includes(entry.name)) continue;
    const index = path.join(projectDir, entry.name, 'index.html');
    const info = await stat(index).catch(() => null);
    if (info && info.mtimeMs >= since - 1000) return path.join(projectDir, entry.name);
  }
  return null;
}

/**
 * Make the site servable. static: the files as they are. build: copy to `<workDir>/build`, install
 * (scripts off) when needed, run "build", find the output. A failed build throws a ReferenceProblem
 * with BUILD_FAILED_MESSAGE (the details go to `log`).
 */
export async function buildReference(plan: ReferencePlan, workDir: string, options: { log?: ReferenceLog; signal?: AbortSignal } = {}): Promise<BuiltReference> {
  const log: ReferenceLog = options.log ?? (() => {});
  if (plan.kind === 'static') {
    log('Plain HTML site: served as it is, nothing runs', 'info');
    return { kind: 'static', serveDir: plan.root, spa: await looksLikeSpa(plan.root) };
  }
  // Fail closed: never run a customer's install or build without the sandbox on the web version.
  if (!projectBuildsAllowed()) { log('Not built: the build sandbox (bubblewrap) is not available on this server.', 'err'); throw new ReferenceProblem(NEEDS_LINK_MESSAGE); }
  const release = await buildSlot();
  try {
    const projectDir = path.join(workDir, 'build');
    for (const dir of ['.home', '.tmp', '.npm-cache']) await mkdir(path.join(workDir, dir), { recursive: true });
    for (const rc of ['.npmrc-user', '.npmrc-global']) await writeFile(path.join(workDir, rc), '');
    // Web version: the uploaded node_modules is never used (other system, or planted files).
    const keepNodeModules = !config.hosted && await installedHere(plan.root);
    log('Copying the project to a separate build folder', 'step');
    await copyProject(plan.root, projectDir, keepNodeModules);
    for (const rc of ['.npmrc', '.yarnrc', '.yarnrc.yml', '.pnpmfile.cjs']) await rm(path.join(projectDir, rc), { force: true });
    const run = (args: string, timeoutMs: number) => runLocked(args, { cwd: projectDir, workDir, timeoutMs, log, signal: options.signal, sandbox: args.startsWith('run ') });
    if (keepNodeModules || await installedHere(projectDir)) log('Packages are already installed: no install', 'info');
    else if (!(await hasDependencies(projectDir))) log('The project needs no packages: no install', 'info');
    else {
      log('Installing packages (install scripts are off)', 'step');
      const lock = path.join(projectDir, 'package-lock.json');
      if (await publicLockfile(lock)) await run('ci --ignore-scripts --no-audit --no-fund', INSTALL_TIMEOUT_MS);
      else { await rm(lock, { force: true }); await run('install --ignore-scripts --no-audit --no-fund', INSTALL_TIMEOUT_MS); }
    }
    log(`Building the website (npm run ${plan.buildScript})`, 'step');
    const started = Date.now();
    await run(`run ${plan.buildScript}`, BUILD_TIMEOUT_MS);
    const serveDir = await findOutput(projectDir, started);
    if (!serveDir) { log('The build finished, but no folder with an index.html came out of it (looked in dist, build, out).', 'err'); throw new ReferenceProblem(BUILD_FAILED_MESSAGE); }
    log(`Website built: ${path.relative(projectDir, serveDir) || '.'}`, 'ok');
    return { kind: 'build', serveDir, spa: await looksLikeSpa(serveDir) };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (!(error instanceof ReferenceProblem)) log(error instanceof Error ? error.message : String(error), 'err');
    throw error instanceof ReferenceProblem ? error : new ReferenceProblem(BUILD_FAILED_MESSAGE);
  } finally {
    release();
  }
}

// ---------------------------------------------------------------------------------------------
// A build's reference: start, stop, restart
// ---------------------------------------------------------------------------------------------

export const referenceDir = (workspace: string) => path.join(workspace, '.reference');
const markerFile = (workspace: string) => path.join(referenceDir(workspace), 'reference.json');
const stateFile = (workspace: string) => path.join(referenceDir(workspace), 'state.json');

/** Job intake: this build compares against its own files (no link). */
export async function markLocalReference(workspace: string) {
  await mkdir(referenceDir(workspace), { recursive: true });
  await writeFile(markerFile(workspace), JSON.stringify({ source: 'react_files', createdAt: new Date().toISOString() }, null, 2) + '\n');
}
export const usesLocalReference = (workspace: string) => exists(markerFile(workspace));

interface SavedState { kind: 'static' | 'build'; serveDir: string; spa: boolean; port: number | null; builtAt: string }
interface Running { site: StaticSite; workspace: string }
const running = new Map<string, Running>();
const starting = new Map<string, Promise<string>>();

function fileLogger(workspace: string): ReferenceLog {
  const file = path.join(workspace, 'factory', 'logs', 'reference.log');
  let chain = mkdir(path.dirname(file), { recursive: true }).then(() => {}, () => {});
  return (line, kind = 'info') => { chain = chain.then(() => appendFile(file, `[${new Date().toISOString()}] ${kind} ${line}\n`)).catch(() => {}); };
}

/** Write the reference address everywhere the build reads its website from. */
async function applyReferenceUrl(job: FactoryJobRecord, url: string) {
  const old = job.react_url;
  const updated = await db.setFactoryJobReferenceUrl(job.id, url);
  if (updated) await db.syncCloneProjectFromJob(updated).catch(() => {});
  const root = job.workspace_path;
  const jobFile = path.join(root, 'job.json');
  try { const parsed = JSON.parse(await readFile(jobFile, 'utf8')) as Record<string, unknown>; parsed.react_url = url; await writeFile(jobFile, JSON.stringify(parsed, null, 2) + '\n'); } catch { /* not scaffolded yet */ }
  const infoFile = path.join(root, 'TARGET_SITE_INFO.txt');
  const info = await readFile(infoFile, 'utf8').catch(() => null);
  if (info != null) await writeFile(infoFile, info.includes(old) ? info.split(old).join(url) : info.replace(/^(\s*target site:\s*\n\s*\n)[^\n]*/i, `$1${url}`));
  const settingsFile = path.join(root, '.claude', 'settings.json');
  const settings = await readFile(settingsFile, 'utf8').catch(() => null);
  const hostOf = (value: string) => { try { return new URL(value).host; } catch { return null; } };
  const oldHost = hostOf(old);
  if (settings != null && oldHost) await writeFile(settingsFile, settings.split(`domain:${oldHost})`).join(`domain:${new URL(url).host})`));
}

/** Build (once) and serve this job's reference. Returns its address. */
export function startLocalReference(job: FactoryJobRecord, options: { log?: ReferenceLog; signal?: AbortSignal } = {}): Promise<string> {
  const current = running.get(job.id);
  if (current) return Promise.resolve(current.site.url);
  const pending = starting.get(job.id);
  if (pending) return pending;
  const promise = (async () => {
    const fileLog = fileLogger(job.workspace_path);
    const log: ReferenceLog = (line, kind) => { fileLog(line, kind); options.log?.(line, kind); };
    const workDir = referenceDir(job.workspace_path);
    let saved: SavedState | null = null;
    try { saved = JSON.parse(await readFile(stateFile(job.workspace_path), 'utf8')) as SavedState; } catch { saved = null; }
    let built: BuiltReference;
    if (saved && inside(workDir, path.resolve(saved.serveDir)) && await exists(path.join(saved.serveDir, 'index.html'))) {
      built = { kind: saved.kind, serveDir: saved.serveDir, spa: saved.spa };
      log('Using the website built earlier', 'info');
    } else {
      const plan = await planReference(path.join(job.workspace_path, 'react_files'));
      built = await buildReference(plan, workDir, { log, signal: options.signal });
    }
    if (options.signal?.aborted) throw new Error('Stopped.');
    const site = await serveStatic(built.serveDir, { spa: built.spa, port: saved?.port ?? 0 });
    running.set(job.id, { site, workspace: job.workspace_path });
    const state: SavedState = { kind: built.kind, serveDir: built.serveDir, spa: built.spa, port: site.port, builtAt: saved?.builtAt ?? new Date().toISOString() };
    await writeFile(stateFile(job.workspace_path), JSON.stringify(state, null, 2) + '\n');
    await applyReferenceUrl(job, site.url);
    log(`Your website is served at ${site.url} for this build`, 'ok');
    return site.url;
  })().finally(() => { starting.delete(job.id); });
  starting.set(job.id, promise);
  return promise;
}

/** Stop serving this job's reference (the built files stay for the next run). */
export async function stopLocalReference(jobId: string) {
  const current = running.get(jobId);
  if (!current) return false;
  running.delete(jobId);
  await current.site.close();
  return true;
}

export async function stopAllLocalReferences() {
  await Promise.all([...running.keys()].map((jobId) => stopLocalReference(jobId)));
}

export const localReferenceUrl = (jobId: string) => running.get(jobId)?.site.url ?? null;

/**
 * Scheduler hook, before each run: a build without a link gets its reference started. False (and the
 * job marked failed with a plain message) when that fails; false without a change when it was stopped.
 */
export async function prepareForRun(jobId: string, signal?: AbortSignal): Promise<boolean> {
  const job = await db.getFactoryJob(jobId);
  // A sync check on purpose: builds with a link go straight on, in the order they were launched.
  if (!job || !existsSync(markerFile(job.workspace_path))) return true;
  try {
    if (!running.has(jobId)) await db.updateFactoryJob(jobId, { status_detail: 'Getting your website ready from your files' });
    await startLocalReference(job, { signal });
    return true;
  } catch (error) {
    if (signal?.aborted) return false;
    const message = error instanceof ReferenceProblem ? error.message : BUILD_FAILED_MESSAGE;
    fileLogger(job.workspace_path)(error instanceof Error ? error.message : String(error), 'err');
    const failed = await db.updateFactoryJob(jobId, { status: 'failed', status_detail: message, error: message, finished_at: new Date().toISOString() });
    if (failed) await db.syncCloneProjectFromJob(failed).catch(() => {});
    return false;
  }
}
