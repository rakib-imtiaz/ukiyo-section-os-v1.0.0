import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { dataRoot, desktop, hosted, readDesktopSettings, resourceRoot } from './runtime-paths';
import { findClaudePath } from './platform/claude-path';
import { envAny } from '../engine/src/env-names';

const production = process.env.NODE_ENV === 'production';
// The customer edition (the desktop app agencies install) leaves out the operator tools: the
// integrated terminal and browser. The internal edition (this repo, our own builds) keeps them.
const edition = envAny('MANASITES_EDITION') === 'customer' ? 'customer' : 'internal';
const operatorToolsDefault = production || edition === 'customer' || hosted ? 'false' : 'true';

function value(name: string, fallback = '') {
  return process.env[name]?.trim() || fallback;
}

// Where builds go: an explicit env var, else the folder chosen in onboarding (desktop app),
// else a per-user default. The old hard-coded folder is kept only for repo runs on Windows.
function defaultWorkspaceRoot() {
  const chosen = readDesktopSettings().workspaceRoot;
  if (chosen) return chosen;
  if (!desktop && process.platform === 'win32') return 'C:/patrick_workspace/shopify_works';
  return defaultBuildsFolder();
}

/** "~/Manasites Builds" since 2026-12-06. A computer with "~/ThemeBot Builds" from before keeps it. */
export function defaultBuildsFolder(home = homedir()): string {
  const old = path.join(home, 'ThemeBot Builds');
  return existsSync(old) ? old : path.join(home, 'Manasites Builds');
}

// Per-install secret material for LOCAL DEV and the desktop app. Persisted OUTSIDE the repo
// (under ~/.manasites or ~/.themebot, or the desktop app's data folder) so it is never committed and the dev
// file-watcher never sees it churn.
// This replaces the old shared, hard-coded development fallbacks — those were identical
// on every machine, so any dev-stored secret (Shopify tokens, session cookies, API-key
// peppers) was trivially forgeable/decryptable by anyone who read the source.
const devSecretDir = path.join(dataRoot, 'secrets');

function persistedDevSecret(name: string): string {
  const file = path.join(devSecretDir, name);
  try {
    if (existsSync(file)) {
      const existing = readFileSync(file, 'utf8').trim();
      if (existing) return existing;
    }
  } catch { /* unreadable — regenerate below */ }
  const generated = randomBytes(32).toString('base64url');
  try {
    mkdirSync(devSecretDir, { recursive: true, mode: 0o700 });
    writeFileSync(file, generated, { mode: 0o600 });
  } catch { /* ephemeral fallback: a fresh random per boot still beats a shared known key */ }
  return generated;
}

function secret(name: string, devSlug: string) {
  const configured = value(name);
  if (configured) return configured;
  if (production) throw new Error(`${name} is required in production.`);
  return persistedDevSecret(devSlug);
}

function encryptionKey(): Buffer {
  const configured = value('APP_ENCRYPTION_KEY');
  if (configured) {
    const decoded = Buffer.from(configured, 'base64');
    if (decoded.length === 32) return decoded;
    throw new Error('APP_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  }
  if (production) throw new Error('APP_ENCRYPTION_KEY is required in production (base64-encoded 32-byte key).');
  // Dev: derive a stable, per-install random key persisted outside the repo. Never fall
  // back to a hard-coded constant — that would make every dev install decryptable alike.
  const stored = persistedDevSecret('encryption-key');
  const key = Buffer.from(stored, 'base64url');
  if (key.length >= 32) return key.subarray(0, 32);
  return Buffer.concat([key, Buffer.alloc(32 - key.length)]);
}

export const config = {
  production,
  desktop,
  /** Hosted mode: many customers, accounts in Manasites Cloud, Manasites Engine only (server/hosted/). */
  hosted,
  edition,
  port: Number(value('PORT', '8787')),
  // Bind address. Defaults to loopback so the API (incl. factory/terminal/browser operator
  // routes) is never exposed to the LAN by accident. Set HOST=0.0.0.0 (or a specific
  // interface) only when you deliberately want network access, e.g. behind a reverse proxy.
  host: value('HOST', '127.0.0.1'),
  appUrl: value('APP_URL', 'http://localhost:8787').replace(/\/$/, ''),
  databaseUrl: value('DATABASE_URL'),
  shopify: {
    clientId: value('SHOPIFY_CLIENT_ID'),
    clientSecret: value('SHOPIFY_CLIENT_SECRET'),
    scopes: value('SHOPIFY_SCOPES', 'read_themes,write_themes'),
    apiVersion: value('SHOPIFY_API_VERSION', '2026-07'),
    legacyShop: value('SHOPIFY_SHOP'),
    legacyToken: value('SHOPIFY_ADMIN_ACCESS_TOKEN'),
  },
  security: {
    encryptionKey: encryptionKey(),
    sessionSecret: secret('SESSION_SECRET', 'session-secret'),
    apiKeyPepper: secret('API_KEY_PEPPER', 'api-key-pepper'),
    cookieSecure: production,
  },
  billing: {
    enabled: value('BILLING_ENABLED', 'false') === 'true',
    planName: value('SHOPIFY_PLAN_NAME', 'Section OS Pro'),
    price: Number(value('SHOPIFY_PLAN_PRICE', '0')),
    currency: value('SHOPIFY_PLAN_CURRENCY', 'USD'),
    trialDays: Number(value('SHOPIFY_PLAN_TRIAL_DAYS', '14')),
  },
  // Clone Factory — local operator tool: disabled in production unless explicitly enabled.
  // Hosted mode is the factory as a service, so it is always on there.
  factory: {
    enabled: hosted || value('FACTORY_ENABLED', production ? 'false' : 'true') === 'true',
    workspaceRoot: path.resolve(value('FACTORY_WORKSPACE_ROOT', defaultWorkspaceRoot())),
    claudePath: findClaudePath(),
    playwrightRoot: value('FACTORY_PW_ROOT', path.join(resourceRoot, 'node_modules')),
    defaultConcurrency: Number(value('FACTORY_CONCURRENCY', '2')),
    launchStaggerSec: Number(value('FACTORY_LAUNCH_STAGGER_SEC', '90')),
    inactivityTimeoutMin: Number(value('FACTORY_INACTIVITY_TIMEOUT_MIN', '20')),
    cloneTimeoutMin: Number(value('FACTORY_CLONE_TIMEOUT_MIN', '240')),
    fixTimeoutMin: Number(value('FACTORY_FIX_TIMEOUT_MIN', '60')),
    qaTimeoutMin: Number(value('FACTORY_QA_TIMEOUT_MIN', '30')),
  },
  // Integrated PTY terminal — LOCAL OPERATOR TOOL. A browser-reachable real shell:
  // enabled in dev, OFF in production, and connections are localhost-only (see terminal.ts).
  terminal: {
    // Never in hosted mode, whatever TERMINAL_ENABLED says: it is a shell on the server.
    enabled: !hosted && value('TERMINAL_ENABLED', operatorToolsDefault) === 'true',
    cwd: value('TERMINAL_CWD', desktop ? homedir() : resourceRoot),
    shell: value('TERMINAL_SHELL', ''),
  },
  // Integrated browser — LOCAL OPERATOR TOOL. A managed Playwright browser streamed into
  // the app (live view + Claude-drivable via local MCP). Enabled in dev, OFF in production,
  // localhost-only (see browser.ts). engine: auto | chromium (isolated) | chrome | msedge.
  browser: {
    // Never in hosted mode: its persistent profile holds the operator's sign-ins.
    enabled: !hosted && value('BROWSER_ENABLED', operatorToolsDefault) === 'true',
    engine: value('BROWSER_ENGINE', 'auto'),
    headless: value('BROWSER_HEADLESS', 'true') === 'true',
    width: Number(value('BROWSER_WIDTH', '1280')),
    height: Number(value('BROWSER_HEIGHT', '800')),
    startUrl: value('BROWSER_START_URL', 'https://www.google.com'),
    // Persistent profile: cookies/sign-ins/extension state survive stop/start and app restarts.
    // MUST live outside the project tree — Chrome writes here constantly and the dev file-watcher
    // (vite / node --watch) crashes with EBUSY if it tries to watch these churning files.
    profileDir: value('BROWSER_PROFILE_DIR', path.join(dataRoot, 'browser-profile')),
    // Extra unpacked extension dirs (';'-separated). The Claude extension is auto-detected
    // from the user's real Chrome profiles on top of these.
    extensions: value('BROWSER_EXTENSIONS', ''),
  },
};

export function validateProductionConfig() {
  if (!production) return;
  // Hosted mode connects stores with each customer's own custom-app keys (no OAuth app yet).
  const missing = [
    ['DATABASE_URL', config.databaseUrl],
    ...(hosted ? [] : [['SHOPIFY_CLIENT_ID', config.shopify.clientId], ['SHOPIFY_CLIENT_SECRET', config.shopify.clientSecret]]),
    ['APP_URL', config.appUrl],
  ].filter(([, configured]) => !configured).map(([name]) => name);
  if (missing.length) throw new Error(`Missing production configuration: ${missing.join(', ')}.`);
  if (!config.appUrl.startsWith('https://')) throw new Error('APP_URL must use HTTPS in production.');
  if (config.billing.enabled && config.billing.price <= 0) throw new Error('SHOPIFY_PLAN_PRICE must be greater than zero when billing is enabled.');
}
