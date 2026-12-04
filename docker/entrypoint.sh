#!/usr/bin/env bash
set -Eeuo pipefail

cd /app
umask 077

# Keep private state on one volume. The DB, Redis and web server are loopback-only
# to each other; only Next.js is exposed by Docker.
mkdir -p /data/{mysql,redis,secrets,storage/books,storage/free-books,storage/telegram-tutorials,uploads,cache/paper-pdf} /run/mysqld /app/.next/cache
chown -R mysql:mysql /data/mysql /run/mysqld
chown -R app:app /data/redis /data/storage /data/uploads /data/cache /app/.next/cache
bash /app/docker/prepare-video-upload-storage.sh "${GHASHAM_DATA_PATH:-/data/video-uploads}" app
rm -rf /app/storage
ln -sfnT /data/storage /app/storage
rm -rf /app/public/uploads
ln -s /data/uploads /app/public/uploads

# Auto-allocate based on cgroup limits (or a bounded portion of host memory).
node /app/scripts/docker/resources.mjs > /run/ghasham-resources
# Resource output is generated from numeric-only values, not user input.
# shellcheck disable=SC1091
source /run/ghasham-resources
export DB_POOL_SIZE UV_THREADPOOL_SIZE
export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=${GHASHAM_NODE_HEAP_MB}"
export CHROMIUM_EXECUTABLE_PATH="${CHROMIUM_EXECUTABLE_PATH:-/usr/bin/chromium}"
export PAPER_PDF_CACHE_DIR="${PAPER_PDF_CACHE_DIR:-/data/cache/paper-pdf}"
export PORT="${PORT:-3000}" HOSTNAME="0.0.0.0" NODE_ENV=production

# Create durable installation secrets. Never rotate them merely on restart.
persistent_secret() {
  local name="$1" external="$2" bytes="$3" file="/data/secrets/$1"
  if [[ -n "$external" ]]; then
    printf '%s' "$external"
  elif [[ -f "$file" ]]; then
    cat "$file"
  else
    openssl rand -hex "$bytes" > "$file"
    chmod 600 "$file"
    cat "$file"
  fi
}
DB_PASS="$(persistent_secret db-password '' 24)"
export JWT_SECRET="$(persistent_secret jwt "${JWT_SECRET:-}" 32)"
export ENCRYPTION_KEY_V2="$(persistent_secret encryption-v2 "${ENCRYPTION_KEY_V2:-}" 32)"
export CRON_SECRET="$(persistent_secret cron "${CRON_SECRET:-${ACCOUNT_PURGE_CRON_SECRET:-}}" 32)"
export DATABASE_HOST=127.0.0.1 DATABASE_PORT=3306 DATABASE_USER=ghasham DATABASE_NAME=ghasham
export DATABASE_PASSWORD="$DB_PASS" DATABASE_SSL=false
export DATABASE_URL="mysql://ghasham:${DB_PASS}@127.0.0.1:3306/ghasham"
export REDIS_URL="redis://127.0.0.1:6379"

pids=()
shutdown() {
  trap - EXIT TERM INT
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  for pid in "${pids[@]}"; do wait "$pid" 2>/dev/null || true; done
}
trap 'exit 143' TERM INT
trap shutdown EXIT

if [[ ! -d /data/mysql/mysql ]]; then
  echo '[ghasham] Initializing private MariaDB data directory'
  mariadb-install-db --user=mysql --datadir=/data/mysql --auth-root-authentication-method=socket --skip-test-db >/dev/null
fi

mariadbd --user=mysql --datadir=/data/mysql --socket=/run/mysqld/mysqld.sock \
  --pid-file=/run/mysqld/mysqld.pid --bind-address=127.0.0.1 --port=3306 \
  --skip-name-resolve --innodb-buffer-pool-size="${GHASHAM_MARIA_BUFFER_MB}M" \
  --max-connections="$GHASHAM_MARIA_CONNECTIONS" &
pids+=("$!")

ready=0
for ((attempt=1; attempt<=90; attempt++)); do
  if mariadb-admin --protocol=socket --socket=/run/mysqld/mysqld.sock ping --silent >/dev/null 2>&1; then
    ready=1; break
  fi
  if ! kill -0 "${pids[0]}" 2>/dev/null; then break; fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then echo '[ghasham] MariaDB failed to start' >&2; exit 1; fi

# Credentials are generated (hex-only), so these SQL literals cannot inject SQL.
mariadb --protocol=socket --socket=/run/mysqld/mysqld.sock -uroot <<SQL
CREATE DATABASE IF NOT EXISTS ghasham CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'ghasham'@'127.0.0.1' IDENTIFIED BY '${DB_PASS}';
ALTER USER 'ghasham'@'127.0.0.1' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON ghasham.* TO 'ghasham'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

gosu app redis-server --bind 127.0.0.1 --protected-mode yes --port 6379 \
  --dir /data/redis --appendonly yes --appendfsync everysec \
  --maxmemory "${GHASHAM_REDIS_MAX_MB}mb" --maxmemory-policy noeviction &
pids+=("$!")

for ((attempt=1; attempt<=30; attempt++)); do
  if gosu app redis-cli -h 127.0.0.1 ping 2>/dev/null | grep -q PONG; then break; fi
  if ! kill -0 "${pids[1]}" 2>/dev/null; then echo '[ghasham] Redis failed' >&2; exit 1; fi
  sleep 1
done
if ! gosu app redis-cli -h 127.0.0.1 ping | grep -q PONG; then exit 1; fi

# The repository has no initial CREATE TABLE migration. Baseline only a
# verified empty database; never rewrite the schema of an existing installation.
bash /app/docker/bootstrap-fresh-db.sh

echo '[ghasham] Applying reviewed Prisma migrations'
node /app/node_modules/prisma/build/index.js migrate deploy

echo "[ghasham] Starting web, ${GHASHAM_CPUS} CPU(s), ${GHASHAM_MEMORY_MB} MiB budget"
gosu app node /app/server.js &
pids+=("$!")

# Replaces the Vercel-only schedule with an in-container daily UTC maintenance call.
(
  last_date=''
  while :; do
    day="$(date -u +%F)"
    if [[ "$(date -u +%H:%M)" == '02:17' && "$last_date" != "$day" ]]; then
      last_date="$day"
      curl --fail --silent --show-error --max-time 120 \
        -H "Authorization: Bearer ${CRON_SECRET}" \
        "http://127.0.0.1:${PORT}/api/maintenance/purge-deleted-accounts" >/dev/null || \
        echo '[ghasham] Account purge failed; will retry next run' >&2
    fi
    sleep 30
  done
) &
pids+=("$!")

# If any component exits, terminate the remaining processes so Docker's single
# restart policy can recover the complete stack.
wait -n "${pids[@]}" || true
 echo '[ghasham] A process exited; stopping the stack' >&2
exit 1
