import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { finalizeTrainingTest } from "@/lib/training-tests";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 16_384) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, status: true, questionCount: true, expiresAt: true },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (test.status === "active" && test.expiresAt && test.expiresAt.getTime() <= Date.now()) {
    await finalizeTrainingTest({ testId: test.id, userId: user.id });
    return NextResponse.json({ error: "TEST_TIME_EXPIRED" }, { status: 409 });
  }
  if (test.status !== "active") return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });

  const data: { currentPosition?: number; title?: string; lastActivityAt: Date } = { lastActivityAt: new Date() };
  if (body.current_position !== undefined) {
    const position = Number(body.current_position);
    if (!Number.isInteger(position) || position < 0 || position >= test.questionCount) {
      return NextResponse.json({ error: "INVALID_POSITION" }, { status: 422 });
    }
    data.currentPosition = position;
  }
  if (body.title !== undefined) {
    if (typeof body.title !== "string") return NextResponse.json({ error: "INVALID_TITLE" }, { status: 422 });
    const title = body.title.trim().replace(/\s+/g, " ").slice(0, 180);
    if (!title) return NextResponse.json({ error: "INVALID_TITLE" }, { status: 422 });
    data.title = title;
  }

  if (typeof body.question_id === "string" && typeof body.flagged === "boolean") {
    const questionId = body.question_id.trim();
    if (!questionId || questionId.length > 191 || !/^[A-Za-z0-9_-]+$/.test(questionId)) {
      return NextResponse.json({ error: "INVALID_QUESTION_ID" }, { status: 422 });
    }
    const updated = await prisma.trainingTestQuestion.updateMany({
      where: { testId: test.id, questionId },
      data: { isFlagged: body.flagged, visitedAt: new Date() },
    });
    if (!updated.count) return NextResponse.json({ error: "QUESTION_NOT_IN_TEST" }, { status: 404 });
  }

  await prisma.trainingTest.update({ where: { id: test.id }, data });
  if (data.currentPosition !== undefined) {
    await prisma.trainingTestQuestion.updateMany({
      where: { testId: test.id, position: data.currentPosition, visitedAt: null },
      data: { visitedAt: new Date() },
    });
  }
  const flaggedCount = await prisma.trainingTestQuestion.count({ where: { testId: test.id, isFlagged: true } });
  if (typeof body.flagged === "boolean") {
    await prisma.trainingTest.update({ where: { id: test.id }, data: { flaggedCount } });
  }

  return NextResponse.json({ ok: true, flagged_count: flaggedCount }, { headers: { "Cache-Control": "no-store" } });
}
