// Public installer links for the landing page's download page (site/download.html).
//
//   GET /v1/downloads → { windows, macArm, macIntel: { url, version }, updatedAt }
//
// The links come from the admin "downloads" setting (src/admin-console.ts readDownloads), which the
// installer build fills in. The admin `note` stays private. A public download is safe: the app does
// nothing until the user signs in with an account that has a paid or assigned seat, and the Cloud
// checks that on every sign-in and heartbeat.
//
// CORS: only the landing page's own origins (STRIPE_SITE_ORIGINS, the same list as /v1/billing).
// Cached for 5 minutes, rate limited per address like the other public routes.
import { Router, type NextFunction, type Request, type Response } from 'express';
import { readDownloads } from './admin-console';
import { handle, type CloudContext } from './context';
import { limitByIp } from './rate-limit';

const PLATFORMS = ['windows', 'macArm', 'macIntel'] as const;
type Platform = typeof PLATFORMS[number];
export type PublicDownloads = Record<Platform, { url: string | null; version: string | null }> & { updatedAt: string | null };

/** Only the fields a visitor needs; never the admin note or anything else stored in the setting. */
export function publicDownloads(ctx: CloudContext): PublicDownloads {
  const stored = readDownloads(ctx);
  const entry = (platform: Platform) => {
    const raw = (stored[platform] ?? {}) as { url?: unknown; version?: unknown };
    return { url: typeof raw.url === 'string' && raw.url ? raw.url : null, version: typeof raw.version === 'string' && raw.version ? raw.version : null };
  };
  return { windows: entry('windows'), macArm: entry('macArm'), macIntel: entry('macIntel'), updatedAt: stored.updatedAt };
}

/** GET-only CORS for the landing page's origins. Answers the preflight itself. */
function siteCors(ctx: CloudContext) {
  return (request: Request, response: Response, next: NextFunction) => {
    const origin = request.header('origin');
    if (origin && ctx.config.stripe.siteOrigins.includes(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    }
    response.append('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET');
      response.setHeader('Access-Control-Max-Age', '600');
      response.status(204).end();
      return;
    }
    next();
  };
}

export function publicDownloadsRouter(ctx: CloudContext) {
  const router = Router();
  router.use(siteCors(ctx));
  router.get('/', limitByIp(ctx, 'public-downloads', 300, 5 * 60_000), handle((_request, response) => {
    response.setHeader('Cache-Control', 'public, max-age=300');
    response.json(publicDownloads(ctx));
  }));
  return router;
}
