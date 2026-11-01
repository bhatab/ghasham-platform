import crypto from "crypto";

import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { errorReportRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";

export async function POST(request: NextRequest) {
  const ip = readClientIp(request.headers, "unknown") ?? "unknown";
  const rateLimit = await errorReportRateLimit.limit(ip);
  if (!rateLimit.success) {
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
  });

  return NextResponse.json(
    { reference },
    { headers: { "Cache-Control": "no-store" } },
  );
}
