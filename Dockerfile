# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g pnpm@11.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile
COPY . .
# Windows Git checkouts may convert shell scripts to CRLF. Keep executable
# scripts POSIX-clean inside Linux images, including files copied to runtime.
RUN find . -type f -name '*.sh' -exec sed -i 's/\r$//' {} +
ARG NEXT_PUBLIC_SITE_URL=""
ARG NEXT_PUBLIC_SUPPORT_EMAIL=""
ARG NEXT_PUBLIC_TELEGRAM_URL=""
ARG NEXT_PUBLIC_WHATSAPP_URL=""
ARG NEXT_PUBLIC_X_URL=""
ARG NEXT_PUBLIC_SNAPCHAT_URL=""
ARG NEXT_PUBLIC_TWITTER_URL=""
ARG HLS_GATEWAY_PUBLIC_URL=""
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT=""
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_SUPPORT_EMAIL=${NEXT_PUBLIC_SUPPORT_EMAIL} \
    NEXT_PUBLIC_TELEGRAM_URL=${NEXT_PUBLIC_TELEGRAM_URL} \
    NEXT_PUBLIC_WHATSAPP_URL=${NEXT_PUBLIC_WHATSAPP_URL} \
    NEXT_PUBLIC_X_URL=${NEXT_PUBLIC_X_URL} \
    NEXT_PUBLIC_SNAPCHAT_URL=${NEXT_PUBLIC_SNAPCHAT_URL} \
    NEXT_PUBLIC_TWITTER_URL=${NEXT_PUBLIC_TWITTER_URL} \
    HLS_GATEWAY_PUBLIC_URL=${HLS_GATEWAY_PUBLIC_URL} \
    NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} \
    NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT}
RUN pnpm build

# Disposable test runner; it is never added to Docker Compose as a service.
FROM builder AS qa
CMD ["bash", "scripts/qa/unit.sh"]

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends \
      mariadb-server redis-server chromium gosu tini curl openssl ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --create-home app
WORKDIR /app
# Next's standalone server includes the traced application. Prisma CLI needs
# the complete dependency tree to apply migrations on each deploy.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/scripts/docker ./scripts/docker
COPY --from=builder /app/scripts/qa ./scripts/qa
COPY --from=builder /app/scripts/bootstrap-admin.mjs ./scripts/bootstrap-admin.mjs
# QA PDF fixtures reuse the same tracking formatter as the book upload action.
COPY --from=builder /app/lib/pdf-tracking.ts ./lib/pdf-tracking.ts
COPY --from=builder /app/app/generated/prisma ./app/generated/prisma
COPY --from=builder /app/docker/entrypoint.sh /usr/local/bin/ghasham-entrypoint
COPY --from=builder /app/docker/bootstrap-fresh-db.sh /app/docker/bootstrap-fresh-db.sh
RUN chmod +x /usr/local/bin/ghasham-entrypoint \
    && mkdir -p /app/storage /app/public/uploads /app/.next/cache \
    && chown -R app:app /app/public /app/.next/cache
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health >/dev/null || exit 1
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/ghasham-entrypoint"]
