// Hosted mode settings (MANASITES_HOSTED=1). Read once from the environment; see docs/HOSTED.md.
//
//   MANASITES_CLOUD_URL               Manasites Cloud (accounts, web sessions, credits) — required
//   MANASITES_HOSTED_SERVICE_TOKEN    the Cloud's HOSTED_SERVICE_TOKEN — required
//   MANASITES_HOSTED_BUDGET_USD       default "Budget per build" for a new account, in credits (10)
//   MANASITES_HOSTED_DEMO=1           local demo: no Shopify store is ever contacted (connection tests,
//                                    theme sync, token mints answer "demo"; checking after a build is off)
//   MANASITES_HOSTED_ALLOW_PRIVATE_URLS=1   builds/previews may use localhost or private-network sites
//                                    (local demos only; ignored in production)
//   MANASITES_HOSTED_ORIGINS          extra browser origins allowed to send requests (comma-separated)
//   MANASITES_ADMIN_EMAILS            super admins: the owner's accounts. They see the whole Admin console and the
//                                    Usage page, and their builds are owner builds (comma-separated emails)
//   MANASITES_STAFF_EMAILS            admins by default (comma-separated emails), merged with the list on Admin →
//                                    Settings → Team. Admins see only Purchases, Invite codes and Build stores
//                                    (roles.ts) and are billed like customers
//   MANASITES_CLOUD_ADMIN_TOKEN       the Cloud's ADMIN_TOKEN, for the owner's Admin console (admin.ts). Optional:
//                                    without it the console answers 503 "admin token not configured". Never sent
//                                    to a browser.
//   MANASITES_AI_DAILY_CAP_USD / MANASITES_AI_MONTHLY_CAP_USD   default spend limits (usage.ts); the
//                                    owner's Usage page overrides them
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET   "Continue with Google" (google.ts). Both unset = no button,
//                                    and the Google routes answer 404
//   MANASITES_SUPPORT_EMAIL           the address new users are told to write to for more credit (none =
//                                    the welcome card says card payments are coming soon, without an address)
//   MANASITES_HOSTED_DEV=1            required to run hosted mode outside production (local demos and tests).
//                                    Without it, hosted mode with NODE_ENV other than production does not start.
//   MANASITES_AI_ACCOUNT_DAILY_CAP_USD   AI dollars one account may use per UTC day (usage.ts; default 25,
//                                    0 = no cap). Owner accounts have no account cap.
import { config } from '../config';
import { cloudBaseUrl } from '../cloud-client';
import { envAny } from '../../engine/src/env-names';

/** A setting: MANASITES_* names fall back to their old THEMEBOT_/VIBEPORT_ spelling (envAny). */
const env = (name: string) => (name.startsWith('MANASITES_') ? envAny(name) : process.env[name])?.trim() ?? '';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const MAX_BUDGET_USD = 500;

export const hostedConfig = {
  enabled: config.hosted,
  cloudUrl: cloudBaseUrl,
  serviceToken: env('MANASITES_HOSTED_SERVICE_TOKEN'),
  /** Read when used, not at start (the tests switch it off and on). */
  get adminToken() { return env('MANASITES_CLOUD_ADMIN_TOKEN'); },
  demo: config.hosted && env('MANASITES_HOSTED_DEMO') === '1',
  allowPrivateUrls: config.hosted && !config.production && env('MANASITES_HOSTED_ALLOW_PRIVATE_URLS') === '1',
  defaultBudgetUsd: clamp(Math.round((Number(env('MANASITES_HOSTED_BUDGET_USD')) || 10) * 100) / 100, 1, MAX_BUDGET_USD),
  cookieName: 'tb_session',
  extraOrigins: env('MANASITES_HOSTED_ORIGINS').split(',').map((origin) => origin.trim()).filter(Boolean),
  adminEmails: env('MANASITES_ADMIN_EMAILS').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean),
  /** Admins set on the server (roles.ts merges them with the Team list). Read when used. */
  get staffEmails() { return env('MANASITES_STAFF_EMAILS').split(',').map((email) => email.trim().toLowerCase()).filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)); },
  /** Read when used (the tests switch them). */
  get supportEmail() { const value = env('MANASITES_SUPPORT_EMAIL'); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null; },
  get google() {
    const clientId = env('GOOGLE_CLIENT_ID');
    const clientSecret = env('GOOGLE_CLIENT_SECRET');
    // The endpoints can point at a fake Google in tests and local demos, never in production.
    const local = (name: string, fallback: string) => (!config.production && env(name)) || fallback;
    return {
      enabled: Boolean(clientId && clientSecret),
      clientId, clientSecret,
      authUrl: local('GOOGLE_OAUTH_AUTH_URL', 'https://accounts.google.com/o/oauth2/v2/auth'),
      tokenUrl: local('GOOGLE_OAUTH_TOKEN_URL', 'https://oauth2.googleapis.com/token'),
      redirectUri: `${config.appUrl}/api/hosted/auth/google/callback`,
    };
  },
};

/** Refuses to start a hosted server that could not work (or would be unsafe). */
export function validateHostedConfig() {
  if (!config.hosted) return;
  const problems: string[] = [];
  if (!hostedConfig.cloudUrl) problems.push('MANASITES_CLOUD_URL (the Manasites Cloud address) is required in hosted mode.');
  if (!hostedConfig.serviceToken) problems.push('MANASITES_HOSTED_SERVICE_TOKEN (the Cloud\'s HOSTED_SERVICE_TOKEN) is required in hosted mode.');
  if (config.production && hostedConfig.cloudUrl && !hostedConfig.cloudUrl.startsWith('https://')) problems.push('MANASITES_CLOUD_URL must use https:// in production.');
  if (config.production && hostedConfig.demo) problems.push('MANASITES_HOSTED_DEMO is for local demos only.');
  // SEC-14 (2026-12-06): outside production, hosted mode turns on local-only helpers (private links,
  // fake sign-in endpoints, detailed errors). A server that forgot NODE_ENV=production must not run
  // like that by accident, so it needs the development flag (npm run hosted:dev and the tests set it).
  if (!config.production && env('MANASITES_HOSTED_DEV') !== '1') problems.push('Hosted mode outside production needs MANASITES_HOSTED_DEV=1 (local demos and tests only). On the server, set NODE_ENV=production.');
  if (problems.length) throw new Error(`Hosted mode is not configured: ${problems.join(' ')}`);
}
