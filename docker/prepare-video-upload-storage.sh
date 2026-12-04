#!/usr/bin/env bash
set -Eeuo pipefail

directory="${1:-/data/video-uploads}"
owner="${2:-app}"
group="${3:-$owner}"

fail() {
  echo "[ghasham] Video upload storage at ${directory} is not writable by ${owner}; check volume or bind-mount ownership and permissions." >&2
  exit 1
}

# Keep existing manifests and partial video files so interrupted uploads resume.
[[ ! -L "$directory" ]] || fail
mkdir -p -m 700 -- "$directory" || fail
chown -R -- "${owner}:${group}" "$directory" || fail
find "$directory" -type d -exec chmod 700 {} + || fail
find "$directory" -type f -exec chmod 600 {} + || fail

# The web process must be able to create both an upload directory and a file.
probe_script='
  probe="$(mktemp -d "$1/.write-check.XXXXXX")" || exit 1
  printf test > "$probe/probe" || exit 1
  rm -rf -- "$probe" || exit 1
'
if [[ "$owner" == "$(id -un)" ]]; then
  bash -c "$probe_script" _ "$directory" || fail
else
  gosu "$owner" bash -c "$probe_script" _ "$directory" || fail
fi
