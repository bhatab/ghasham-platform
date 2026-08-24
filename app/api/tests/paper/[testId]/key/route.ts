import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { safeChoiceOrder } from "@/lib/training-tests";

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { testId } = await params;
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id, deliveryMode: "paper", status: "active" },
    select: {
      id: true,
      questionCount: true,
      items: {
        orderBy: { position: "asc" },
        select: { position: true, choiceOrder: true, question: { select: { correctOption: true } } },
      },
    },
  });
  if (!test) return NextResponse.json({ error: "TEST_NOT_AVAILABLE" }, { status: 404 });
  const answers = test.items.map((item) => {
    const order = safeChoiceOrder(item.choiceOrder);
    return { position: item.position, correctDisplayIndex: Math.max(0, order.indexOf(item.question.correctOption)) };
  });
  return NextResponse.json({ questionCount: test.questionCount, answers }, { headers: { "Cache-Control": "no-store" } });
}
