// QA layer test (server only): runs the section check of one finished build into a scratch folder,
// with a given set of check scripts and settings, so an old and a new check can be compared on the
// same draft theme. It reads the build from the app database and decrypts the store password in
// memory only (never printed or written). It writes nothing into the build's own folder and calls
// no AI.
//
//   node --import tsx scripts/qa/finder-eval.mts --app /opt/vibeport-app/current --job <id> \
//        --scripts <folder with the .mjs check scripts> --out <scratch folder> [--iter 901] \
//        [--env QA_FINDER=v2 --env QA_PIXELS=1] [--script interaction-verify.mjs]
import { cp, mkdir, readdir, copyFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const option = (name: string) => { const at = args.indexOf(`--${name}`); return at >= 0 ? args[at + 1] : undefined; };
const settings = args.flatMap((arg, index) => (arg === '--env' ? [args[index + 1]] : []));
const app = option('app'); const jobId = option('job'); const scripts = option('scripts'); const out = option('out');
const iteration = option('iter') ?? '901';
// --script interaction-verify.mjs runs the click check (after a section run of the same --iter in --out).
const script = option('script') ?? 'section-compare.mjs';
if (!app || !jobId || !scripts || !out) { console.error('usage: --app <dir> --job <id> --scripts <dir> --out <dir> [--iter N] [--env K=V]'); process.exit(2); }

const load = (file: string) => import(pathToFileURL(path.join(app, file)).href);
const { db } = await load('server/db.ts');
const { decrypt } = await load('server/security.ts');
const { config } = await load('server/config.ts');

const job = await db.getFactoryJob(jobId);
if (!job) { console.error(`no build ${jobId}`); process.exit(2); }
const password = job.storefront_password_cipher ? decrypt(job.storefront_password_cipher) : '';

await mkdir(path.join(out, 'qa', 'factory'), { recursive: true });
await cp(path.join(job.workspace_path, 'qa', 'state'), path.join(out, 'qa', 'state'), { recursive: true }).catch(() => {});
await cp(path.join(job.workspace_path, 'react_files'), path.join(out, 'react_files'), { recursive: true, filter: (source) => !source.includes('node_modules') }).catch(() => {});
for (const file of (await readdir(scripts)).filter((name) => name.endsWith('.mjs'))) await copyFile(path.join(scripts, file), path.join(out, 'qa', 'factory', file));

const extra = Object.fromEntries(settings.map((entry) => { const at = entry.indexOf('='); return [entry.slice(0, at), entry.slice(at + 1)]; }));
const started = Date.now();
const exit = await new Promise<number | null>((resolve) => {
  const child = spawn(process.execPath, [path.join('qa', 'factory', script), iteration], {
    cwd: out,
    env: {
      PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '/tmp',
      ...(process.env.PLAYWRIGHT_BROWSERS_PATH ? { PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH } : {}),
      REACT_BASE: job.react_url, SHOPIFY_BASE: `https://${new URL(job.store_url).host}`, STORE_PASSWORD: password, ITER: iteration,
      PW_ROOT: config.factory.playwrightRoot, FACTORY_PW_ROOT: config.factory.playwrightRoot, ...extra,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr?.on('data', (chunk) => process.stderr.write(chunk));
  child.on('exit', (code) => resolve(code));
});
console.log(JSON.stringify({ build: job.name, settings: extra, exit, seconds: Math.round((Date.now() - started) / 1000) }));
await db.close();
