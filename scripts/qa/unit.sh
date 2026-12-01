#!/usr/bin/env bash
# Collect all independent failures instead of skipping remaining checks.
set -uo pipefail
cd /app || exit 1
# Prisma validate checks the schema locally and must not require a running DB.
export DATABASE_URL="${DATABASE_URL:-mysql://qa:qa@127.0.0.1:3306/ghasham}"
failed=0
for step in 'pnpm exec prisma validate' 'pnpm typecheck' 'pnpm lint' 'pnpm test'; do
  echo "[qa] Running ${step}"
  bash -c "$step" || failed=1
done
exit "$failed"
