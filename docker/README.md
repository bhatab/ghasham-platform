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

Copy `.env.docker.example` to `.env` if overrides are needed. For a custom domain,
set `NEXT_PUBLIC_SITE_URL` **before building** (the `NEXT_PUBLIC_` value is
compiled into the Next.js build) and put a TLS-terminating reverse proxy in front
of port 3000. Forward only trusted proxy IP headers, as required by the app's
rate-limit security model. Set real Salla/Authentica credentials through your
host's secret management; optional integration features require them.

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
filesystem snapshots. Schema migrations run automatically on startup; a failed
migration prevents the web service from starting. Test restores and updates on
a staging copy. Back up data before changing major MariaDB versions.

Only one replica can use this database volume; running multiple replicas will
corrupt or lock local state. For HA, zero-downtime upgrades, independent scaling,
or managed backups, use separate managed data services instead of this packaging.
The image still bundles the Prisma CLI dependency tree for migrations; this
makes it larger than a purely web-only standalone image. The image itself cannot
be fully built or tested without access to container tooling and npm packages.
