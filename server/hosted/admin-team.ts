// /api/hosted/admin/team — Admin → Settings → Team (super admin only; anyone else gets the
// unknown-route answer). The admins: people who see only Purchases, Invite codes and Build stores
// (roles.ts). Stored in the app settings row 'hosted_staff_emails', one history line per change.
//
//   GET    /          { superAdmins, admins, history, pages }
//   POST   /          { email }  add an admin (422 not an email / a super admin, 409 already on the list)
//   DELETE /:email    remove an admin from the Team list (404 not on it, 422 set on the server)
import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireOwner } from './routes';
import { TeamError, addAdmin, removeAdmin, teamView } from './roles';
import { currentAccount, requireHostedAccount, requireSameOrigin } from './session';

type AsyncHandler = (request: Request, response: Response) => Promise<unknown>;
const handle = (handler: AsyncHandler) => (request: Request, response: Response, next: NextFunction) => {
  handler(request, response).catch((error) => {
    if (error instanceof TeamError) { response.status(error.status).json({ error: error.message, code: error.code }); return; }
    next(error);
  });
};

export function createAdminTeamRouter() {
  const router = Router();
  router.use(requireHostedAccount, requireOwner, requireSameOrigin, (_request, response, next) => { response.setHeader('Cache-Control', 'no-store'); next(); });
  const who = (response: Response) => currentAccount(response)?.email ?? null;

  router.get('/', handle(async (_request, response) => { response.json(await teamView()); }));
  router.post('/', handle(async (request, response) => {
    await addAdmin(request.body?.email, who(response));
    response.status(201).json(await teamView());
  }));
  router.delete('/:email', handle(async (request, response) => {
    await removeAdmin(String(request.params.email ?? ''), who(response));
    response.json(await teamView());
  }));
  return router;
}
