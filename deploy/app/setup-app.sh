#!/usr/bin/env bash
# Manasites web app + landing page: one-time server setup (safe to run again). Run as root ON THE
# SERVER, after deploy/setup-server.sh (the Cloud's setup) has run once:
#
#   DOMAIN=getvibeport.com OWNER_EMAILS=you@example.com SERVER_LAYOUT=old bash setup-app.sh
#
#   OWNER_EMAILS: the accounts that see the Usage page (AI cost of every build and call). Optional;
#   kept when already set.
#   SERVER_LAYOUT: old (default) | new. Which names the server uses (see deploy/RENAME-SERVER.md):
#     old  user/service vibeport-app, /opt|/etc|/var/lib/vibeport-app, /opt/vibeport-site,
#          database + role vibeport, the Cloud's settings in /etc/themebot-cloud, /etc/caddy/themebot.env
#     new  user/service manasites-app, /opt|/etc|/var/lib/manasites-app, /opt/manasites-site,
#          database + role manasites, /etc/manasites-cloud, /etc/caddy/manasites.env
#
# Expects this layout next to it (deploy-app.sh --setup uploads it):  app/setup-app.sh,
# app/vibeport-app.service + app/manasites-app.service, app/sites.caddy, Caddyfile (the main one,
# with the sites import).
#
# What it does:
#   * installs PostgreSQL (the app's database) and build tools (one native module compiles on install)
#   * a system user (manasites-app / vibeport-app) that runs the app, separate from the Cloud's user
#   * folders: /opt/<app> (code), /opt/<site> (landing page), /var/lib/<app> (data)
#   * /etc/<app>/app.env with fresh secrets (only when it does not exist yet — never rotated here).
#     Settings are written with their MANASITES_* names; an old THEMEBOT_* line in an existing file
#     is kept and updated too, so a release from before the rename reads the same value.
#   * the shared app↔Cloud service token in both env files, web sign-up settings in the Cloud's env
#   * Caddy: Cloud moves to api.$DOMAIN; landing page on $DOMAIN (+ www); web app on app.$DOMAIN
#   * the systemd unit (started by deploy-app.sh once code is in place)
set -euo pipefail

die() { echo "ERROR: $*" >&2; exit 1; }
note() { echo "  ✓ $*"; }
[[ $EUID -eq 0 ]] || die "run as root"
DOMAIN="${DOMAIN:-}"
[[ "$DOMAIN" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]] || die "set DOMAIN, e.g. DOMAIN=getvibeport.com"
SERVER_LAYOUT="${SERVER_LAYOUT:-old}"
case "$SERVER_LAYOUT" in
  old) APP_NAME=vibeport-app; SITE_DIR=/opt/vibeport-site; CLOUD_NAME=themebot-cloud; DB_NAME=vibeport; CADDY_ENV=/etc/caddy/themebot.env ;;
  new) APP_NAME=manasites-app; SITE_DIR=/opt/manasites-site; CLOUD_NAME=manasites-cloud; DB_NAME=manasites; CADDY_ENV=/etc/caddy/manasites.env ;;
  *) die "SERVER_LAYOUT must be old or new (got: $SERVER_LAYOUT)" ;;
esac
# The database role has the database's name (vibeport or manasites).
DB_ROLE="$DB_NAME"
HERE="$(cd "$(dirname "$0")" && pwd)"
UNIT_FILE="$HERE/$APP_NAME.service"
for file in "$UNIT_FILE" "$HERE/sites.caddy" "$HERE/../Caddyfile"; do [[ -f "$file" ]] || die "missing $file"; done
CLOUD_ENV="/etc/$CLOUD_NAME/cloud.env"
[[ -f "$CLOUD_ENV" ]] || die "run deploy/setup-server.sh first (SERVER_LAYOUT=$SERVER_LAYOUT; no $CLOUD_ENV)"

APP_USER="$APP_NAME"
APP_DIR="/opt/$APP_NAME"
DATA_DIR="/var/lib/$APP_NAME"
CONF_DIR="/etc/$APP_NAME"
APP_ENV="$CONF_DIR/app.env"
export DEBIAN_FRONTEND=noninteractive

echo "== layout: $SERVER_LAYOUT ($APP_NAME, $SITE_DIR, database $DB_NAME)"

echo "== packages"
apt-get update -q >/dev/null
apt-get install -y -q postgresql build-essential python3 openssl >/dev/null
systemctl enable --now postgresql >/dev/null
note "PostgreSQL $(runuser -u postgres -- psql -tAc 'SHOW server_version' | cut -d' ' -f1), build tools"

echo "== user and folders"
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir "$DATA_DIR/home" --no-create-home --shell /usr/sbin/nologin "$APP_USER"
fi
install -d -o root -g root -m 0755 "$APP_DIR" "$APP_DIR/releases" "$APP_DIR/browsers" "$SITE_DIR" "$SITE_DIR/releases"
install -d -o "$APP_USER" -g "$APP_USER" -m 0750 "$DATA_DIR" "$DATA_DIR/data" "$DATA_DIR/builds" "$DATA_DIR/home"
install -d -o root -g "$APP_USER" -m 0750 "$CONF_DIR"
note "user $APP_USER; $APP_DIR, $SITE_DIR, $DATA_DIR"

# set_env FILE NAME VALUE — replace the line NAME=… or append it (values here never contain '|').
set_env() {
  local file="$1" name="$2" value="$3"
  if grep -q "^${name}=" "$file"; then sed -i "s|^${name}=.*|${name}=${value}|" "$file"; else printf '%s=%s\n' "$name" "$value" >> "$file"; fi
}
env_value() { grep -E "^$2=" "$1" 2>/dev/null | tail -1 | cut -d= -f2- || true; }
# set_setting FILE SUFFIX VALUE — writes MANASITES_<SUFFIX>; an existing THEMEBOT_<SUFFIX> line gets the
# same value (a release from before the rename only reads the old name).
set_setting() {
  set_env "$1" "MANASITES_$2" "$3"
  if grep -q "^THEMEBOT_$2=" "$1"; then set_env "$1" "THEMEBOT_$2" "$3"; fi
}
# setting FILE SUFFIX — the value the app sees: MANASITES_<SUFFIX> when that line exists, else the old name.
setting() {
  if grep -q "^MANASITES_$2=" "$1" 2>/dev/null; then env_value "$1" "MANASITES_$2"; else env_value "$1" "THEMEBOT_$2"; fi
}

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
DATABASE_URL=postgres://$DB_ROLE:$db_pass@127.0.0.1:5432/$DB_NAME
APP_ENCRYPTION_KEY=$(openssl rand -base64 32)
SESSION_SECRET=$(openssl rand -hex 32)
API_KEY_PEPPER=$(openssl rand -hex 32)
MANASITES_CLOUD_URL=https://api.$DOMAIN
MANASITES_HOSTED_SERVICE_TOKEN=$token
# Manasites' own Anthropic key: hosted builds bill to it. Empty = builds refuse to start.
MANASITES_ENGINE_API_KEY=
MANASITES_HOSTED_BUDGET_USD=10
MANASITES_DATA_DIR=$DATA_DIR/data
FACTORY_WORKSPACE_ROOT=$DATA_DIR/builds
FACTORY_CONCURRENCY=1
PLAYWRIGHT_BROWSERS_PATH=$APP_DIR/browsers
HOME=$DATA_DIR/home
EOF
  chown root:"$APP_USER" "$APP_ENV"; chmod 0640 "$APP_ENV"
  note "written with fresh secrets"
else
  set_setting "$APP_ENV" HOSTED_SERVICE_TOKEN "$token"
  note "kept (service token synced)"
fi

echo "== usage page and spend limits"
# Who sees the owner's Usage page, and the starting spend limits (the Usage page can change them).
if [[ -n "${OWNER_EMAILS:-}" ]]; then set_setting "$APP_ENV" ADMIN_EMAILS "$OWNER_EMAILS"; fi
[[ -n "$(setting "$APP_ENV" AI_DAILY_CAP_USD)" ]] || set_setting "$APP_ENV" AI_DAILY_CAP_USD 20
[[ -n "$(setting "$APP_ENV" AI_MONTHLY_CAP_USD)" ]] || set_setting "$APP_ENV" AI_MONTHLY_CAP_USD 100
note "owners: $(setting "$APP_ENV" ADMIN_EMAILS | sed 's/^$/(none yet — set OWNER_EMAILS)/'); limits \$$(setting "$APP_ENV" AI_DAILY_CAP_USD)/day, \$$(setting "$APP_ENV" AI_MONTHLY_CAP_USD)/month"

echo "== database"
db_url="$(env_value "$APP_ENV" DATABASE_URL)"
db_pass="$(sed -E 's|^postgres://[^:/@]+:([^@]*)@.*|\1|' <<<"$db_url")"
url_role="$(sed -E 's|^postgres://([^:/@]+):.*|\1|' <<<"$db_url")"
url_db="$(sed -E 's|^.*/([^/?]+)(\?.*)?$|\1|' <<<"$db_url")"
[[ "$db_pass" =~ ^[0-9a-f]{16,}$ ]] || die "cannot read the database password from DATABASE_URL in $APP_ENV"
[[ "$url_role" == "$DB_ROLE" && "$url_db" == "$DB_NAME" ]] || die "DATABASE_URL in $APP_ENV names role '$url_role' and database '$url_db', but layout $SERVER_LAYOUT expects $DB_ROLE / $DB_NAME"
runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q <<SQL >/dev/null
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$DB_ROLE') THEN CREATE ROLE $DB_ROLE LOGIN; END IF;
END \$\$;
ALTER ROLE $DB_ROLE WITH LOGIN PASSWORD '$db_pass';
SQL
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1; then
  runuser -u postgres -- createdb -O "$DB_ROLE" "$DB_NAME"
fi
note "database $DB_NAME (owner $DB_ROLE), local connections only"

echo "== systemd"
sed 's/\r$//' "$UNIT_FILE" > "/etc/systemd/system/$APP_NAME.service"
chmod 0644 "/etc/systemd/system/$APP_NAME.service"
systemctl daemon-reload
systemctl enable "$APP_NAME" >/dev/null 2>&1
note "$APP_NAME.service installed (deploy-app.sh starts it)"

echo "== Caddy"
acme_email="$(env_value "$CADDY_ENV" ACME_EMAIL)"
[[ -n "$acme_email" ]] || die "no ACME_EMAIL in $CADDY_ENV (run setup-server.sh first)"
install -d -o root -g root -m 0755 /etc/caddy/sites
sites_new="$(mktemp)"; main_new="$(mktemp)"
sed -e 's/\r$//' -e "s/@DOMAIN@/$DOMAIN/g" -e "s|@SITE_DIR@|$SITE_DIR|g" "$HERE/sites.caddy" > "$sites_new"
sed 's/\r$//' "$HERE/../Caddyfile" > "$main_new"
# Validate the combined config before anything is replaced.
check_dir="$(mktemp -d)"; cp "$main_new" "$check_dir/Caddyfile"; install -d "$check_dir/sites"; cp "$sites_new" "$check_dir/sites/vibeport.caddy"
sed -i "s|import /etc/caddy/sites/\*.caddy|import $check_dir/sites/*.caddy|" "$check_dir/Caddyfile"
chmod -R a+rX "$check_dir"
if ! runuser -u caddy -- env CLOUD_DOMAIN="api.$DOMAIN" ACME_EMAIL="$acme_email" caddy validate --adapter caddyfile --config "$check_dir/Caddyfile" >/dev/null 2>"$check_dir/err"; then
  cat "$check_dir/err" >&2; die "the new Caddy config does not validate; nothing was changed"
fi
# The getvibeport.com/$DOMAIN sites keep the file name vibeport.caddy (the name the server has used).
install -m 0644 "$sites_new" /etc/caddy/sites/vibeport.caddy
install -m 0644 "$main_new" /etc/caddy/Caddyfile
printf '# Written by Manasites setup — read by the caddy service (caddy.service.d/%s.conf).\nCLOUD_DOMAIN=%s\nACME_EMAIL=%s\n' "$(basename "$CADDY_ENV" .env)" "api.$DOMAIN" "$acme_email" > "$CADDY_ENV"
chmod 0644 "$CADDY_ENV"
rm -rf "$check_dir" "$sites_new" "$main_new"
systemctl restart caddy
note "Caddy: https://$DOMAIN (+ www), https://app.$DOMAIN, Cloud on https://api.$DOMAIN"

echo
echo "Done. Next, from your PC: deploy the Cloud (SERVER_LAYOUT=$SERVER_LAYOUT deploy/deploy.sh), then deploy/app/deploy-app.sh."
echo "Back up $APP_ENV and $CLOUD_ENV into the password manager."
