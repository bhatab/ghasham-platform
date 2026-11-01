import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { finalizeTrainingTest, safeChoiceOrder } from "@/lib/training-tests";
import { testMutationRateLimit } from "@/lib/ratelimit";
import { parseJsonBody } from "@/lib/http/api";
import { paperGradeSchema } from "@/features/test-prep/schemas/api";

function asPositions(value: unknown, max: number) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map(Number).filter((position) => Number.isInteger(position) && position >= 0 && position < max)));
}

export async function POST(request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const rateLimit = await testMutationRateLimit.limit(`${user.id}:paper-grade:${testId}`);
  if (!rateLimit.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const parsedBody = await parseJsonBody(request, paperGradeSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const method = body.method;

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id, deliveryMode: "paper", status: "active" },
    select: {
      id: true,
      questionCount: true,
      generationMode: true,
      items: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          questionId: true,
          choiceOrder: true,
          question: { select: { correctOption: true } },
        },
      },
    },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_AVAILABLE" }, { status: 404 });
  const now = new Date();
  const records: Array<{
    testId: string;
    userId: string;
    questionId: string;
    selectedOption: number;
    selectedOptionExact: boolean;
    isCorrect: boolean;
    clientAnsweredAt: Date;
  }> = [];

  if (method === "manual_key") {
    const wrong = new Set(asPositions(body.wrongPositions, test.questionCount));
    for (const item of test.items) {
      const correct = item.question.correctOption;
      const isWrong = wrong.has(item.position);
      const selectedOption = isWrong ? [0, 1, 2, 3].find((option) => option !== correct)! : correct;
      records.push({ testId, userId: user.id, questionId: item.questionId, selectedOption, selectedOptionExact: !isWrong, isCorrect: !isWrong, clientAnsweredAt: now });
    }
  } else {
    const byPosition = new Map<number, number | null>();
    for (const raw of body.answers) {
      const position = raw.position;
      const displayIndex = raw.displayIndex;
      if (position >= test.questionCount) continue;
      byPosition.set(position, displayIndex);
    }
    for (const item of test.items) {
      const displayIndex = byPosition.get(item.position);
      if (displayIndex === undefined || displayIndex === null) continue;
      const order = safeChoiceOrder(item.choiceOrder);
      const selectedOption = order[displayIndex];
      if (selectedOption === undefined) continue;
      records.push({
        testId,
        userId: user.id,
        questionId: item.questionId,
        selectedOption,
        selectedOptionExact: true,
        isCorrect: selectedOption === item.question.correctOption,
        clientAnsweredAt: now,
      });
    }
  }

  const reviewCount = Math.max(0, Math.min(test.questionCount, Math.floor(Number(body.reviewCount) || 0)));
  await prisma.$transaction(async (tx) => {
    const active = await tx.trainingTest.findFirst({ where: { id: testId, userId: user.id, status: "active", deliveryMode: "paper" }, select: { id: true } });
    if (!active) throw new Error("TEST_NOT_ACTIVE");
    await tx.trainingTestAnswer.deleteMany({ where: { testId } });
    if (records.length) await tx.trainingTestAnswer.createMany({ data: records });
    await tx.trainingTest.update({
      where: { id: testId },
      data: { paperGradingMethod: method, paperGradedAt: now, paperReviewCount: reviewCount, lastActivityAt: now },
    });
  }).catch((error) => {
    if ((error as Error).message === "TEST_NOT_ACTIVE") return null;
    throw error;
  });

  const completed = await finalizeTrainingTest({ testId, userId: user.id, force: true, now });
  if (!completed) return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });
  return NextResponse.json({ test: completed }, { headers: { "Cache-Control": "no-store" } });
}
