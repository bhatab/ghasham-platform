import { NextRequest, NextResponse } from "next/server";

import { getMockSectionBounds, getMockSectionIndex, MOCK_TEST_SECTION_COUNT, MOCK_TEST_SECTION_SECONDS } from "@/features/test-prep/model/mock-test-contract";
import { mockSectionSubmitSchema } from "@/features/test-prep/schemas/api";
import { getCurrentUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http/api";
import prisma from "@/lib/prisma";
import { testMutationRateLimit } from "@/lib/ratelimit";
import { finalizeTrainingTest } from "@/lib/training-tests";

export async function POST(request: NextRequest, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const { testId } = await params;
  const rate = await testMutationRateLimit.limit(`${user.id}:mock-section:${testId}`);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const parsedBody = await parseJsonBody(request, mockSectionSubmitSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const expectedSection = parsedBody.data.sectionIndex;

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      status: true,
      generationMode: true,
      deliveryMode: true,
      currentPosition: true,
      questionCount: true,
      expiresAt: true,
    },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (test.generationMode !== "mock" || test.deliveryMode !== "electronic") {
    return NextResponse.json({ error: "NOT_ELECTRONIC_MOCK" }, { status: 409 });
  }

  if (test.status === "completed") {
    const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true });
    return NextResponse.json({ completed: true, test: completed }, { headers: { "Cache-Control": "no-store" } });
  }
  if (test.status !== "active") return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });
  if (!test.expiresAt) return NextResponse.json({ error: "SECTION_NOT_STARTED" }, { status: 409 });

  const currentSection = getMockSectionIndex(test.currentPosition);
  if (currentSection > expectedSection) {
    const bounds = getMockSectionBounds(currentSection);
    return NextResponse.json({
      completed: false,
      alreadySubmitted: true,
      sectionIndex: currentSection,
      currentPosition: bounds.startPosition,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  if (currentSection !== expectedSection) {
    return NextResponse.json({ error: "SECTION_MISMATCH", currentSection }, { status: 409 });
  }

  if (currentSection === MOCK_TEST_SECTION_COUNT - 1) {
    const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true });
    if (!completed) return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });
    return NextResponse.json({ completed: true, test: completed }, { headers: { "Cache-Control": "no-store" } });
  }

  const currentBounds = getMockSectionBounds(currentSection);
  const nextBounds = getMockSectionBounds(currentSection + 1);
  const now = new Date();
  const updated = await prisma.trainingTest.updateMany({
    where: {
      id: test.id,
      userId: user.id,
      status: "active",
      currentPosition: { gte: currentBounds.startPosition, lte: currentBounds.endPosition },
    },
    data: {
      currentPosition: nextBounds.startPosition,
      expiresAt: new Date(now.getTime() + MOCK_TEST_SECTION_SECONDS * 1000),
      lastActivityAt: now,
    },
  });

  if (!updated.count) {
    const latest = await prisma.trainingTest.findUnique({ where: { id: test.id }, select: { currentPosition: true, status: true } });
    if (latest?.status === "completed") {
      const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true });
      return NextResponse.json({ completed: true, test: completed }, { headers: { "Cache-Control": "no-store" } });
    }
    const latestSection = latest ? getMockSectionIndex(latest.currentPosition) : currentSection;
    return NextResponse.json({ completed: false, alreadySubmitted: true, sectionIndex: latestSection }, { headers: { "Cache-Control": "no-store" } });
  }

  await prisma.trainingTestQuestion.updateMany({
    where: { testId: test.id, position: nextBounds.startPosition, visitedAt: null },
    data: { visitedAt: now },
  });

  return NextResponse.json({
    completed: false,
    sectionIndex: currentSection + 1,
    currentPosition: nextBounds.startPosition,
    expiresAt: new Date(now.getTime() + MOCK_TEST_SECTION_SECONDS * 1000).toISOString(),
  }, { headers: { "Cache-Control": "no-store" } });
}
