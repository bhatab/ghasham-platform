#!/bin/bash
set -euo pipefail

# Accept both:
#   pnpm dev:user -- reset-oobe --phone +9665...
#   pnpm dev:user reset-oobe --phone +9665...
if [ "${1:-}" = "--" ]; then
  shift
fi

ACTION="${1:-}"
if [ "$#" -gt 0 ]; then
  shift
fi

PHONE=""
CONFIRM=0
FULL=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --phone)
      if [ "$#" -lt 2 ]; then
        echo "ERROR: --phone requires a value."
        exit 1
      fi
      PHONE="$2"
      shift 2
      ;;
    --phone=*)
      PHONE="${1#--phone=}"
      shift
      ;;
    --confirm)
      CONFIRM=1
      shift
      ;;
    --full)
      FULL=1
      shift
      ;;
    --)
      shift
      ;;
    *)
      echo "ERROR: Unknown option: $1"
      exit 1
      ;;
  esac
done

usage() {
  cat <<'TXT'
Development user tools

Usage:
  pnpm dev:user -- reset-tour --phone +9665XXXXXXXX
  pnpm dev:user -- reset-oobe --phone +9665XXXXXXXX
  pnpm dev:user -- reset-oobe --phone +9665XXXXXXXX --full
  pnpm dev:user -- reset-exams --phone +9665XXXXXXXX
  pnpm dev:user -- delete-now --phone +9665XXXXXXXX --confirm

reset-tour
  Resets only the introductory product tour.

reset-oobe
  Resets onboarding and the product tour.
  --full also clears gender and the saved profile image.
  Exam selections are reset as well so the OOBE can be tested from scratch.

reset-exams
  Clears only the student's selected period-one and period-two exam dates.

delete-now
  Permanently deletes the development account immediately.
  Requires --confirm.
TXT
}

if [ -z "$ACTION" ]; then
  usage
  exit 1
fi

if ! [[ "$PHONE" =~ ^\+[0-9]{7,15}$ ]]; then
  echo "ERROR: Provide an international phone number such as +9665XXXXXXXX."
  exit 1
fi

# Development-only guard.
if [ "${NODE_ENV:-}" = "production" ]; then
  echo "ERROR: dev:user is disabled when NODE_ENV=production."
  exit 1
fi

if [ -f ".env" ] && grep -Eiq '^[[:space:]]*(NODE_ENV|ENVIRONMENT)[[:space:]]*=[[:space:]]*["'\'']?production(["'\'']?[[:space:]]*)?$' .env; then
  echo "ERROR: dev:user is disabled by the project environment configuration."
  exit 1
fi

# Keep the existing local-DB safety rule. Allow explicit override only for an
# intentionally isolated development database.
DB_HOST="$(
  grep -E '^[[:space:]]*DATABASE_HOST[[:space:]]*=' .env 2>/dev/null \
    | tail -1 \
    | cut -d= -f2- \
    | tr -d "\"'[:space:]" \
    || true
)"

if [ "${GHASHAM_ALLOW_DEV_USER_TOOLS:-0}" != "1" ]; then
  case "${DB_HOST:-}" in
    127.0.0.1|localhost|::1)
      ;;
    "")
      # Some local configurations keep the host only inside DATABASE_URL.
      DB_URL="$(
        grep -E '^[[:space:]]*DATABASE_URL[[:space:]]*=' .env 2>/dev/null \
          | tail -1 \
          | cut -d= -f2- \
          | tr -d "\"'" \
          || true
      )"
      if ! printf '%s' "$DB_URL" | grep -Eq '@(127\.0\.0\.1|localhost|\[?::1\]?):'; then
        echo "ERROR: Could not verify that the database is local."
        echo "Set GHASHAM_ALLOW_DEV_USER_TOOLS=1 only for an intentionally isolated development DB."
        exit 1
      fi
      ;;
    *)
      echo "ERROR: Refusing to run against non-local database host: $DB_HOST"
      echo "Set GHASHAM_ALLOW_DEV_USER_TOOLS=1 only for an intentionally isolated development DB."
      exit 1
      ;;
  esac
fi

TMP_SQL="$(mktemp)"
cleanup() {
  rm -f "$TMP_SQL" 2>/dev/null || true
}
trap cleanup EXIT

execute_template() {
  # PHONE is strictly +digits, so replacing this fixed token cannot inject SQL.
  sed "s/__PHONE__/$PHONE/g" "$TMP_SQL" | pnpm prisma db execute --stdin
}

case "$ACTION" in
  reset-tour)
    cat > "$TMP_SQL" <<'SQL'
SET @phone = '__PHONE__';

UPDATE `user`
SET `tourCompletedAt` = NULL
WHERE BINARY `phone` = BINARY @phone;
SQL

    execute_template
    echo "✓ تم إعادة الجولة التعريفية للحساب: $PHONE"
    ;;

  reset-oobe)
    if [ "$FULL" -eq 1 ]; then
      cat > "$TMP_SQL" <<'SQL'
SET @phone = '__PHONE__';
SET @uid = (
  SELECT `id`
  FROM `user`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);

UPDATE `user`
SET `onboardingStep` = 0,
    `onboardingCompletedAt` = NULL,
    `tourCompletedAt` = NULL,
    `gender` = NULL,
    `avatar` = NULL
WHERE BINARY `id` = BINARY @uid;

UPDATE `activated_courses`
SET `periodOneExamDate` = NULL,
    `periodTwoExamDate` = NULL
WHERE BINARY `userId` = BINARY @uid;
SQL
    else
      cat > "$TMP_SQL" <<'SQL'
SET @phone = '__PHONE__';
SET @uid = (
  SELECT `id`
  FROM `user`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);

UPDATE `user`
SET `onboardingStep` = 0,
    `onboardingCompletedAt` = NULL,
    `tourCompletedAt` = NULL
WHERE BINARY `id` = BINARY @uid;

UPDATE `activated_courses`
SET `periodOneExamDate` = NULL,
    `periodTwoExamDate` = NULL
WHERE BINARY `userId` = BINARY @uid;
SQL
    fi

    execute_template
    echo "✓ تم إعادة OOBE والجولة ومواعيد الاختبارات للحساب: $PHONE"
    if [ "$FULL" -eq 1 ]; then
      echo "✓ تم كذلك مسح الجنس والصورة الرمزية."
    fi
    ;;

  reset-exams)
    cat > "$TMP_SQL" <<'SQL'
SET @phone = '__PHONE__';
SET @uid = (
  SELECT `id`
  FROM `user`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);

UPDATE `activated_courses`
SET `periodOneExamDate` = NULL,
    `periodTwoExamDate` = NULL
WHERE BINARY `userId` = BINARY @uid;
SQL

    execute_template
    echo "✓ تم مسح مواعيد الاختبارات المختارة للحساب: $PHONE"
    ;;

  delete-now)
    if [ "$CONFIRM" -ne 1 ]; then
      echo "ERROR: Permanent deletion requires --confirm."
      usage
      exit 1
    fi

    cat > "$TMP_SQL" <<'SQL'
SET @phone = '__PHONE__';
SET @uid = (
  SELECT `id`
  FROM `user`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);
SET @allow_id = (
  SELECT `id`
  FROM `known_allowed`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);
SET @ban_id = (
  SELECT `id`
  FROM `banned_users`
  WHERE BINARY `phone` = BINARY @phone
  LIMIT 1
);

DELETE al
FROM `audit_logs` AS al
WHERE CAST(al.`metadata` AS CHAR) LIKE CONCAT('%', @phone, '%')
   OR (@uid IS NOT NULL AND CAST(al.`metadata` AS CHAR) LIKE CONCAT('%', @uid, '%'))
   OR (@allow_id IS NOT NULL AND CAST(al.`metadata` AS CHAR) LIKE CONCAT('%', @allow_id, '%'))
   OR (@ban_id IS NOT NULL AND CAST(al.`metadata` AS CHAR) LIKE CONCAT('%', @ban_id, '%'))
   OR EXISTS (
     SELECT 1
     FROM `activated_courses` AS ac
     WHERE BINARY ac.`userId` = BINARY @uid
       AND CAST(al.`metadata` AS CHAR) LIKE CONCAT('%', ac.`id`, '%')
   );

DELETE FROM `pending_registrations`
WHERE BINARY `phone` = BINARY @phone;

DELETE FROM `known_allowed`
WHERE BINARY `phone` = BINARY @phone;

DELETE FROM `banned_users`
WHERE BINARY `phone` = BINARY @phone;

-- User-owned relations use cascade deletion in the Prisma schema.
DELETE FROM `user`
WHERE BINARY `id` = BINARY @uid;
SQL

    execute_template
    echo "✓ تم حذف حساب التطوير فورًا: $PHONE"
    ;;

  help|-h|--help)
    usage
    ;;

  *)
    echo "ERROR: Unknown action: $ACTION"
    usage
    exit 1
    ;;
esac

