// Hosted mode's API surface, mounted by server/index.ts (and by the tests, on their own Express app).
// Only these exist under /api in hosted mode: /api/health and /api/setup-video (index.ts), /api/session, /api/hosted/*
// (with /api/hosted/admin/*, admin.ts)
// and the account-scoped /api/factory/* (server/factory/routes.ts). The desktop's onboarding,
// workspace, Claude-connection, terminal, browser and local-MCP routes are never mounted.
import type { Express, NextFunction, Request, Response } from 'express';
import { db } from '../db';
import { createFactoryRouter } from '../factory/routes';
import { factoryScheduler } from '../factory/scheduler';
import { hostedLaunchPolicy } from './build-slots';
import { hostedConfig } from './config';
import { createAdminRouter } from './admin';
import { createAdminInsightsRouter } from './admin-insights';
import { createAdminBuildStoresRouter } from './admin-build-stores';
import { createAdminAiRouter } from './admin-ai';
import { createAdminCreditRequestsRouter, createCreditRequestsRouter } from './credit-requests';
import { createGoogleRouter } from './google';
import { createHostedRouter } from './routes';
import { createAdminTeamRouter } from './admin-team';
import { adminGate, notAvailable } from './roles';
import { requireSameOrigin, resolveSession } from './session';

type AsyncHandler = (request: Request, response: Response, next: NextFunction) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => handler(request, response, next).catch(next);

export function mountHostedApi(app: Express) {
  // Builds at the same time per account and per server, credits held at launch (build-slots.ts).
  // Set here, before server/index.ts boots the scheduler.
  factoryScheduler.setPolicy(hostedLaunchPolicy);
  app.use('/api', requireSameOrigin);
  // The boot call the UI makes first: tells it to render the hosted app (and who is signed in).
  app.get('/api/session', handle(async (request, response) => {
    let session = null;
    let cloudError: string | null = null;
    try { session = await resolveSession(request, false, response); } catch (error) { cloudError = error instanceof Error ? error.message : 'Manasites can’t reach its account service.'; }
    response.json({
      hosted: true, demo: hostedConfig.demo, authenticated: Boolean(session), account: session?.account ?? null, credits: session?.credits ?? null, cloudError,
      // The shape the desktop UI also reads, so nothing there waits for an onboarding step.
      shop: null, persistent: db.persistent, shopify: { configured: false, apiVersion: '' }, billing: null,
      claude: { connected: true, method: null }, workspace: { path: null, name: null, ready: true, projectCount: 0 },
      edition: 'customer', desktop: false, cloud: { required: false, signedIn: false, email: null, plan: null, passExpiresAt: null, offline: false },
    });
  }));
  // The Admin console. First the role gate: an admin (roles.ts) gets the unknown-route answer on
  // every admin route that is not on the admin allow list. Then the routers, each with its own check.
  app.use('/api/hosted/admin', adminGate);
  app.use('/api/hosted/admin/team', createAdminTeamRouter()); // Settings → Team (super admin only; admin-team.ts)
  app.use('/api/hosted/admin/insights', createAdminInsightsRouter()); // Builds & usage (admin-insights.ts)
  app.use('/api/hosted/admin/build-stores', createAdminBuildStoresRouter()); // Build stores (admin-build-stores.ts)
  app.use('/api/hosted/admin/ai', createAdminAiRouter()); // AI engine: keys, who does what (admin-ai.ts)
  app.use('/api/hosted/admin/credit-requests', createAdminCreditRequestsRouter()); // Credit requests (credit-requests.ts)
  app.use('/api/hosted/credit-requests', createCreditRequestsRouter());
  app.use('/api/hosted/admin', createAdminRouter());
  app.use('/api/hosted/auth/google', createGoogleRouter()); // 404 unless GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET are set
  app.use('/api/hosted', createHostedRouter());
  app.use('/api/factory', createFactoryRouter());
  app.use('/api', (_request: Request, response: Response) => { notAvailable(response); });
}
