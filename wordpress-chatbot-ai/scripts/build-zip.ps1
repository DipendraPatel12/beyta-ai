# Builds dist/beyta-ai-assistant.zip, ready for wp-admin → Plugins → Upload Plugin.
# Uses Windows' built-in tar (bsdtar) so paths inside the zip use forward slashes
# (PowerShell 5's Compress-Archive writes backslashes, which break on Linux hosts).
#
#   powershell -ExecutionPolicy Bypass -File scripts\build-zip.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\build-zip.ps1 -NoDemoData   # leave out the sample photos

param([switch]$NoDemoData)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$zip  = Join-Path $dist 'beyta-ai-assistant.zip'

New-Item -ItemType Directory -Force $dist | Out-Null
if (Test-Path $zip) { Remove-Item $zip -Force }

$exclude = @('--exclude', '*.DS_Store', '--exclude', 'Thumbs.db')
if ($NoDemoData) { $exclude += @('--exclude', 'beyta-ai-assistant/assets/mock') }

Push-Location $root
try {
  & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip @exclude 'beyta-ai-assistant'
  if ($LASTEXITCODE -ne 0) { throw "tar failed with exit code $LASTEXITCODE" }
} finally {
  Pop-Location
}

$size = [math]::Round((Get-Item $zip).Length / 1KB)
Write-Host "Built $zip ($size KB)"
