$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$project = Join-Path $PSScriptRoot '../host/WordCopyHost.csproj'
$output = Join-Path $PSScriptRoot 'publish'
dotnet publish $project -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -p:DebugType=None -p:DebugSymbols=false -o $output
Remove-Item (Join-Path $output 'GhashamWordCopyHost.pdb') -ErrorAction SilentlyContinue
Remove-Item (Join-Path $output 'web.config') -ErrorAction SilentlyContinue
Write-Host "Installer: $(Join-Path $output 'GhashamWordCopyHost.exe')"
