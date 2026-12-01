# Single-container deployment

This packaging keeps **Next.js, MariaDB, Redis and scheduled account cleanup in
one container and one Docker Compose service**. It does not open the database or
Redis ports. It is intended for **one host and one replica**, not a high-availability
cluster. There is no separate database/cache service to start.

## One-command start

```sh
docker compose up --build -d
docker compose ps
curl -f http://localhost:3000/api/health
```

Open `http://localhost:3000`. To stop without deleting student data, use
`docker compose down`. **Do not run `docker compose down -v`**, which destroys
the only persistent volume. The first boot creates a local database, generates
private credentials and cryptographic keys, initializes the current Prisma
schema on verified empty databases, records the included migrations as a
baseline, and then starts Next.js. An empty database left by the earlier failed
first migration is also eligible for this automatic recovery. Existing populated
databases are never reset or force-pushed; they only receive pending, reviewed
migrations. Later boots retain the same credentials and data.

The single `ghasham-data` volume holds `/data/mysql`, `/data/redis`, `/data/storage`
(private books, other uploaded content), `/data/uploads`, `/data/cache` and
`/data/secrets`. Files in an existing non-Docker installation's `storage/`
and `public/uploads/` **must be migrated** to those volume directories. The Docker
build deliberately excludes private book PDFs and uploads from the image.

## Configuration and resource allocation

Copy `.env.docker.example` to `.env.docker` and deploy explicitly with:

```sh
cp .env.docker.example .env.docker
chmod 600 .env.docker
docker compose --env-file .env.docker up --build -d
```

The `--env-file` flag provides variables for Compose interpolation; only fields
forwarded in `compose.yaml` reach the container. The supported `NEXT_PUBLIC_*`
settings are forwarded **both as Docker build arguments and as container runtime
environment variables**. They are compiled into the Next.js frontend bundle;
rebuild with `up --build` after changing them. Never put passwords, API keys,
or private tokens in `NEXT_PUBLIC_*` variables or Docker build arguments.

`AUTHENTICA_API_KEY`, `WEBHOOK_SECRET` (and its Salla-specific override
`WEBHOOK_SECRET_SALLA`), `NEXT_ALLOWED_DEV_ORIGINS`, and `ENVIRONMENT` are
passed only at runtime. The webhook handler uses `WEBHOOK_SECRET_SALLA`, so
`WEBHOOK_SECRET` is forwarded as a fallback for that name. The image always
runs with `NODE_ENV=production`, regardless of `ENVIRONMENT`.

The embedded database and Redis credentials (`DATABASE_URL`, `DATABASE_HOST`,
`DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME`, and
`REDIS_URL`) are **created and exported by the entrypoint**. They are not
configurable through `.env.docker` in this one-service deployment. The JWT,
current encryption and cron secrets are generated once and persisted in
`/data/secrets`; optional `JWT_SECRET`, `ENCRYPTION_KEY_V2`, and `CRON_SECRET`
overrides are possible but should not be changed casually. `ENCRYPTION_KEY`
remains available for decrypting legacy ciphertext. Because generated database
credentials are exported by the entrypoint, a later `docker compose exec ... env`
will not necessarily show them: `exec` inherits Docker's container configuration,
not the entrypoint's runtime exports. Do not print secret values into terminal logs.

To inspect nonsecret settings:

```sh
docker compose --env-file .env.docker exec ghasham sh -lc \
  'printf "Site: %s\nStore: %s\nEnvironment: %s\n" "$NEXT_PUBLIC_SITE_URL" "$NEXT_PUBLIC_STORE_URL" "$ENVIRONMENT"'
```

To change configuration, edit `.env.docker` and recreate the container using
`docker compose --env-file .env.docker up --build -d` (without `down --volumes`).
For custom domains, terminate TLS in a trusted reverse proxy on port 3000 and
forward only trusted proxy headers as required by the rate-limit model.

At each boot, `scripts/docker/resources.mjs` reads cgroup v2/v1 memory and CPU
quotas. It allocates approximately 35% of the memory budget for the Node heap,
20% for the MariaDB buffer pool, 10% for Redis, and **reserves the remainder**
for Chromium PDF rendering, other native memory and system processes. CPU quota
informs the database connection pool and thread-pool sizes. With no container
memory limit, the automatic budget caps at 4096 MiB; override it using
`GHASHAM_MEMORY_BUDGET_MB` (no larger than the detected memory limit).

Provide **at least 1 GiB**, with **2 GiB or more recommended for PDFs**.
These are runtime budgets, not a request to Docker to increase host CPU/RAM.
Set actual limits via Docker/your hosting platform, e.g.
`docker run --memory=2g --cpus=2 ...`; if you set Compose resource limits,
the application will detect them on the next boot. The PDF file cache stays
on disk and is separately capped at 5 GiB. Redis has a bounded memory budget,
AOF persistence, and `noeviction` to avoid silently evicting authentication
rate-limit entries.

The container executes the formerly Vercel-only account-purge maintenance
at 02:17 UTC daily. Chromium is installed inside the image for PDF generation.
`/api/health` checks the database and Redis and reports HTTP 503 if either fails.
A request with `Authorization: Bearer <CRON_SECRET>` also receives component
health, latency and available volume space; the public response remains only
`{ "ok": true/false }`. Uncaught Next.js server errors are logged as structured
events with route templates and no request body or student content.

Run `scripts/ops/monitor.mjs` **outside** the application container, setting
`GHASHAM_MONITOR_URL` to its health URL. Set `GHASHAM_MONITOR_TOKEN` to the
installation's maintenance secret for disk and component checks, and
`GHASHAM_ALERT_WEBHOOK_URL` to the chosen alert receiver. It reports only state
changes and sends no student data. A monitor on the same host cannot detect a
total host outage, so also configure an external uptime check before launch.

## Security, upgrades and recovery

All installation secrets (database password, JWT, encryption, maintenance key)
are generated once, stored with restrictive permissions in `/data/secrets`, and
reused across redeploys. You may explicitly supply `JWT_SECRET`,
`ENCRYPTION_KEY_V2` or `CRON_SECRET`, but never rotate these without a planned
migration: replacing the encryption key can render stored integration tokens
unreadable, and changing JWT secrets invalidates live sessions. For migrating
old encrypted data, also supply the original `ENCRYPTION_KEY`.

Before deploying an update, **back up the complete `/data` volume**, including
MariaDB, private files and secrets. Prefer a MariaDB logical dump for consistent
live backups, and copy the volume while the application is stopped for full
filesystem snapshots. These are operator instructions: this repository does not
include an automated backup schedule, off-host destination, retention policy,
or restore command. Any backup that includes `/data/secrets` must be encrypted
with a key stored separately from the backup. Configure off-host copies and
complete an isolated restore rehearsal before production use. Schema migrations
run automatically on startup; a failed migration prevents the web service from
starting. Back up data before changing major MariaDB versions.

Only one replica can use this database volume; running multiple replicas will
corrupt or lock local state. For HA, zero-downtime upgrades, independent scaling,
or managed backups, use separate managed data services instead of this packaging.
The image still bundles the Prisma CLI dependency tree for migrations; this
makes it larger than a purely web-only standalone image. The image itself cannot
be fully built or tested without access to container tooling and npm packages.

## Separate QA installation and model tests

From the repository root run `./scripts/qa.sh init` to create a disposable,
independent QA Compose project with courses, curriculum, lessons, practice
questions, students and a login-ready administrator. Then use
`./scripts/qa.sh test` to run static/unit tests and query every Prisma model.
This does **not** reset or seed your main application. See
[`scripts/qa/README.md`](../scripts/qa/README.md) for details.
