import { NextResponse } from "next/server";

import { freeTestRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";
import { buildFreeTest } from "@/lib/free-tests";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const clientIp = readClientIp(request.headers, "unknown") ?? "unknown";
  const rate = await freeTestRateLimit.limit(`${clientIp}:build`);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const sourceId = typeof body?.sourceId === "string" ? body.sourceId.slice(0, 191) : "";
  const mode = body?.mode === "mock" ? "mock" : body?.mode === "training" ? "training" : null;
  if (!sourceId || !mode) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });

  const durationMinutes = body?.durationMinutes === null
    ? null
    : typeof body?.durationMinutes === "number"
      ? body.durationMinutes
      : undefined;
  const result = await buildFreeTest({
    sourceId,
    mode,
    subjectKeys: Array.isArray(body?.subjectKeys) ? body.subjectKeys.filter((value): value is string => typeof value === "string") : [],
    lessonIds: Array.isArray(body?.lessonIds) ? body.lessonIds.filter((value): value is string => typeof value === "string") : [],
    questionCount: typeof body?.questionCount === "number" ? body.questionCount : undefined,
    shuffleQuestions: body?.shuffleQuestions === true,
    shuffleChoices: body?.shuffleChoices === true,
    durationMinutes,
  });
  if (!result.ok) return NextResponse.json(result, { status: result.error === "SOURCE_NOT_FOUND" ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
