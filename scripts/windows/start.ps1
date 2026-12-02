# Windows PowerShell 5.1 treats native stderr output as a terminating error
# when this is set to Stop. Docker may write harmless Engine warnings to stderr
# even when its command succeeds; rely on $LASTEXITCODE below instead.
$ErrorActionPreference = 'Continue'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location $repoRoot
if (-not (Test-Path '.env')) { throw 'Run .\scripts\windows\prepare.ps1 first.' }

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) { throw 'Container Desktop must provide the docker CLI.' }
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Start Container Desktop and its Docker-compatible engine first.' }
docker compose version *> $null
if ($LASTEXITCODE -ne 0) { throw 'The Docker Compose v2 plugin is missing from Container Desktop.' }

Write-Host 'Building and starting Ghasham plus the HLS gateway…' -ForegroundColor Cyan
docker compose --env-file .env --project-name ghasham -f compose.yaml up --build -d --force-recreate ghasham hls-gateway
if ($LASTEXITCODE -ne 0) { throw 'Ghasham or HLS gateway failed to start. Check: docker compose --env-file .env -p ghasham logs --tail 120' }

Write-Host 'Starting the Opencast 21.0 distributed stack…' -ForegroundColor Cyan
docker compose --env-file .env --project-name ghasham -f media/compose.yaml up --build -d
if ($LASTEXITCODE -ne 0) { throw 'Opencast failed to start. Check: docker compose --env-file .env -p ghasham -f media/compose.yaml logs --tail 120' }

Write-Host 'Waiting for the platform health endpoint (up to 10 minutes on first startup)…'
$ready = $false
$healthWait = [System.Diagnostics.Stopwatch]::StartNew()
$nextHealthNoticeSeconds = 30
while ($healthWait.Elapsed.TotalMinutes -lt 10) {
  try {
    $response = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -TimeoutSec 3 -UseBasicParsing
    if ($response.StatusCode -eq 200) { $ready = $true; break }
  } catch { }

  if ($healthWait.Elapsed.TotalSeconds -ge $nextHealthNoticeSeconds) {
    Write-Host "Still waiting for platform health ($([int]$healthWait.Elapsed.TotalSeconds)s elapsed)…"
    $nextHealthNoticeSeconds += 30
  }
  Start-Sleep -Seconds 2
}
if (-not $ready) { throw 'The app did not become healthy in 10 minutes. Inspect logs before retrying.' }

Write-Host 'Stack is running.' -ForegroundColor Green
Write-Host 'Ghasham:       http://localhost:3000'
Write-Host 'OpenCast Admin: http://localhost:8080'
Write-Host 'HLS gateway:   http://localhost:8090/health'
Write-Host 'To add synthetic student/course data, run .\scripts\windows\seed-demo.ps1'
