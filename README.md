# Ghasham Educational Platform

Ghasham is a bilingual Arabic/English educational platform built with Next.js. It provides student authentication, protected course content, training and paper tests, review boxes, tracked book downloads, onboarding, device/session management, and a permission-scoped administration area. Purchasing and payment remain external to this repository.

For self-hosting with **one Docker image/service** (web, MariaDB, Redis and maintenance), see [Docker deployment](docker/README.md). Launch with `docker compose up --build -d`; data persists in the `ghasham-data` volume.

## Stack

- **Runtime:** Node.js 22 LTS
- **Application:** Next.js 16 App Router, React 19, TypeScript 5 with strict mode
- **Styling:** Tailwind CSS 4, Radix/shadcn-style UI primitives
- **Localization:** `next-intl` with Arabic and English JSON catalogs
- **Database:** MariaDB/MySQL, Prisma 7 with the MariaDB adapter
- **Rate limiting/cache:** Upstash Ratelimit plus Redis/ioredis
- **Authentication:** short-lived JWT access tokens plus rotating opaque refresh tokens
- **Validation:** Zod at HTTP and Server Action boundaries
- **Documents/OMR:** `pdf-lib`, ZXing, ArUco, browser OpenCV asset

## Architecture

The repository uses routing, feature, shared-UI, and infrastructure boundaries. Route files should remain thin; business behavior belongs to feature/server modules rather than being embedded in pages or API handlers.

```text
.
├── app/                         # Next.js routes, layouts, API endpoints
│   ├── (site)/                 # Student/public application
│   ├── admin/                  # Admin routes
│   ├── api/                    # HTTP boundaries
│   └── generated/prisma/       # Generated Prisma client
├── features/                   # Business capabilities
│   ├── auth/
│   │   ├── actions/            # Server Actions grouped by capability
│   │   ├── schemas/            # Boundary schemas
│   │   └── server/             # Session/current-user services
│   ├── admin/
│   │   ├── curricula/
│   │   └── students/
│   ├── integrations/
│   └── test-prep/
│       ├── client/             # Browser-only state/sync helpers
│       ├── components/         # Feature-owned UI
│       ├── model/              # Client/server-safe DTOs, types and constants
│       ├── schemas/            # Test API schemas
│       └── server/             # Server-only test services
├── components/
│   ├── ui/                     # Reusable low-level primitives
│   └── ...                     # Shared cross-feature compositions
├── i18n/                       # Request config, formatting, gender policy
├── messages/                   # ar.json and en.json; canonical UI copy
├── lib/                        # Cross-cutting infrastructure/domain helpers
│   ├── http/                   # Shared API response/parsing helpers
│   └── security/               # Client IP and refresh-token primitives
├── actions/                    # Thin compatibility facades/legacy stable imports
├── prisma/                     # Schema and reviewed migrations
├── styles/                     # Global/admin/platform/onboarding CSS layers
├── storage/                    # Private runtime content; not public assets
└── tests/                      # Focused regression/architecture tests
```

### Dependency direction

Prefer this direction:

```text
app routes
   ↓
feature modules
   ↓
shared UI / cross-cutting lib
   ↓
database and external integrations
```

Rules:

- `components/ui` must not depend on feature modules.
- Route files perform authorization, parse validated input, call a feature/service, and shape the response.
- Feature-specific hooks/components stay under their feature once they are not genuinely cross-feature.
- `lib` is for cross-cutting infrastructure or domain primitives, not miscellaneous page logic.
- Compatibility facades such as `actions/auth.ts` may re-export feature actions, but new business logic should not be added to them.
- Client Components must import serialized DTOs/constants from client-safe `features/*/model` modules, never from Prisma-backed or `server-only` services.

## UI component conventions

Use the smallest reusable layer that actually removes repeated behavior:

1. **Primitives** in `components/ui`: button, input, textarea, label, card, dialog, dropdown, toast.
2. **Shared compositions** in `components/*`: cross-feature shells such as admin list/filter elements.
3. **Feature components** in `features/<feature>/components`: builder steps, runners, feature-specific cards/forms.
4. **Route composition** in `app`: data loading, authorization and high-level composition only.

Do not create wrappers around every element. Extract components when they centralize behavior, accessibility, state, styling, or a repeated domain concept.

Phone entry stays in the shared auth/admin `PhoneField` components. Both accept
Arabic-Indic (`٠١٢...`) and Eastern Arabic-Indic (`۰۱۲...`) digits, normalize
them to ASCII before validation/submission, and keep `type="tel"` with
`inputMode="numeric"` so mobile devices continue to show a number keypad.
The active-test tutor entry point uses `components/ai/AiAssistantButton` so its
action label and animated assistant-name treatment stay consistent.

Exam question explanations use the shared `QuestionExplanationModal` shell and
`LessonPlayerPanel` playback component. The modal must compose the shared
`components/ui/Dialog` primitive so it inherits the common accessible behavior
and entrance/exit animation; do not build a second portal or dialog shell for
this flow. Player playback feedback is part of `LessonPlayerPanel` and honors
the device's reduced-motion preference.

Public component props and exported server interfaces should be explicitly typed. Keep comments for security invariants, compatibility behavior and non-obvious algorithms; do not restate obvious code in comments.

## Localization

`messages/ar.json` and `messages/en.json` are the canonical user-facing copy catalogs. Their leaf-key sets are regression-tested for parity.

Use semantic namespaces, for example:

```text
TestPrep.builder.*
TestPrep.ui.runner.*
TestPrep.autoTitles.*
Admin.*
Auth.*
Common.*
```

Client component:

```tsx
const t = useTranslations("TestPrep.builder");
return <h1>{t("title")}</h1>;
```

Server component/action:

```ts
const t = await getTranslations("Auth");
```

Do **not** introduce page-local bilingual dictionaries such as:

```ts
const copy = isArabic ? { ... } : { ... };
```

Do not add translated permission labels or server-generated test titles back into TypeScript configuration objects. Those strings belong in the message catalogs.

Locale-specific date, number and list behavior belongs in `i18n/format.ts` or `next-intl` formatters. Layout direction may use `isArabicLocale()` when the visual structure genuinely differs by direction.

### Gender-aware addressing

Gender grammar is normalized by `i18n/gender.ts`:

```ts
getAddressingGender(user.gender)
```

The policy is intentionally simple:

- `female` → feminine addressing
- `male` → masculine addressing
- missing, `null`, neutral or unknown values → **masculine addressing**

Components must not reproduce this fallback with nested gender conditionals. Pass the normalized value into ICU/select messages instead:

```json
{
  "welcome": "{gender, select, female {Feminine form} other {Masculine form}}"
}
```

```tsx
t("welcome", { gender: getAddressingGender(user.gender) });
```

## Authentication and sessions

Authentication uses two different token types for different jobs.

### Access token

- HS256 JWT
- 15-minute lifetime
- explicit `tokenType: "access"`
- issuer and audience checks
- minimal identity claim (`userId`)
- HttpOnly, Secure-in-production, SameSite=Strict cookie

Every authenticated server request requires a live, unrevoked refresh-session row. The server reloads current account and permission state from that row, so an expired access JWT does not cause a guest render and revoking a device takes effect on the next request. The access cookie still controls when the browser renews its short-lived JWT.

A narrowly-scoped verifier accepts the old pre-refactor access-token shape only when it has the historical short access-token lifetime. Old refresh JWTs cannot pass that compatibility path.

### Refresh token

- cryptographically random opaque bearer value
- seven-day session lifetime
- only SHA-256 digest stored in `refresh_tokens.token`
- stable during routine access-token renewal; replaced when a new login creates a session
- HttpOnly, Secure-in-production, SameSite=Strict cookie
- revocable per device/session

The migration `20260825040000_hash_refresh_tokens` hashes pre-existing stored refresh values so already-issued browser refresh tokens continue to resolve after deployment.

Bans, inactive accounts, logout, device revocation and account deletion invalidate refresh sessions as appropriate. Device limits are enforced in the session service.

## Password policy

Passwords require the existing mixed-case/number policy and are rejected beyond bcrypt's supported 72-byte boundary. Validation is shared rather than reimplemented in individual forms/actions.

Do not log passwords, password hashes, OTP values, raw access/refresh tokens or Authorization headers.

## Encryption of integration tokens

New encrypted integration values use **AES-256-GCM** with a random 96-bit IV and authentication tag.

Set `ENCRYPTION_KEY_V2` to exactly 32 random bytes represented as 64 hexadecimal characters or valid base64. Example generation:

```bash
openssl rand -hex 32
```

`ENCRYPTION_KEY` is retained only for decrypting records written by the legacy AES-CBC implementation. During migration:

1. Configure both the old `ENCRYPTION_KEY` and new `ENCRYPTION_KEY_V2`.
2. New writes use the authenticated format.
3. Legacy values remain readable and migrate naturally when rewritten.
4. Remove legacy-key support only after confirming no legacy ciphertext remains.

Never silently pad or truncate encryption keys.

## Input validation and API boundaries

Validate untrusted input before business logic. Test APIs and auth flows use Zod schemas plus shared helpers in `lib/http/api.ts`.

Preferred route shape:

```ts
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);

  const parsed = await parseJsonBody(request, SomeSchema);
  if (!parsed.ok) return parsed.response;

  return service(parsed.data, user.id);
}
```

Security rules:

- constrain IDs, arrays, strings and enums at boundaries;
- scope student resources by authenticated `userId`;
- run admin authorization through the centralized permission guards;
- return stable public error codes/messages rather than internal stack traces;
- bound expensive uploads/request bodies before processing them.

## Permissions and authorization

`lib/permissions.ts` contains only stable permission bit positions, machine keys and groups. Display labels live in `messages/*`.

Permission bit positions are persisted in `User.permissions` and **must never be reordered**. A regression test protects representative persisted positions and mask round-tripping.

Use centralized helpers such as `requireAdminUser` and course-scoped admin guards. Do not infer authorization from UI visibility alone.

For student identity, use `getCurrentUser()` or the `getAuthenticatedUserId()`
wrapper. These reload account state and reject inactive, deletion-pending, or
banned accounts for both access-token and refresh-token sessions. Do not treat a
valid JWT alone as proof that the account is still authorized.

## Rate limiting

Distributed limits use Upstash Ratelimit. Current limiter classes include:

- login/authentication
- OTP
- test creation
- test-answer sync
- test mutations
- review-box mutations
- protected book downloads
- error reports
- webhooks

Authentication and OTP limiters **fail closed** when Redis is unavailable. Other limits may fall back to a bounded process-local bucket to keep non-authentication features available.

Identifiers should be chosen according to the boundary (for example IP + account/phone for login and user/resource identity for authenticated mutations).

## Client IP / trusted proxy requirement

`lib/security/client-ip.ts` reads platform/proxy forwarding headers. Production infrastructure must overwrite these headers at the trusted edge. Do not deploy behind a proxy that forwards arbitrary client-supplied `X-Forwarded-For`/`X-Real-IP` values unchanged, or IP-based controls and audit data can be spoofed.

## Browser security headers

Production responses configure:

- Content Security Policy
- HSTS
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- strict referrer policy
- Permissions Policy with camera allowed for this origin because paper OMR requires it; microphone/geolocation remain disabled
- Next.js `X-Powered-By` disabled

When adding a new external asset/API origin, update CSP deliberately rather than broadly weakening it.

## Protected books and download tracking

Book files live under `storage/books` and are excluded from Git. They must never be moved into a public static directory.

Protected download flow:

1. Authenticate and reload account state.
2. Check bans, active course access, book visibility and allowed file metadata.
3. Apply download rate limiting.
4. Create a `BookDownload` record with available request context.
5. Stream the file through the protected endpoint.
6. For trackable PDFs, patch the reserved metadata slot with the download/student/book identifiers without reparsing the entire PDF per request.
7. Record success/failure/blocked status.

If a PDF cannot be made trackable, do not silently send an untracked raw copy.

## Training tests and OMR

Training-test UI is progressively organized under `features/test-prep`:

- builder-owned types and components
- runner formatting/sync primitives
- answer queue persistence
- client/server-safe contracts under `features/test-prep/model`
- boundary schemas
- server-generated localized titles

`lib/training-tests.ts` and `lib/test-prep.ts` are server-side services. Browser code must not import runtime values from them. Shared runner DTOs/constants live in `features/test-prep/model/training-test-contract.ts`, and test-prep content descriptors live in `features/test-prep/model/content-contract.ts`. This keeps Prisma/MariaDB and Node-only modules out of the client bundle.

Large route/UI files may still orchestrate substantial feature behavior, but reusable state and feature primitives should be extracted into this feature tree instead of adding more logic to monolithic components.

Paper OMR uses the checked-in browser OpenCV asset together with QR/ArUco processing. Camera access requires the production Permissions Policy to include `camera=(self)`.

## Database migrations

Never edit production tables manually for application changes. Review SQL under `prisma/migrations`, back up production data according to your operating procedure, then run:

```bash
pnpm exec prisma migrate deploy
pnpm exec prisma generate
```

Important recent migrations include training/review/paper-test features, account deletion, and refresh-token hashing. Apply migrations before running an application build that depends on the new schema.

## Local setup

Requirements:

- Node.js 22 LTS
- pnpm via Corepack
- MariaDB/MySQL
- Redis

```bash
corepack enable
cp .env.example .env.local
pnpm install
pnpm exec prisma migrate deploy
pnpm dev
```

Prisma Client is generated into `app/generated/prisma` by package lifecycle scripts. Prisma CLI configuration loads `.env.local` first and then `.env`; `prisma generate` can run without `DATABASE_URL`, while migration/database commands require it.

## Environment variables

`.env.example` is the source-of-truth template. Never commit populated `.env*` files.

Important private settings:

- `DATABASE_URL` — Prisma tooling connection string
- `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_NAME` — runtime MariaDB adapter settings
- `JWT_SECRET` — long random JWT signing secret
- `ENCRYPTION_KEY_V2` — 32-byte authenticated-encryption key
- `ENCRYPTION_KEY` — temporary legacy decryption key only while legacy ciphertext exists
- `REDIS_URL`
- `AUTHENTICA_API_KEY`
- `CRON_SECRET` / `ACCOUNT_PURGE_CRON_SECRET`

Public settings are prefixed with `NEXT_PUBLIC_` and must never contain secrets.

`ENVIRONMENT=production` controls the production database pool sizing in addition to normal `NODE_ENV` behavior.

## AI provider operation plan

`lib/ai/provider.ts` routes student AI requests through OpenRouter by default.
Set `OPENROUTER_API_KEY` as a server-only secret. `AI_MODEL` selects the shared
upstream model; `AI_MODEL_TOOLS` and `AI_MODEL_TEST_COACH` can override it per
feature. `AI_FALLBACK_MODELS` (or the per-feature variants) accepts up to four
comma-separated OpenRouter model IDs to try if the primary model fails.

The admin AI controls page provides a server-enforced kill switch, bilingual
student banner, monthly global/per-student token ceilings, context/output caps,
and aggregate usage by feature and exam question. Request-rate limits continue
to use the existing Upstash Ratelimit integration, shared across AI features.
Token reservations are atomic and durable in MariaDB; raw prompts/images are
not written to the usage ledger. OpenRouter-reported cost is stored when
available; set `AI_INPUT_PRICE_PER_MILLION_USD` and
`AI_OUTPUT_PRICE_PER_MILLION_USD` to estimate cost when a provider omits it.

## Later international support (deferred)

The product may expand beyond Saudi Arabia, potentially to a worldwide audience.
This is a future requirement, not part of the current implementation. When it
is prioritized, review country-aware phone entry and E.164 storage, locale and
RTL behavior, time zones and calendar formats, currencies and payment flows,
and country-specific privacy, retention, and data-transfer requirements. Avoid
adding new Saudi-only assumptions to shared components in the meantime.

## Commands

```bash
pnpm dev           # development server
pnpm test          # focused regression/architecture tests
pnpm lint          # ESLint
pnpm typecheck     # Prisma generate + TypeScript noEmit
pnpm check         # lint + typecheck
pnpm build         # production Next.js build
pnpm start         # run production build
```

Before merging or deploying, the expected verification sequence is:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm check
pnpm build
```

## Test strategy

The repository now contains a small safety suite under `tests/`. It protects high-risk refactoring invariants rather than pretending to be comprehensive coverage.

Current checks include:

- Arabic/English translation-key parity
- prevention of inline bilingual copy dictionaries
- gender fallback rules
- password policy and bcrypt byte limit
- opaque refresh-token/hash behavior
- persisted permission bit positions and mask round-trip behavior

When changing authentication, authorization, test persistence, book authorization or webhook behavior, add characterization/integration tests before making a risky structural rewrite.

## Repository hygiene

`.gitignore` excludes secrets, dependencies/build output, generated caches, local certificates, and private runtime book/upload files. Keep only placeholder files such as `.gitkeep` in private storage directories.

Generated Prisma source is created by Prisma scripts. Do not hand-edit generated files.

Remove unused dependencies only after confirming they are not runtime-loaded assets. For example, OMR uses the checked-in browser OpenCV bundle rather than an npm OpenCV package.

## Error handling and logging

Use the shared platform logger/audit flow for operational failures. Public responses should expose stable errors, not raw exception stacks.

Logging may include appropriately minimized identifiers and request context, but must not contain:

- passwords or hashes
- OTP codes
- raw JWTs or refresh tokens
- encryption keys
- Authorization/cookie headers
- full payment credentials

`console.warn`/error reporting is acceptable for meaningful infrastructure failure paths; do not leave development `console.log`, `debugger`, temporary prints, TODO scaffolding or noisy obvious comments in production code.

## Account deletion

Profile account deletion uses a 14-day recovery window. Requesting deletion disables the account and revokes refresh sessions. A successful login during the grace period restores the account and cancels deletion. After the deadline, the purge job permanently removes the account and related data according to the deletion service.

`vercel.json` schedules the purge endpoint. Configure a cron secret and protect external scheduler calls with the expected bearer authorization.

## Deployment checklist

1. Create a production secret set from `.env.example`; use independent high-entropy JWT and encryption keys.
2. Configure the trusted reverse proxy/edge so forwarded-IP headers cannot be client-forged.
3. Back up the database and apply reviewed Prisma migrations, including refresh-token hashing.
4. Confirm persistent private `storage/books` is mounted and not web-public.
6. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm check`, and `pnpm build`.
7. Verify login, logout, refresh rotation, device revocation, inactive users and bans.
8. Verify auth/OTP requests are denied cleanly when Redis is unavailable; verify non-auth fallback behavior separately.
9. Verify Arabic and English flows, including explicit female grammar and masculine fallback for unspecified gender.
10. Verify admin permission-scoping and course-scoped authorization with a limited admin.
11. Verify training-test creation, answer persistence, retry, completion and review boxes.
12. Verify paper-test print/OMR camera flow under the production CSP and Permissions Policy.
13. Upload/download/trace a protected PDF and confirm the matching `BookDownload` record.
15. Verify legal/SEO/error pages and production canonical URL configuration.

## Adding new code

Before opening a change:

- place business logic in the owning feature rather than a route/UI file;
- validate external input once at the system boundary;
- use centralized authorization/rate-limit/security helpers;
- put all user-facing copy in `messages/ar.json` and `messages/en.json`;
- use the centralized gender fallback rather than UI conditionals;
- extend existing UI primitives before creating another modal/input/card implementation;
- preserve persisted permission IDs and migration compatibility;
- add a focused regression test for security-sensitive or structurally risky behavior.
