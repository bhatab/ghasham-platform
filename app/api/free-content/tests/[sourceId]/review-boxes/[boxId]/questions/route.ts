import { NextRequest, NextResponse } from "next/server";

import { reviewBoxQuestionSchema } from "@/features/test-prep/schemas/api";
import { getCurrentUser } from "@/lib/auth";
import { freeQuestionBelongsToSource } from "@/lib/free-tests";
import { apiError, parseJsonBody } from "@/lib/http/api";
import prisma from "@/lib/prisma";
import { reviewBoxRateLimit } from "@/lib/ratelimit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sourceId: string; boxId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { sourceId, boxId } = await params;
  const rateLimit = await reviewBoxRateLimit.limit(`${user.id}:free:${sourceId}:${boxId}`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, reviewBoxQuestionSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const questionId = parsedBody.data.questionId;

  const box = await prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { id: true } });
  if (!box) return apiError("REVIEW_BOX_NOT_FOUND", 404);
  if (!await freeQuestionBelongsToSource(sourceId, questionId)) return apiError("QUESTION_NOT_AVAILABLE", 404);

  const existing = await prisma.reviewBoxQuestion.findUnique({
    where: { reviewBoxId_questionId: { reviewBoxId: box.id, questionId } },
    select: { id: true },
  });
  if (existing) {
    await prisma.$transaction([
      prisma.reviewBoxQuestion.delete({ where: { id: existing.id } }),
      prisma.reviewBox.update({ where: { id: box.id }, data: { updatedAt: new Date() } }),
    ]);
    const questionCount = await prisma.reviewBoxQuestion.count({ where: { reviewBoxId: box.id } });
    return NextResponse.json({ added: false, questionCount }, { headers: { "Cache-Control": "no-store" } });
  }

  await prisma.$transaction([
    prisma.reviewBoxQuestion.create({ data: { reviewBoxId: box.id, questionId } }),
    prisma.reviewBox.update({ where: { id: box.id }, data: { updatedAt: new Date() } }),
  ]);
  const questionCount = await prisma.reviewBoxQuestion.count({ where: { reviewBoxId: box.id } });
  return NextResponse.json({ added: true, questionCount }, { headers: { "Cache-Control": "no-store" } });
}
