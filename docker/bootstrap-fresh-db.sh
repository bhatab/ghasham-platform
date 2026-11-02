#!/usr/bin/env bash
set -Eeuo pipefail

# This application predates Prisma migrations: its earliest checked-in migration
# is an ALTER TABLE of `books`, not a CREATE TABLE. A fresh MariaDB instance
# therefore needs to be baselined to the current Prisma schema first.
#
# Never run schema push on a populated database. This helper permits exactly:
#   * a brand-new, empty database; or
#   * an empty database with the first migration recorded as failed, because
#     the missing `books` table caused the first attempt to stop.
# All other histories must be repaired manually, after taking a backup.

app_dir="${GHASHAM_APP_DIR:-/app}"
prisma=(node "$app_dir/node_modules/prisma/build/index.js")

sql() {
  mariadb --protocol=socket --socket=/run/mysqld/mysqld.sock -uroot \
    --batch --skip-column-names --execute "$1"
}

non_migration_tables="$(sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'ghasham' AND table_name <> '_prisma_migrations';")"
if [[ ! "$non_migration_tables" =~ ^[0-9]+$ ]]; then
  echo '[ghasham] Could not inspect MariaDB table count; refusing bootstrap' >&2
  exit 1
fi
if (( non_migration_tables != 0 )); then
  # Normal upgrades of existing populated databases are handled by migrate deploy.
  exit 0
fi

migration_table_exists="$(sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'ghasham' AND table_name = '_prisma_migrations';")"
if [[ ! "$migration_table_exists" =~ ^[01]$ ]]; then
  echo '[ghasham] Could not inspect Prisma migration history; refusing bootstrap' >&2
  exit 1
fi

if [[ "$migration_table_exists" == 1 ]]; then
  read -r migration_count unexpected_count <<<"$(sql "SELECT COUNT(*), COALESCE(SUM(CASE WHEN migration_name = '20260806180000_add_book_admin_fields' AND finished_at IS NULL AND rolled_back_at IS NULL THEN 0 ELSE 1 END), 0) FROM ghasham._prisma_migrations;")"
  if [[ ! "$migration_count" =~ ^[0-9]+$ || ! "$unexpected_count" =~ ^[0-9]+$ ]] ||
     (( migration_count > 1 || unexpected_count > 0 )); then
    echo '[ghasham] Empty database has unexpected migration history; manual recovery required' >&2
    exit 1
  fi
fi

shopt -s nullglob
migrations=("$app_dir"/prisma/migrations/*/)
if (( ${#migrations[@]} == 0 )); then
  echo '[ghasham] No migration directories found; refusing to create an untracked schema' >&2
  exit 1
fi

cd "$app_dir"
echo '[ghasham] Fresh empty database detected: creating schema and baselining migrations'
# No --accept-data-loss: a supposedly empty installation must fail rather than
# applying any destructive schema change.
"${prisma[@]}" db push

# The final schema includes all historical changes, so mark each included
# migration as applied. migrate deploy will run only future migrations.
for migration_dir in "${migrations[@]}"; do
  migration_name="$(basename "$migration_dir")"
  "${prisma[@]}" migrate resolve --applied "$migration_name"
done

echo '[ghasham] Fresh database baseline recorded'
