# SmartAttend Android APK via Expo EAS (cloud build — no Android Studio needed).
# Prereqs: Node, free https://expo.dev account, then: npx eas-cli login
#
# Usage:
#   .\scripts\build-mobile-apk.ps1
#   .\scripts\build-mobile-apk.ps1 -ApiUrl "http://3.110.237.56:18000"

param(
  [string]$ApiUrl = "http://3.110.237.56:18000"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location (Join-Path $Root "mobile")

$env:EXPO_PUBLIC_API_URL = $ApiUrl.TrimEnd('/')
Write-Host "API for APK: $env:EXPO_PUBLIC_API_URL"

if (-not (Test-Path "node_modules")) {
  npm ci --no-audit --no-fund
}

eas whoami 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Run first:  eas login"
  exit 1
}

$appJson = Get-Content "app.json" -Raw | ConvertFrom-Json
$projectId = $appJson.expo.extra.eas.projectId
if (-not $projectId) {
  Write-Host ""
  Write-Host "Link Expo project once (team smartattend on expo.dev):"
  Write-Host "  expo.dev -> smartattend -> Project settings -> copy Project ID"
  Write-Host "  eas init --id YOUR-PROJECT-UUID --force --non-interactive"
  exit 1
}

if (-not (Test-Path "eas.json")) {
  Write-Error "missing mobile/eas.json"
}

# Preview profile = APK file (not Play Store AAB)
npx --yes eas-cli@latest build --platform android --profile preview --non-interactive

Write-Host ""
Write-Host "When build finishes, download the .apk from the URL printed above (expo.dev dashboard)."