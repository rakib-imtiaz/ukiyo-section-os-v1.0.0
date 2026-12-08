<#
.SYNOPSIS
  Puts the Stripe TEST key and webhook secret on the Cloud server, for the payment pilot
  (docs/launch-setup/11-stripe-test-pilot.md, step 2). The OWNER runs it. It restarts nothing.

.DESCRIPTION
  1. Reads only the lines STRIPE_SECRET_KEY= and STRIPE_WEBHOOK_SECRET= from your local secrets file
     (default %USERPROFILE%\.manasites\secrets.env when it exists, else %USERPROFILE%\.vibeport\secrets.env).
     Every other line is skipped and never kept.
  2. Refuses live keys (sk_live_, rk_live_). The key must start with sk_test_ or rk_test_, the webhook
     secret with whsec_.
  3. Over SSH, writes or replaces those two lines in the Cloud's cloud.env. Which file: see -Layout.
     The values go through SSH's input (stdin), never on a command line. The file keeps its owner and
     mode. The old file is kept as /root/cloud.env.before-stripe-test-<time> (same owner and mode).
  4. Prints only masked values (prefix and last 4 characters), the file it changed and the command
     that restarts the Cloud.

  After it: restart the Cloud yourself with the command it printed (systemctl restart manasites-cloud
  after the server move, themebot-cloud before it), then check its log for "Stripe" warnings.
  See 11-stripe-test-pilot.md.

.PARAMETER Layout
  Which server layout (deploy/RENAME-SERVER.md). auto (default): /etc/manasites-cloud/cloud.env when it
  exists on the server, else /etc/themebot-cloud/cloud.env. new: only the first. old: only the second.
  -RemoteFile, when given, wins over this.

.PARAMETER Check
  Read and check the two values, print them masked, and stop. Nothing is sent.

.PARAMETER LocalTarget
  For tests only: change this local file instead of the server (no SSH). Needs Git's sh.exe.

.PARAMETER LocalRoot
  For tests only: run the server step on this local folder as if it were the server's "/" (it picks
  <LocalRoot>/etc/…/cloud.env by -Layout, and keeps the old file in <LocalRoot>/root). No SSH.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\push-stripe-test-env.ps1 -Check
  powershell -ExecutionPolicy Bypass -File deploy\push-stripe-test-env.ps1
#>
[CmdletBinding()]
param(
  [string]$SecretsFile = '',
  [string]$ServerHost = '179.197.243.215',
  [string]$ServerUser = 'root',
  [string]$KeyFile = (Join-Path $env:USERPROFILE '.ssh\themebot_vps_ed25519'),
  [ValidateSet('auto', 'old', 'new')]
  [string]$Layout = 'auto',
  [string]$RemoteFile = '',
  [switch]$Check,
  [string]$LocalTarget = '',
  [string]$LocalRoot = ''
)

$ErrorActionPreference = 'Stop'

function Stop-WithError([string]$message) {
  Write-Host "ERROR: $message" -ForegroundColor Red
  exit 1
}

# Prefix + last 4: "sk_test_...AbCd", "whsec_...WxYz". Never more.
function Get-Masked([string]$value) {
  if ($value -match '^(sk_test_|rk_test_|whsec_)') { $prefix = $Matches[1] } else { $prefix = '' }
  if ($value.Length -lt 12) { return "$prefix...(too short)" }
  return "$prefix..." + $value.Substring($value.Length - 4)
}

# --- 1. Read only the two lines ---------------------------------------------------------------
# The secrets folder: .manasites since the rename, .vibeport before. Only Test-Path here: the file is
# read once, below, for the two lines.
if (-not $SecretsFile) {
  $SecretsFile = Join-Path $env:USERPROFILE '.manasites\secrets.env'
  if (-not (Test-Path -LiteralPath $SecretsFile -PathType Leaf)) { $SecretsFile = Join-Path $env:USERPROFILE '.vibeport\secrets.env' }
}
if (-not (Test-Path -LiteralPath $SecretsFile -PathType Leaf)) { Stop-WithError "Secrets file not found: $SecretsFile" }
$values = @{}
foreach ($line in [System.IO.File]::ReadLines($SecretsFile)) {
  if ($line -match '^\s*(?:export\s+)?(STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET)\s*=(.*)$') {
    $name = $Matches[1]
    $raw = $Matches[2].Trim()
    if ($raw.Length -ge 2 -and (($raw.StartsWith('"') -and $raw.EndsWith('"')) -or ($raw.StartsWith("'") -and $raw.EndsWith("'")))) { $raw = $raw.Substring(1, $raw.Length - 2) }
    if ($values.ContainsKey($name)) { Stop-WithError "$name appears more than once in the secrets file. Keep one line." }
    $values[$name] = $raw
  }
}
$key = $values['STRIPE_SECRET_KEY']
$whsec = $values['STRIPE_WEBHOOK_SECRET']

# --- 2. Check them --------------------------------------------------------------------------
if (-not $key) { Stop-WithError 'No STRIPE_SECRET_KEY= line in the secrets file.' }
if (-not $whsec) { Stop-WithError 'No STRIPE_WEBHOOK_SECRET= line in the secrets file. Make the webhook endpoint in the Stripe Dashboard (test mode) first.' }
if ($key -match '^(sk|rk)_live_') { Stop-WithError 'STRIPE_SECRET_KEY is a LIVE key. This script sends test keys only. Nothing was sent.' }
if ($key -notmatch '^(sk|rk)_test_[A-Za-z0-9]{8,}$') { Stop-WithError 'STRIPE_SECRET_KEY must start with sk_test_ or rk_test_ (letters and digits only after it). Nothing was sent.' }
if ($whsec -notmatch '^whsec_[A-Za-z0-9+/=_-]{8,}$') { Stop-WithError 'STRIPE_WEBHOOK_SECRET must start with whsec_. Nothing was sent.' }

Write-Host "STRIPE_SECRET_KEY     = $(Get-Masked $key)"
Write-Host "STRIPE_WEBHOOK_SECRET = $(Get-Masked $whsec)"
if ($Check) { Write-Host 'Check only: nothing was sent.'; exit 0 }

# --- 3. The script that runs on the other side (no secrets in it) ----------------------------
# It picks the first file of __TARGETS__ that exists, reads the two values from stdin, writes the new
# file next to the old one, gives it the old file's owner and mode, keeps a copy of the old file, then
# moves the new one in place.
$shScript = @'
set -eu
umask 077
f=''
for candidate in __TARGETS__; do if [ -f "$candidate" ]; then f=$candidate; break; fi; done
backup_dir='__BACKUP_DIR__'
IFS= read -r k || true
IFS= read -r w || true
cr=$(printf '\r')
bom=$(printf '\357\273\277')
k=${k#"$bom"}
k=${k%"$cr"}
w=${w%"$cr"}
case "$k" in sk_test_*|rk_test_*) ;; *) echo 'refused: not a test key' >&2; exit 4 ;; esac
case "$k" in *[!A-Za-z0-9_]*) echo 'refused: unexpected characters in the key' >&2; exit 4 ;; esac
case "$w" in whsec_*) ;; *) echo 'refused: not a webhook secret' >&2; exit 4 ;; esac
case "$w" in *[!A-Za-z0-9+/=_-]*) echo 'refused: unexpected characters in the webhook secret' >&2; exit 4 ;; esac
[ -n "$f" ] || { echo 'missing: none of these files exists: '"__TARGETS__" >&2; exit 3; }
tmp=$(mktemp "$f.new.XXXXXX")
trap 'rm -f "$tmp"' EXIT
seen_k=0
seen_w=0
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    STRIPE_SECRET_KEY=*|"export STRIPE_SECRET_KEY="*)
      if [ "$seen_k" = 0 ]; then printf 'STRIPE_SECRET_KEY=%s\n' "$k"; fi
      seen_k=1 ;;
    STRIPE_WEBHOOK_SECRET=*|"export STRIPE_WEBHOOK_SECRET="*)
      if [ "$seen_w" = 0 ]; then printf 'STRIPE_WEBHOOK_SECRET=%s\n' "$w"; fi
      seen_w=1 ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$f" > "$tmp"
if [ "$seen_k" = 0 ]; then printf 'STRIPE_SECRET_KEY=%s\n' "$k" >> "$tmp"; fi
if [ "$seen_w" = 0 ]; then printf 'STRIPE_WEBHOOK_SECRET=%s\n' "$w" >> "$tmp"; fi
chown --reference="$f" "$tmp" 2>/dev/null || true
chmod --reference="$f" "$tmp"
copy="$backup_dir/$(basename "$f").before-stripe-test-$(date +%Y%m%d-%H%M%S)"
cp -p "$f" "$copy"
mv "$tmp" "$f"
trap - EXIT
if [ "$seen_k" = 1 ]; then echo 'STRIPE_SECRET_KEY: replaced'; else echo 'STRIPE_SECRET_KEY: added'; fi
if [ "$seen_w" = 1 ]; then echo 'STRIPE_WEBHOOK_SECRET: replaced'; else echo 'STRIPE_WEBHOOK_SECRET: added'; fi
echo "changed: $f"
echo "old file kept as $copy"
case "$f" in
  */etc/manasites-cloud/*) echo 'restart: systemctl restart manasites-cloud' ;;
  */etc/themebot-cloud/*) echo 'restart: systemctl restart themebot-cloud' ;;
esac
'@

# Runs a program with the two values on its stdin (LF line ends). Arguments hold no secrets.
function Invoke-WithValues([string]$exe, [string]$arguments) {
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $exe
  $info.Arguments = $arguments
  $info.UseShellExecute = $false
  $info.RedirectStandardInput = $true
  # The stdin writer takes the console's input encoding; with UTF-8 it would send a BOM first.
  try { [Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
  $process = [System.Diagnostics.Process]::Start($info)
  $bytes = [System.Text.Encoding]::ASCII.GetBytes("$key`n$whsec`n")
  $process.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
  $process.StandardInput.Close()
  $process.WaitForExit()
  return $process.ExitCode
}

# The command the other side runs: the script (base64; no secrets in it), whose sh reads the values from stdin.
# $targets: the files to try, in order; each one goes in single quotes (no ' allowed in a path).
function Get-RemoteCommand([string[]]$targets, [string]$backupDir) {
  foreach ($target in @($targets) + $backupDir) { if ($target.Contains("'")) { Stop-WithError "Unexpected quote in path: $target" } }
  $quoted = ($targets | ForEach-Object { "'" + $_ + "'" }) -join ' '
  $script = $shScript.Replace('__TARGETS__', $quoted).Replace('__BACKUP_DIR__', $backupDir)
  $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes(($script -replace "`r`n", "`n")))
  return 'sh -c "$(echo ' + $b64 + ' | base64 -d)"'
}
# Windows passes an argument in double quotes, with \" for a quote inside it; ssh joins the rest for the remote shell.
function Get-Quoted([string]$text) { return '"' + $text.Replace('"', '\"') + '"' }

if ($LocalTarget) {
  # Test mode: the same command as on the server, run by Git's sh.exe on a local file. No SSH.
  if (-not (Test-Path -LiteralPath $LocalTarget -PathType Leaf)) { Stop-WithError "Local target not found: $LocalTarget" }
  $shExe = $null
  foreach ($candidate in @("$env:ProgramFiles\Git\bin\sh.exe", "$env:ProgramFiles\Git\usr\bin\sh.exe")) { if (Test-Path -LiteralPath $candidate) { $shExe = $candidate; break } }
  if (-not $shExe) { Stop-WithError "Git's sh.exe not found (needed for -LocalTarget)." }
  $full = (Resolve-Path -LiteralPath $LocalTarget).Path
  $posix = $full -replace '\\', '/'
  if ($posix -match '^([A-Za-z]):/(.*)$') { $posix = '/' + $Matches[1].ToLower() + '/' + $Matches[2] }
  $code = Invoke-WithValues $shExe ('-c ' + (Get-Quoted (Get-RemoteCommand @($posix) ($posix -replace '/[^/]+$', ''))))
  if ($code -ne 0) { Stop-WithError "The local test run failed (exit $code)." }
  Write-Host "Local test target updated: $LocalTarget"
  exit 0
}

# --- 4. Which file on the server ----------------------------------------------------------------
$newFile = '/etc/manasites-cloud/cloud.env'
$oldFile = '/etc/themebot-cloud/cloud.env'
if ($RemoteFile) { $targets = @($RemoteFile) }
elseif ($Layout -eq 'new') { $targets = @($newFile) }
elseif ($Layout -eq 'old') { $targets = @($oldFile) }
else { $targets = @($newFile, $oldFile) }
foreach ($target in $targets) { if ($target -notmatch '^/[A-Za-z0-9._/-]+$') { Stop-WithError "Unexpected remote file path: $target" } }

if ($LocalRoot) {
  # Test mode: the server step on a local folder that stands in for the server's "/". No SSH.
  if (-not (Test-Path -LiteralPath $LocalRoot -PathType Container)) { Stop-WithError "Local root not found: $LocalRoot" }
  $shExe = $null
  foreach ($candidate in @("$env:ProgramFiles\Git\bin\sh.exe", "$env:ProgramFiles\Git\usr\bin\sh.exe")) { if (Test-Path -LiteralPath $candidate) { $shExe = $candidate; break } }
  if (-not $shExe) { Stop-WithError "Git's sh.exe not found (needed for -LocalRoot)." }
  $root = (Resolve-Path -LiteralPath $LocalRoot).Path -replace '\\', '/'
  if ($root -match '^([A-Za-z]):/(.*)$') { $root = '/' + $Matches[1].ToLower() + '/' + $Matches[2] }
  $root = $root.TrimEnd('/')
  $code = Invoke-WithValues $shExe ('-c ' + (Get-Quoted (Get-RemoteCommand ($targets | ForEach-Object { $root + $_ }) ($root + '/root'))))
  if ($code -ne 0) { Stop-WithError "The local test run failed (exit $code)." }
  exit 0
}

# --- 5. Send it -----------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $KeyFile -PathType Leaf)) { Stop-WithError "SSH key not found: $KeyFile" }
$ssh = (Get-Command ssh.exe -ErrorAction SilentlyContinue)
if (-not $ssh) { Stop-WithError 'ssh.exe not found. Install the Windows OpenSSH client.' }
$arguments = '-i "' + $KeyFile + '" -o BatchMode=yes -o ConnectTimeout=15 ' + $ServerUser + '@' + $ServerHost + ' ' + (Get-Quoted (Get-RemoteCommand $targets '/root'))
Write-Host "Writing the two lines to ${ServerUser}@${ServerHost}: the first of $($targets -join ', ') that exists ..."
$code = Invoke-WithValues $ssh.Source $arguments
if ($code -ne 0) { Stop-WithError "The server step failed (exit $code). Nothing was restarted." }
Write-Host 'Done. Nothing was restarted. Next: restart the Cloud yourself (the "restart:" line above) and check its log.'
