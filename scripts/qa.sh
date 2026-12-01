#!/usr/bin/env bash
set -Eeuo pipefail

# QA runs under its OWN Compose project, data volume and port. Never reuse the
# production application's Compose project/volume.
cd "$(dirname "$0")/.."
PROJECT=ghasham-qa
QA_PORT="${GHASHAM_QA_HTTP_PORT:-3001}"
if ! [[ "$QA_PORT" =~ ^[0-9]{2,5}$ ]] || (( 10#$QA_PORT > 65535 )); then
  echo 'Invalid GHASHAM_QA_HTTP_PORT' >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo 'Docker daemon unavailable; start Docker Desktop.' >&2
  exit 1
fi

compose() {
  GHASHAM_QA_INSTANCE=isolated-qa \
  GHASHAM_HTTP_PORT="$QA_PORT" \
  GHASHAM_IMAGE=ghasham-platform:qa-runtime \
  GHASHAM_MEMORY_BUDGET_MB='' \
  NEXT_PUBLIC_SITE_URL="http://localhost:${QA_PORT}" \
  AUTHENTICA_API_KEY='' WEBHOOK_SECRET_SALLA='' \
  JWT_SECRET='' ENCRYPTION_KEY_V2='' CRON_SECRET='' \
  AI_PROVIDER=openrouter OPENROUTER_API_KEY='' \
    docker compose --project-name "$PROJECT" "$@"
}

ready() {
  for (( i=0; i<180; i++ )); do
    if compose exec -T ghasham curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo 'QA service did not become healthy; latest logs:' >&2
  compose logs --tail=80 >&2
  exit 1
}

case "${1:-}" in
  init)
    # An empty QA volume may already exist after `test`; seed.mjs will check
    # every Prisma model and refuse any nonempty database before writing data.
    if [[ ! -t 0 ]]; then
      echo 'Initialize interactively in a terminal to enter QA admin credentials.' >&2
      exit 1
    fi
    read -r -p 'QA root admin phone (+9665XXXXXXXX): ' phone
    read -r -s -p 'QA root admin password (10+ chars, mixed case + number): ' password
    printf '\n'
    if [[ ! "$phone" =~ ^\+9665[0-9]{8}$ || ${#password} -lt 10 ]]; then
      echo 'Invalid QA phone or password (need +9665XXXXXXXX and at least 10 characters).' >&2
      exit 1
    fi
    compose up --build -d
    ready
    printf '%s\n%s\n' "$phone" "$password" | compose exec -T \
      -e GHASHAM_QA_VIDEO_IDS="${GHASHAM_QA_VIDEO_IDS:-}" ghasham \
      node --experimental-strip-types /app/scripts/qa/seed.mjs
    unset password
    echo "QA login: http://localhost:${QA_PORT}/login"
    ;;
  test)
    # The QA target contains all source/tests and dev dependencies, but is an
    # ephemeral image, not a second deployed service.
    docker build --target qa -t ghasham-platform:qa-tests .
    overall=0
    docker run --rm ghasham-platform:qa-tests || overall=1
    compose up --build -d
    ready
    compose exec -T ghasham node --experimental-strip-types /app/scripts/qa/model-smoke.mjs || overall=1
    echo "QA service: http://localhost:${QA_PORT}"
    exit "$overall"
    ;;
  status)
    compose ps
    ;;
  reset)
    if [[ ! -t 0 ]]; then
      echo 'QA reset requires interactive confirmation.' >&2
      exit 1
    fi
    echo 'WARNING: this deletes ONLY the ghasham-qa Docker project volume and its sample data.'
    read -r -p 'Type DELETE ghasham-qa to confirm: ' confirm
    if [[ "$confirm" != 'DELETE ghasham-qa' ]]; then
      echo 'Cancelled.'
      exit 1
    fi
    compose down --volumes
    echo 'QA volume removed; run ./scripts/qa.sh init to create a fresh QA installation.'
    ;;
  *)
    cat <<'USAGE'
Usage:
  ./scripts/qa.sh init     Initialize a separate, empty QA DB with students, content and a login admin
  ./scripts/qa.sh test     Run checks/unit tests and read every Prisma model in the QA DB
  ./scripts/qa.sh status   Show the QA container
  ./scripts/qa.sh reset    Explicitly destroy only the QA environment (requires confirmation)
Environment: GHASHAM_QA_HTTP_PORT=3001 (default, separate from production port 3000)
USAGE
    [[ $# -eq 0 ]] && exit 0 || exit 2
    ;;
esac
