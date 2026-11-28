// /api/hosted/admin/* — the owner's Admin console (docs/ADMIN-CONSOLE.md). A narrow proxy to the
// Cloud's /v1/admin/* routes: only the routes listed below exist here, each behind the session and
// the owner list (THEMEBOT_ADMIN_EMAILS; anyone else gets 404), writes also behind the same-origin
// check. The server adds the Cloud's admin token (THEMEBOT_CLOUD_ADMIN_TOKEN) and the owner's email
// (X-Admin-Email, the Cloud's audit actor). The token never reaches a browser: answers carry only the
// Cloud's JSON (or CSV) body, never its headers.
//
//   GET  /overview                         Home
//   GET  /customers  POST /customers       list (paged, ?format=csv) / new customer
//   GET  /customers/:id  PATCH /customers/:id
//   POST /customers/:id/extend  { days }    POST /customers/:id/notes { body }   DELETE /notes/:id
//   POST /accounts/:id/revoke | /restore   GET|POST /accounts/:id/credits     POST /devices/:id/release
//   GET  /purchases  POST /purchases       GET /invites  POST /invites  POST /invites/:id/revoke  PATCH|DELETE /invites/:id
//   GET  /downloads  PUT /downloads        GET /activity   GET /settings  POST /settings
//   GET  /security/flags                   sharing flags (the Security page; ?hours=, ?account=)
//
// The existing /admin/usage, /admin/usage.csv and /admin/limits (routes.ts) are not proxied: a path
// that isn't listed here falls through to them.
import { Router, type NextFunction, type Request, type Response } from 'express';
import { forgetSignupInfo } from './cloud';
import { hostedConfig } from './config';
import { requireOwner } from './routes';
import { currentAccount, requireHostedAccount, requireSameOrigin } from './session';

const TIMEOUT_MS = 15_000;
const ID = '[A-Za-z0-9_-]{1,80}';
/** List filters the Cloud understands (paging contract); anything else in the query is dropped. */
const QUERY_KEYS = ['q', 'status', 'limit', 'offset', 'sort', 'from', 'to', 'format', 'account', 'action', 'hours'];
/** Admin settings this console may change. The Stripe catalog and seat maps stay on the command line. */
const SETTINGS_KEYS = ['minAppVersion', 'creditMarkup', 'webSignup', 'signupCreditsUsd'];

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const ROUTES: Array<[Method, RegExp]> = ([
  ['GET', '/overview'],
  ['GET', '/customers'], ['POST', '/customers'],
  ['GET', `/customers/${ID}`], ['PATCH', `/customers/${ID}`],
  ['POST', `/customers/${ID}/extend`], ['POST', `/customers/${ID}/notes`], ['DELETE', `/notes/${ID}`],
  ['POST', `/accounts/${ID}/revoke`], ['POST', `/accounts/${ID}/restore`],
  ['GET', `/accounts/${ID}/credits`], ['POST', `/accounts/${ID}/credits`],
  ['POST', `/devices/${ID}/release`],
  ['GET', '/purchases'], ['POST', '/purchases'],
  ['GET', '/invites'], ['POST', '/invites'], ['POST', `/invites/${ID}/revoke`],
  ['PATCH', `/invites/${ID}`], ['DELETE', `/invites/${ID}`],
  ['GET', '/downloads'], ['PUT', '/downloads'],
  ['GET', '/activity'],
  ['GET', '/settings'], ['POST', '/settings'],
  ['GET', '/security/flags'],
] as Array<[Method, string]>).map(([method, path]) => [method, new RegExp(`^${path}$`)]);

const pathOf = (request: Request) => request.path.replace(/\/+$/, '') || '/';

/** The query string to send on: known keys, single string values, at most 200 characters each. */
function forwardQuery(query: Request['query']): string {
  const params = new URLSearchParams();
  for (const key of QUERY_KEYS) {
    const value = query[key];
    if (typeof value === 'string' && value.length <= 200) params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

function bodyFor(request: Request, path: string): unknown {
  if (request.method === 'GET' || request.method === 'DELETE') return undefined;
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body as Record<string, unknown> : {};
  if (path === '/settings') return Object.fromEntries(Object.entries(body).filter(([key]) => SETTINGS_KEYS.includes(key)));
  return body;
}

/** The Cloud's answer, as the browser should see it. */
async function relay(upstream: globalThis.Response, response: Response, path: string) {
  const type = upstream.headers.get('content-type') ?? '';
  response.setHeader('Cache-Control', 'no-store');
  if (upstream.ok && type.includes('text/csv')) {
    const what = path.replace(/^\//, '').split('/')[0] || 'export';
    response.status(upstream.status);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="manasites-${what}-${new Date().toISOString().slice(0, 10)}.csv"`);
    response.send(await upstream.text());
    return;
  }
  const data = await upstream.json().catch(() => null) as ({ code?: unknown; message?: unknown } & Record<string, unknown>) | null;
  if (upstream.ok) {
    if (!data || typeof data !== 'object') { response.status(502).json({ error: "The account service's answer didn't arrive in full. Try again.", code: 'BAD_GATEWAY' }); return; }
    response.status(upstream.status).json(data);
    return;
  }
  const { code, message, ...details } = data ?? {};
  // A wrong admin token is this server's setup, not the owner's doing.
  if (upstream.status === 401) { response.status(503).json({ error: 'The admin token is wrong: THEMEBOT_CLOUD_ADMIN_TOKEN must match the Cloud’s ADMIN_TOKEN.', code: 'ADMIN_TOKEN_WRONG' }); return; }
  // The Cloud's catch-all 404 ("Not found.") means the route isn't there yet (an older Cloud), not "no such customer".
  if (upstream.status === 404 && message === 'Not found.') { response.status(404).json({ error: 'This part of the admin console needs a newer account service.', code: 'ADMIN_NOT_READY' }); return; }
  response.status(upstream.status).json({ ...details, error: typeof message === 'string' ? message : `The account service answered ${upstream.status}.`, code: typeof code === 'string' ? code : 'ERROR' });
}

export function createAdminRouter() {
  const router = Router();
  const proxy = async (request: Request, response: Response) => {
    const path = pathOf(request);
    const token = hostedConfig.adminToken;
    if (!token) { response.status(503).json({ error: 'The admin console is not set up yet: admin token not configured (THEMEBOT_CLOUD_ADMIN_TOKEN on the web app server).', code: 'ADMIN_NOT_CONFIGURED' }); return; }
    if (!hostedConfig.cloudUrl) { response.status(503).json({ error: 'The account service address is not configured.', code: 'NOT_CONFIGURED' }); return; }
    const body = bodyFor(request, path);
    const owner = currentAccount(response)?.email;
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(`${hostedConfig.cloudUrl}/v1/admin${path}${forwardQuery(request.query)}`, {
        method: request.method,
        headers: {
          Authorization: `Bearer ${token}`,
          // The Cloud's audit actor. Left out rather than empty (an empty one is a 400 there).
          ...(owner ? { 'X-Admin-Email': owner } : {}),
          Accept: 'application/json, text/csv',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      response.status(timedOut ? 504 : 503).json({ error: timedOut ? 'The account service took too long to answer. Try again.' : "Manasites can't reach its account service right now. Try again in a moment.", code: timedOut ? 'TIMEOUT' : 'OFFLINE' });
      return;
    }
    // A saved sign-up mode or welcome amount shows on the sign-in page at once.
    if (path === '/settings' && request.method === 'POST' && upstream.ok) forgetSignupInfo();
    await relay(upstream, response, path);
  };
  // Order matters: signed in → owner → same origin (writes) → proxy. Unlisted paths fall through.
  const listed = (request: Request, _response: Response, next: NextFunction) => {
    const path = pathOf(request);
    next(ROUTES.some(([method, pattern]) => method === request.method && pattern.test(path)) ? undefined : 'router');
  };
  router.use(listed, requireHostedAccount, requireOwner, requireSameOrigin, (request, response, next) => { proxy(request, response).catch(next); });
  return router;
}
