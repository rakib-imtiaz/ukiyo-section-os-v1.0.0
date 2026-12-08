<#
.SYNOPSIS
  Starts the local demo with the real Stripe TEST key, for step 2 of
  docs/launch-setup/11-stripe-test-pilot.md (local end-to-end test). The OWNER runs it.

.DESCRIPTION
  - Reads only the STRIPE_SECRET_KEY= line from your secrets file (%USERPROFILE%\.manasites\secrets.env
    when it exists, else %USERPROFILE%\.vibeport\secrets.env). Every other line is skipped. The webhook
    secret is not used: no Stripe webhook reaches this computer.
  - Refuses a live key. The key must start with sk_test_ or rk_test_.
  - Gives the key only to the demo it starts (environment of that process). Prints it masked.
  - Starts, in the background, with output in .hosted-dev\stripe-test\*.log:
      npm run hosted:dev   Cloud on 8800, app server 8797, web app 5187, demo site 5197
      npm run site:dev     landing page on 5199 (it calls the local Cloud on 8800)
    with the 4 test prices as STRIPE_CATALOG and its own data folder (.hosted-dev\stripe-test).
    No real AI: builds use the scripted fake model. No Shopify store.
  - -Stop ends both (the process ids are in the lock file).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/hosted/dev-stripe-test.ps1
  powershell -ExecutionPolicy Bypass -File scripts/hosted/dev-stripe-test.ps1 -Stop
#>
param([switch]$Stop)
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$dataDir = Join-Path $root '.hosted-dev\stripe-test'
$lock = Join-Path $env:USERPROFILE '.claude\jobs\56a32334\tmp\hosted-dev.lock'

function Stop-Tree([int]$procId) {
  if (Get-Process -Id $procId -ErrorAction SilentlyContinue) { & taskkill.exe /PID $procId /T /F | Out-Null }
}

if ($Stop) {
  if (-not (Test-Path $lock)) { Write-Output 'Nothing to stop (no lock file).'; exit 0 }
  $info = Get-Content $lock -Raw | ConvertFrom-Json
  foreach ($procId in @($info.pids)) { Stop-Tree ([int]$procId) }
  Remove-Item $lock -Force
  Write-Output 'Stopped the local Stripe test demo.'
  exit 0
}

if (Test-Path $lock) { throw "Another local demo holds the lock ($lock). Stop it first (-Stop), or delete the lock if nothing runs." }

# Ports the demo needs. hosted:dev checks its own too; this also covers the landing page.
$busy = @()
foreach ($p in 8800, 8797, 5187, 5197, 5199) {
  if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) { $busy += $p }
}
if ($busy.Count) { throw "Ports already in use: $($busy -join ', '). Stop what uses them first." }

$candidates = @((Join-Path $env:USERPROFILE '.manasites\secrets.env'), (Join-Path $env:USERPROFILE '.vibeport\secrets.env'))
$secrets = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $secrets) { throw 'No secrets file found (.manasites\secrets.env or .vibeport\secrets.env in your user folder).' }

$key = $null
foreach ($line in [System.IO.File]::ReadLines($secrets)) {
  if ($line -match '^\s*STRIPE_SECRET_KEY\s*=\s*(.*?)\s*$') { $key = $Matches[1].Trim('"', "'") }
}
if (-not $key) { throw "STRIPE_SECRET_KEY= is missing in $secrets." }
if ($key -match '^(sk|rk)_live_') { throw 'That is a LIVE key. This script only takes a test key (sk_test_ or rk_test_).' }
if ($key -notmatch '^(sk|rk)_test_[A-Za-z0-9]{8,}$') { throw 'STRIPE_SECRET_KEY does not look like a Stripe test key (sk_test_… or rk_test_…).' }
$masked = $key.Substring(0, $key.IndexOf('_', 3) + 1) + '...' + $key.Substring($key.Length - 4)

# The test prices made on 2026-12-06 (docs/launch-setup/11-stripe-test-pilot.md). Not secret.
$catalog = '{"solo-monthly":{"price":"price_1UfPWm7Q8JAQGlPKIiLp4Xxe","plan":"desktop_solo","seats":1},' +
  '"solo-yearly":{"price":"price_1UjQ5s7Q8JAQGlPK3ktNlWo5","plan":"desktop_solo","seats":1},' +
  '"studio-monthly":{"price":"price_1UfPXB7Q8JAQGlPKpdMdvL3Y","plan":"desktop_studio","seats":3},' +
  '"studio-yearly":{"price":"price_1UjQ6s7Q8JAQGlPKSVfCfxHE","plan":"desktop_studio","seats":3}}'

New-Item -ItemType Directory -Force $dataDir | Out-Null

# Child processes inherit this window's environment; nothing here is written to disk.
$env:STRIPE_SECRET_KEY = $key
$env:STRIPE_WEBHOOK_SECRET = ''
$env:STRIPE_CATALOG = $catalog
$env:STRIPE_ALLOW_TEST_MODE = '1'
$env:CLOUD_APP_URL = 'http://127.0.0.1:5187'
$env:HOSTED_CLOUD_PORT = '8800'
$env:HOSTED_DEV_DIR = $dataDir
$env:HOSTED_DEV_FAKE_STRIPE = ''

$node = (Get-Command node.exe).Source
$demo = Start-Process -FilePath $node -ArgumentList 'scripts/hosted/dev.mjs' -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput (Join-Path $dataDir 'dev.log') -RedirectStandardError (Join-Path $dataDir 'dev.err.log')
$site = Start-Process -FilePath $node -ArgumentList 'scripts/site/serve.mjs' -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput (Join-Path $dataDir 'site.log') -RedirectStandardError (Join-Path $dataDir 'site.err.log')

$env:STRIPE_SECRET_KEY = ''
$key = $null

New-Item -ItemType Directory -Force (Split-Path $lock) | Out-Null
@{ owner = 'stripe-test (dev-stripe-test.ps1)'; started = (Get-Date).ToString('o'); pids = @($demo.Id, $site.Id); ports = @(8800, 8797, 5187, 5197, 5199) } |
  ConvertTo-Json | Set-Content -Path $lock -Encoding utf8

Write-Output "Stripe key           = $masked (test)"
Write-Output 'Started in the background (about 30 seconds to be ready):'
Write-Output '  web app       http://127.0.0.1:5187'
Write-Output '  landing page  http://127.0.0.1:5199/?pilot=1#pricing'
Write-Output "Logs: $dataDir"
Write-Output 'Stop: powershell -ExecutionPolicy Bypass -File scripts/hosted/dev-stripe-test.ps1 -Stop'
