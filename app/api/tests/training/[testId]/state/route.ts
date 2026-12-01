import { NextRequest, NextResponse } from "next/server";

import { getMockSectionBounds, getMockSectionIndex } from "@/features/test-prep/model/mock-test-contract";
import { trainingStateSchema } from "@/features/test-prep/schemas/api";
import { getCurrentUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http/api";
import prisma from "@/lib/prisma";
import { testMutationRateLimit } from "@/lib/ratelimit";
import { finalizeTrainingTest } from "@/lib/training-tests";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 16_384) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const rateLimit = await testMutationRateLimit.limit(`${user.id}:state:${testId}`);
  if (!rateLimit.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const parsedBody = await parseJsonBody(request, trainingStateSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      status: true,
      questionCount: true,
      expiresAt: true,
      generationMode: true,
      deliveryMode: true,
      currentPosition: true,
    },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });

  const isElectronicMock = test.generationMode === "mock" && test.deliveryMode === "electronic";
  const sectionBounds = isElectronicMock ? getMockSectionBounds(getMockSectionIndex(test.currentPosition)) : null;

  if (isElectronicMock && test.status === "active" && !test.expiresAt) {
    return NextResponse.json({ error: "SECTION_NOT_STARTED" }, { status: 409 });
  }

  if (test.status === "active" && test.expiresAt && test.expiresAt.getTime() <= Date.now()) {
    if (isElectronicMock) {
      return NextResponse.json({ error: "SECTION_TIME_EXPIRED" }, { status: 409 });
    }
    await finalizeTrainingTest({ testId: test.id, userId: user.id });
    return NextResponse.json({ error: "TEST_TIME_EXPIRED" }, { status: 409 });
  }
  if (test.status !== "active") return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });

  const data: { currentPosition?: number; title?: string; lastActivityAt: Date } = { lastActivityAt: new Date() };
  if (body.current_position !== undefined) {
    const position = body.current_position;
    if (position >= test.questionCount) return NextResponse.json({ error: "INVALID_POSITION" }, { status: 422 });
    if (sectionBounds && (position < sectionBounds.startPosition || position > sectionBounds.endPosition)) {
      return NextResponse.json({ error: "MOCK_SECTION_LOCKED" }, { status: 422 });
    }
    data.currentPosition = position;
  }
  if (body.title !== undefined) data.title = body.title.replace(/\s+/g, " ");

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.trainingTest.updateMany({
      where: {
        id: test.id,
        status: "active",
        ...(sectionBounds ? {
          currentPosition: { gte: sectionBounds.startPosition, lte: sectionBounds.endPosition },
          expiresAt: { gt: new Date() },
        } : {}),
      },
      data: { lastActivityAt: data.lastActivityAt },
    });
    if (!updated.count) return { error: "TEST_STATE_CHANGED", status: 409 } as const;

    if (body.question_id !== undefined && body.flagged !== undefined) {
      const flagged = await tx.trainingTestQuestion.updateMany({
        where: {
          testId: test.id,
          questionId: body.question_id,
          ...(sectionBounds ? { position: { gte: sectionBounds.startPosition, lte: sectionBounds.endPosition } } : {}),
        },
        data: { isFlagged: body.flagged, visitedAt: data.lastActivityAt },
      });
      if (!flagged.count) {
        return { error: sectionBounds ? "MOCK_SECTION_LOCKED" : "QUESTION_NOT_IN_TEST", status: 404 } as const;
      }
    }

    if (data.currentPosition !== undefined) {
      await tx.trainingTestQuestion.updateMany({
        where: { testId: test.id, position: data.currentPosition, visitedAt: null },
        data: { visitedAt: data.lastActivityAt },
      });
    }
    const flaggedCount = await tx.trainingTestQuestion.count({ where: { testId: test.id, isFlagged: true } });
    await tx.trainingTest.update({
      where: { id: test.id },
      data: { ...data, ...(typeof body.flagged === "boolean" ? { flaggedCount } : {}) },
    });
    return { flaggedCount };
  });
  if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });

  return NextResponse.json({ ok: true, flagged_count: result.flaggedCount }, { headers: { "Cache-Control": "no-store" } });
}
