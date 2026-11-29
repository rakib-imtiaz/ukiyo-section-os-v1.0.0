#!/usr/bin/env bash
# Rename the server layout from ThemeBot/Vibeport names to Manasites names (Ubuntu 24.04, run as root
# ON THE SERVER). Read deploy/RENAME-SERVER.md first.
#
#   bash rename-server-to-manasites.sh                      dry run (the default): print every step
#   bash rename-server-to-manasites.sh --apply              do it
#   bash rename-server-to-manasites.sh --rollback DIR       dry run of the way back to the old layout
#   bash rename-server-to-manasites.sh --rollback DIR --apply
#                                                           go back (DIR = /root/rename-backup-<time>)
#   bash rename-server-to-manasites.sh --check              only the health checks
#
# Old -> new:
#   web app   service + user vibeport-app -> manasites-app
#             /opt/vibeport-app, /etc/vibeport-app, /var/lib/vibeport-app -> .../manasites-app
#   site      /opt/vibeport-site -> /opt/manasites-site
#   database  PostgreSQL database vibeport -> manasites, role vibeport -> manasites (same password)
#   Cloud     service themebot-cloud -> manasites-cloud, user themebot -> manasites-cloud,
#             /opt|/etc|/var/lib/themebot-cloud, /var/backups/themebot-cloud,
#             /usr/local/lib/themebot-cloud -> .../manasites-cloud
#             /usr/local/sbin/themebot-cloud-backup + its service/timer -> manasites-cloud-backup
#   Caddy     /etc/caddy/themebot.env -> manasites.env (themebot.env stays as a link to it),
#             caddy.service.d/themebot.conf -> manasites.conf, /opt/vibeport-site in the
#             vibeport.caddy and manasites.caddy site files -> /opt/manasites-site
#   env files every THEMEBOT_*/VIBEPORT_* line gets a MANASITES_* copy (the old line stays);
#             paths and DATABASE_URL point at the new names
#
# Every old folder path stays as a LINK to its new folder: stored build paths in the database
# (factory_jobs.workspace_path), hand-made scripts in /root and old notes keep working.
#
# Not touched: Manahouse (app.manahouse.us) and every other project's files, Caddy's main Caddyfile,
# the site files other than vibeport.caddy and manasites.caddy, /opt/manasites-downloads, logs.
#
# Settings (environment variables):
#   ROOT=<dir>          a fake root for a dry run on another computer (every path gets this prefix;
#                       system commands are not run). Empty on the server.
#   FORCE=1             go on although builds are running (they are stopped and fail)
#   SKIP_BUILDS_TAR=1   leave /var/lib/vibeport-app/builds out of the data copy (it is big; the
#                       folder is moved, not changed)
#   RESUME=<dir>        continue a move that stopped half-way, with the backup it made first
set -euo pipefail
umask 077

ROOT="${ROOT:-}"
ROOT="${ROOT%/}"
MODE=dry-run
ACTION=rename
ROLLBACK_DIR=""
STAMP="$(date -u +%Y%m%d-%H%M%S)"

usage() { sed -n '2,41p' "${BASH_SOURCE[0]}"; exit "${1:-0}"; }
while (($#)); do
  case "$1" in
    --dry-run) MODE=dry-run ;;
    --apply) MODE=apply ;;
    --rollback) ACTION=rollback; ROLLBACK_DIR="${2:-}"; [[ -n "$ROLLBACK_DIR" ]] || usage 1; shift ;;
    --check) ACTION=check ;;
    -h|--help) usage 0 ;;
    *) echo "unknown option: $1" >&2; usage 1 ;;
  esac
  shift
done

# --- Names --------------------------------------------------------------------------------------------
OLD_APP=vibeport-app;      NEW_APP=manasites-app
OLD_SITE=vibeport-site;    NEW_SITE=manasites-site
OLD_CLOUD=themebot-cloud;  NEW_CLOUD=manasites-cloud
OLD_CLOUD_USER=themebot;   NEW_CLOUD_USER=manasites-cloud
OLD_DB=vibeport;           NEW_DB=manasites
OLD_ROLE=vibeport;         NEW_ROLE=manasites

# Folder moves: "old new" (absolute, without ROOT). The order matters only for the messages.
DIR_MOVES=(
  "/opt/$OLD_APP /opt/$NEW_APP"
  "/etc/$OLD_APP /etc/$NEW_APP"
  "/var/lib/$OLD_APP /var/lib/$NEW_APP"
  "/opt/$OLD_SITE /opt/$NEW_SITE"
  "/opt/$OLD_CLOUD /opt/$NEW_CLOUD"
  "/etc/$OLD_CLOUD /etc/$NEW_CLOUD"
  "/var/lib/$OLD_CLOUD /var/lib/$NEW_CLOUD"
  "/var/backups/$OLD_CLOUD /var/backups/$NEW_CLOUD"
  "/usr/local/lib/$OLD_CLOUD /usr/local/lib/$NEW_CLOUD"
)
# Folders whose `current` link points at an absolute release path: relinked after the move.
CURRENT_LINKS=("/opt/$NEW_APP" "/opt/$NEW_SITE" "/opt/$NEW_CLOUD")
# systemd units: "old new"
UNIT_MOVES=(
  "$OLD_CLOUD.service $NEW_CLOUD.service"
  "$OLD_CLOUD-backup.service $NEW_CLOUD-backup.service"
  "$OLD_CLOUD-backup.timer $NEW_CLOUD-backup.timer"
  "$OLD_APP.service $NEW_APP.service"
)
UNIT_DIR=/etc/systemd/system
OLD_BACKUP_TOOL=/usr/local/sbin/$OLD_CLOUD-backup
NEW_BACKUP_TOOL=/usr/local/sbin/$NEW_CLOUD-backup
OLD_CRON=/etc/cron.d/$OLD_CLOUD-backup
NEW_CRON=/etc/cron.d/$NEW_CLOUD-backup
OLD_CADDY_ENV=/etc/caddy/themebot.env
NEW_CADDY_ENV=/etc/caddy/manasites.env
OLD_CADDY_DROPIN=/etc/systemd/system/caddy.service.d/themebot.conf
NEW_CADDY_DROPIN=/etc/systemd/system/caddy.service.d/manasites.conf
CADDYFILE=/etc/caddy/Caddyfile
# The only site files this script edits (the landing page folder name). Other site files are not ours.
CADDY_SITE_FILES=(/etc/caddy/sites/vibeport.caddy /etc/caddy/sites/manasites.caddy)
# Paths every guard accepts (a path must start with one of these + something more).
ALLOWED_PREFIXES=(/opt/ /etc/ /var/lib/ /var/backups/ /usr/local/lib/ /usr/local/sbin/ /etc/systemd/system/ /etc/caddy/ /etc/cron.d/ /root/rename-backup-)

APP_PORT_HEALTH=http://127.0.0.1:8797/api/health
CLOUD_PORT_HEALTH=http://127.0.0.1:8800/v1/health
ACTIVE_BUILD_STATUSES="'scaffolding','cloning','qa_running','fixing'"

# --- Output and safe actions ----------------------------------------------------------------------------
B=$'\033[1m'; R=$'\033[31m'; Y=$'\033[33m'; N=$'\033[0m'
[[ -t 1 ]] || { B=""; R=""; Y=""; N=""; }
STEP=-1
step() { STEP=$((STEP + 1)); printf '\n%s== Step %d: %s%s\n' "$B" "$STEP" "$*" "$N"; }
section() { printf '\n%s== %s%s\n' "$B" "$*" "$N"; }
say() { printf '   %s\n' "$*"; }
warn() { printf '   %s! %s%s\n' "$Y" "$*" "$N"; }
die() { printf '%sERROR: %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
P() { printf '%s%s' "$ROOT" "$1"; }   # a real path: the fake root + the server path
applying() { [[ "$MODE" == apply ]]; }
fake_root() { [[ -n "$ROOT" ]]; }

# run CMD... — apply: print and run it; dry run: print it only.
run() {
  local shown
  shown="$(printf '%q ' "$@")"
  if applying; then printf '   + %s\n' "${shown% }"; "$@"; else printf '   would run: %s\n' "${shown% }"; fi
}
# sys CMD... — a system command (systemctl, psql, usermod, caddy, curl ...). Never runs with ROOT set.
sys() {
  if fake_root && applying; then die "system commands do not run with ROOT set"; fi
  run "$@"
}

# guard PATH — refuses anything that is not a plain, expected absolute path (no glob characters, no
# "..", not / or /root, inside one of ALLOWED_PREFIXES). Returns the ROOT-prefixed path on stdout.
guard() {
  local path="$1" prefix ok=""
  [[ -n "$path" && "$path" == /* ]] || die "guard: not an absolute path: '$path'"
  [[ "$path" != *[*?\[\]]* ]] || die "guard: glob characters in '$path'"
  [[ "$path" != *'/../'* && "$path" != *'/..' && "$path" != *'/./'* ]] || die "guard: '..' or '.' in '$path'"
  [[ "$path" != "/" && "$path" != "/root" && "$path" != "/root/" ]] || die "guard: refusing '$path'"
  for prefix in "${ALLOWED_PREFIXES[@]}"; do
    if [[ "$path" == "$prefix"?* ]]; then ok=1; break; fi
  done
  [[ -n "$ok" ]] || die "guard: '$path' is outside the folders this script may change"
  P "$path"
}

# move OLD NEW — one rename (same file system: no copy). NEW must not exist.
move() {
  local from to
  from="$(guard "$1")"; to="$(guard "$2")"
  [[ -e "$from" || -L "$from" ]] || die "move: $from does not exist"
  [[ ! -e "$to" && ! -L "$to" ]] || die "move: $to exists already"
  run mv -T -- "$from" "$to"
}
# park PATH DIR — moves a file we replace into the backup folder instead of deleting it.
park() {
  local from dest
  from="$(guard "$1")"; dest="$(guard "$2")"
  [[ -e "$from" || -L "$from" ]] || return 0
  run mkdir -p -- "$dest"
  run mv -T -- "$from" "$dest/$(basename "$from")"
}
# unlink_link PATH — removes PATH only when it is a symbolic link (never a file or a folder).
unlink_link() {
  local path
  path="$(guard "$1")"
  [[ -L "$path" ]] || return 0
  run rm -f -- "$path"
}
# link TARGET PATH — PATH becomes a link to TARGET (both server paths). PATH must not exist.
link() {
  local target path
  target="$(guard "$1")"; path="$(guard "$2")"
  if applying && [[ -e "$path" || -L "$path" ]]; then die "link: $path exists already"; fi
  # The link's text is the server path (no ROOT prefix), so it is right on the server.
  run ln -s -- "$1" "$path"
}
# install_text SRC DEST MODE — puts a generated file in place (same owner rules as install).
install_text() {
  local src="$1" dest
  dest="$(guard "$2")"
  if applying; then
    run install -m "$3" -- "$src" "$dest"
  else
    say "would write $2 (mode $3):"
    if [[ -f "$dest" ]]; then diff -u -- "$dest" "$src" | sed 's/^/      /' || true
    else sed 's/^/      + /' "$src"; fi
  fi
}

# Runs once, at the end of a failed apply: says how to go back.
BACKUP_DIR=""
STOPPED=0
MOVED=0
on_exit() {
  local code=$?
  if ((code != 0)) && applying && [[ "$ACTION" == rename ]] && ((STOPPED && !MOVED)); then
    printf '\n%sStopped before anything was moved. Start the old services again:%s\n  systemctl start %s %s %s\n' \
      "$R" "$N" "$OLD_CLOUD.service" "$OLD_APP.service" "$OLD_CLOUD-backup.timer" >&2
  elif ((code != 0)) && applying && [[ "$ACTION" == rename && -n "$BACKUP_DIR" ]]; then
    printf '\n%sThe move stopped with an error (step %d). The server may be half-moved.%s\n' "$R" "$STEP" "$N" >&2
    printf 'To go back to the old layout:\n  bash %s --rollback %s --apply\n' "${BASH_SOURCE[0]}" "$BACKUP_DIR" >&2
    printf 'To continue after fixing the cause:\n  RESUME=%s bash %s --apply\n' "$BACKUP_DIR" "${BASH_SOURCE[0]}" >&2
  fi
}
trap on_exit EXIT

# --- Reading the server ---------------------------------------------------------------------------------
have() { command -v "$1" >/dev/null 2>&1; }
user_exists() { ! fake_root && id -u "$1" >/dev/null 2>&1; }
group_exists() { ! fake_root && getent group "$1" >/dev/null 2>&1; }
psql_q() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -tAq "$@"; }
db_exists() { ! fake_root && [[ "$(psql_q -c "SELECT 1 FROM pg_database WHERE datname = '$1'" 2>/dev/null)" == 1 ]]; }
role_exists() { ! fake_root && [[ "$(psql_q -c "SELECT 1 FROM pg_roles WHERE rolname = '$1'" 2>/dev/null)" == 1 ]]; }
unit_active() { ! fake_root && systemctl is-active --quiet "$1" 2>/dev/null; }
real_dir() { [[ -d "$(P "$1")" && ! -L "$(P "$1")" ]]; }
env_value() { grep -E "^$2=" "$1" 2>/dev/null | tail -n 1 | cut -d= -f2- || true; }

# The app's database password, from DATABASE_URL (only hex characters are accepted).
db_password() {
  local file="$1" url pass
  url="$(env_value "$file" DATABASE_URL)"
  pass="$(sed -E 's|^postgres(ql)?://[^:/@]+:([^@]*)@.*|\2|' <<<"$url")"
  [[ "$pass" =~ ^[0-9a-fA-F]{16,}$ ]] || return 1
  printf '%s' "$pass"
}

# What state is the server in? old | new | partial
layout_state() {
  local pair old new olds=0 news=0
  for pair in "${DIR_MOVES[@]}"; do
    read -r old new <<<"$pair"
    if real_dir "$old"; then olds=$((olds + 1)); fi
    if real_dir "$new"; then news=$((news + 1)); fi
  done
  if ((news == 0)); then echo old
  elif ((olds == 0)); then echo new
  else echo partial; fi
}

# --- Text changes -------------------------------------------------------------------------------------------
# For unit files, the backup tool and cron lines: every old name -> new name.
NAME_SED=(
  -e "s|/opt/$OLD_APP|/opt/$NEW_APP|g" -e "s|/etc/$OLD_APP|/etc/$NEW_APP|g" -e "s|/var/lib/$OLD_APP|/var/lib/$NEW_APP|g"
  -e "s|/opt/$OLD_SITE|/opt/$NEW_SITE|g"
  -e "s|$OLD_CLOUD|$NEW_CLOUD|g" -e "s|$OLD_APP|$NEW_APP|g"
  -e "s|^User=$OLD_CLOUD_USER\$|User=$NEW_CLOUD_USER|" -e "s|^Group=$OLD_CLOUD_USER\$|Group=$NEW_CLOUD_USER|"
  -e "s|SERVICE_USER:-$OLD_CLOUD_USER}|SERVICE_USER:-$NEW_CLOUD_USER}|"
  -e "s| $OLD_CLOUD_USER /usr/local/sbin/| $NEW_CLOUD_USER /usr/local/sbin/|"
  -e "s|^Environment=THEMEBOT_HOSTED=1\$|Environment=MANASITES_HOSTED=1\nEnvironment=THEMEBOT_HOSTED=1|"
  -e "s|ThemeBot Cloud|Manasites Cloud|g" -e "s|^Description=Vibeport web app|Description=Manasites web app|"
  -e "s|owned by $OLD_CLOUD_USER,|owned by $NEW_CLOUD_USER,|" -e "s|the $OLD_CLOUD_USER user|the $NEW_CLOUD_USER user|g"
  -e "s|sudo -u $OLD_CLOUD_USER |sudo -u $NEW_CLOUD_USER |g"
)
# For env files: only paths and the database name/role; then a MANASITES_* copy of every old name.
env_transform() {
  local src="$1" out="$2"
  local c='/^[[:space:]]*#/!'   # sed address: lines that are not comments
  sed -e "${c}s|/opt/$OLD_APP|/opt/$NEW_APP|g" -e "${c}s|/etc/$OLD_APP|/etc/$NEW_APP|g" -e "${c}s|/var/lib/$OLD_APP|/var/lib/$NEW_APP|g" \
      -e "${c}s|/opt/$OLD_SITE|/opt/$NEW_SITE|g" \
      -e "${c}s|/opt/$OLD_CLOUD|/opt/$NEW_CLOUD|g" -e "${c}s|/etc/$OLD_CLOUD|/etc/$NEW_CLOUD|g" -e "${c}s|/var/lib/$OLD_CLOUD|/var/lib/$NEW_CLOUD|g" \
      -e "${c}s|/var/backups/$OLD_CLOUD|/var/backups/$NEW_CLOUD|g" \
      -e "s|^\(DATABASE_URL=postgres\(ql\)\{0,1\}://\)$OLD_ROLE:|\1$NEW_ROLE:|" \
      -e "s|^\(DATABASE_URL=.*/\)$OLD_DB\(?.*\)\{0,1\}\$|\1$NEW_DB\2|" \
      "$src" \
  | awk '
      # First pass: which MANASITES_ names exist already.
      # First pass (the file itself): which MANASITES_ and THEMEBOT_ names exist.
      NR == FNR {
        if (match($0, /^MANASITES_[A-Z0-9_]+=/)) have[substr($0, 11, RLENGTH - 11)] = 1
        if (match($0, /^THEMEBOT_[A-Z0-9_]+=/)) themebot[substr($0, 10, RLENGTH - 10)] = 1
        next
      }
      # Second pass (the sed output): every line, plus a MANASITES_ copy after an old name. The code
      # reads THEMEBOT_ before VIBEPORT_, so a THEMEBOT_ line wins when both exist.
      {
        print
        if (match($0, /^(THEMEBOT|VIBEPORT)_[A-Z0-9_]+=/)) {
          name = substr($0, 10, RLENGTH - 10)   # THEMEBOT_ and VIBEPORT_ are both 9 characters
          if (substr($0, 1, 9) == "VIBEPORT_" && (name in themebot)) next
          if (!(name in have)) { print "MANASITES_" name "=" substr($0, RLENGTH + 1); have[name] = 1 }
        }
      }' "$src" - > "$out"
}

# --- Health checks ---------------------------------------------------------------------------------------------
# check_url LABEL URL KIND — KIND ok = body has "ok":true; up = any answer below 400.
CHECK_FAILED=0
check_url() {
  local label="$1" url="$2" kind="$3" body code
  if fake_root; then say "would check $label: $url ($kind)"; return 0; fi
  if [[ "$kind" == ok ]]; then
    body="$(curl -fsS --max-time 15 "$url" 2>/dev/null || true)"
    if [[ "$body" == *'"ok":true'* ]]; then say "ok    $label  $url"; else warn "FAIL  $label  $url"; CHECK_FAILED=1; fi
  else
    code="$(curl -s -o /dev/null --max-time 15 -w '%{http_code}' "$url" 2>/dev/null || true)"
    if [[ "$code" =~ ^[123][0-9][0-9]$ ]]; then say "ok    $label  $url -> $code"; else warn "FAIL  $label  $url -> ${code:-no answer}"; CHECK_FAILED=1; fi
  fi
}
# wait_local URL SECONDS — until the local health route answers "ok":true.
wait_local() {
  local url="$1" tries="$2" body
  if ! applying; then say "would wait up to ${tries}s for $url"; return 0; fi
  for _ in $(seq 1 "$tries"); do
    body="$(curl -fsS --max-time 3 "$url" 2>/dev/null || true)"
    [[ "$body" == *'"ok":true'* ]] && { say "answers: $url"; return 0; }
    sleep 1
  done
  return 1
}
health_checks() {
  local layout="$1" unit
  section "Health checks ($layout layout)"
  if [[ "$layout" == new ]]; then
    for unit in "$NEW_APP" "$NEW_CLOUD" "$NEW_CLOUD-backup.timer" caddy postgresql; do
      if fake_root; then say "would check: systemctl is-active $unit"
      elif systemctl is-active --quiet "$unit"; then say "ok    $unit active"; else warn "FAIL  $unit is not active"; CHECK_FAILED=1; fi
    done
  else
    for unit in "$OLD_APP" "$OLD_CLOUD" "$OLD_CLOUD-backup.timer" caddy postgresql; do
      if fake_root; then say "would check: systemctl is-active $unit"
      elif systemctl is-active --quiet "$unit"; then say "ok    $unit active"; else warn "FAIL  $unit is not active"; CHECK_FAILED=1; fi
    done
  fi
  check_url "Cloud (local)    " "$CLOUD_PORT_HEALTH" ok
  check_url "web app (local)  " "$APP_PORT_HEALTH" ok
  check_url "Cloud            " https://api.manasites.com/v1/health ok
  check_url "web app          " https://app.manasites.com/api/health ok
  check_url "landing page     " https://manasites.com/ up
  check_url "old Cloud name   " https://api.getvibeport.com/v1/health ok
  check_url "old web app name " https://app.getvibeport.com/api/health ok
  check_url "Manahouse        " https://app.manahouse.us/ up
  if fake_root; then say "(dry run on a fake root: no check ran)"
  elif ((CHECK_FAILED)); then warn "some checks failed (above)"
  else say "all checks passed"; fi
}

# --- Preflight ---------------------------------------------------------------------------------------------------
preflight_common() {
  if fake_root; then
    say "ROOT=$ROOT: a dry run on a copy of the folder layout; system commands are only printed"
    if applying; then die "--apply does not work with ROOT set"; fi
  else
    [[ "$(id -u)" -eq 0 ]] || die "run as root"
    local tool
    for tool in systemctl runuser psql pg_dump pg_dumpall tar gzip curl caddy usermod groupmod flock getent; do
      have "$tool" || die "'$tool' is missing"
    done
    exec 9>/run/lock/manasites-rename.lock
    flock -n 9 || die "another run of this script is busy"
  fi
}

preflight_rename() {
  section "Checks before the move (nothing is changed)"
  preflight_common
  local state pair old new
  state="$(layout_state)"
  say "layout now: $state"
  for pair in "${DIR_MOVES[@]}"; do
    read -r old new <<<"$pair"
    if real_dir "$old" && [[ -e "$(P "$new")" || -L "$(P "$new")" ]]; then die "both $old and $new exist: sort this out by hand first"; fi
    if real_dir "$old"; then say "to move: $old -> $new"; elif real_dir "$new"; then say "done:    $new"; else warn "missing: $old (and $new) — skipped"; fi
  done
  if [[ "$state" == new ]]; then
    say "The server already uses the new layout. Only the health checks run."
    health_checks new
    exit "$CHECK_FAILED"
  fi
  if [[ "$state" == partial && -z "${RESUME:-}" ]]; then
    die "the server is half-moved. Continue with RESUME=/root/rename-backup-<time> (the backup of the first run), or roll back with --rollback"
  fi
  [[ -f "$(P "/etc/$OLD_APP/app.env")" || -f "$(P "/etc/$NEW_APP/app.env")" ]] || die "no app.env in /etc/$OLD_APP"
  [[ -f "$(P "/etc/$OLD_CLOUD/cloud.env")" || -f "$(P "/etc/$NEW_CLOUD/cloud.env")" ]] || die "no cloud.env in /etc/$OLD_CLOUD"

  if fake_root; then
    say "skipped with ROOT set: users, database, pg_hba.conf, running builds, free disk"
    return 0
  fi
  # Users and groups: old there, new free (or already renamed on a resume).
  local u
  for u in "$OLD_APP:$NEW_APP" "$OLD_CLOUD_USER:$NEW_CLOUD_USER"; do
    if user_exists "${u%%:*}" && user_exists "${u##*:}"; then die "users ${u%%:*} and ${u##*:} both exist"; fi
    user_exists "${u%%:*}" || user_exists "${u##*:}" || die "neither user ${u%%:*} nor ${u##*:} exists"
  done
  # Database and role.
  if db_exists "$OLD_DB" && db_exists "$NEW_DB"; then die "databases $OLD_DB and $NEW_DB both exist"; fi
  db_exists "$OLD_DB" || db_exists "$NEW_DB" || die "neither database $OLD_DB nor $NEW_DB exists"
  if role_exists "$OLD_ROLE" && role_exists "$NEW_ROLE"; then die "roles $OLD_ROLE and $NEW_ROLE both exist"; fi
  # pg_hba.conf must not name the old database or role (we do not edit it).
  local hba
  while IFS= read -r -d '' hba; do
    if grep -vE '^\s*#' "$hba" | grep -qwE "$OLD_DB|$OLD_ROLE"; then die "$hba names '$OLD_DB': change that line by hand first"; fi
  done < <(find /etc/postgresql -maxdepth 4 -type f -name pg_hba.conf -print0 2>/dev/null)
  # Running builds would be killed by the stop.
  if db_exists "$OLD_DB"; then
    local busy
    busy="$(psql_q -d "$OLD_DB" -c "SELECT count(*) FROM factory_jobs WHERE status IN ($ACTIVE_BUILD_STATUSES)" 2>/dev/null || echo '?')"
    say "builds running now: $busy"
    if [[ "$busy" != 0 && "${FORCE:-}" != 1 ]]; then die "builds are running ($busy). Wait for them, or set FORCE=1"; fi
  fi
  # Free disk for the backup.
  local need free
  need="$(du -sk "$(P /var/lib/$OLD_APP)" "$(P /var/lib/$OLD_CLOUD)" "$(P /opt/$OLD_SITE)" 2>/dev/null | awk '{s += $1} END {print s + 0}')"
  free="$(df -Pk /root | awk 'NR == 2 {print $4}')"
  say "data to copy: about $((need / 1024)) MB; free in /root: $((free / 1024)) MB"
  ((free > need + 1048576)) || die "not enough free disk for the backup (need the data size + 1 GB)"
  local unit
  for unit in "$OLD_APP" "$OLD_CLOUD"; do
    if unit_active "$unit"; then say "running: $unit"; else warn "not running now: $unit"; fi
  done
}

# --- The move -------------------------------------------------------------------------------------------------------
stop_old_services() {
  step "Stop the web app and the Cloud (downtime starts; Caddy keeps running)"
  STOPPED=1
  sys systemctl stop "$OLD_CLOUD-backup.timer" "$OLD_CLOUD-backup.service" "$OLD_APP.service" "$OLD_CLOUD.service"
}
start_old_services() {
  sys systemctl start "$OLD_CLOUD.service" "$OLD_APP.service" "$OLD_CLOUD-backup.timer" || true
}

# Config files the move changes (absolute server paths). Only those that exist are copied.
CONFIG_LIST=()
CONFIG_PATHS=(
  "/etc/$OLD_APP" "/etc/$OLD_CLOUD"
  "$UNIT_DIR/$OLD_APP.service" "$UNIT_DIR/$OLD_CLOUD.service" "$UNIT_DIR/$OLD_CLOUD-backup.service" "$UNIT_DIR/$OLD_CLOUD-backup.timer"
  "$OLD_CADDY_DROPIN" "$OLD_CADDY_ENV" "$CADDYFILE" "${CADDY_SITE_FILES[@]}"
  "$OLD_CRON" "$OLD_BACKUP_TOOL" "/usr/local/lib/$OLD_CLOUD"
)

backup_before_stop() {
  step "Full backup, part 1 (services still run): database, roles, config files -> /root/rename-backup-$STAMP"
  BACKUP_DIR="/root/rename-backup-$STAMP"
  local dir paths=() p failed=0
  dir="$(guard "$BACKUP_DIR")"
  run install -d -m 0700 -- "$dir"

  # 1. PostgreSQL: the database (custom format) and the roles (with password hashes: root only).
  if fake_root; then
    say "would run: pg_dump -Fc $OLD_DB > $BACKUP_DIR/db-$OLD_DB.dump  (then pg_restore -l to check it)"
    say "would run: pg_dumpall --globals-only > $BACKUP_DIR/globals.sql"
  elif applying; then
    say "+ pg_dump -Fc $OLD_DB"
    runuser -u postgres -- pg_dump -Fc "$OLD_DB" > "$dir/db-$OLD_DB.dump" || failed=1
    [[ -s "$dir/db-$OLD_DB.dump" ]] && runuser -u postgres -- pg_restore -l < "$dir/db-$OLD_DB.dump" >/dev/null || { warn "database copy failed"; failed=1; }
    say "+ pg_dumpall --globals-only"
    runuser -u postgres -- pg_dumpall --globals-only > "$dir/globals.sql" || failed=1
    [[ -s "$dir/globals.sql" ]] || { warn "roles copy failed"; failed=1; }
  else
    say "would run: pg_dump -Fc $OLD_DB > $BACKUP_DIR/db-$OLD_DB.dump  (then pg_restore -l to check it)"
    say "would run: pg_dumpall --globals-only > $BACKUP_DIR/globals.sql"
  fi

  # 2. Config files (restored by --rollback) and all of /etc/caddy (only for reference).
  for p in "${CONFIG_PATHS[@]}"; do
    if [[ -e "$(P "$p")" || -L "$(P "$p")" ]]; then paths+=("${p#/}"); fi
  done
  ((${#paths[@]})) || die "no config files found to copy"
  local config_list=("${paths[@]}")
  run tar -czf "$dir/config.tgz" -C "${ROOT:-/}" -- "${paths[@]}" || failed=1
  if [[ -d "$(P /etc/caddy)" ]]; then run tar -czf "$dir/caddy-all.tgz" -C "${ROOT:-/}" -- etc/caddy || failed=1; fi
  if [[ -d "$(P /etc/cron.d)" ]]; then run tar -czf "$dir/cron.d.tgz" -C "${ROOT:-/}" -- etc/cron.d || failed=1; fi
  CONFIG_LIST=("${config_list[@]}")
  if applying; then
    local f
    for f in config.tgz caddy-all.tgz; do
      if [[ ! -s "$dir/$f" ]] || ! tar -tzf "$dir/$f" >/dev/null 2>&1; then warn "$f is missing or broken"; failed=1; fi
    done
    ((failed == 0)) || { BACKUP_DIR=""; die "backup part 1 failed (see $dir). Nothing was stopped or changed."; }
    say "part 1 complete"
  fi
}

backup_after_stop() {
  step "Full backup, part 2 (services stopped, so the copies are consistent): data folders + landing page"
  local dir rel paths=() p failed=0
  dir="$(guard "$BACKUP_DIR")"
  # 3. Data and the landing page.
  local data=("var/lib/$OLD_CLOUD" "var/lib/$OLD_APP" "opt/$OLD_SITE") excludes=()
  if [[ "${SKIP_BUILDS_TAR:-}" == 1 ]]; then excludes=(--exclude="var/lib/$OLD_APP/builds"); fi
  paths=()
  for rel in "${data[@]}"; do if [[ -d "$(P "/$rel")" ]]; then paths+=("$rel"); fi; done
  run tar -czf "$dir/data.tgz" "${excludes[@]}" -C "${ROOT:-/}" -- "${paths[@]}" || failed=1

  # 4. A record of what was where (links, units, enabled state).
  if applying; then
    {
      echo "rename-backup $STAMP"
      echo "from layout: $(layout_state)"
      for p in /opt/$OLD_APP/current /opt/$OLD_SITE/current /opt/$OLD_CLOUD/current; do echo "link $p -> $(readlink "$(P "$p")" 2>/dev/null || echo none)"; done
      for p in "$OLD_APP.service" "$OLD_CLOUD.service" "$OLD_CLOUD-backup.timer"; do echo "unit $p enabled=$(systemctl is-enabled "$p" 2>/dev/null || true)"; done
      echo "files in config.tgz:"; printf '  /%s\n' "${CONFIG_LIST[@]}"
      echo "folders in data.tgz:"; printf '  /%s\n' "${paths[@]}"
    } > "$dir/manifest.txt"
  else
    say "would write $BACKUP_DIR/manifest.txt (links, units, file list)"
  fi

  # 5. Check every part: present, not empty, readable archives.
  if applying; then
    local f
    for f in config.tgz data.tgz; do  # config.tgz again: it must still be there
      if [[ ! -s "$dir/$f" ]] || ! tar -tzf "$dir/$f" >/dev/null 2>&1; then warn "$f is missing or broken"; failed=1; fi
    done
    [[ -s "$dir/manifest.txt" ]] || failed=1
    if ((failed)); then
      warn "the backup is not complete: starting the old services again, nothing was moved"
      start_old_services
      BACKUP_DIR=""
      die "backup failed (see $dir)"
    fi
    chmod -R go-rwx -- "$dir"
    say "backup complete: $(du -sh "$dir" | cut -f1) in $BACKUP_DIR"
  fi
}

rename_database() {
  step "Database: $OLD_DB -> $NEW_DB, role $OLD_ROLE -> $NEW_ROLE (grants and owners stay: they follow the role)"
  local pass envfile
  envfile="$(P "/etc/$OLD_APP/app.env")"
  [[ -f "$envfile" ]] || envfile="$(P "/etc/$NEW_APP/app.env")"
  if fake_root; then
    say "would run (as postgres): SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$OLD_DB'"
    say "would run (as postgres): ALTER DATABASE $OLD_DB RENAME TO $NEW_DB"
    say "would run (as postgres): ALTER ROLE $OLD_ROLE RENAME TO $NEW_ROLE; ALTER ROLE $NEW_ROLE WITH PASSWORD '<from DATABASE_URL>'"
    return 0
  fi
  pass="$(db_password "$envfile")" || die "cannot read the database password from DATABASE_URL in $envfile"
  if db_exists "$OLD_DB"; then
    if applying; then
      say "+ ALTER DATABASE $OLD_DB RENAME TO $NEW_DB"
      psql_q <<SQL >/dev/null
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$OLD_DB' AND pid <> pg_backend_pid();
ALTER DATABASE $OLD_DB RENAME TO $NEW_DB;
SQL
    else say "would run: ALTER DATABASE $OLD_DB RENAME TO $NEW_DB (after closing its connections)"; fi
  else say "done already: database $NEW_DB"; fi
  if role_exists "$OLD_ROLE"; then
    if applying; then
      # Renaming a role clears an MD5 password (the name is its salt): set the same password again.
      say "+ ALTER ROLE $OLD_ROLE RENAME TO $NEW_ROLE; ALTER ROLE $NEW_ROLE PASSWORD (same as before)"
      psql_q <<SQL >/dev/null
ALTER ROLE $OLD_ROLE RENAME TO $NEW_ROLE;
ALTER ROLE $NEW_ROLE WITH LOGIN PASSWORD '$pass';
SQL
    else say "would run: ALTER ROLE $OLD_ROLE RENAME TO $NEW_ROLE; ALTER ROLE $NEW_ROLE WITH LOGIN PASSWORD '<same>'"; fi
  else say "done already: role $NEW_ROLE"; fi
}

move_folders() {
  step "Folders: move, point the release links at the new paths, leave a link at every old path"
  local pair old new link target
  for pair in "${DIR_MOVES[@]}"; do
    read -r old new <<<"$pair"
    if real_dir "$old"; then
      move "$old" "$new"
    elif real_dir "$new"; then
      say "done already: $new"
    else
      warn "skipped (not on this server): $old"; continue
    fi
    # The old path stays usable: a link to the new folder.
    if [[ -L "$(P "$old")" ]]; then say "link exists: $old -> $(readlink "$(P "$old")")"; else link "$new" "$old"; fi
  done
  # releases/<x> links were absolute: /opt/vibeport-app/releases/<x> -> /opt/manasites-app/releases/<x>.
  for link in "${CURRENT_LINKS[@]}"; do
    local cur="$link/current" newtarget
    if applying; then
      [[ -L "$(P "$cur")" ]] || { warn "no link $cur"; continue; }
      target="$(readlink "$(P "$cur")")"
    else
      # Nothing has moved in a dry run: read the link at its old path.
      local oldcur
      oldcur="$(sed -e "s|^/opt/$NEW_APP/|/opt/$OLD_APP/|" -e "s|^/opt/$NEW_SITE/|/opt/$OLD_SITE/|" -e "s|^/opt/$NEW_CLOUD/|/opt/$OLD_CLOUD/|" <<<"$cur")"
      target="$(readlink "$(P "$oldcur")" 2>/dev/null || true)"
      [[ -n "$target" ]] || { say "no link $oldcur (nothing to point again)"; continue; }
    fi
    newtarget="$(sed -e "s|^/opt/$OLD_APP/|/opt/$NEW_APP/|" -e "s|^/opt/$OLD_SITE/|/opt/$NEW_SITE/|" -e "s|^/opt/$OLD_CLOUD/|/opt/$NEW_CLOUD/|" <<<"$target")"
    if [[ "$newtarget" == "$target" ]]; then say "link fine: $cur -> $target"; continue; fi
    run ln -sfn -- "$newtarget" "$(guard "$link/current.new")"
    run mv -Tf -- "$(guard "$link/current.new")" "$(guard "$cur")"
  done
}

rename_users() {
  step "System users: $OLD_APP -> $NEW_APP, $OLD_CLOUD_USER -> $NEW_CLOUD_USER (same user ids: file owners stay right)"
  if fake_root; then
    say "would run: usermod -l $NEW_APP -d /var/lib/$NEW_APP/home $OLD_APP; groupmod -n $NEW_APP $OLD_APP"
    say "would run: usermod -l $NEW_CLOUD_USER -d /var/lib/$NEW_CLOUD $OLD_CLOUD_USER; groupmod -n $NEW_CLOUD_USER $OLD_CLOUD_USER"
    return 0
  fi
  local spec old new home
  for spec in "$OLD_APP:$NEW_APP:/var/lib/$NEW_APP/home" "$OLD_CLOUD_USER:$NEW_CLOUD_USER:/var/lib/$NEW_CLOUD"; do
    IFS=: read -r old new home <<<"$spec"
    if user_exists "$old"; then
      if applying && pgrep -u "$old" >/dev/null 2>&1; then die "processes still run as $old: $(pgrep -u "$old" | tr '\n' ' ')"; fi
      sys usermod -l "$new" -d "$home" "$old"
    else say "done already: user $new"; fi
    if group_exists "$old"; then sys groupmod -n "$new" "$old"; else say "done already: group $new"; fi
  done
}

rewrite_env_files() {
  step "Settings files: paths, DATABASE_URL, and a MANASITES_* copy of every THEMEBOT_*/VIBEPORT_* line (old lines stay)"
  local work file
  work="$(mktemp -d)"
  for file in "/etc/$NEW_APP/app.env" "/etc/$NEW_CLOUD/cloud.env" "$OLD_CADDY_ENV"; do
    local real="$(P "$file")" shown="$file"
    # In a dry run nothing has moved yet: read the old file.
    if ! applying; then
      if [[ "$file" == "/etc/$NEW_APP/app.env" ]]; then real="$(P "/etc/$OLD_APP/app.env")"; fi
      if [[ "$file" == "/etc/$NEW_CLOUD/cloud.env" ]]; then real="$(P "/etc/$OLD_CLOUD/cloud.env")"; fi
    fi
    [[ -f "$real" ]] || { warn "missing: $real"; continue; }
    env_transform "$real" "$work/new"
    if cmp -s "$real" "$work/new"; then say "unchanged: $shown"; continue; fi
    if applying; then
      # Same owner, group and mode as before; written beside it, then renamed over it.
      run cp -p -- "$real" "$real.rename-new"
      cat "$work/new" > "$real.rename-new"
      run mv -f -- "$real.rename-new" "$real"
    else
      say "would change $shown (secrets shown as <secret>):"
      # Only the changed lines (-U0), every secret-looking value hidden: the output is safe to share.
      diff -U0 "$real" "$work/new" \
        | sed -E -e 's/^([-+ ]?[A-Z0-9_]*(KEY|TOKEN|SECRET|PEPPER|PASS|SIGNING)[A-Z0-9_]*=).+/\1<secret>/' -e 's|(://[^:/@]+:)[^@]+@|\1<password>@|' \
        | sed 's/^/      /' || true
    fi
  done
  # Caddy's env file gets its new name; the old name stays as a link (scripts and notes use it).
  if [[ -L "$(P "$OLD_CADDY_ENV")" ]]; then
    say "done already: $OLD_CADDY_ENV is a link"
  elif [[ -f "$(P "$OLD_CADDY_ENV")" ]]; then
    run cp -p -- "$(guard "$OLD_CADDY_ENV")" "$(guard "$NEW_CADDY_ENV")"
    park "$OLD_CADDY_ENV" "$BACKUP_DIR/replaced"
    link "$NEW_CADDY_ENV" "$OLD_CADDY_ENV"
  fi
  rm -rf -- "$work"
}

install_new_units() {
  step "systemd: new units from the installed ones (names and paths changed), then start them"
  local work pair old new
  work="$(mktemp -d)"
  for pair in "${UNIT_MOVES[@]}"; do
    read -r old new <<<"$pair"
    if [[ -f "$(P "$UNIT_DIR/$new")" ]]; then say "exists: $UNIT_DIR/$new"; continue; fi
    [[ -f "$(P "$UNIT_DIR/$old")" ]] || { warn "missing: $UNIT_DIR/$old"; continue; }
    sed "${NAME_SED[@]}" "$(P "$UNIT_DIR/$old")" > "$work/$new"
    install_text "$work/$new" "$UNIT_DIR/$new" 0644
  done
  # The backup tool (same script, new name and defaults) and its cron line (if the server uses cron).
  if [[ -f "$(P "$OLD_BACKUP_TOOL")" && ! -f "$(P "$NEW_BACKUP_TOOL")" ]]; then
    sed "${NAME_SED[@]}" "$(P "$OLD_BACKUP_TOOL")" > "$work/backup-tool"
    install_text "$work/backup-tool" "$NEW_BACKUP_TOOL" 0755
  fi
  if [[ -f "$(P "$OLD_CRON")" ]]; then
    sed "${NAME_SED[@]}" "$(P "$OLD_CRON")" > "$work/cron"
    install_text "$work/cron" "$NEW_CRON" 0644
    park "$OLD_CRON" "$BACKUP_DIR/replaced"
  fi
  rm -rf -- "$work"
  sys systemctl daemon-reload
  sys systemctl enable --now "$NEW_CLOUD.service"
  wait_local "$CLOUD_PORT_HEALTH" 40 || { journalctl -u "$NEW_CLOUD" -n 40 --no-pager || true; die "$NEW_CLOUD did not become healthy"; }
  sys systemctl enable --now "$NEW_APP.service"
  wait_local "$APP_PORT_HEALTH" 90 || { journalctl -u "$NEW_APP" -n 40 --no-pager || true; die "$NEW_APP did not become healthy"; }
  sys systemctl enable --now "$NEW_CLOUD-backup.timer"
}

retire_old_units() {
  step "Old units: disable them and move their files into the backup (only now that the new ones run)"
  local pair old new
  if applying; then
    systemctl is-active --quiet "$NEW_CLOUD" && systemctl is-active --quiet "$NEW_APP" || die "the new services are not both active; the old units stay"
  fi
  for pair in "${UNIT_MOVES[@]}"; do
    read -r old new <<<"$pair"
    [[ -f "$(P "$UNIT_DIR/$old")" ]] || continue
    sys systemctl disable "$old" || true
    park "$UNIT_DIR/$old" "$BACKUP_DIR/replaced-units"
  done
  park "$OLD_BACKUP_TOOL" "$BACKUP_DIR/replaced"
  sys systemctl daemon-reload
  sys systemctl reset-failed || true
}

caddy_validate() {
  # Validate as the caddy user with the env file loaded. Its own exit code decides (no pipe).
  local env_file="$1" log="$2"
  if ! applying; then say "would run (as caddy): set -a; . $env_file; set +a; caddy validate --adapter caddyfile --config $CADDYFILE"; return 0; fi
  say "+ caddy validate (as caddy, with $env_file loaded)"
  if runuser -u caddy -- bash -c 'set -a; . "$1"; set +a; exec caddy validate --adapter caddyfile --config "$2"' _ "$env_file" "$CADDYFILE" >"$log" 2>&1; then
    say "Caddy config is valid"
    return 0
  fi
  sed 's/^/      /' "$log" >&2
  return 1
}

update_caddy() {
  step "Caddy: env file drop-in, landing page folder in the two site files, validate, then reload"
  local work f changed=0
  work="$(mktemp -d)"
  if [[ ! -f "$(P "$NEW_CADDY_DROPIN")" ]]; then
    # shellcheck disable=SC2016
    printf '# Written by rename-server-to-manasites.sh: gives the Caddyfile its {$CLOUD_DOMAIN} and {$ACME_EMAIL}.\n[Service]\nEnvironmentFile=%s\n' "$NEW_CADDY_ENV" > "$work/dropin"
    install_text "$work/dropin" "$NEW_CADDY_DROPIN" 0644
    park "$OLD_CADDY_DROPIN" "$BACKUP_DIR/replaced"
  fi
  for f in "${CADDY_SITE_FILES[@]}"; do
    [[ -f "$(P "$f")" ]] || continue
    sed "s|/opt/$OLD_SITE/|/opt/$NEW_SITE/|g" "$(P "$f")" > "$work/site"
    if cmp -s "$(P "$f")" "$work/site"; then say "unchanged: $f"; continue; fi
    install_text "$work/site" "$f" 0644
    changed=1
  done
  sys systemctl daemon-reload
  if ! caddy_validate "$NEW_CADDY_ENV" "$work/validate.log"; then
    warn "the new Caddy config does not validate: putting the two site files and the drop-in back"
    for f in "${CADDY_SITE_FILES[@]}" "$OLD_CADDY_DROPIN"; do
      tar -xzf "$(P "$BACKUP_DIR")/config.tgz" -C "${ROOT:-/}" -- "${f#/}" 2>/dev/null || true
    done
    run mv -f -- "$(guard "$NEW_CADDY_DROPIN")" "$(guard "$BACKUP_DIR/replaced")/manasites.conf.invalid"
    sys systemctl daemon-reload
    die "Caddy validate failed; Caddy still runs the old config (it was not reloaded)"
  fi
  # A separate step, only after the validate above returned 0.
  if ((changed)) || applying; then sys systemctl reload caddy; fi
  rm -rf -- "$work"
}

report_leftovers() {
  section "Other references to the old names (reported, not changed; the old paths are links, so they still work)"
  if fake_root; then say "skipped with ROOT set"; return 0; fi
  local f
  while IFS= read -r -d '' f; do
    if grep -qE 'vibeport-app|themebot-cloud|/opt/vibeport-site' "$f" 2>/dev/null; then warn "mentions an old path: $f"; fi
  done < <(find /root -maxdepth 1 -type f \( -name '*.sh' -o -name '*.env' \) -print0 2>/dev/null; find /etc/cron.d /etc/sudoers.d /usr/local/sbin -maxdepth 1 -type f -print0 2>/dev/null)
  local u
  for u in root "$NEW_APP" "$NEW_CLOUD_USER"; do
    crontab -l -u "$u" 2>/dev/null | grep -nE 'vibeport|themebot' | sed "s/^/   ! crontab of $u: /" || true
  done
}

do_rename() {
  preflight_rename
  if [[ -n "${RESUME:-}" ]]; then
    [[ "$RESUME" =~ ^/root/rename-backup-[0-9]{8}-[0-9]{6}$ && -s "$(P "$RESUME")/config.tgz" ]] || die "RESUME must be a /root/rename-backup-<time> folder with config.tgz"
    BACKUP_DIR="$RESUME"
    step "Resume with the backup in $BACKUP_DIR (no new backup)"
    sys systemctl stop "$OLD_APP.service" "$OLD_CLOUD.service" "$NEW_APP.service" "$NEW_CLOUD.service" 2>/dev/null || true
  else
    backup_before_stop
    stop_old_services
    backup_after_stop
  fi
  MOVED=1
  rename_database
  move_folders
  rename_users
  rewrite_env_files
  install_new_units
  retire_old_units
  update_caddy
  report_leftovers
  health_checks new
  section "Done"
  if applying; then
    say "Backup: $BACKUP_DIR  (keep it until the next normal deploy has worked)"
    say "Deploy from now on with SERVER_LAYOUT=new (deploy/deploy.sh and deploy/app/deploy-app.sh);"
    say "the database backup before a web-app deploy is now: pg_dump $NEW_DB"
  else
    say "This was a dry run. Nothing was changed. Run again with --apply to do it."
  fi
  ((CHECK_FAILED == 0)) || exit 2
}

# --- The way back ------------------------------------------------------------------------------------------------------
do_rollback() {
  section "Checks before the rollback (nothing is changed)"
  preflight_common
  local dir="${ROLLBACK_DIR%/}"
  [[ "$dir" =~ ^/root/rename-backup-[0-9]{8}-[0-9]{6}$ ]] || die "--rollback needs a /root/rename-backup-<yyyymmdd-hhmmss> folder (got: $dir)"
  BACKUP_DIR="$dir"
  [[ -s "$(P "$dir")/config.tgz" ]] || die "$dir/config.tgz is missing"
  if applying; then tar -tzf "$(P "$dir")/config.tgz" >/dev/null || die "$dir/config.tgz is broken"; fi
  say "layout now: $(layout_state); backup: $dir"

  step "Stop the new services"
  sys systemctl stop "$NEW_CLOUD-backup.timer" "$NEW_CLOUD-backup.service" "$NEW_APP.service" "$NEW_CLOUD.service" || true
  local pair old new
  for pair in "${UNIT_MOVES[@]}"; do
    read -r old new <<<"$pair"
    [[ -f "$(P "$UNIT_DIR/$new")" ]] && { sys systemctl disable "$new" || true; }
  done

  step "Folders back to the old names (the links at the old paths are removed first)"
  for pair in "${DIR_MOVES[@]}"; do
    read -r old new <<<"$pair"
    if real_dir "$new"; then
      unlink_link "$old"
      if applying || [[ ! -e "$(P "$old")" || -L "$(P "$old")" ]]; then move "$new" "$old"; fi
    elif real_dir "$old"; then say "already back: $old"
    else warn "neither $old nor $new is a folder — restore from $dir/data.tgz by hand if needed"; fi
  done
  local link target oldtarget
  for link in "/opt/$OLD_APP" "/opt/$OLD_SITE" "/opt/$OLD_CLOUD"; do
    applying || { say "would point $link/current back at /opt/<old name>/releases/..."; continue; }
    [[ -L "$(P "$link/current")" ]] || continue
    target="$(readlink "$(P "$link/current")")"
    oldtarget="$(sed -e "s|^/opt/$NEW_APP/|/opt/$OLD_APP/|" -e "s|^/opt/$NEW_SITE/|/opt/$OLD_SITE/|" -e "s|^/opt/$NEW_CLOUD/|/opt/$OLD_CLOUD/|" <<<"$target")"
    [[ "$oldtarget" == "$target" ]] && continue
    run ln -sfn -- "$oldtarget" "$(guard "$link/current.new")"
    run mv -Tf -- "$(guard "$link/current.new")" "$(guard "$link/current")"
  done

  step "Users back"
  if fake_root; then say "would run: usermod -l $OLD_APP -d /var/lib/$OLD_APP/home $NEW_APP; groupmod -n $OLD_APP $NEW_APP; same for $NEW_CLOUD_USER -> $OLD_CLOUD_USER"
  else
    local spec home
    for spec in "$NEW_APP:$OLD_APP:/var/lib/$OLD_APP/home" "$NEW_CLOUD_USER:$OLD_CLOUD_USER:/var/lib/$OLD_CLOUD"; do
      IFS=: read -r new old home <<<"$spec"
      if user_exists "$new" && ! user_exists "$old"; then sys usermod -l "$old" -d "$home" "$new"; fi
      if group_exists "$new" && ! group_exists "$old"; then sys groupmod -n "$old" "$new"; fi
    done
  fi

  step "Config files back from $dir/config.tgz (env files, old units, Caddy env + drop-in + the two site files, cron, backup tool)"
  unlink_link "$OLD_CADDY_ENV"
  run tar -xzf "$(guard "$dir/config.tgz")" -C "${ROOT:-/}"
  # Files only the new layout has: moved into the backup folder, not deleted.
  for pair in "${UNIT_MOVES[@]}"; do
    read -r old new <<<"$pair"
    park "$UNIT_DIR/$new" "$dir/rollback-removed"
  done
  park "$NEW_CADDY_DROPIN" "$dir/rollback-removed"
  park "$NEW_CADDY_ENV" "$dir/rollback-removed"
  park "$NEW_CRON" "$dir/rollback-removed"
  park "$NEW_BACKUP_TOOL" "$dir/rollback-removed"

  step "Database back: $NEW_DB -> $OLD_DB, role $NEW_ROLE -> $OLD_ROLE"
  if fake_root || ! applying; then
    say "would run: ALTER DATABASE $NEW_DB RENAME TO $OLD_DB; ALTER ROLE $NEW_ROLE RENAME TO $OLD_ROLE; ALTER ROLE $OLD_ROLE PASSWORD '<from the restored app.env>'"
  else
    local pass
    pass="$(db_password "/etc/$OLD_APP/app.env")" || die "cannot read the database password from /etc/$OLD_APP/app.env"
    if db_exists "$NEW_DB" && ! db_exists "$OLD_DB"; then
      say "+ ALTER DATABASE $NEW_DB RENAME TO $OLD_DB"
      psql_q <<SQL >/dev/null
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$NEW_DB' AND pid <> pg_backend_pid();
ALTER DATABASE $NEW_DB RENAME TO $OLD_DB;
SQL
    fi
    if role_exists "$NEW_ROLE" && ! role_exists "$OLD_ROLE"; then
      say "+ ALTER ROLE $NEW_ROLE RENAME TO $OLD_ROLE (same password again)"
      psql_q <<SQL >/dev/null
ALTER ROLE $NEW_ROLE RENAME TO $OLD_ROLE;
ALTER ROLE $OLD_ROLE WITH LOGIN PASSWORD '$pass';
SQL
    fi
    db_exists "$OLD_DB" || die "database $OLD_DB is not back. Restore it: runuser -u postgres -- pg_restore -C -d postgres $dir/db-$OLD_DB.dump"
  fi

  step "Start the old services"
  sys systemctl daemon-reload
  sys systemctl enable --now "$OLD_CLOUD.service"
  wait_local "$CLOUD_PORT_HEALTH" 40 || warn "$OLD_CLOUD is not healthy yet: journalctl -u $OLD_CLOUD -n 50"
  sys systemctl enable --now "$OLD_APP.service"
  wait_local "$APP_PORT_HEALTH" 90 || warn "$OLD_APP is not healthy yet: journalctl -u $OLD_APP -n 50"
  sys systemctl enable --now "$OLD_CLOUD-backup.timer"

  step "Caddy: validate with $OLD_CADDY_ENV, then reload"
  local log
  log="$(mktemp)"
  caddy_validate "$OLD_CADDY_ENV" "$log" || die "Caddy validate failed after the rollback: the files are back from config.tgz; check $CADDYFILE by hand (Caddy was not reloaded)"
  sys systemctl reload caddy
  rm -f -- "$log"

  health_checks old
  section "Rollback done"
  applying || say "This was a dry run. Nothing was changed. Run again with --apply to do it."
  ((CHECK_FAILED == 0)) || exit 2
}

case "$ACTION" in
  rename) do_rename ;;
  rollback) do_rollback ;;
  check)
    preflight_common
    if [[ "$(layout_state)" == old ]]; then health_checks old; else health_checks new; fi
    exit "$CHECK_FAILED" ;;
esac
