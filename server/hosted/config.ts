// Hosted mode settings (THEMEBOT_HOSTED=1). Read once from the environment; see docs/HOSTED.md.
//
//   THEMEBOT_CLOUD_URL               ThemeBot Cloud (accounts, web sessions, credits) — required
//   THEMEBOT_HOSTED_SERVICE_TOKEN    the Cloud's HOSTED_SERVICE_TOKEN — required
//   THEMEBOT_HOSTED_BUDGET_USD       default "Budget per build" for a new account, in credits (10)
//   THEMEBOT_HOSTED_DEMO=1           local demo: no Shopify store is ever contacted (connection tests,
//                                    theme sync, token mints answer "demo"; checking after a build is off)
//   THEMEBOT_HOSTED_ALLOW_PRIVATE_URLS=1   builds/previews may use localhost or private-network sites
//                                    (local demos only; ignored in production)
//   THEMEBOT_HOSTED_ORIGINS          extra browser origins allowed to send requests (comma-separated)
//   THEMEBOT_ADMIN_EMAILS            accounts that see the owner's Usage page and Admin console (comma-separated emails)
//   THEMEBOT_CLOUD_ADMIN_TOKEN       the Cloud's ADMIN_TOKEN, for the owner's Admin console (admin.ts). Optional:
//                                    without it the console answers 503 "admin token not configured". Never sent
//                                    to a browser.
//   THEMEBOT_AI_DAILY_CAP_USD / THEMEBOT_AI_MONTHLY_CAP_USD   default spend limits (usage.ts); the
//                                    owner's Usage page overrides them
import { config } from '../config';
import { cloudBaseUrl } from '../cloud-client';

const env = (name: string) => process.env[name]?.trim() ?? '';
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const MAX_BUDGET_USD = 500;

export const hostedConfig = {
  enabled: config.hosted,
  cloudUrl: cloudBaseUrl,
  serviceToken: env('THEMEBOT_HOSTED_SERVICE_TOKEN'),
  /** Read when used, not at start (the tests switch it off and on). */
  get adminToken() { return env('THEMEBOT_CLOUD_ADMIN_TOKEN'); },
  demo: config.hosted && env('THEMEBOT_HOSTED_DEMO') === '1',
  allowPrivateUrls: config.hosted && !config.production && env('THEMEBOT_HOSTED_ALLOW_PRIVATE_URLS') === '1',
  defaultBudgetUsd: clamp(Math.round((Number(env('THEMEBOT_HOSTED_BUDGET_USD')) || 10) * 100) / 100, 1, MAX_BUDGET_USD),
  cookieName: 'tb_session',
  extraOrigins: env('THEMEBOT_HOSTED_ORIGINS').split(',').map((origin) => origin.trim()).filter(Boolean),
  adminEmails: env('THEMEBOT_ADMIN_EMAILS').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean),
};

/** Refuses to start a hosted server that could not work (or would be unsafe). */
export function validateHostedConfig() {
  if (!config.hosted) return;
  const problems: string[] = [];
  if (!hostedConfig.cloudUrl) problems.push('THEMEBOT_CLOUD_URL (the ThemeBot Cloud address) is required in hosted mode.');
  if (!hostedConfig.serviceToken) problems.push('THEMEBOT_HOSTED_SERVICE_TOKEN (the Cloud\'s HOSTED_SERVICE_TOKEN) is required in hosted mode.');
  if (config.production && hostedConfig.cloudUrl && !hostedConfig.cloudUrl.startsWith('https://')) problems.push('THEMEBOT_CLOUD_URL must use https:// in production.');
  if (config.production && hostedConfig.demo) problems.push('THEMEBOT_HOSTED_DEMO is for local demos only.');
  if (problems.length) throw new Error(`Hosted mode is not configured: ${problems.join(' ')}`);
}
