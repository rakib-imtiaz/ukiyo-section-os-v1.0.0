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
set -euo pipefail

HOST="${HOST:-}"; SSH_KEY="${SSH_KEY:-}"; DOMAIN="${DOMAIN:-getvibeport.com}"
[[ -n "$HOST" ]] || { echo "set HOST (the server's IP address)"; exit 1; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=30)
[[ -n "$SSH_KEY" ]] && SSH_OPTS+=(-i "${SSH_KEY/#\~/$HOME}")
remote() { ssh "${SSH_OPTS[@]}" "root@$HOST" "$@"; }
upload() { scp -q "${SSH_OPTS[@]}" "$1" "root@$HOST:$2"; }
STAMP="$(date -u +%Y%m%d-%H%M%S)-$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo nogit)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
say() { echo "== $*"; }

do_setup() {
  say "uploading the server kit"
  mkdir -p "$TMP/kit/app"
  cp "$ROOT/deploy/Caddyfile" "$TMP/kit/"
  cp "$ROOT/deploy/app/setup-app.sh" "$ROOT/deploy/app/vibeport-app.service" "$ROOT/deploy/app/sites.caddy" "$TMP/kit/app/"
  tar -C "$TMP/kit" -czf "$TMP/kit.tgz" .
  upload "$TMP/kit.tgz" /tmp/vibeport-kit.tgz
  remote "rm -rf /root/vibeport-kit && mkdir -p /root/vibeport-kit && tar -xzf /tmp/vibeport-kit.tgz -C /root/vibeport-kit && rm /tmp/vibeport-kit.tgz && DOMAIN='$DOMAIN' OWNER_EMAILS='${OWNER_EMAILS:-}' bash /root/vibeport-kit/app/setup-app.sh"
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
  upload "$TMP/site.tgz" "/tmp/vibeport-site-$STAMP.tgz"
  remote bash -s -- "$STAMP" <<'REMOTE'
set -euo pipefail
stamp="$1"; base=/opt/vibeport-site; rel="$base/releases/$stamp"
mkdir -p "$rel" && tar -xzf "/tmp/vibeport-site-$stamp.tgz" -C "$rel" && rm "/tmp/vibeport-site-$stamp.tgz"
chown -R root:root "$rel"; find "$rel" -type d -exec chmod 0755 {} +; find "$rel" -type f -exec chmod 0644 {} +
ln -sfn "$rel" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"
ls -1dt "$base"/releases/* | tail -n +4 | xargs -r rm -rf
echo "  ✓ landing page $stamp is live"
REMOTE
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN/" || true)"
  echo "  https://$DOMAIN/ → $code"
}

do_app() {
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
  upload "$TMP/app.tgz" "/tmp/vibeport-app-$STAMP.tgz"
  remote bash -s -- "$STAMP" <<'REMOTE'
set -euo pipefail
stamp="$1"; base=/opt/vibeport-app; rel="$base/releases/$stamp"
prev="$(readlink -f "$base/current" 2>/dev/null || true)"
mkdir -p "$rel" && tar -xzf "/tmp/vibeport-app-$stamp.tgz" -C "$rel" && rm "/tmp/vibeport-app-$stamp.tgz"
cd "$rel"
echo "  installing packages (first time takes a few minutes)"
npm ci --omit=dev --no-audit --no-fund --loglevel=error >/tmp/vibeport-npm.log 2>&1 || { tail -30 /tmp/vibeport-npm.log; exit 1; }
echo "  browser for page checks"
PLAYWRIGHT_BROWSERS_PATH=/opt/vibeport-app/browsers npx --yes playwright install --with-deps chromium >/tmp/vibeport-pw.log 2>&1 || { tail -30 /tmp/vibeport-pw.log; exit 1; }
chown -R root:root "$rel"; chmod -R a+rX "$rel" /opt/vibeport-app/browsers
ln -sfn "$rel" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"
systemctl restart vibeport-app
ok=""
for i in $(seq 1 45); do
  code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8797/api/hosted/me || true)"
  if [[ "$code" == 200 || "$code" == 401 ]]; then ok=1; break; fi
  sleep 2
done
if [[ -z "$ok" ]]; then
  echo "  ✗ the new version did not answer; last log lines:"; journalctl -u vibeport-app -n 40 --no-pager || true
  if [[ -n "$prev" && -d "$prev" ]]; then ln -sfn "$prev" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"; systemctl restart vibeport-app; echo "  rolled back to $(basename "$prev")"; fi
  exit 1
fi
ls -1dt "$base"/releases/* | tail -n +4 | xargs -r rm -rf
echo "  ✓ web app $stamp is live"
REMOTE
  code="$(curl -s -o /dev/null -w '%{http_code}' "https://app.$DOMAIN/" || true)"
  echo "  https://app.$DOMAIN/ → $code"
}

case "${1:-all}" in
  --setup) do_setup ;;
  --site) do_site ;;
  --app) do_app ;;
  all|"") do_site; do_app ;;
  --status) remote "systemctl --no-pager --lines=0 status vibeport-app themebot-cloud caddy postgresql | grep -E '●|Active:'; echo; echo site: \$(readlink -f /opt/vibeport-site/current); echo app: \$(readlink -f /opt/vibeport-app/current)" ;;
  --logs) remote "journalctl -u vibeport-app -n 100 --no-pager" ;;
  *) echo "unknown option $1"; exit 1 ;;
esac
