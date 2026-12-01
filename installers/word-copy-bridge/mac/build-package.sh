#!/bin/sh
set -eu

root="$(cd "$(dirname "$0")/../../.." && pwd)"
stage="$(/usr/bin/mktemp -d)"
trap '/bin/rm -rf "$stage"' EXIT
bundle="$stage/payload/Library/Application Support/GhashamWordCopy"
base_path="$(dotnet --info | awk '/Base Path:/ { print $3; exit }')"
dotnet_root="${base_path%/sdk/*}"
runtime_version="$(dotnet --list-runtimes | awk '$1 == "Microsoft.NETCore.App" && $2 ~ /^8\./ { version=$2 } END { print version }')"
if [ -z "$dotnet_root" ] || [ -z "$runtime_version" ]; then
  echo "Install the .NET 8 runtime on this Mac before building the package."
  exit 1
fi
/bin/mkdir -p "$bundle/host/fxr" "$bundle/shared/Microsoft.NETCore.App" "$bundle/shared/Microsoft.AspNetCore.App"
dotnet publish "$root/installers/word-copy-bridge/host/WordCopyHost.csproj" -c Release --self-contained false -p:PublishSingleFile=false -p:DebugType=None -p:DebugSymbols=false --no-restore -o "$bundle/publish"
/bin/cp -R "$bundle/publish/." "$bundle/"
/bin/rm -rf "$bundle/publish"
/bin/rm -f "$bundle/GhashamWordCopyHost.pdb" "$bundle/web.config"
/bin/cp -R "$dotnet_root/host/fxr/$runtime_version" "$bundle/host/fxr/"
/bin/cp -R "$dotnet_root/shared/Microsoft.NETCore.App/$runtime_version" "$bundle/shared/Microsoft.NETCore.App/"
/bin/cp -R "$dotnet_root/shared/Microsoft.AspNetCore.App/$runtime_version" "$bundle/shared/Microsoft.AspNetCore.App/"
/bin/chmod 0755 "$(dirname "$0")/scripts/postinstall" "$(dirname "$0")/uninstall-scripts/postinstall"
/usr/bin/pkgbuild \
  --root "$stage/payload" \
  --scripts "$(dirname "$0")/scripts" \
  --identifier "cc.ghasham.wordcopy" \
  --version "1.1.3" \
  --install-location "/" \
  "$root/installers/word-copy-bridge/GhashamWordCopy-macOS.pkg"
/usr/bin/pkgbuild \
  --nopayload \
  --scripts "$(dirname "$0")/uninstall-scripts" \
  --identifier "cc.ghasham.wordcopy.remove" \
  --version "1.1.3" \
  "$root/installers/word-copy-bridge/GhashamWordCopy-Remove-macOS.pkg"
