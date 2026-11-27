# 04 — The server (Hostinger VPS)

| | |
|---|---|
| Provider / plan | Hostinger **KVM 2**: 2 CPU, 8 GB RAM, 100 GB disk |
| Billing | Monthly: $13.99 the first month, then $24.49/month |
| Server name | srv2059747.hstgr.cloud (temporary; moving to the getvibeport.com names) |
| IP address | 179.197.243.215 |
| System | Ubuntu 24.04 LTS |
| Rented | 2026-10-13 |

## What's installed (2026-10-14, by `deploy/setup-server.sh`)

- **Caddy**: the HTTPS front door. It gets free Let's Encrypt certificates and renews them by itself.
- **Firewall**: only ports 22 (SSH), 80 and 443 (web) are open.
- **Node.js 24**, which runs the apps.
- **Automatic security updates** every day.
- **Nightly database backup** timer.
- A separate system user, `themebot`, that runs the app.
- **Secrets file:** `/etc/themebot-cloud/cloud.env` holds the signing key, the admin token and the
  pepper. **⚠ Copy it into the password manager.** If the server is lost without it, every installed
  desktop app is locked out. Never put it in GitHub.

## What runs on it now (deployed 2026-10-16)

| Piece | Address | Runs as | Where on the server |
|---|---|---|---|
| Landing page | https://getvibeport.com (www → redirect) | Caddy serves the files | `/opt/vibeport-site/current` |
| Web app | https://app.getvibeport.com | service `vibeport-app`, user `vibeport-app`, 127.0.0.1:8797 | code `/opt/vibeport-app/current`, data `/var/lib/vibeport-app`, settings `/etc/vibeport-app/app.env` |
| Database for the web app | (local only) | PostgreSQL 16, database `vibeport` | — |
| ThemeBot Cloud | https://api.getvibeport.com | service `themebot-cloud`, user `themebot`, 127.0.0.1:8800 | `/opt/themebot-cloud/current`, data `/var/lib/themebot-cloud`, settings `/etc/themebot-cloud/cloud.env` |
| HTTPS front door | all of the above | Caddy | `/etc/caddy/Caddyfile` + `/etc/caddy/sites/vibeport.caddy` |

The web app runs as its own user and can't read the Cloud's files or secrets. Builds will run inside it,
so this matters.

**Two secret files to back up** (password manager): `/etc/themebot-cloud/cloud.env` and
`/etc/vibeport-app/app.env`. The second holds the key that unlocks every saved store key.

## Not done yet

| Piece | Status |
|---|---|
| Build sandboxes (a sealed box per customer build) | Not built. **Needed before strangers can run builds** |
| AI key for builds (`THEMEBOT_ENGINE_API_KEY` in app.env) | ✅ Set 2026-10-20 |
| Payments | Lemon Squeezy not connected |

## Rules we follow

- Nothing goes live without an explicit "deploy" from the owner, for each launch.
- No API keys or passwords in the repo or in these documents.
- The server is checked before any change (Hostinger API / SSH).
