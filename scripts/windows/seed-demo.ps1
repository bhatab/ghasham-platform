$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location $repoRoot
if (-not (Test-Path '.env')) { throw 'Run .\scripts\windows\prepare.ps1 first.' }

$phone = Read-Host 'Local demo admin phone (+9665XXXXXXXX)'
if ($phone -notmatch '^\+9665\d{8}$') { throw 'Use the Saudi E.164 format +9665XXXXXXXX.' }
$secure = Read-Host 'Local demo admin password (10+ chars, upper/lowercase/number)' -AsSecureString
$credential = [System.Net.NetworkCredential]::new('', $secure)
$password = $credential.Password
if ($password.Length -lt 10 -or $password -notmatch '[A-Z]' -or $password -notmatch '[a-z]' -or $password -notmatch '\d' -or [System.Text.Encoding]::UTF8.GetByteCount($password) -gt 72) {
  $password = $null
  throw 'Password must contain at least 10 characters with uppercase, lowercase, and a number (max 72 UTF-8 bytes).'
}

Write-Host 'Creating synthetic local courses, students, tests, books, and lessons…' -ForegroundColor Cyan
$seedInput = "$phone`n$password`n"
$seedInput | docker compose --env-file .env --project-name ghasham exec -T -e GHASHAM_QA_VIDEO_IDS='' ghasham node --experimental-strip-types /app/scripts/qa/seed.mjs
$exitCode = $LASTEXITCODE
$password = $null
$seedInput = $null
if ($exitCode -ne 0) { throw 'Synthetic seed failed. Read the seed output; it refuses to overwrite any non-empty database.' }
Write-Host 'Synthetic demo data created. Log in at http://localhost:3000/login.' -ForegroundColor Green
Write-Host 'No real student data or external payment/SMS integrations are used.'
