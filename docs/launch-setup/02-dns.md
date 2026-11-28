# 02 — DNS records on getvibeport.com

**Where to edit:** Hostinger → Domains → getvibeport.com → DNS / Nameservers → DNS records.
**Server address (VPS):** 179.197.243.215.

## All records (as of 2026-10-16)

| Type | Name | Points to / value | TTL | What it's for |
|---|---|---|---|---|
| A | `@` (getvibeport.com) | 179.197.243.215 | 300 | Landing page |
| CNAME | `www` | getvibeport.com | 300 | www.getvibeport.com → same landing page |
| A | `app` | 179.197.243.215 | 300 | Web app: sign in, build, download the theme (connecting a store is optional) |
| A | `api` | 179.197.243.215 | 300 | ThemeBot Cloud: accounts, credits, sign-in codes; desktop apps connect here |
| TXT | `resend._domainkey` | `p=MIGfMA0…wIDAQAB` (DKIM key from Resend) | 3600 | Proves emails really come from us |
| CNAME | `send` | send.forge.rmta.net | 3600 | Email sending (Resend) |
| CNAME | `rsend` | rsend.forge.rmta.net | 3600 | Email sending (Resend) |
| TXT | `_dmarc` | `v=DMARC1; p=none;` | 3600 | Email policy: report only, block nothing yet |

The full DKIM value is shown in Resend → Domains → getvibeport.com. It's public by design, not a secret.

**Replaced:** the domain first pointed at Hostinger's parking page (A `@` → 2.57.91.91). That
record was replaced on 2026-10-16.

**Not added on purpose:** Resend's "receiving" MX record (`@` → inbound-smtp.us-east-1.amazonaws.com).
It would send all mail for @getvibeport.com into Resend. Decide first how support email should work
(see 05-next-steps.md).

## What answers today

DNS points at the server, but the server doesn't serve these names yet. The live sites go up only with
an explicit "deploy". Until then, opening getvibeport.com shows a connection error. That's expected.

## How to check

```powershell
Resolve-DnsName getvibeport.com -Server 8.8.8.8
Resolve-DnsName app.getvibeport.com -Server 8.8.8.8
Resolve-DnsName api.getvibeport.com -Server 8.8.8.8
Resolve-DnsName resend._domainkey.getvibeport.com -Type TXT -Server 8.8.8.8
```

All of them answered correctly within minutes of being added (checked 2026-10-16).

## Later changes (when deploying)

- **TTL:** short TTLs (300 s) make changes take effect fast during setup. After launch, they can go up to 3600.
- **Moving the Cloud from the temporary server name:** the Cloud's HTTPS setting (`CLOUD_DOMAIN` in
  `/etc/caddy/themebot.env`) moves from `srv2059747.hstgr.cloud` to `api.getvibeport.com`. Desktop
  installers are then rebuilt with `THEMEBOT_CLOUD_URL=https://api.getvibeport.com`.
