#!/usr/bin/env bash
set -euo pipefail

echo "Installing Chromium for server-side paper PDFs..."

if [[ "$(uname -s)" == "Linux" ]]; then
  if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
    pnpm exec playwright install --with-deps chromium
  else
    echo "Linux detected without root."
    echo "Installing Chromium binary only."
    echo "If system libraries are missing, run as root:"
    echo "  pnpm exec playwright install --with-deps chromium"
    pnpm exec playwright install chromium
  fi
else
  pnpm exec playwright install chromium
fi

echo "Chromium is ready."
