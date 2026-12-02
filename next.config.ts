import { networkInterfaces } from "node:os";

import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import createNextIntlPlugin from "next-intl/plugin";

const configuredDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const localNetworkOrigins = Object.values(networkInterfaces())
  .flatMap((entries) => entries ?? [])
  .filter((entry) => entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry.address);

const allowedDevOrigins = Array.from(
  new Set(["localhost", "127.0.0.1", ...localNetworkOrigins, ...configuredDevOrigins]),
);

const hlsGatewayOrigin = (() => {
  try { return new URL(process.env.HLS_GATEWAY_PUBLIC_URL ?? "").origin; } catch { return ""; }
})();
const sentryIngestOrigin = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SENTRY_DSN ?? "").origin; } catch { return ""; }
})();
// The browser must never contact Opencast directly; all manifests and segments
// go through the signed HLS gateway. Keep upstream origins server-side only.
const browserServiceOrigins = Array.from(new Set([hlsGatewayOrigin, sentryIngestOrigin].filter(Boolean)));

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "frame-src 'self' blob:",
  "form-action 'self'",
  "img-src 'self' data: blob: https://ghasham1.cc https://api.dicebear.com",
  "font-src 'self' data: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  `connect-src 'self' ${browserServiceOrigins.join(" ")}`,
  `media-src 'self' blob: ${hlsGatewayOrigin}`,
  "worker-src 'self' blob:",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production"
    ? [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ]
    : []),
];

const noIndexHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
];

const privateSeoSources = [
  "/activate",
  "/admin/:path*",
  "/analytics",
  "/books",
  "/competition",
  "/devices",
  "/lessons",
  "/lessons/:path*",
  "/login",
  "/my-content",
  "/onboarding",
  "/offline",
  "/profile",
  "/signup",
  "/tests/:path*",
  "/tools",
  "/tools/:path*",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  allowedDevOrigins,
  experimental: {
    serverActions: {
      bodySizeLimit: "22mb",
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "ghasham1.cc" },
      { protocol: "https", hostname: "api.dicebear.com" },
    ],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privateSeoSources.map((source) => ({ source, headers: noIndexHeaders })),
    ];
  },
};

const withNextIntl = createNextIntlPlugin();
export default withSentryConfig(withNextIntl(nextConfig), {
  telemetry: false,
  silent: true,
  sourcemaps: { disable: "disable-upload" },
});
