import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

const completedSelect = {
  id: true,
  title: true,
  questionCount: true,
  correctCount: true,
  wrongCount: true,
  unansweredCount: true,
  flaggedCount: true,
  scorePercent: true,
  elapsedSeconds: true,
  completedAt: true,
} as const;

export async function POST(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: { id: true, status: true, questionCount: true, startedAt: true },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_FOUND" }, { status: 404 });
  if (test.status === "completed") {
    const completed = await prisma.trainingTest.findUnique({ where: { id: test.id }, select: completedSelect });
    return NextResponse.json({ test: completed }, { headers: { "Cache-Control": "no-store" } });
  }
  if (test.status !== "active") return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });

  const now = new Date();
  const completed = await prisma.$transaction(async (tx) => {
    // Claim the active attempt first. Any answer transaction already holding this row must finish
    // before this update can proceed; answer transactions starting afterwards will see a non-active test.
    const claimed = await tx.trainingTest.updateMany({
      where: { id: test.id, userId: user.id, status: "active" },
      data: { status: "completed", completedAt: now, lastActivityAt: now },
    });
    if (!claimed.count) return null;

    const [correctCount, answeredCount, flaggedCount] = await Promise.all([
      tx.trainingTestAnswer.count({ where: { testId: test.id, isCorrect: true } }),
      tx.trainingTestAnswer.count({ where: { testId: test.id } }),
      tx.trainingTestQuestion.count({ where: { testId: test.id, isFlagged: true } }),
    ]);
    const wrongCount = Math.max(0, answeredCount - correctCount);
    const unansweredCount = Math.max(0, test.questionCount - answeredCount);
    const scorePercent = test.questionCount ? (correctCount / test.questionCount) * 100 : 0;
    const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - test.startedAt.getTime()) / 1000));

    return tx.trainingTest.update({
      where: { id: test.id },
      data: {
        answeredCount,
        elapsedSeconds,
        correctCount,
        wrongCount,
        unansweredCount,
        flaggedCount,
        scorePercent,
      },
      select: completedSelect,
    });
  });

  if (!completed) {
    const current = await prisma.trainingTest.findFirst({
      where: { id: test.id, userId: user.id },
      select: { status: true, ...completedSelect },
    });
    if (current?.status === "completed") {
      const { status: _status, ...result } = current;
      return NextResponse.json({ test: result }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "TEST_NOT_ACTIVE" }, { status: 409 });
  }

  return NextResponse.json({ test: completed }, { headers: { "Cache-Control": "no-store" } });
}
