import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import * as Sentry from "@sentry/nextjs";

export function apiError(error: string, status: number, extra: Record<string, unknown> = {}) {
  if ([500, 502, 504].includes(status) && process.env.SENTRY_DSN) {
    Sentry.withScope((scope) => {
      scope.setTag("http.status_code", status);
      scope.setTag("api.error_code", error.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 80) || "unknown");
      Sentry.captureMessage("API server error", "error");
    });
  }

  return NextResponse.json(
    { error, ...extra },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

type ParsedJson<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<ParsedJson<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { ok: false, response: apiError("INVALID_JSON", 400) };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, response: apiError("INVALID_PAYLOAD", 422) };
  }
  return { ok: true, data: parsed.data };
}
