import crypto from "crypto";

import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { logEvent } from "@/lib/logger";

const buckets = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_REPORTS = 12;

function requestIp(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "unknown";
}

function allowed(ip: string) {
  const now = Date.now();
  const current = buckets.get(ip);
  if (!current || current.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (current.count >= MAX_REPORTS) return false;
  current.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  const ip = requestIp(request);
  if (!allowed(ip)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  let payload: { digest?: unknown; path?: unknown } = {};
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    // A reference is still useful even if the client body was not readable.
  }

  const digest = typeof payload.digest === "string" ? payload.digest.slice(0, 120) : "";
  const path = typeof payload.path === "string" ? payload.path.slice(0, 300) : "";
  const digestPart = digest.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12);
  const nonce = crypto.randomUUID().split("-")[0].toUpperCase();
  const reference = digestPart ? `ERR-${digestPart}-${nonce}` : `ERR-${nonce}`;
  const user = await getCurrentUser().catch(() => null);

  await logEvent("CLIENT_ERROR_REPORT", {
    reference,
    digest: digest || null,
    path: path || null,
    userId: user?.id ?? null,
    phone: user?.phone ?? null,
    ip: ip === "unknown" ? null : ip,
    userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
  });

  return NextResponse.json(
    { reference },
    { headers: { "Cache-Control": "no-store" } },
  );
}
