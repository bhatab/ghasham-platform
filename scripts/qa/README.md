# Ghasham QA database and media fixtures

The QA project runs in the **same bundled image** as the main application, but
with a separate Docker Compose project (`ghasham-qa`), volume
(`ghasham-qa_ghasham-data`) and port (3001). No production data is used.

```sh
./scripts/qa.sh init              # prompt for an actual QA root-admin phone/password
./scripts/qa.sh test              # all existing tests and strict DB/media checks
./scripts/qa.sh status            # inspect the QA container
./scripts/qa.sh reset             # DESTRUCTIVE: QA-only volume, exact confirmation required
./scripts/qa.sh init              # refill the fresh QA database after reset
```

The QA seeder uses Node 22's built-in `--experimental-strip-types` support to
load the shared PDF-tracking helper. This does not change how the production
web server runs.

`init` refuses any database containing application data. `reset` destroys only
QA's private volume, which also contains QA PDFs, uploads, Redis state and
installation secrets; it never runs `docker volume prune` or removes the default
`ghasham-platform_ghasham-data` volume. **Do not use it for production.**
If seeding fails partway through, investigate the error, then explicitly reset
QA before retrying. Do not try to seed on top of a partially populated DB.

The seeder prompts for the **QA root admin's** Saudi E.164 phone
(`+9665XXXXXXXX`) and a password of at least 10 characters with uppercase,
lowercase and a digit (maximum 72 UTF-8 bytes). It saves a bcrypt hash, not the
password. Log in at http://localhost:3001/login. All other test-user passwords
are random and intentionally not printed; the extra admin accounts are locked
behind a required password change. Synthetic student phone numbers should **not**
be used for live SMS testing.

## What is seeded

- 3 **canonical Tahsili course codes** (`AE/AN` + four-digit year), with valid
  two-period selectable exam windows and student selections.
- One shared unified curriculum group per course, with all four subjects and
  the application's `hasOnlineTests`, book, lesson and visibility flags. Both
  quick and mock-test settings reference that group.
- 24 subject-matched instructors, 12 curricula, 24 sections, 96 lessons,
  384 QA arithmetic practice questions (including 96 stored PNG diagrams).
  Each subject has 32 questions/course, meeting 30/30/25/25 mock quotas.
- 192 lesson video references, QA question-explanation videos, real valid PDF
  files for all 12 curriculum books, and a free-book PDF. Course PDFs are
  prepared with **the application's actual tracking template**, and stored in
  its protected `/data/storage/books` convention; free books use the free
  content file endpoint. These files are NOT empty stub URLs.
- 18 students, 2 extra admins, the one login admin, enrollments, lesson
  progress, XP events, questions/answers, review boxes, active and completed
  test items, answers and mutations, free content, downloads, allowed accounts,
  pending registration, sample blocked accounts and an audit marker.

Test videos are **YouTube IDs, not hosted media files**, because Ghasham's data
model only supports `youtubeVideoId`. The default small list contains example
IDs for UI tests, **not validated educational videos**. Some may be unavailable
or not embeddable. For actual educational links, provide your own live 11-character
YouTube IDs, e.g.:

```sh
GHASHAM_QA_VIDEO_IDS="YOURID00001,YOURID00002" ./scripts/qa.sh init
```

Do not use these sample videos or generated PDFs as real educational content.
All files and database entries are synthetic, and no Telegram/Salla/Auth API
credentials or refresh tokens are forged. Models representing external services
and privileged/real integration state are intentionally left empty. The QA
`test` command queries every Prisma table but does **not** claim that every UI
or external API behavior is tested. It also checks generated media files,
subject-matched teachers, course codes, PDF tracking metadata, course/group
flags, and sufficient questions for mock generation.

QA port override: `GHASHAM_QA_HTTP_PORT=3010 ./scripts/qa.sh init`.

## Managing Docker environment variables

For the default/main service:

```sh
cp .env.docker.example .env.docker
# Edit .env.docker to specify your public URL, port and optional integrations.
docker compose --env-file .env.docker up --build -d
```

`.env.docker` is excluded from the Docker build context. **Verify that your
existing `.gitignore` contains `.env.docker` or `.env.*` before committing**;
otherwise add it yourself. Docker Compose
reads variables for interpolation; only those explicitly mapped in `compose.yaml`
reach the container. Do not put DB or Redis port settings in the host env: both
run internally in the single container. DB password, JWT, encryption and cron
secrets are created on first boot and stored under `/data/secrets` in the Docker
volume. Leave them generated unless you have a tested migration plan. Passwords
from external `AUTHENTICA_API_KEY` or `WEBHOOK_SECRET_SALLA` are optional and
must never be shared in log output or committed to Git. `docker compose config`
can **print secret values**; redact it before sharing.

After changing runtime settings, recreate the container without deleting data:

```sh
docker compose --env-file .env.docker up -d --force-recreate
```

A changed `NEXT_PUBLIC_SITE_URL` is also baked into client assets at build time,
so use `up --build -d` for that setting. QA overrides the endpoint and
disables external integration keys using its own Compose project.
