import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getTrainingQuestionWindow, TRAINING_TEST_WINDOW_RADIUS } from "@/lib/training-tests";

export async function GET(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const startRaw = Number(request.nextUrl.searchParams.get("start") ?? 0);
  const endRaw = Number(request.nextUrl.searchParams.get("end") ?? startRaw + TRAINING_TEST_WINDOW_RADIUS * 2);
  const start = Number.isFinite(startRaw) ? Math.max(0, Math.floor(startRaw)) : 0;
  const end = Number.isFinite(endRaw) ? Math.min(start + 10, Math.max(start, Math.floor(endRaw))) : start + 10;

  const questions = await getTrainingQuestionWindow({ testId, userId: user.id, start, end });
  if (!questions) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ questions }, { headers: { "Cache-Control": "no-store" } });
}
