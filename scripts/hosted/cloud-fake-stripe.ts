// DEV ONLY — the local demo's Cloud in Stripe test mode, with no Stripe account and no network:
// `HOSTED_DEV_FAKE_STRIPE=1 npm run hosted:dev` starts this instead of cloud/src/index.ts.
//
// It is the normal Cloud (createCloud) with the test suite's fake Stripe API (cloud/tests/fake-stripe.ts)
// and its fake test key, so the pilot screens can be clicked through: the test-mode note, Add credits,
// "Save this card", auto-recharge, "Manage billing" and the "Test" marks. The pilot guards are on
// (presets $10 and $25, at most $25 a top-up, $50 of test credits per account).
//
// Stripe's pages are stand-ins on this server: /dev/fake-checkout/<session> ("Pay" or "Cancel", then back
// to the app like Stripe) and /dev/fake-portal/<session> (a "Return" link). Refuses to run in production.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createCloud } from '../../cloud/src/app';
import { loadConfig } from '../../cloud/src/config';
import { FakeStripe, PILOT_ENV, type Obj } from '../../cloud/tests/fake-stripe';

if (process.env.NODE_ENV === 'production') { console.error('cloud-fake-stripe is for local demos only.'); process.exit(1); }
for (const [name, value] of Object.entries(PILOT_ENV)) process.env[name] = value;

const config = loadConfig();
const fake = new FakeStripe();
// Ids unique per run: the demo database outlives this process (Stripe ids never repeat).
const run = randomBytes(3).toString('hex');
let count = 0;
fake.next = (prefix: string) => { count += 1; return `${prefix}_${run}${count}`; };
const local = `http://${config.host}:${config.port}`;

const cloud = createCloud({
  config,
  // Stripe's own pages become the stand-ins below.
  stripeFetch: async (input, init) => {
    const response = await fake.fetch(input, init);
    const path = new URL(input).pathname;
    if (!response.ok || !(path === '/v1/checkout/sessions' || path === '/v1/billing_portal/sessions') || (init?.method ?? 'GET') !== 'POST') return response;
    const json = await response.json() as Obj;
    json.url = `${local}/dev/${path === '/v1/checkout/sessions' ? 'fake-checkout' : 'fake-portal'}/${json.id}`;
    return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } });
  },
});

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const page = (title: string, body: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
<body style="font:15px/1.5 system-ui,sans-serif;max-width:460px;margin:48px auto;padding:0 16px;color:#191B24">
<p style="background:#fff4d6;border:1px solid #e8c45c;border-radius:10px;padding:10px 12px;font-size:13px"><b>Local demo:</b> a stand-in for Stripe's page. No card, no network, no money.</p>
<h1 style="font-size:22px">${escape(title)}</h1>${body}</body>`;

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', local);
  const match = /^\/dev\/(fake-checkout|fake-portal)\/([A-Za-z0-9_]+)(\/(pay|cancel))?$/.exec(url.pathname);
  if (!match) { cloud.app(request, response); return; }
  const [, kind, id, , action] = match;
  const send = (status: number, html: string) => response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  if (kind === 'fake-portal') {
    const portal = fake.portalSessions.find((entry) => entry.id === id);
    if (!portal) { send(404, page('Not found', '')); return; }
    send(200, page('Billing (stand-in)', `<p>Stripe's customer portal shows invoices, the saved card and plans here.</p><p><a href="${escape(String(portal.return_url))}">Return to Manasites</a></p>`));
    return;
  }
  const session = fake.sessions.get(id);
  if (!session) { send(404, page('Not found', '')); return; }
  const fields = session.created_with as Record<string, string>;
  if (request.method === 'POST' && action === 'pay') {
    if (session.payment_status !== 'paid') fake.pay(id);
    response.writeHead(303, { Location: String(fields.success_url).replace('{CHECKOUT_SESSION_ID}', id) }).end();
    return;
  }
  if (request.method === 'POST' && action === 'cancel') { response.writeHead(303, { Location: String(fields.cancel_url) }).end(); return; }
  const amount = (Number(session.amount_total ?? 0) / 100).toFixed(2);
  const saving = fields['payment_intent_data[setup_future_usage]'] === 'off_session';
  send(200, page(`Pay $${amount}`, `<p>${escape(String(fields['line_items[0][price_data][product_data][name]'] ?? 'Manasites'))}${saving ? ' · the card is saved for auto-recharge' : ''}</p>
<p>Test card 4242 4242 4242 4242 · any future date · any CVC</p>
<form method="post" action="/dev/fake-checkout/${id}/pay" style="display:inline"><button style="font:inherit;padding:10px 18px;border-radius:10px;border:0;background:#4055E8;color:#fff">Pay $${amount}</button></form>
<form method="post" action="/dev/fake-checkout/${id}/cancel" style="display:inline;margin-left:8px"><button style="font:inherit;padding:10px 18px;border-radius:10px">Cancel</button></form>`));
});

server.listen(config.port, config.host, () => {
  console.log(`Manasites Cloud (fake Stripe, test mode) listening on ${local}`);
  if (!config.mail.resendApiKey) console.log('RESEND_API_KEY not set: sign-in codes are printed here instead of emailed');
});
const stop = () => { server.close(() => { cloud.close(); process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
