$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location $repoRoot
if (-not (Test-Path '.env')) { throw 'No .env file found.' }
# Remove containers, but preserve all named database, search, and media volumes.
docker compose --env-file .env --project-name ghasham -f media/compose.yaml down
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the Opencast stack cleanly.' }
docker compose --env-file .env --project-name ghasham -f compose.yaml down
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the Ghasham stack cleanly.' }
Write-Host 'Stopped the stack; persistent volumes were preserved.' -ForegroundColor Green
