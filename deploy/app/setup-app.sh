#!/usr/bin/env bash
# Manasites web app + landing page: one-time server setup (safe to run again). Run as root ON THE
# SERVER, after deploy/setup-server.sh (the Cloud's setup) has run once:
#
#   DOMAIN=getvibeport.com OWNER_EMAILS=you@example.com bash setup-app.sh
#
#   OWNER_EMAILS: the accounts that see the Usage page (AI cost of every build and call). Optional;
#   kept when already set.
#
# Expects this layout next to it (deploy-app.sh --setup uploads it):  app/setup-app.sh,
# app/vibeport-app.service, app/sites.caddy, Caddyfile (the main one, with the sites import).
#
# What it does:
#   * installs PostgreSQL (the app's database) and build tools (one native module compiles on install)
#   * a system user "vibeport-app" that runs the app, separate from the Cloud's "themebot" user
#   * folders: /opt/vibeport-app (code), /opt/vibeport-site (landing page), /var/lib/vibeport-app (data)
#   * /etc/vibeport-app/app.env with fresh secrets (only when it does not exist yet — never rotated here)
#   * the shared app↔Cloud service token in both env files, web sign-up settings in the Cloud's env
#   * Caddy: Cloud moves to api.$DOMAIN; landing page on $DOMAIN (+ www); web app on app.$DOMAIN
#   * the systemd unit (started by deploy-app.sh once code is in place)
set -euo pipefail

die() { echo "ERROR: $*" >&2; exit 1; }
note() { echo "  ✓ $*"; }
[[ $EUID -eq 0 ]] || die "run as root"
DOMAIN="${DOMAIN:-}"
[[ "$DOMAIN" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]] || die "set DOMAIN, e.g. DOMAIN=getvibeport.com"
HERE="$(cd "$(dirname "$0")" && pwd)"
for file in "$HERE/vibeport-app.service" "$HERE/sites.caddy" "$HERE/../Caddyfile"; do [[ -f "$file" ]] || die "missing $file"; done
[[ -f /etc/themebot-cloud/cloud.env ]] || die "run deploy/setup-server.sh first (no /etc/themebot-cloud/cloud.env)"

APP_USER=vibeport-app
APP_ENV=/etc/vibeport-app/app.env
CLOUD_ENV=/etc/themebot-cloud/cloud.env
export DEBIAN_FRONTEND=noninteractive

echo "== packages"
apt-get update -q >/dev/null
apt-get install -y -q postgresql build-essential python3 openssl >/dev/null
systemctl enable --now postgresql >/dev/null
note "PostgreSQL $(runuser -u postgres -- psql -tAc 'SHOW server_version' | cut -d' ' -f1), build tools"

echo "== user and folders"
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir /var/lib/vibeport-app/home --no-create-home --shell /usr/sbin/nologin "$APP_USER"
fi
install -d -o root -g root -m 0755 /opt/vibeport-app /opt/vibeport-app/releases /opt/vibeport-app/browsers /opt/vibeport-site /opt/vibeport-site/releases
install -d -o "$APP_USER" -g "$APP_USER" -m 0750 /var/lib/vibeport-app /var/lib/vibeport-app/data /var/lib/vibeport-app/builds /var/lib/vibeport-app/home
install -d -o root -g "$APP_USER" -m 0750 /etc/vibeport-app
note "user $APP_USER; /opt/vibeport-app, /opt/vibeport-site, /var/lib/vibeport-app"

# set_env FILE NAME VALUE — replace the line NAME=… or append it (values here never contain '|').
set_env() {
  local file="$1" name="$2" value="$3"
  if grep -q "^${name}=" "$file"; then sed -i "s|^${name}=.*|${name}=${value}|" "$file"; else printf '%s=%s\n' "$name" "$value" >> "$file"; fi
}
env_value() { grep -E "^$2=" "$1" 2>/dev/null | tail -1 | cut -d= -f2- || true; }

echo "== shared service token (app ↔ Cloud) and web sign-up settings"
token="$(env_value "$CLOUD_ENV" HOSTED_SERVICE_TOKEN)"
if [[ ${#token} -lt 32 ]]; then token="$(openssl rand -hex 32)"; set_env "$CLOUD_ENV" HOSTED_SERVICE_TOKEN "$token"; note "new HOSTED_SERVICE_TOKEN in $CLOUD_ENV"; else note "HOSTED_SERVICE_TOKEN already set"; fi
[[ -n "$(env_value "$CLOUD_ENV" CLOUD_WEB_SIGNUP)" ]] || set_env "$CLOUD_ENV" CLOUD_WEB_SIGNUP open
[[ -n "$(env_value "$CLOUD_ENV" CLOUD_SIGNUP_CREDITS_USD)" ]] || set_env "$CLOUD_ENV" CLOUD_SIGNUP_CREDITS_USD 0
[[ -n "$(env_value "$CLOUD_ENV" CLOUD_CREDIT_MARKUP)" ]] || set_env "$CLOUD_ENV" CLOUD_CREDIT_MARKUP 2
note "web sign-up: $(env_value "$CLOUD_ENV" CLOUD_WEB_SIGNUP), sign-up credits \$$(env_value "$CLOUD_ENV" CLOUD_SIGNUP_CREDITS_USD), markup ×$(env_value "$CLOUD_ENV" CLOUD_CREDIT_MARKUP)"

echo "== app settings ($APP_ENV)"
if [[ ! -f "$APP_ENV" ]]; then
  db_pass="$(openssl rand -hex 24)"
  umask 027
  cat > "$APP_ENV" <<EOF
# Manasites web app settings + secrets. Written by setup-app.sh on $(date -u +%F). root:$APP_USER 0640.
# BACK THIS FILE UP (password manager): APP_ENCRYPTION_KEY unlocks every saved store key.
APP_URL=https://app.$DOMAIN
DATABASE_URL=postgres://vibeport:$db_pass@127.0.0.1:5432/vibeport
APP_ENCRYPTION_KEY=$(openssl rand -base64 32)
SESSION_SECRET=$(openssl rand -hex 32)
API_KEY_PEPPER=$(openssl rand -hex 32)
THEMEBOT_CLOUD_URL=https://api.$DOMAIN
THEMEBOT_HOSTED_SERVICE_TOKEN=$token
# Manasites' own Anthropic key: hosted builds bill to it. Empty = builds refuse to start.
THEMEBOT_ENGINE_API_KEY=
THEMEBOT_HOSTED_BUDGET_USD=10
THEMEBOT_DATA_DIR=/var/lib/vibeport-app/data
FACTORY_WORKSPACE_ROOT=/var/lib/vibeport-app/builds
FACTORY_CONCURRENCY=1
PLAYWRIGHT_BROWSERS_PATH=/opt/vibeport-app/browsers
HOME=/var/lib/vibeport-app/home
EOF
  chown root:"$APP_USER" "$APP_ENV"; chmod 0640 "$APP_ENV"
  note "written with fresh secrets"
else
  set_env "$APP_ENV" THEMEBOT_HOSTED_SERVICE_TOKEN "$token"
  note "kept (service token synced)"
fi

echo "== usage page and spend limits"
# Who sees the owner's Usage page, and the starting spend limits (the Usage page can change them).
if [[ -n "${OWNER_EMAILS:-}" ]]; then set_env "$APP_ENV" THEMEBOT_ADMIN_EMAILS "$OWNER_EMAILS"; fi
[[ -n "$(env_value "$APP_ENV" THEMEBOT_AI_DAILY_CAP_USD)" ]] || set_env "$APP_ENV" THEMEBOT_AI_DAILY_CAP_USD 20
[[ -n "$(env_value "$APP_ENV" THEMEBOT_AI_MONTHLY_CAP_USD)" ]] || set_env "$APP_ENV" THEMEBOT_AI_MONTHLY_CAP_USD 100
note "owners: $(env_value "$APP_ENV" THEMEBOT_ADMIN_EMAILS | sed 's/^$/(none yet — set OWNER_EMAILS)/'); limits \$$(env_value "$APP_ENV" THEMEBOT_AI_DAILY_CAP_USD)/day, \$$(env_value "$APP_ENV" THEMEBOT_AI_MONTHLY_CAP_USD)/month"

echo "== database"
db_pass="$(env_value "$APP_ENV" DATABASE_URL | sed -E 's|^postgres://vibeport:([^@]*)@.*|\1|')"
[[ "$db_pass" =~ ^[0-9a-f]{16,}$ ]] || die "cannot read the database password from DATABASE_URL in $APP_ENV"
runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q <<SQL >/dev/null
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'vibeport') THEN CREATE ROLE vibeport LOGIN; END IF;
END \$\$;
ALTER ROLE vibeport WITH LOGIN PASSWORD '$db_pass';
SQL
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'vibeport'" | grep -q 1; then
  runuser -u postgres -- createdb -O vibeport vibeport
fi
note "database vibeport (owner vibeport), local connections only"

echo "== systemd"
sed 's/\r$//' "$HERE/vibeport-app.service" > /etc/systemd/system/vibeport-app.service
chmod 0644 /etc/systemd/system/vibeport-app.service
systemctl daemon-reload
systemctl enable vibeport-app >/dev/null 2>&1
note "vibeport-app.service installed (deploy-app.sh starts it)"

echo "== Caddy"
acme_email="$(env_value /etc/caddy/themebot.env ACME_EMAIL)"
[[ -n "$acme_email" ]] || die "no ACME_EMAIL in /etc/caddy/themebot.env (run setup-server.sh first)"
install -d -o root -g root -m 0755 /etc/caddy/sites
sites_new="$(mktemp)"; main_new="$(mktemp)"
sed -e 's/\r$//' -e "s/@DOMAIN@/$DOMAIN/g" "$HERE/sites.caddy" > "$sites_new"
sed 's/\r$//' "$HERE/../Caddyfile" > "$main_new"
# Validate the combined config before anything is replaced.
check_dir="$(mktemp -d)"; cp "$main_new" "$check_dir/Caddyfile"; install -d "$check_dir/sites"; cp "$sites_new" "$check_dir/sites/vibeport.caddy"
sed -i "s|import /etc/caddy/sites/\*.caddy|import $check_dir/sites/*.caddy|" "$check_dir/Caddyfile"
chmod -R a+rX "$check_dir"
if ! runuser -u caddy -- env CLOUD_DOMAIN="api.$DOMAIN" ACME_EMAIL="$acme_email" caddy validate --adapter caddyfile --config "$check_dir/Caddyfile" >/dev/null 2>"$check_dir/err"; then
  cat "$check_dir/err" >&2; die "the new Caddy config does not validate; nothing was changed"
fi
install -m 0644 "$sites_new" /etc/caddy/sites/vibeport.caddy
install -m 0644 "$main_new" /etc/caddy/Caddyfile
printf '# Written by ThemeBot setup — read by the caddy service (caddy.service.d/themebot.conf).\nCLOUD_DOMAIN=%s\nACME_EMAIL=%s\n' "api.$DOMAIN" "$acme_email" > /etc/caddy/themebot.env
chmod 0644 /etc/caddy/themebot.env
rm -rf "$check_dir" "$sites_new" "$main_new"
systemctl restart caddy
note "Caddy: https://$DOMAIN (+ www), https://app.$DOMAIN, Cloud on https://api.$DOMAIN"

echo
echo "Done. Next, from your PC: deploy the Cloud (deploy/deploy.sh), then deploy/app/deploy-app.sh."
echo "Back up $APP_ENV and $CLOUD_ENV into the password manager."
