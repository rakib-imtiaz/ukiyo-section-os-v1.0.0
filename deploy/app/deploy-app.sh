#!/usr/bin/env bash
# Manasites web app + landing page: deploy from your PC (Git Bash / macOS / Linux).
#
#   HOST=<server ip> SSH_KEY=~/.ssh/<key> ./deploy/app/deploy-app.sh [what]
#
#   --setup    upload the server kit and run setup-app.sh (once, or after changing the kit);
#              OWNER_EMAILS=you@example.com sets who sees the Usage page
#   --site     landing page only (site/)
#   --app      web app only (build here, install there, switch, health check, roll back on failure)
#   (none)     --site then --app
#   --status   what is running
#   --logs     last 100 lines of the app's log
#
# DOMAIN defaults to getvibeport.com. Nothing is pushed anywhere else; the server keeps the last 3
# versions of each and switches with a symlink.
#
# SERVER_LAYOUT=old (default) | new picks the names on the server (deploy/RENAME-SERVER.md):
#   old  service vibeport-app, /opt/vibeport-app, /opt/vibeport-site, Cloud service themebot-cloud
#   new  service manasites-app, /opt/manasites-app, /opt/manasites-site, Cloud service manasites-cloud
# Use new only after deploy/rename-server-to-manasites.sh has run on the server.
set -euo pipefail

HOST="${HOST:-}"; SSH_KEY="${SSH_KEY:-}"; DOMAIN="${DOMAIN:-getvibeport.com}"
[[ -n "$HOST" ]] || { echo "set HOST (the server's IP address)"; exit 1; }
SERVER_LAYOUT="${SERVER_LAYOUT:-old}"
case "$SERVER_LAYOUT" in
  old) APP_NAME=vibeport-app; SITE_NAME=vibeport-site; CLOUD_NAME=themebot-cloud ;;
  new) APP_NAME=manasites-app; SITE_NAME=manasites-site; CLOUD_NAME=manasites-cloud ;;
  *) echo "SERVER_LAYOUT must be old or new (got: $SERVER_LAYOUT)"; exit 1 ;;
esac
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=30)
[[ -n "$SSH_KEY" ]] && SSH_OPTS+=(-i "${SSH_KEY/#\~/$HOME}")
remote() { ssh "${SSH_OPTS[@]}" "root@$HOST" "$@"; }
upload() { scp -q "${SSH_OPTS[@]}" "$1" "root@$HOST:$2"; }
STAMP="$(date -u +%Y%m%d-%H%M%S)-$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo nogit)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
say() { echo "== $*"; }
say "server layout: $SERVER_LAYOUT ($APP_NAME, /opt/$SITE_NAME, $CLOUD_NAME)"

do_setup() {
  say "uploading the server kit"
  mkdir -p "$TMP/kit/app"
  cp "$ROOT/deploy/Caddyfile" "$TMP/kit/"
  cp "$ROOT/deploy/app/setup-app.sh" "$ROOT/deploy/app/vibeport-app.service" "$ROOT/deploy/app/manasites-app.service" "$ROOT/deploy/app/sites.caddy" "$TMP/kit/app/"
  tar -C "$TMP/kit" -czf "$TMP/kit.tgz" .
  upload "$TMP/kit.tgz" /tmp/manasites-kit.tgz
  remote "rm -rf /root/manasites-kit && mkdir -p /root/manasites-kit && tar -xzf /tmp/manasites-kit.tgz -C /root/manasites-kit && rm /tmp/manasites-kit.tgz && DOMAIN='$DOMAIN' OWNER_EMAILS='${OWNER_EMAILS:-}' SERVER_LAYOUT='$SERVER_LAYOUT' bash /root/manasites-kit/app/setup-app.sh"
}

do_site() {
  # SITE_DIR picks another folder (for example site-next); the default is site/.
  local dir="${SITE_DIR:-site}"
  [[ -f "$ROOT/$dir/index.html" ]] || { echo "no $dir/index.html"; exit 1; }
  say "landing page: packing $dir/"
  # site/v2 is an old design draft (Vibeport name), kept for reference only: never uploaded.
  # The pages link their CSS and JS as "file?v=dev". The copy that goes up gets this release's stamp
  # instead, so every browser fetches the new files and never mixes a new page with old CSS or JS.
  mkdir -p "$TMP/site"
  tar -C "$ROOT/$dir" --exclude='./v2' -cf - . | tar -C "$TMP/site" -xf -
  find "$TMP/site" -maxdepth 1 \( -name '*.html' -o -name '*.js' \) -exec sed -i "s/?v=dev/?v=$STAMP/g" {} +
  if grep -q '?v=dev' "$TMP/site"/*.html "$TMP/site"/*.js; then echo "  ✗ a ?v=dev tag is left in the pages"; exit 1; fi
  tar -C "$TMP/site" -czf "$TMP/site.tgz" .
  upload "$TMP/site.tgz" "/tmp/$SITE_NAME-$STAMP.tgz"
  remote bash -s -- "$STAMP" "$SITE_NAME" <<'REMOTE'
set -euo pipefail
stamp="$1"; name="$2"; base="/opt/$name"; rel="$base/releases/$stamp"
[[ "$name" =~ ^(vibeport|manasites)-site$ && -d "$base/releases" ]] || { echo "  ✗ $base/releases is missing (wrong SERVER_LAYOUT?)"; exit 1; }
mkdir -p "$rel" && tar -xzf "/tmp/$name-$stamp.tgz" -C "$rel" && rm "/tmp/$name-$stamp.tgz"
chown -R root:root "$rel"; find "$rel" -type d -exec chmod 0755 {} +; find "$rel" -type f -exec chmod 0644 {} +
ln -sfn "$rel" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"
# Keep the newest 3 releases. The glob goes into a checked array first (never straight into ls/rm):
# only folders inside $base/releases, never the one `current` points at.
keep=(); for f in "$base"/releases/*; do [[ -d "$f" && ! -L "$f" && "$f" == "$base/releases/"?* ]] && keep+=("$f"); done
live="$(readlink -f "$base/current")"
if (( ${#keep[@]} > 3 )); then
  ls -1dt -- "${keep[@]}" | tail -n +4 | while IFS= read -r f; do
    if [[ -n "$f" && "$f" == "$base/releases/"?* && "$(readlink -f "$f")" != "$live" ]]; then rm -rf -- "$f"; fi
  done
fi
echo "  ✓ landing page $stamp is live"
REMOTE
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN/" || true)"
  echo "  https://$DOMAIN/ → $code"
}

# Deploy guard (cost plan C10.1): a web-app deploy restarts the service, which cuts every running AI
# session; the cut work is paid for and done again (2026-11-29: $1.61 and about $0.80). Refuse while a
# build is running, unless FORCE=1.
running_builds() {
  local db=vibeport; [[ "$SERVER_LAYOUT" == new ]] && db=manasites
  remote "runuser -u postgres -- psql -d $db -At -c \"select count(*) from factory_jobs where status in ('scaffolding','cloning','qa_running','fixing')\"" 2>/dev/null | tr -dc 0-9
}

do_app() {
  if [[ "${FORCE:-}" != 1 ]]; then
    local busy; busy="$(running_builds)"
    if [[ "${busy:-0}" -gt 0 ]]; then
      echo "  ✗ $busy build(s) are running. A deploy now restarts the app and cuts their AI sessions (paid work is lost)."
      echo "    Wait until they finish (or pause them), or run again with FORCE=1."
      exit 1
    fi
  fi
  say "web app: typecheck + build (npm run build)"
  (cd "$ROOT" && npm run build >/dev/null)
  say "web app: packing"
  # What the server needs at runtime: its code, the engine, the Cloud bits it imports, the built UI,
  # database migrations and the build templates. No node_modules (installed on the server).
  # The setup video (Stores page, /api/setup-video) is a rendered file, not in git: it goes up when it
  # is on this PC. Without it the Stores page hides the video card.
  local video=video/setup-guide/out/setup-guide.mp4
  local extra=()
  if [[ -f "$ROOT/$video" ]]; then extra+=("$video"); else echo "  ! no $video on this PC: the web app goes up without the setup video"; fi
  tar -C "$ROOT" -czf "$TMP/app.tgz" \
    --exclude='node_modules' --exclude='*.test.ts' --exclude='cloud/tests' --exclude='engine/tests' \
    package.json package-lock.json tsconfig.json server engine cloud src dist migrations templates ${extra[@]+"${extra[@]}"}
  echo "  $(du -h "$TMP/app.tgz" | cut -f1) package"
  upload "$TMP/app.tgz" "/tmp/$APP_NAME-$STAMP.tgz"
  remote bash -s -- "$STAMP" "$APP_NAME" <<'REMOTE'
set -euo pipefail
stamp="$1"; name="$2"; base="/opt/$name"; rel="$base/releases/$stamp"
[[ "$name" =~ ^(vibeport|manasites)-app$ && -d "$base/releases" ]] || { echo "  ✗ $base/releases is missing (wrong SERVER_LAYOUT?)"; exit 1; }
systemctl cat "$name" >/dev/null 2>&1 || { echo "  ✗ $name.service is not installed (wrong SERVER_LAYOUT?)"; exit 1; }
prev="$(readlink -f "$base/current" 2>/dev/null || true)"
mkdir -p "$rel" && tar -xzf "/tmp/$name-$stamp.tgz" -C "$rel" && rm "/tmp/$name-$stamp.tgz"
cd "$rel"
echo "  installing packages (first time takes a few minutes)"
npm ci --omit=dev --no-audit --no-fund --loglevel=error >"/tmp/$name-npm.log" 2>&1 || { tail -30 "/tmp/$name-npm.log"; exit 1; }
echo "  browser for page checks"
# --with-deps runs apt-get update first. When Ubuntu's package servers can't be reached it hung for
# 15+ minutes (2026-11-29), so it gets 5 minutes; then the browser alone (its system packages are
# already on the server from earlier deploys).
PLAYWRIGHT_BROWSERS_PATH="$base/browsers" timeout -k 10 300 npx --yes playwright install --with-deps chromium >"/tmp/$name-pw.log" 2>&1 \
  || { echo "  ! system packages could not be updated: installing the browser alone"; PLAYWRIGHT_BROWSERS_PATH="$base/browsers" timeout -k 10 300 npx --yes playwright install chromium >>"/tmp/$name-pw.log" 2>&1; } \
  || { tail -30 "/tmp/$name-pw.log"; exit 1; }
chown -R root:root "$rel"; chmod -R a+rX "$rel" "$base/browsers"
ln -sfn "$rel" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"
systemctl restart "$name"
ok=""
for i in $(seq 1 45); do
  code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8797/api/hosted/me || true)"
  if [[ "$code" == 200 || "$code" == 401 ]]; then ok=1; break; fi
  sleep 2
done
if [[ -z "$ok" ]]; then
  echo "  ✗ the new version did not answer; last log lines:"; journalctl -u "$name" -n 40 --no-pager || true
  if [[ -n "$prev" && -d "$prev" ]]; then ln -sfn "$prev" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"; systemctl restart "$name"; echo "  rolled back to $(basename "$prev")"; fi
  exit 1
fi
# Keep the newest 3 releases. The glob goes into a checked array first (never straight into ls/rm):
# only folders inside $base/releases, never the one `current` points at.
keep=(); for f in "$base"/releases/*; do [[ -d "$f" && ! -L "$f" && "$f" == "$base/releases/"?* ]] && keep+=("$f"); done
live="$(readlink -f "$base/current")"
if (( ${#keep[@]} > 3 )); then
  ls -1dt -- "${keep[@]}" | tail -n +4 | while IFS= read -r f; do
    if [[ -n "$f" && "$f" == "$base/releases/"?* && "$(readlink -f "$f")" != "$live" ]]; then rm -rf -- "$f"; fi
  done
fi
echo "  ✓ web app $stamp is live"
REMOTE
  # The public address (app.getvibeport.com only redirects there since 2026-11-29).
  local check_url="${CHECK_URL:-https://app.manasites.com/}"
  code="$(curl -s -o /dev/null -w '%{http_code}' "$check_url" || true)"
  echo "  $check_url → $code"
}

case "${1:-all}" in
  --setup) do_setup ;;
  --site) do_site ;;
  --app) do_app ;;
  all|"") do_site; do_app ;;
  --status) remote "systemctl --no-pager --lines=0 status $APP_NAME $CLOUD_NAME caddy postgresql | grep -E '●|Active:'; echo; echo site: \$(readlink -f /opt/$SITE_NAME/current); echo app: \$(readlink -f /opt/$APP_NAME/current)" ;;
  --logs) remote "journalctl -u $APP_NAME -n 100 --no-pager" ;;
  *) echo "unknown option $1"; exit 1 ;;
esac
