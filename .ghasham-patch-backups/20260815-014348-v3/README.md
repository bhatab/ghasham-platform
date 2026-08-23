# Ghasham Educational Platform

Next.js platform for Ghasham educational content, protected book downloads, account/device management, course access, and administration. The application supports Arabic and English and integrates with Salla, Authentica SMS OTP, Redis, Prisma, and MariaDB/MySQL.

## Stack

- Next.js 16 App Router + React 19 + TypeScript
- Tailwind CSS 4
- next-intl for Arabic/English UI
- Prisma 7 with the MariaDB adapter
- Redis for rate limiting, pending registration state, and best-effort Salla caching
- Salla webhooks/order verification for purchased course access
- Authentica for SMS OTP verification

## Local setup

Node.js 22 LTS and pnpm via Corepack are recommended.

```bash
corepack enable
cp .env.example .env.local
pnpm install
pnpm dev
```

Prisma Client is generated automatically during install, development, build, and start. If the schema changes, run `pnpm exec prisma generate` explicitly when needed.

## Environment

Copy `.env.example` and configure all production secrets outside version control. Important groups are:

- Public URLs: `NEXT_PUBLIC_SITE_URL`, store and social links
- Database: `DATABASE_URL` for Prisma CLI plus the `DATABASE_*` runtime adapter values
- Security: `JWT_SECRET`, `ENCRYPTION_KEY`, `WEBHOOK_SECRET`
- Services: `REDIS_URL`, `AUTHENTICA_API_KEY`

Never commit `.env` files or production secrets.

## Useful commands

```bash
pnpm dev        # development server
pnpm lint       # ESLint
pnpm typecheck  # regenerate Prisma Client and run TypeScript
pnpm check      # lint + typecheck
pnpm build      # production build
pnpm start      # production server
```

Before deploying, run `pnpm check` and `pnpm build` with the same environment variables used by the deployment target.

## Project structure

- `app/(site)` — public/account-facing pages
- `app/admin` — protected administration UI
- `app/api` — protected file delivery and Salla webhooks
- `actions` — Server Actions for authentication, courses, and administration
- `components` — reusable UI and feature components
- `lib` — auth, security, Prisma, Redis, Salla, SEO, and domain helpers
- `messages` — Arabic and English translations
- `prisma` — schema and migrations
- `storage/books` — protected book files; intentionally ignored by Git

## Content and file security

Protected books belong under `storage/books`, not under `public`. Downloads should continue to go through the protected API route, where account/course access can be verified before the file is served.

User-uploaded content and generated Prisma Client files are intentionally ignored by Git. Keep durable uploads in persistent storage in production rather than relying on an ephemeral application filesystem.

## SEO and indexing

Public discoverable pages expose localized metadata, canonical URLs, `robots.txt`, and `sitemap.xml`. Account, authentication, API, and admin areas are excluded from indexing. Set `NEXT_PUBLIC_SITE_URL` to the canonical production origin before deployment.

## Salla and OTP notes

- Salla authorization updates encrypted API tokens through the webhook endpoint.
- Redis is treated as a cache for Salla lookup data; cache outages should not invalidate otherwise available Salla verification data.
- OTP send failures are surfaced to the registration UI instead of being reported as successful registration steps.

## Deployment checklist

1. Configure production environment variables and secrets.
2. Confirm MariaDB/MySQL and Redis connectivity.
3. Apply the intended Prisma migration workflow for the environment.
4. Run `pnpm check` and `pnpm build`.
5. Verify Salla webhook signature delivery and Authentica OTP delivery.
6. Confirm protected book storage is mounted/persistent and not publicly exposed.
7. Verify `NEXT_PUBLIC_SITE_URL` resolves to the canonical production domain and inspect `/robots.txt` and `/sitemap.xml`.

## Public links and social accounts

Public links are configured from environment variables rather than hard-coded in components. Set these in `.env`/your production environment and restart the app:

- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_STORE_URL`
- `NEXT_PUBLIC_SUPPORT_EMAIL`
- `NEXT_PUBLIC_TELEGRAM_URL`
- `NEXT_PUBLIC_WHATSAPP_URL`
- `NEXT_PUBLIC_X_URL`
- `NEXT_PUBLIC_SNAPCHAT_URL`

The legal pages are available at `/terms`, `/privacy`, `/refund-policy`, and `/cookie-policy`.
