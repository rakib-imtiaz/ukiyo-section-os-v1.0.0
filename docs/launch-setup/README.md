# Launch setup — records

Everything set up so far to put Vibeport (ThemeBot) online. It's kept here so it can be reported on later.
**No passwords or API keys are written in this folder.** Those live in the password manager or on the
server.

| File | What's in it |
|---|---|
| [01-name-and-domain.md](01-name-and-domain.md) | Why the name is Vibeport, how getvibeport.com was claimed, renewal dates |
| [02-dns.md](02-dns.md) | Every DNS record on getvibeport.com, what it's for, how to check it |
| [03-email-resend.md](03-email-resend.md) | The sign-in email service (Resend): account, domain, records, key |
| [04-server.md](04-server.md) | The server (Hostinger VPS): what's installed and what's not yet running |
| [05-next-steps.md](05-next-steps.md) | Moved to the shared checklist [`TODO.md`](../../TODO.md) |
| [06-deploy.md](06-deploy.md) | What was deployed, where it lives on the server, how to update or roll back |
| [07-cost-tracking.md](07-cost-tracking.md) | The owner's Usage page: AI cost of every build and call, charges, margin, spend limits |
| [08-stripe.md](08-stripe.md) | Card payments with Stripe: settings, catalog, webhook events, test purchase on this PC, going live |
| [10-credit-terms-draft.md](10-credit-terms-draft.md) | DRAFT credit terms, checkout consent text, confirmation email and receipt settings, with questions for a lawyer |

Related:
- Day-by-day decisions: [../PROJECT-LOG.md](../PROJECT-LOG.md)
- How the online version works (technical): [../HOSTED.md](../HOSTED.md)
- Server install kit: [../../deploy/README.md](../../deploy/README.md)
- Visual explainer of both versions: `_deliverables/2026-10-16_how-it-works/How-ThemeBot-Works.html`

## Timeline

| Date | What happened |
|---|---|
| 2026-10-13 | Server rented (Hostinger KVM 2) |
| 2026-10-14 | Server set up: HTTPS, firewall, Node.js, backups. The Cloud app isn't started yet |
| 2026-10-14 | Online version (web app) built and tested on this PC; landing page and price proposal made |
| 2026-10-16 | Name chosen: **Vibeport**. Domain **getvibeport.com** claimed (free for year 1) |
| 2026-10-16 | DNS pointed at the server (`getvibeport.com`, `app.`, `api.`) |
| 2026-10-16 | Resend email account created; getvibeport.com added; email DNS records added; **Verified** |
| 2026-10-16 | **DEPLOYED** (owner said "deploy"): landing page, web app and Cloud live on getvibeport.com |
| 2026-10-16 | Owner signed in on app.getvibeport.com (email code arrived); $20 of test credits added by admin |
| 2026-10-20 | Anthropic API key added to the web app on the server; test request answered (cost < $0.001) |

## Status at a glance (2026-10-16, after the deploy)

| Piece | Status |
|---|---|
| Domain getvibeport.com | ✅ Active, paid until 2027-10-16 |
| DNS → server | ✅ Done, resolving worldwide |
| Email sending domain (Resend) | ✅ Verified; the Cloud sends sign-in codes from login@getvibeport.com |
| Landing page — https://getvibeport.com | ✅ **Live** (renamed to Vibeport; buttons go to the web app) |
| Web app — https://app.getvibeport.com | ✅ **Live**: sign-in page loads (first real email-code sign-in still to be tested by the owner). Builds can't run yet (no AI key, $0 credits) |
| Cloud — https://api.getvibeport.com | ✅ **Live** (moved from the temporary server name) |
| Build sandboxes (needed before strangers build) | ❌ Not built |
| Payments (Lemon Squeezy) | ❌ Not set up |
| AI key for builds | ✅ Set on the server 2026-10-20; a test request from the server answered. A private copy is kept on the owner's PC, outside every project folder |

**Safe state:** anyone can sign up and look around, but new accounts get $0 of credits, so only accounts
given credits by hand can start a build. So far that's the owner, with $20 of test credits.
