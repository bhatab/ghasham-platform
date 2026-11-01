import { NextResponse } from "next/server";

import { freeTestRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";
import { gradeFreeTest } from "@/lib/free-tests";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const clientIp = readClientIp(request.headers, "unknown") ?? "unknown";
  const rate = await freeTestRateLimit.limit(`${clientIp}:grade`);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Cache-Control": "no-store" } });

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const sourceId = typeof body?.sourceId === "string" ? body.sourceId.slice(0, 191) : "";
  const rawAnswers = Array.isArray(body?.answers) ? body.answers : [];
  if (!sourceId || rawAnswers.length > 150) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });

  const answers = rawAnswers.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.ref !== "string") return [];
    const choiceTokens = Array.isArray(row.choiceTokens)
      ? row.choiceTokens.filter((value): value is string => typeof value === "string").map((value) => value.slice(0, 64))
      : [];
    const selectedChoiceToken = row.selectedChoiceToken === null
      ? null
      : typeof row.selectedChoiceToken === "string"
        ? row.selectedChoiceToken.slice(0, 64)
        : null;
    return [{ ref: row.ref.slice(0, 220), choiceTokens, selectedChoiceToken }];
  });
  const flaggedRefs = Array.isArray(body?.flaggedRefs)
    ? body.flaggedRefs.filter((value): value is string => typeof value === "string").map((value) => value.slice(0, 220))
    : [];
  const elapsedSeconds = typeof body?.elapsedSeconds === "number" ? body.elapsedSeconds : 0;

  const result = await gradeFreeTest(sourceId, answers, { elapsedSeconds, flaggedRefs });
  if (!result.ok) return NextResponse.json(result, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
