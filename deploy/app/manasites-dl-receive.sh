#!/usr/bin/env bash
# Receives a Manasites installer upload from GitHub Actions. It is the FORCED COMMAND of one SSH key
# (root's authorized_keys: restrict,command="/usr/local/sbin/manasites-dl-receive"), so that key can do
# nothing else. Input on stdin: a .tar.gz with only these entries (no ./ prefix):
#   windows/  windows/Manasites-Setup-X.Y.Z-x64.exe  windows/Manasites-Setup-X.Y.Z-x64.exe.blockmap  windows/latest.yml
#   mac/  mac/Manasites-X.Y.Z-arm64.dmg  mac/Manasites-X.Y.Z-x64.dmg
# Files land in /opt/manasites-downloads/<DL_TOKEN>/{windows,mac}/ (served at https://manasites.com/dl/...,
# see deploy/app/manasites.caddy). latest.yml (the Windows update feed) is moved in last. The last 3
# versions are kept. Then the Cloud's "downloads" setting (Admin → Settings) gets the new links.
#
# "win/" is FROZEN since 2026-12-06: it is the update feed of apps with the old id com.themebot.desktop.
# A build with the new id com.manasites.desktop in that feed would be installed by those apps as a
# second app in the same folder. So uploads to win/ are refused, and its files stay as they are.
# Installed by hand as /usr/local/sbin/manasites-dl-receive; config /etc/manasites-dl.conf: DL_TOKEN=…
set -euo pipefail
umask 022
. /etc/manasites-dl.conf
[[ "${DL_TOKEN:-}" =~ ^[a-z0-9]{16,64}$ ]] || { echo "bad DL_TOKEN in /etc/manasites-dl.conf"; exit 1; }
ROOT="/opt/manasites-downloads/$DL_TOKEN"
TMP="$(mktemp -d /var/tmp/manasites-dl.XXXXXX)"; trap 'rm -rf "$TMP"' EXIT
# Work inside the temp folder: a forced command starts in root's home, and nothing here may ever touch it.
cd "$TMP"

# 1. Read the upload (at most 2.5 GB) and check every entry before extracting anything.
head -c 2500000000 > "$TMP/in.tgz"
tar -tvzf "$TMP/in.tgz" | awk '{print substr($1,1,1), $NF}' > "$TMP/list"
[[ -s "$TMP/list" ]] || { echo "empty upload"; exit 1; }
VER='[0-9]+\.[0-9]+\.[0-9]+'
while read -r type name; do
  case "$type" in
    d) [[ "$name" =~ ^(windows|mac)/?$ ]] || { echo "refused folder: $name (win/ is frozen: see the top of this script)"; exit 1; } ;;
    -) [[ "$name" =~ ^windows/(Manasites-Setup-$VER-x64\.exe(\.blockmap)?|latest\.yml)$ || "$name" =~ ^mac/Manasites-$VER-(arm64|x64)\.dmg$ ]] || { echo "refused file: $name"; exit 1; } ;;
    *) echo "refused entry type $type: $name"; exit 1 ;;
  esac
done < "$TMP/list"

mkdir -p "$TMP/x"
tar -xzf "$TMP/in.tgz" -C "$TMP/x" --no-same-owner --no-same-permissions
install -d -m 0755 "$ROOT/windows" "$ROOT/mac"

# 2. Installers first, the update feed last (so a client never sees a feed for a file not there yet).
shopt -s nullglob
for f in "$TMP/x"/windows/*.exe "$TMP/x"/windows/*.blockmap "$TMP/x"/mac/*.dmg; do
  sub="$(basename "$(dirname "$f")")"
  install -m 0644 "$f" "$ROOT/$sub/.incoming-$(basename "$f")" && mv -f "$ROOT/$sub/.incoming-$(basename "$f")" "$ROOT/$sub/$(basename "$f")"
done
[[ -f "$TMP/x/windows/latest.yml" ]] && install -m 0644 "$TMP/x/windows/latest.yml" "$ROOT/windows/.incoming-latest.yml" && mv -f "$ROOT/windows/.incoming-latest.yml" "$ROOT/windows/latest.yml"

# 3. Keep the last 3 versions of each kind. The pattern is expanded into an array first: with no match
# the array is empty and nothing runs. (2026-11-28: an earlier `ls -1t $1` with no match listed the
# current folder, root's home, and deleted its plain files. Never pass an unchecked glob to ls/rm.)
keep() {
  local files=() f
  for f in $1; do [[ -f "$f" && "$f" == "$ROOT"/* ]] && files+=("$f"); done
  (( ${#files[@]} > 3 )) || return 0
  ls -1t -- "${files[@]}" | tail -n +4 | while IFS= read -r f; do [[ "$f" == "$ROOT"/* ]] && rm -f -- "$f"; done
}
# win/ (frozen) is not cleaned: its feed must keep pointing at an installer that exists.
keep "$ROOT/windows/Manasites-Setup-*-x64.exe"; keep "$ROOT/windows/Manasites-Setup-*-x64.exe.blockmap"
keep "$ROOT/mac/Manasites-*-arm64.dmg"; keep "$ROOT/mac/Manasites-*-x64.dmg"

# 4. Point Admin → Settings → Downloads at the newest files (keeps the note the owner wrote).
newest() {
  local files=() f
  for f in $1; do [[ -f "$f" ]] && files+=("$f"); done
  (( ${#files[@]} )) || return 0
  ls -1t -- "${files[@]}" | head -n 1
}
WIN="$(newest "$ROOT/windows/Manasites-Setup-*-x64.exe")"; ARM="$(newest "$ROOT/mac/Manasites-*-arm64.dmg")"; INTEL="$(newest "$ROOT/mac/Manasites-*-x64.dmg")"
BASE="https://manasites.com/dl/$DL_TOKEN"
# The Cloud's settings: new server layout first, then the old one (deploy/RENAME-SERVER.md).
CLOUD_ENV=/etc/manasites-cloud/cloud.env
[[ -f "$CLOUD_ENV" ]] || CLOUD_ENV=/etc/themebot-cloud/cloud.env
ADMIN="$(sed -n 's/^ADMIN_TOKEN=//p' "$CLOUD_ENV" | head -n 1 | sed "s/^['\"]//; s/['\"]$//")"
MDL_ADMIN="$ADMIN" MDL_BASE="$BASE" MDL_WIN="${WIN##*/}" MDL_ARM="${ARM##*/}" MDL_INTEL="${INTEL##*/}" node -e '
const e = process.env, api = "http://127.0.0.1:8800/v1/admin/downloads";
const headers = { Authorization: `Bearer ${e.MDL_ADMIN}`, "X-Admin-Email": "uploads@manasites.com", "Content-Type": "application/json" };
const ver = (name) => (name.match(/(\d+\.\d+\.\d+)/) || [])[1] || null;
const entry = (dir, name, old) => (name ? { url: `${e.MDL_BASE}/${dir}/${name}`, version: ver(name) } : (old || { url: null, version: null }));
(async () => {
  const current = await (await fetch(api, { headers })).json();
  const body = { note: current.note ?? null, windows: entry("windows", e.MDL_WIN, current.windows), macArm: entry("mac", e.MDL_ARM, current.macArm), macIntel: entry("mac", e.MDL_INTEL, current.macIntel) };
  const r = await fetch(api, { method: "PUT", headers, body: JSON.stringify(body) });
  if (!r.ok) { console.log(`admin links not updated: HTTP ${r.status}`); process.exit(1); }
  console.log(`admin links updated: windows ${body.windows.version} · mac arm ${body.macArm.version} · mac intel ${body.macIntel.version}`);
})().catch((err) => { console.log(`admin links not updated: ${err.message}`); process.exit(1); });'
echo "stored: ${WIN##*/} ${ARM##*/} ${INTEL##*/}"
