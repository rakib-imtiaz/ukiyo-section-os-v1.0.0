// Builds without a live link (server/factory/local-reference.ts): the uploaded files are served on
// 127.0.0.1 as the build's website. Plain HTML is served as it is (an SPA gets index.html for unknown
// routes), a JS project is built locked down (here a fake "Vite" build: a tiny local node script, no
// network), a failing build stops with a plain message, unsafe zips are refused, and the form
// accepts files without a link but not neither.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
// The wizard's modules read window.location when they load (the setup-video address).
vi.hoisted(() => { (globalThis as { window?: unknown }).window ??= { location: { port: '', protocol: 'http:', hostname: 'localhost' } }; });
import { db } from '../server/db';
import { config } from '../server/config';
import { encrypt } from '../server/security';
import { ingestUpload } from '../server/factory/intake';
import {
  BUILD_FAILED_MESSAGE, LOCAL_REFERENCE_PENDING_URL, NEEDS_LINK_MESSAGE, NO_SOURCE_MESSAGE, ReferenceProblem, buildReference, chooseReactSource,
  isLocalReferenceUrl, markLocalReference, planReference, prepareForRun, referenceProblem, serveStatic, setBubblewrapProbeForTests, stopLocalReference, type ReferenceLog,
} from '../server/factory/local-reference';
import { ZipError, cleanEntryName, extractZipSafe, scanZip } from '../server/factory/safe-unzip';
import { canPictureFiles, websiteSource } from '../src/factory/EasyFlow';
import { HostedBudgetLine, creditsInAiWork, jobRequest, wizardReady, type JobForm } from '../src/factory/NewJobWizard';
import type { ProjectInfo } from '../src/factory/types';

// --- a tiny zip writer (stored + deflate), so the tests can make zips no archiver would ---------
interface Entry { name: string; data?: string | Buffer; symlink?: boolean; deflate?: boolean }
function makeZip(entries: Entry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const raw = Buffer.from(entry.data ?? '');
    const body = entry.deflate ? deflateRawSync(raw) : raw;
    const name = Buffer.from(entry.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(entry.deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(raw), 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE((3 << 8) | 20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(entry.deflate ? 8 : 0, 10); central.writeUInt32LE(crc32(raw), 16); central.writeUInt32LE(body.length, 20); central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((entry.symlink ? 0o120777 : entry.name.endsWith('/') ? 0o040755 : 0o100644) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

let tmp: string;
const started: Array<{ close(): Promise<void> }> = [];
beforeAll(async () => { tmp = await mkdtemp(path.join(tmpdir(), 'local-ref-')); });
afterAll(async () => {
  for (const site of started) await site.close();
  await rm(tmp, { recursive: true, force: true });
});

const get = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(5000) });

describe('a plain HTML zip', () => {
  it('is unpacked safely, seen as a static site, and served as it is', async () => {
    const zip = makeZip([
      { name: 'my-site/' },
      { name: 'my-site/index.html', data: '<!doctype html><title>Home</title><h1>Wild & Sacred</h1><a href="about.html">About</a>', deflate: true },
      { name: 'my-site/about.html', data: '<!doctype html><title>About</title><h1>About us</h1>' },
      { name: 'my-site/css/site.css', data: 'h1{color:teal}', deflate: true },
      { name: 'my-site/.env', data: 'SECRET=1' },
      { name: '__MACOSX/my-site/._index.html', data: 'junk' },
    ]);
    const upload = await ingestUpload(zip, 'my-site.zip', path.join(tmp, 'intake'));
    expect(upload.info).toMatchObject({ kind: 'static', framework: 'html', buildScript: null });
    expect(upload.info.pages).toEqual(['/', '/about']);
    const plan = await planReference(upload.reactFilesPath);
    expect(plan.kind).toBe('static');
    const built = await buildReference(plan, path.join(tmp, 'work-static'));
    expect(built).toMatchObject({ kind: 'static', spa: false });
    const site = await serveStatic(built.serveDir, { spa: built.spa });
    started.push(site);
    expect(site.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

    const home = await get(`${site.url}/`);
    expect(home.status).toBe(200);
    expect(home.headers.get('content-type')).toContain('text/html');
    expect(await home.text()).toContain('Wild & Sacred');
    expect(await (await get(`${site.url}/about`)).text()).toContain('About us');      // about → about.html
    expect((await get(`${site.url}/css/site.css`)).headers.get('content-type')).toContain('text/css');
    expect((await get(`${site.url}/missing`)).status).toBe(404);                         // not an SPA: no fallback
    expect((await get(`${site.url}/.env`)).status).toBe(404);                            // dot files never
    expect((await get(`${site.url}/%2e%2e/%2e%2e/package.json`)).status).toBe(404);      // never outside the folder
    expect((await get(`${site.url}/`, { method: 'POST' })).status).toBe(405);
    // A page on another name (DNS rebinding) gets nothing. (fetch cannot set Host, so plain http.)
    const foreignHost = await new Promise<number>((resolve, reject) => {
      request({ host: '127.0.0.1', port: site.port, path: '/', headers: { Host: `evil.example:${site.port}` } }, (answer) => { answer.resume(); resolve(answer.statusCode ?? 0); }).on('error', reject).end();
    });
    expect(foreignHost).toBe(403);
  });

  it('a single-page app gets index.html for its routes (assets still 404 when missing)', async () => {
    const dir = path.join(tmp, 'spa');
    await mkdir(path.join(dir, 'assets'), { recursive: true });
    await writeFile(path.join(dir, 'index.html'), '<!doctype html><div id="root"></div><script type="module" src="/assets/app.js"></script>');
    await writeFile(path.join(dir, 'assets', 'app.js'), 'document.getElementById("root").textContent = location.pathname;');
    const built = await buildReference(await planReference(dir), path.join(tmp, 'work-spa'));
    expect(built.spa).toBe(true);
    const site = await serveStatic(built.serveDir, { spa: true });
    started.push(site);
    const route = await get(`${site.url}/shop/candles`);
    expect(route.status).toBe(200);
    expect(await route.text()).toContain('id="root"');
    expect((await get(`${site.url}/assets/app.js`)).headers.get('content-type')).toContain('javascript');
    expect((await get(`${site.url}/assets/missing.png`)).status).toBe(404);
  });
});

describe('a JS project (package.json with a build script)', () => {
  const writeProject = async (dir: string, buildJs: string, extra: Record<string, unknown> = {}) => {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({ name: 'fake-vite', private: true, scripts: { build: 'node build.mjs', prebuild: 'node -e "require(\'fs\').writeFileSync(\'PREBUILD_RAN\',\'1\')"' }, ...extra }, null, 2));
    await writeFile(path.join(dir, 'index.html'), '<!doctype html><div id="root"></div><script type="module" src="/src/main.js"></script>');
    await writeFile(path.join(dir, 'build.mjs'), buildJs);
  };
  const lines: string[] = [];
  const log: ReferenceLog = (line) => { lines.push(line); };

  it('is built locked down (no install needed, no pre-script, no app secrets) and its dist/ is served', async () => {
    const dir = path.join(tmp, 'fake-vite');
    await writeProject(dir, `import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('dist/assets', { recursive: true });
const leaked = Object.keys(process.env).filter((key) => /SECRET|TOKEN|DATABASE|ANTHROPIC|KEY/i.test(key));
writeFileSync('dist/index.html', '<!doctype html><div id="root">Built by fake vite</div><script src="/assets/app.js"></script><!--env:' + leaked.join(',') + '-->');
writeFileSync('dist/assets/app.js', 'console.log(1)');
`);
    process.env.MANASITES_TEST_SECRET_KEY = 'must-not-leak';
    try {
      expect((await planReference(dir)).kind).toBe('build');
      const built = await buildReference(await planReference(dir), path.join(tmp, 'work-vite'), { log });
      expect(built.kind).toBe('build');
      expect(path.basename(built.serveDir)).toBe('dist');
      expect(lines.join('\n')).toContain('The project needs no packages: no install');
      const site = await serveStatic(built.serveDir, { spa: built.spa });
      started.push(site);
      const html = await (await get(`${site.url}/products/1`)).text();
      expect(html).toContain('Built by fake vite');
      expect(html).toContain('<!--env:-->');                                    // nothing secret in the build's environment
      // The build ran in a copy (the upload stays as it was), and npm's pre-script did not run.
      expect(await readFile(path.join(dir, 'dist', 'index.html'), 'utf8').catch(() => null)).toBeNull();
      expect(await readFile(path.join(tmp, 'work-vite', 'build', 'PREBUILD_RAN'), 'utf8').catch(() => null)).toBeNull();
    } finally { delete process.env.MANASITES_TEST_SECRET_KEY; }
  }, 60_000);

  it('skips the install when node_modules is already installed (desktop)', async () => {
    const dir = path.join(tmp, 'fake-vite-installed');
    await writeProject(dir, `import { mkdirSync, writeFileSync } from 'node:fs'; mkdirSync('build', { recursive: true }); writeFileSync('build/index.html', '<h1>From build/</h1>');`, { dependencies: { 'left-pad': '1.3.0' } });
    await mkdir(path.join(dir, 'node_modules', 'left-pad'), { recursive: true });
    await writeFile(path.join(dir, 'node_modules', '.package-lock.json'), '{}');
    lines.length = 0;
    const built = await buildReference(await planReference(dir), path.join(tmp, 'work-installed'), { log });
    expect(lines.join('\n')).toContain('Packages are already installed: no install');
    expect(path.basename(built.serveDir)).toBe('build');
  }, 60_000);

  it('a failing build stops with the plain message', async () => {
    const dir = path.join(tmp, 'broken');
    await writeProject(dir, `console.error('Error: Cannot find module "vite"'); process.exit(1);`);
    await expect(buildReference(await planReference(dir), path.join(tmp, 'work-broken'))).rejects.toThrow(BUILD_FAILED_MESSAGE);
    // A build that "works" but makes no site is the same plain stop.
    const empty = path.join(tmp, 'no-output');
    await writeProject(empty, `console.log('done');`);
    const error = await buildReference(await planReference(empty), path.join(tmp, 'work-empty')).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ReferenceProblem);
    expect((error as Error).message).toBe(BUILD_FAILED_MESSAGE);
  }, 60_000);
});

describe('unsafe zips', () => {
  const write = async (name: string, entries: Entry[]) => { const file = path.join(tmp, name); await writeFile(file, makeZip(entries)); return file; };
  it('refuses zip-slip, absolute paths and links before writing anything', async () => {
    for (const [name, entries, code] of [
      ['slip.zip', [{ name: 'index.html', data: 'ok' }, { name: '../../evil.txt', data: 'pwned' }], 'UNSAFE_PATH'],
      ['slip-win.zip', [{ name: '..\\evil.txt', data: 'pwned' }], 'UNSAFE_PATH'],
      ['absolute.zip', [{ name: '/etc/cron.d/evil', data: 'x' }], 'UNSAFE_PATH'],
      ['drive.zip', [{ name: 'C:/Windows/evil.txt', data: 'x' }], 'UNSAFE_PATH'],
      ['link.zip', [{ name: 'index.html', data: 'ok' }, { name: 'passwd', data: '/etc/passwd', symlink: true }], 'SYMLINK'],
    ] as Array<[string, Entry[], string]>) {
      const zip = await write(name, entries);
      const dest = path.join(tmp, `out-${name}`);
      const error = await extractZipSafe(zip, dest).catch((caught: unknown) => caught);
      expect(error, name).toBeInstanceOf(ZipError);
      expect((error as ZipError).code, name).toBe(code);
      expect(await readFile(path.join(tmp, 'evil.txt'), 'utf8').catch(() => null)).toBeNull();
      expect(await readFile(path.join(dest, 'index.html'), 'utf8').catch(() => null), name).toBeNull();   // nothing written
    }
    expect(cleanEntryName('./site/./index.html')).toBe('site/index.html');
  });
  it('refuses too many files or too many bytes, and a file bigger than it says', async () => {
    const many = await write('many.zip', Array.from({ length: 5 }, (_, index) => ({ name: `f${index}.txt`, data: 'x' })));
    await expect(scanZip(many, { maxEntries: 4, maxTotalBytes: 1e6 })).rejects.toMatchObject({ code: 'TOO_BIG' });
    const big = await write('big.zip', [{ name: 'a.txt', data: 'x'.repeat(2000), deflate: true }]);
    await expect(extractZipSafe(big, path.join(tmp, 'out-big'), { maxEntries: 10, maxTotalBytes: 1000 })).rejects.toMatchObject({ code: 'TOO_BIG' });
    // The central directory says 10 bytes, the data inflates to 5000: stopped at the cap.
    const lying = makeZip([{ name: 'bomb.txt', data: 'y'.repeat(5000), deflate: true }]);
    const cdAt = lying.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    lying.writeUInt32LE(10, cdAt + 24);
    const lyingFile = path.join(tmp, 'lying.zip');
    await writeFile(lyingFile, lying);
    await expect(extractZipSafe(lyingFile, path.join(tmp, 'out-lying'))).rejects.toMatchObject({ code: 'TOO_BIG' });
  });
  it('an upload with a slip entry is refused with a plain message', async () => {
    await expect(ingestUpload(makeZip([{ name: 'index.html', data: 'ok' }, { name: '../x.html', data: 'x' }]), 'bad.zip', path.join(tmp, 'intake-bad'))).rejects.toThrow(/outside its folder/);
  });
});

describe('the web version fails closed without the build sandbox', () => {
  const hostedConfig = config as { hosted: boolean };
  const viteZip = () => makeZip([
    { name: 'shop/package.json', data: JSON.stringify({ name: 'shop', scripts: { build: 'node build.mjs' } }) },
    { name: 'shop/build.mjs', data: "import { mkdirSync, writeFileSync } from 'node:fs'; mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', '<h1>Sandboxed build</h1>');" },
    { name: 'shop/index.html', data: '<div id="root"></div><script type="module" src="/src/main.js"></script>' },
  ]);
  const htmlZip = () => makeZip([{ name: 'index.html', data: '<h1>Plain site</h1>' }]);
  beforeAll(() => { hostedConfig.hosted = true; });
  afterAll(() => { hostedConfig.hosted = false; setBubblewrapProbeForTests(null); delete process.env.MANASITES_HOSTED_UNSANDBOXED_BUILDS; });

  it('no bwrap: a JS zip without a link is refused with the plain message; a plain HTML zip is accepted', async () => {
    setBubblewrapProbeForTests(false);
    const js = await ingestUpload(viteZip(), 'shop.zip', path.join(tmp, 'hosted-intake'));
    expect(js.info).toMatchObject({ kind: 'node', needsLink: true });
    expect(await referenceProblem(js.reactFilesPath)).toBe(NEEDS_LINK_MESSAGE);
    // Never installed or built, even if something asks for it anyway.
    await expect(buildReference(await planReference(js.reactFilesPath), path.join(tmp, 'hosted-work-js'))).rejects.toThrow(NEEDS_LINK_MESSAGE);
    expect(websiteSource('', js.reactFilesPath, true)).toMatchObject({ ok: false, problem: expect.stringContaining('need your website’s link for now') });
    expect(websiteSource('https://shop.example', js.reactFilesPath, true)).toMatchObject({ ok: true });
    expect(canPictureFiles(true, '', js.reactFilesPath, js.info as ProjectInfo)).toBe(false);

    const html = await ingestUpload(htmlZip(), 'plain.zip', path.join(tmp, 'hosted-intake'));
    expect(html.info.kind).toBe('static');
    expect(html.info.needsLink).toBeUndefined();
    expect(await referenceProblem(html.reactFilesPath)).toBeNull();
    expect((await buildReference(await planReference(html.reactFilesPath), path.join(tmp, 'hosted-work-html'))).kind).toBe('static');
  });

  it('with the sandbox probe passing, a JS project builds as before', async () => {
    setBubblewrapProbeForTests(true);
    const js = await ingestUpload(viteZip(), 'shop.zip', path.join(tmp, 'hosted-intake'));
    expect(js.info.needsLink).toBeUndefined();
    expect(await referenceProblem(js.reactFilesPath)).toBeNull();
    // (The probe is mocked, so the build itself runs plainly here: no bwrap on this test machine.)
    setBubblewrapProbeForTests(false);
    process.env.MANASITES_HOSTED_UNSANDBOXED_BUILDS = '1';     // the unsafe local-testing override
    const built = await buildReference(await planReference(js.reactFilesPath), path.join(tmp, 'hosted-work-sandboxed'));
    expect(path.basename(built.serveDir)).toBe('dist');
  }, 60_000);
});

describe('a build without a link, from start to stop', () => {
  const job = async (name: string) => {
    const workspace = path.join(tmp, 'ws', name);
    await mkdir(path.join(workspace, 'react_files'), { recursive: true });
    await mkdir(path.join(workspace, '.claude'), { recursive: true });
    const record = await db.createFactoryJob({
      name, slug: `lr_${name}`, workspace_path: workspace, react_url: LOCAL_REFERENCE_PENDING_URL, store_url: `https://lr-${name}.myshopify.com`,
      client_id_cipher: encrypt('a'.repeat(32)), client_secret_cipher: encrypt('shpss_x'), storefront_password_cipher: null,
      prefix: 'lr', dev_theme_name: 'dev', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 5, score_threshold: 0.92,
    } as Parameters<typeof db.createFactoryJob>[0], 'queued');
    await writeFile(path.join(workspace, 'job.json'), JSON.stringify({ react_url: LOCAL_REFERENCE_PENDING_URL, store_url: record.store_url }));
    await writeFile(path.join(workspace, 'TARGET_SITE_INFO.txt'), `target site:\n\n${LOCAL_REFERENCE_PENDING_URL}\n\nshopify store:\n\n${record.store_url}/\n`);
    await writeFile(path.join(workspace, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['WebFetch(domain:local-reference.invalid)'] } }));
    await markLocalReference(workspace);
    return record;
  };

  it('serves the files for the run, writes the address into the job, stops after, and starts again (same port)', async () => {
    const record = await job('static');
    await writeFile(path.join(record.workspace_path, 'react_files', 'index.html'), '<h1>Served for the build</h1>');
    expect(await prepareForRun(record.id)).toBe(true);
    const running = (await db.getFactoryJob(record.id))!;
    expect(running.react_url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(await (await get(`${running.react_url}/`)).text()).toContain('Served for the build');
    expect(JSON.parse(await readFile(path.join(record.workspace_path, 'job.json'), 'utf8')).react_url).toBe(running.react_url);
    expect(await readFile(path.join(record.workspace_path, 'TARGET_SITE_INFO.txt'), 'utf8')).toContain(`target site:\n\n${running.react_url}\n`);
    expect(await readFile(path.join(record.workspace_path, '.claude', 'settings.json'), 'utf8')).toContain(`WebFetch(domain:${new URL(running.react_url).host})`);

    expect(await stopLocalReference(record.id)).toBe(true);
    await expect(get(`${running.react_url}/`)).rejects.toThrow();
    // Like after a server restart: the next run serves it again, on the same port when it is free.
    expect(await prepareForRun(record.id)).toBe(true);
    expect((await db.getFactoryJob(record.id))!.react_url).toBe(running.react_url);
    await stopLocalReference(record.id);
  });

  it('a project that cannot be built fails the build with the plain message', async () => {
    const record = await job('broken');
    await writeFile(path.join(record.workspace_path, 'react_files', 'package.json'), JSON.stringify({ scripts: { build: 'node -e "process.exit(2)"' } }));
    expect(await prepareForRun(record.id)).toBe(false);
    expect(await db.getFactoryJob(record.id)).toMatchObject({ status: 'failed', error: BUILD_FAILED_MESSAGE, react_url: LOCAL_REFERENCE_PENDING_URL });
  }, 60_000);

  it('a build with a link is left alone', async () => {
    const record = await db.createFactoryJob({
      name: 'Linked', slug: 'lr_linked', workspace_path: path.join(tmp, 'ws', 'linked'), react_url: 'https://wild.example', store_url: 'https://lr-linked.myshopify.com',
      client_id_cipher: encrypt('a'.repeat(32)), client_secret_cipher: encrypt('shpss_x'), storefront_password_cipher: null,
      prefix: 'lr', dev_theme_name: 'dev', autoswap: false, auto_qa: true, qa_mode: 'both', qa_engine: 'playwright', max_iterations: 5, score_threshold: 0.92,
    } as Parameters<typeof db.createFactoryJob>[0], 'queued');
    expect(await prepareForRun(record.id)).toBe(true);
    expect((await db.getFactoryJob(record.id))!.react_url).toBe('https://wild.example');
  });
});

describe('the new-build form: a link, or files, or both', () => {
  it('the server takes files without a link, and refuses neither', () => {
    expect(chooseReactSource('', '/intake/abc/react_files')).toEqual({ kind: 'files' });
    expect(chooseReactSource('https://wild.example/', '/intake/abc/react_files')).toEqual({ kind: 'link', url: 'https://wild.example' });
    expect(chooseReactSource(undefined, undefined)).toEqual({ kind: 'error', message: NO_SOURCE_MESSAGE });
    expect(chooseReactSource('  ', '')).toEqual({ kind: 'error', message: NO_SOURCE_MESSAGE });
    expect(chooseReactSource('ftp://wild.example', '/x')).toMatchObject({ kind: 'error' });
    // The job's referenceLabel ("Your uploaded files") is shown for these addresses, never for a link.
    expect([LOCAL_REFERENCE_PENDING_URL, 'http://127.0.0.1:41234'].every(isLocalReferenceUrl)).toBe(true);
    expect(isLocalReferenceUrl('https://wild.example')).toBe(false);
  });

  it('step 1 accepts a zip without a link and refuses neither', () => {
    expect(websiteSource('', '/intake/abc/react_files')).toMatchObject({ ok: true });
    expect(websiteSource('https://wild.example', '')).toMatchObject({ ok: true });
    expect(websiteSource('', '')).toMatchObject({ ok: false, problem: 'Add your website’s link, or upload its files (or both).' });
    expect(websiteSource('not a link', '/x')).toMatchObject({ ok: false, urlValid: false });
    // The picture comes from the files only when there is no link (web) and the files can be served.
    const html: ProjectInfo = { root: '/x', name: null, framework: 'html', devScript: null, pages: ['/'], hasNodeModules: false, kind: 'static', buildScript: null };
    const vite: ProjectInfo = { ...html, framework: 'vite', kind: 'node', buildScript: 'build', devScript: 'dev' };
    expect(canPictureFiles(true, '', '/x', html)).toBe(true);
    expect(canPictureFiles(true, '', '/x', vite)).toBe(true);
    expect(canPictureFiles(true, 'https://wild.example', '/x', vite)).toBe(false);
    expect(canPictureFiles(true, '', '/x', { ...vite, buildScript: null })).toBe(false);
    expect(canPictureFiles(false, '', '/x', html)).toBe(true);
  });

  const form: JobForm = {
    name: 'Golden Crumb', reactUrl: '', reactFilesPath: '/intake/abc/react_files',
    storeUrl: '', clientId: '', clientSecret: '', savedStoreId: null, storefrontPassword: '',
    prefix: 'gc', devThemeName: 'Golden Crumb (Manasites draft)', autoswap: false, autoQa: true, qaMode: 'both', qaEngine: 'playwright',
    maxIterations: 5, threshold: 0.92, rightsConfirmed: true,
  };
  it('the review step starts a files-only build and sends no link', () => {
    expect(wizardReady(form, { delivery: 'download', hosted: true, filesOk: false })).toMatchObject({ step1Ready: true });
    expect(wizardReady({ ...form, reactFilesPath: '' }, { delivery: 'download', hosted: true, filesOk: false })).toMatchObject({ step1Ready: false });
    const body = jobRequest(form, 'download');
    expect(body.reactUrl).toBeUndefined();
    expect(body.reactFilesPath).toBe('/intake/abc/react_files');
  });

  it('"Budget per build" in plain words: credits = AI work × the markup', () => {
    expect(creditsInAiWork(40, 2)).toBe('$40.00 of credits = up to $20.00 of AI work.');
    expect(creditsInAiWork(10, 3)).toBe('$10.00 of credits = up to $3.33 of AI work.');
    expect(creditsInAiWork(10, null)).toBeNull();
    const text = renderToStaticMarkup(createElement(HostedBudgetLine, { settings: { budgetUsd: 40, maxBudgetUsd: 500, markup: 2, engine: 'themebot', availableUsd: 100, buildBudgetUsd: 40, budgetLimitedByCredits: false, minRunUsd: 1 } })).replace(/<[^>]+>/g, '');
    expect(text).toContain('It can use up to $40.00 of credits (your “Budget per build”). $40.00 of credits = up to $20.00 of AI work. You are charged only what it uses.');
  });
});
