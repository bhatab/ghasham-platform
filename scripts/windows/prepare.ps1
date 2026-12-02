$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location $repoRoot

if (Test-Path '.env') {
  throw 'A .env file already exists. Keep its secrets; rename it if you want this script to generate a fresh local environment.'
}
if (-not (Test-Path 'compose.yaml') -or -not (Test-Path 'media/compose.yaml')) {
  throw 'Run this script from a complete Ghasham repository checkout.'
}

function New-RandomHex([int]$bytes = 32) {
  $buffer = [byte[]]::new($bytes)
  $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $generator.GetBytes($buffer) } finally { $generator.Dispose() }
  return [BitConverter]::ToString($buffer).Replace('-', '').ToLowerInvariant()
}

$gatewaySecret = New-RandomHex 32
$adminPassword = New-RandomHex 24
$digestPassword = New-RandomHex 24
$dbRootPassword = New-RandomHex 24
$dbPassword = New-RandomHex 24

$envText = @"
# Local Windows stack. Secrets are generated per installation and ignored by Git.
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_STORE_URL=https://ghasham1.com
NEXT_PUBLIC_SUPPORT_EMAIL=
NEXT_PUBLIC_TELEGRAM_URL=https://t.me/ghasham_1
NEXT_PUBLIC_WHATSAPP_URL=
NEXT_PUBLIC_X_URL=
NEXT_PUBLIC_SNAPCHAT_URL=
NEXT_PUBLIC_TWITTER_URL=
NEXT_ALLOWED_DEV_ORIGINS=localhost,127.0.0.1
ENVIRONMENT=production
GHASHAM_HTTP_PORT=3000
GHASHAM_MEMORY_BUDGET_MB=2048
GHASHAM_CONTAINER_MEMORY=2g
GHASHAM_QA_INSTANCE=isolated-qa
OPENCAST_API_URL=http://opencast-admin:8080
OPENCAST_API_USERNAME=admin
OPENCAST_API_PASSWORD=$adminPassword
OPENCAST_WEBHOOK_SECRET=$(New-RandomHex 32)
OPENCAST_MEDIA_ORIGINS=http://opencast-presentation:8080
OPENCAST_PRESENTATION_URL=http://localhost:8081
OPENCAST_DOWNLOAD_URL=http://localhost:8081/static
OPENCAST_PUBLIC_MEDIA_ORIGINS=http://localhost:8081
HLS_GATEWAY_URL=http://localhost:8090
HLS_GATEWAY_PUBLIC_URL=http://localhost:8090
HLS_GATEWAY_BIND_ADDRESS=127.0.0.1
HLS_GATEWAY_SECRET=$gatewaySecret
HLS_UPSTREAM_ORIGINS=http://opencast-presentation:8080
HLS_ALLOWED_ORIGINS=http://localhost:3000
OPENCAST_ADMIN_BIND_ADDRESS=127.0.0.1
OPENCAST_ADMIN_USER=admin
OPENCAST_ADMIN_PASS=$adminPassword
OPENCAST_DIGEST_PASS=$digestPassword
OPENCAST_DB_ROOT_PASS=$dbRootPassword
OPENCAST_DB_PASS=$dbPassword
OPENCAST_ADMIN_PORT=8080
AI_PROVIDER=openrouter
AUTHENTICA_API_KEY=
WEBHOOK_SECRET_SALLA=
"@
[System.IO.File]::WriteAllText((Join-Path $repoRoot '.env'), $envText.Trim() + "`n", [System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText((Join-Path $repoRoot '.opencast-admin-password'), $adminPassword + "`n", [System.Text.UTF8Encoding]::new($false))

Write-Host 'Created .env with fresh local-only secrets.' -ForegroundColor Green
Write-Host 'OpenCast admin: http://localhost:8080'
Write-Host 'Ghasham:       http://localhost:3000'
Write-Host 'HLS gateway:   http://localhost:8090 (loopback only)'
Write-Host "OpenCast admin username: admin"
Write-Host 'OpenCast admin password saved locally in .opencast-admin-password (ignored by Git).'
Write-Host 'The same credential is used by the platform for its private server-to-server OpenCast API call.'
Write-Host 'Next: run .\scripts\windows\start.ps1'
