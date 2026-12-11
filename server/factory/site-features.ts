// The zip scan behind the cost estimate (_deliverables/2026-12-11_cost-estimate-plan/PLAN.md, 5.2).
//
// It reads the uploaded website's files and counts what drives the build's cost: the pages, the
// different page designs, the sections on each page, the page code each page pulls in, and heavy
// libraries (three.js). It only reads text: it never runs the customer's code. Limits: file count,
// file size, total bytes and time. When it cannot find the pages it says so (sure: false), and the
// estimate falls back to a typical range.
//
// The result holds counts and library names only, never source code (it is saved in intake.json and
// in the estimate log).
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

export const SCAN_VERSION = 1;

export interface PageFeatures {
  route: string;
  /** The page component, relative to the project root (null when not found). */
  file: string | null;
  /** Sections on the page (top-level blocks: <section> tags and the page's own components). */
  sections: number;
  /** Page code: the page file plus the local files it imports (src only, no data files), KB. */
  codeKb: number;
}

export interface SiteFeatures {
  v: number;
  /** Pages the build makes: static routes, plus one per dynamic route (one template each). */
  pages: number;
  staticRoutes: number;
  dynamicRoutes: number;
  /** Different page components (routes that render the same component count once). */
  templates: number;
  /** Sections over the pages (each template once). */
  sections: number;
  /** Mean page code per page, KB. */
  codeKbPerPage: number;
  three: boolean;
  animation: string[];
  interactive: string[];
  images: number;
  framework: string;
  routeSource: 'router' | 'folders' | 'html' | 'none';
  /** false: the pages could not be counted, so the estimate uses a typical site. */
  sure: boolean;
  perPage: PageFeatures[];
}

const CODE = /\.(tsx|jsx|ts|js|mjs|vue|svelte|astro|mdx?)$/i;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'out', 'coverage', '.vercel', '.turbo', '.cache', 'public']);
const MAX_FILES = 4000;
const MAX_FILE_BYTES = 200 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
const MAX_MS = 4000;
const MAX_PAGES = 500;
/** Components that are page chrome or plumbing, not a section of the page. */
const NOT_A_SECTION = /^(Layout|.*Layout|Nav|Navbar|NavBar|Navigation|Header|SiteHeader|Footer|SiteFooter|Helmet|HelmetProvider|SEO|Seo|Meta|Head|Link|NavLink|Route|Routes|Outlet|Fragment|Suspense|ScrollToTop|ScrollRestoration|Toaster|Sonner|TooltipProvider|QueryClientProvider|Provider|.*Provider|Button|Icon|Image|Img|Container|Wrapper|PageWrapper|Main|Box|Flex|Grid|Stack|Text|Heading|Separator|Badge|Card|CardContent|CardHeader|CardTitle|Input|Label|motion|AnimatePresence|Reveal|FadeIn|ScrollReveal|Marquee)$/;
const ANIMATION = ['gsap', 'framer-motion', 'motion', 'lottie-react', 'lottie-web', '@react-spring/web', 'locomotive-scroll', 'lenis', '@studio-freight/lenis', 'aos'];
const THREE = ['three', '@react-three/fiber', '@react-three/drei', '@splinetool/react-spline', 'ogl', 'babylonjs', '@babylonjs/core'];
const INTERACTIVE: Array<[string, RegExp]> = [
  ['dialog', /\b(Dialog|Modal|Sheet|Drawer|Popup)\b/],
  ['tabs', /\bTabs\b/],
  ['carousel', /\b(Carousel|Swiper|Slider|Embla|keen-slider)\b/i],
  ['accordion', /\b(Accordion|Collapsible|Disclosure)\b/],
  ['form', /<form\b/],
];

interface Budget { files: number; bytes: number; started: number }
const outOfBudget = (budget: Budget) => budget.files > MAX_FILES || budget.bytes > MAX_TOTAL_BYTES || Date.now() - budget.started > MAX_MS;

async function readText(file: string, budget: Budget): Promise<string | null> {
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > MAX_FILE_BYTES) return null;
    budget.bytes += info.size;
    if (outOfBudget(budget)) return null;
    return await readFile(file, 'utf8');
  } catch { return null; }
}

/** Every code file under `dir` (project-relative paths), within the limits. */
async function listCode(root: string, dir: string, budget: Budget, out: string[] = [], depth = 0): Promise<string[]> {
  if (depth > 8 || outOfBudget(budget)) return out;
  let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }> = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await listCode(root, full, budget, out, depth + 1); continue; }
    if (entry.isFile() && CODE.test(entry.name)) { budget.files += 1; out.push(path.relative(root, full).split(path.sep).join('/')); }
    if (outOfBudget(budget)) break;
  }
  return out;
}

async function countFiles(dir: string, test: RegExp, depth = 0): Promise<number> {
  if (depth > 6) return 0;
  let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }> = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return 0; }
  let count = 0;
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    if (entry.isDirectory()) count += await countFiles(path.join(dir, entry.name), test, depth + 1);
    else if (entry.isFile() && test.test(entry.name)) count += 1;
    if (count > 5000) break;
  }
  return count;
}

const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`\\])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const isDynamic = (route: string) => /[:*[\]$]/.test(route);
const normal = (route: string) => ('/' + route.replace(/^\/+|\/+$/g, '')).replace(/\/+/g, '/');

/** Local imports of a file: name → project-relative spec (relative or "@/" paths only). */
function importsOf(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const add = (names: string, spec: string) => {
    if (!/^(\.|@\/|~\/|src\/)/.test(spec)) return;
    for (const raw of names.replace(/[{}]/g, ',').split(',')) {
      const name = raw.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) out.set(name, spec);
    }
  };
  for (const match of text.matchAll(/import\s+([\w$\s{},*]+?)\s+from\s+["']([^"']+)["']/g)) add(match[1].replace(/\*\s+as\s+/, ''), match[2]);
  for (const match of text.matchAll(/(?:const|let)\s+([A-Z][\w$]*)\s*=\s*(?:React\.)?lazy\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']/g)) add(match[1], match[2]);
  return out;
}

const EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
/** A local import spec → a project-relative file that exists in `files` (null when not found). */
function resolveImport(fromFile: string, spec: string, files: Set<string>, srcDir: string): string | null {
  const base = spec.startsWith('@/') || spec.startsWith('~/') ? `${srcDir}/${spec.slice(2)}` : spec.startsWith('src/') ? spec : path.posix.join(path.posix.dirname(fromFile), spec);
  const clean = path.posix.normalize(base).replace(/^\.\//, '');
  for (const ext of EXTENSIONS) if (files.has(clean + ext)) return clean + ext;
  return null;
}

/** Routes declared in a react-router file: [route, component name][]. */
function routerRoutes(text: string): Array<[string, string | null]> {
  const out: Array<[string, string | null]> = [];
  // <Route path="/about" element={<About />} />  (attributes in any order; `index` = "/")
  for (const match of text.matchAll(/<Route\b([\s\S]{0,400}?)(?:\/>|>)/g)) {
    const attrs = match[1];
    const pathMatch = attrs.match(/\bpath\s*=\s*\{?\s*["'`]([^"'`]*)["'`]/);
    const index = /\bindex\b(?!\s*=\s*\{?\s*false)/.test(attrs);
    if (!pathMatch && !index) continue;
    const element = attrs.match(/\b(?:element|Component|component)\s*=\s*\{\s*<?\s*([A-Z][\w$.]*)/);
    out.push([index && !pathMatch ? '/' : pathMatch![1], element ? element[1] : null]);
  }
  // { path: "/about", element: <About /> }  (createBrowserRouter / useRoutes)
  for (const match of text.matchAll(/\bpath\s*:\s*["'`]([^"'`]*)["'`]([\s\S]{0,240}?)(?=\bpath\s*:|$)/g)) {
    const element = match[2].match(/\b(?:element|Component)\s*:\s*<?\s*([A-Z][\w$.]*)/);
    out.push([match[1], element ? element[1] : null]);
  }
  return out;
}

/** Folder routes (Next app/pages, Remix routes, src/routes): [route, file][]. */
function folderRoutes(files: string[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const file of files) {
    const hit = file.match(/^(?:src\/)?(app|pages|routes|app\/routes)\/(.+)$/);
    if (!hit || /\.(test|spec|stories)\./.test(file)) continue;
    const rel = hit[2];
    if (rel.split('/').some((part) => part.startsWith('_') || part === 'api' || part === 'components' || part === 'lib')) continue;
    const name = rel.replace(CODE, '');
    if (hit[1] === 'app' && !/(^|\/)page$/.test(name)) continue; // app router: only page files
    const route = name.replace(/(^|\/)(page|index|route)$/, '').replace(/\([^)]*\)\/?/g, '').replace(/\./g, '/');
    out.push([normal(route), file]);
  }
  return out;
}

/** Sections on one page: max of its <section> tags and its own local components (chrome left out). */
function sectionsOf(text: string, imports: Map<string, string>): number {
  const body = stripComments(text);
  const sectionTags = (body.match(/<section\b/g) ?? []).length;
  const used = new Set<string>();
  for (const match of body.matchAll(/<([A-Z][\w$]*)[\s/>]/g)) {
    const name = match[1];
    if (imports.has(name) && !NOT_A_SECTION.test(name)) used.add(name);
  }
  return Math.max(1, sectionTags, used.size);
}

/** Bytes of a page file and the local files it imports (two levels), each file once; data files skipped. */
async function pageCodeBytes(root: string, file: string, files: Set<string>, srcDir: string, budget: Budget, cache: Map<string, string | null>): Promise<number> {
  const seen = new Set<string>();
  let total = 0;
  const visit = async (rel: string, depth: number) => {
    if (seen.has(rel) || depth > 2) return;
    seen.add(rel);
    if (/(^|\/)(data|mock|mocks|fixtures|content)\//i.test(rel) && depth > 0) return;
    let text = cache.get(rel);
    if (text === undefined) { text = await readText(path.join(root, rel), budget); cache.set(rel, text); }
    if (text == null) return;
    total += Buffer.byteLength(text);
    for (const spec of importsOf(text).values()) {
      const next = resolveImport(rel, spec, files, srcDir);
      if (next && !/(^|\/)components\/ui\//.test(next)) await visit(next, depth + 1);
    }
  };
  await visit(file, 0);
  return total;
}

/** The scan of a plain HTML site: each .html file is a page. */
async function scanHtml(root: string, budget: Budget): Promise<SiteFeatures | null> {
  const htmlFiles: string[] = [];
  const walk = async (dir: string, depth: number) => {
    if (depth > 4) return;
    let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }> = [];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      if (entry.isDirectory()) await walk(path.join(dir, entry.name), depth + 1);
      else if (/\.html?$/i.test(entry.name)) htmlFiles.push(path.relative(root, path.join(dir, entry.name)).split(path.sep).join('/'));
    }
  };
  await walk(root, 0);
  if (!htmlFiles.length) return null;
  const perPage: PageFeatures[] = [];
  for (const file of htmlFiles.slice(0, MAX_PAGES)) {
    const text = (await readText(path.join(root, file), budget)) ?? '';
    const sections = Math.max(1, (text.match(/<section\b/gi) ?? []).length);
    const route = normal(file.replace(/(^|\/)index\.html?$/i, '').replace(/\.html?$/i, ''));
    perPage.push({ route, file, sections, codeKb: Math.round(Buffer.byteLength(text) / 102.4) / 10 });
  }
  return summary(perPage, 0, { framework: 'html', routeSource: 'html', three: false, animation: [], interactive: [], images: await countFiles(root, /\.(png|jpe?g|webp|avif|gif|svg)$/i) });
}

function summary(perPage: PageFeatures[], dynamicRoutes: number, rest: Pick<SiteFeatures, 'framework' | 'routeSource' | 'three' | 'animation' | 'interactive' | 'images'>): SiteFeatures {
  // A page made from data (no component of its own) is sized like the site's middle page.
  const known = perPage.filter((page) => page.file);
  const middle = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0; };
  const typicalSections = Math.max(1, middle(known.map((page) => page.sections)));
  const typicalKb = middle(known.map((page) => page.codeKb));
  const sized = perPage.map((page) => (page.file ? page : { ...page, sections: typicalSections, codeKb: typicalKb }));
  const templates = new Set(sized.map((page) => page.file ?? 'data')).size;
  const pages = sized.length;
  // Each page is its own build step, so sections and page code count per page (not per template).
  return {
    v: SCAN_VERSION, pages, staticRoutes: pages - dynamicRoutes, dynamicRoutes, templates,
    sections: sized.reduce((sum, page) => sum + page.sections, 0),
    codeKbPerPage: pages ? Math.round((sized.reduce((sum, page) => sum + page.codeKb, 0) / pages) * 10) / 10 : 0,
    ...rest, sure: pages > 0, perPage: sized,
  };
}

/**
 * Scans a website's files. `root`: the folder that holds package.json (or the HTML files).
 * Never throws: a scan that finds nothing returns `sure: false`.
 */
export async function scanSite(root: string): Promise<SiteFeatures> {
  const budget: Budget = { files: 0, bytes: 0, started: Date.now() };
  const empty = (framework = 'unknown'): SiteFeatures => ({ v: SCAN_VERSION, pages: 0, staticRoutes: 0, dynamicRoutes: 0, templates: 0, sections: 0, codeKbPerPage: 0, three: false, animation: [], interactive: [], images: 0, framework, routeSource: 'none', sure: false, perPage: [] });
  try {
    let pkg: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | null = null;
    try { pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')); } catch { pkg = null; }
    if (!pkg) return (await scanHtml(root, budget)) ?? empty('html');
    const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    const framework = deps.next ? 'next' : deps['@remix-run/react'] ? 'remix' : deps.astro ? 'astro' : deps.gatsby ? 'gatsby' : deps.vite ? 'vite' : deps['react-scripts'] ? 'cra' : 'unknown';
    const srcDir = (await stat(path.join(root, 'src')).then((info) => info.isDirectory(), () => false)) ? 'src' : '.';
    const fileList = await listCode(root, root, budget);
    const files = new Set(fileList);
    const cache = new Map<string, string | null>();
    const textOf = async (rel: string) => { if (!cache.has(rel)) cache.set(rel, await readText(path.join(root, rel), budget)); return cache.get(rel) ?? null; };

    // 1. Routes: the router's own list first, else page folders.
    const found: Array<{ route: string; file: string | null }> = [];
    let routeSource: SiteFeatures['routeSource'] = 'none';
    // A router that makes routes from a list (`path={page.path}`, a "/:slug" route) builds pages from
    // data: the paths are in the site's data files (`path: "/academy/how-learning-happens"`).
    let routesFromData = false;
    for (const rel of fileList) {
      if (!/\.(tsx|jsx|ts|js)$/.test(rel) || /(^|\/)(node_modules|components\/ui)\//.test(rel)) continue;
      const text = await textOf(rel);
      if (!text || !/(<Route\b|createBrowserRouter|createHashRouter|useRoutes|RouterProvider)/.test(text)) continue;
      const imports = importsOf(text);
      const clean = stripComments(text);
      if (/<Route\b[^>]*\bpath\s*=\s*\{\s*[^"'`\s]/.test(clean)) routesFromData = true;
      for (const [route, component] of routerRoutes(clean)) {
        if (/^\/?:[\w]+\??$/.test(route) || /^\/?:[\w]+\/:[\w]+$/.test(route)) routesFromData = true;
        const spec = component ? imports.get(component.split('.')[0]) : undefined;
        found.push({ route, file: spec ? resolveImport(rel, spec, files, srcDir) : null });
      }
    }
    if (found.length) routeSource = 'router';
    else {
      for (const [route, file] of folderRoutes(fileList)) found.push({ route, file });
      if (found.length) routeSource = 'folders';
    }
    if (routesFromData) {
      for (const rel of fileList) {
        if (!/\.(tsx|jsx|ts|js)$/.test(rel) || /(^|\/)components\/ui\//.test(rel)) continue;
        const text = await textOf(rel);
        if (!text) continue;
        for (const match of stripComments(text).matchAll(/\b(?:path|route|href|to)\s*:\s*["'`](\/[a-z0-9][a-z0-9/_-]*)["'`]/gi)) {
          if (!found.some((item) => normal(item.route) === normal(match[1]))) found.push({ route: match[1], file: null });
        }
      }
    }
    // The 404 page ("*") is not a page of the site.
    const routes = new Map<string, { route: string; file: string | null }>();
    for (const item of found) {
      if (item.route.trim() === '*' || /^\/?\*$/.test(item.route) || /(^|\/)(404|not-?found)$/i.test(item.route)) continue;
      const route = isDynamic(item.route) ? item.route : normal(item.route);
      if (!routes.has(route)) routes.set(route, { route, file: item.file });
    }
    const list = [...routes.values()].slice(0, MAX_PAGES);

    // 2. Each page: its sections and its page code.
    const perPage: PageFeatures[] = [];
    const sectionCache = new Map<string, number>();
    const codeCache = new Map<string, number>();
    for (const item of list) {
      let sections = 1;
      let bytes = 0;
      if (item.file) {
        if (!sectionCache.has(item.file)) {
          const text = (await textOf(item.file)) ?? '';
          sectionCache.set(item.file, sectionsOf(text, importsOf(text)));
          codeCache.set(item.file, await pageCodeBytes(root, item.file, files, srcDir, budget, cache));
        }
        sections = sectionCache.get(item.file)!;
        bytes = codeCache.get(item.file)!;
      }
      perPage.push({ route: item.route, file: item.file, sections, codeKb: Math.round(bytes / 102.4) / 10 });
    }

    // 3. Libraries and interactive parts.
    const has = (names: string[]) => names.filter((name) => deps[name] != null);
    const interactive = new Set<string>();
    for (const rel of fileList.slice(0, 1500)) {
      if (/(^|\/)components\/ui\//.test(rel)) continue;
      const text = cache.get(rel) ?? (perPage.length ? null : await textOf(rel));
      if (!text) continue;
      for (const [name, test] of INTERACTIVE) if (test.test(text)) interactive.add(name);
    }
    const images = (await countFiles(path.join(root, 'public'), /\.(png|jpe?g|webp|avif|gif|svg)$/i)) + (await countFiles(path.join(root, srcDir, 'assets'), /\.(png|jpe?g|webp|avif|gif|svg)$/i));
    const features = summary(perPage, perPage.filter((page) => isDynamic(page.route)).length, {
      framework, routeSource, three: has(THREE).length > 0, animation: has(ANIMATION), interactive: [...interactive].sort(), images,
    });
    return features;
  } catch {
    return empty();
  }
}
