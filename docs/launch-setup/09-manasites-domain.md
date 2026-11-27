# 09 — New name Manasites and the domain manasites.com

**Decision:** on 2026-11-25 the owner confirmed that the app's new name is **Manasites**. It replaces
Vibeport (and the older code name ThemeBot).

## The domain

| Item | Value |
|---|---|
| Domain | `manasites.com` |
| Registrar | GoDaddy, in Patrick's account (the same account holds his other business domains) |
| Bought | 2026-11-25; expires 2028-11-25 |
| Nameservers | GoDaddy's (`ns31` / `ns32.domaincontrol.com`) |
| Where to edit | GoDaddy → Domain Portfolio → manasites.com → DNS → DNS Records |

Only change the manasites.com records in that account. Never touch Patrick's other domains.

## DNS records (as of 2026-11-25)

| Type | Name | Points to / value | TTL | What it's for |
|---|---|---|---|---|
| A | `@` (manasites.com) | 179.197.243.215 | 600 | Landing page |
| CNAME | `www` | manasites.com | 1 hour | www → same landing page (GoDaddy default, kept) |
| A | `app` | 179.197.243.215 | 600 | Web app |
| A | `api` | 179.197.243.215 | 600 | The Cloud: accounts, sign-in, recipe, billing |
| TXT | `_dmarc` | GoDaddy default (`p=quarantine`) | 1 hour | GoDaddy default, not changed |

**Replaced:** the `@` record first pointed at GoDaddy's parking page ("Parked"). It was replaced on
2026-11-25. Checked the same day on Google's DNS (8.8.8.8): all four names answer 179.197.243.215.

## What answers today (since the deploy on 2026-11-26)

| Address | Answer |
|---|---|
| `https://manasites.com` | the Manasites landing page |
| `https://www.manasites.com` | 301 → manasites.com |
| `https://app.manasites.com` | the web app (same app as app.getvibeport.com) |
| `https://api.manasites.com` | the Cloud (same as api.getvibeport.com) |
| `https://getvibeport.com`, `www` | 302 → manasites.com (same path) |
| `https://app.getvibeport.com`, `https://api.getvibeport.com` | unchanged; installed desktop apps and open sessions use them |

Server file: `deploy/app/manasites.caddy` → `/etc/caddy/sites/manasites.caddy`. Deploy record:
`06-deploy.md`.

## Still to do for the switch

1. ~~**Server:** add the four names to Caddy~~ (done 2026-11-26). Later: make the getvibeport.com
   redirect permanent (301) once the name is settled.
2. **Sign-in emails:** add `manasites.com` as a domain in Resend, then add its DKIM, SPF (`send`) and
   DMARC records in GoDaddy. Change `MAIL_FROM` on the server only after Resend shows "verified".
3. **Rename in the code:** landing page, web app, sign-in emails, desktop app name and window title,
   installer name, Stripe product names and the thanks page.
4. **Desktop installers:** rebuild with `THEMEBOT_CLOUD_URL=https://api.manasites.com`. Installers
   that point at api.getvibeport.com keep working while that name stays live.
5. **Stripe:** checkout success/cancel addresses (`STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`) and the
   webhook address `https://api.manasites.com/v1/webhooks/stripe`.
6. **Support email:** for example support@manasites.com (decide how it is received first).
7. **Code signing and the trademark check** use the new name.

## How to check

```powershell
Resolve-DnsName manasites.com -Server 8.8.8.8
Resolve-DnsName app.manasites.com -Server 8.8.8.8
Resolve-DnsName api.manasites.com -Server 8.8.8.8
```
