import { NextResponse } from "next/server";

import { checkFreeAnswer } from "@/lib/free-tests";
import { testAnswerRateLimit } from "@/lib/ratelimit";
import { readClientIp } from "@/lib/security/client-ip";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const clientIp = readClientIp(request.headers, "unknown") ?? "unknown";
  const rate = await testAnswerRateLimit.limit(`free:${clientIp}`);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const sourceId = typeof body?.sourceId === "string" ? body.sourceId.slice(0, 191) : "";
  const ref = typeof body?.ref === "string" ? body.ref.slice(0, 220) : "";
  const choiceTokens = Array.isArray(body?.choiceTokens)
    ? body.choiceTokens.filter((value): value is string => typeof value === "string").map((value) => value.slice(0, 64))
    : [];
  const selectedChoiceToken = typeof body?.selectedChoiceToken === "string" ? body.selectedChoiceToken.slice(0, 64) : null;
  if (!sourceId || !ref || !selectedChoiceToken || choiceTokens.length !== 4) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const result = await checkFreeAnswer({ sourceId, ref, choiceTokens, selectedChoiceToken });
  if (!result.ok) return NextResponse.json(result, { status: 400, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
