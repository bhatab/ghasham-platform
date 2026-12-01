$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location $repoRoot
if (-not (Test-Path '.env')) { throw 'Run .\scripts\windows\prepare.ps1 first.' }
New-Item -ItemType Directory -Force -Path 'media/samples' | Out-Null
$container = docker compose --env-file .env --project-name ghasham -f media/compose.yaml ps -q opencast-worker
if (-not $container) { throw 'Start Opencast first with .\scripts\windows\start.ps1.' }

Write-Host 'Generating a one-minute 720p test clip with the FFmpeg bundled in the Opencast worker...' -ForegroundColor Cyan
docker compose --env-file .env --project-name ghasham -f media/compose.yaml exec -T opencast-worker ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'testsrc2=size=1280x720:rate=30:duration=60' -f lavfi -i 'sine=frequency=880:duration=60' -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -shortest /tmp/ghasham-demo.mp4
if ($LASTEXITCODE -ne 0) { throw 'The worker could not generate the sample. Check whether its FFmpeg installation is available.' }
docker cp "${container}:/tmp/ghasham-demo.mp4" 'media/samples/ghasham-demo.mp4'
if ($LASTEXITCODE -ne 0) { throw 'Could not copy the sample video to media/samples.' }
Write-Host 'Created media/samples/ghasham-demo.mp4. Upload it in OpenCast Admin > Ingest to test transcoding and HLS playback.' -ForegroundColor Green
