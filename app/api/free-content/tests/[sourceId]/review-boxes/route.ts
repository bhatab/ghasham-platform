import { NextRequest, NextResponse } from "next/server";

import { createReviewBoxSchema } from "@/features/test-prep/schemas/api";
import { getCurrentUser } from "@/lib/auth";
import { freeQuestionBelongsToSource } from "@/lib/free-tests";
import { apiError, parseJsonBody } from "@/lib/http/api";
import prisma from "@/lib/prisma";
import { reviewBoxRateLimit } from "@/lib/ratelimit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ sourceId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { sourceId } = await params;
  if (!sourceId || sourceId.length > 191) return apiError("INVALID_SOURCE", 422);
  const rateLimit = await reviewBoxRateLimit.limit(`${user.id}:free:${sourceId}:create`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, createReviewBoxSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const name = body.name.replace(/\s+/g, " ");
  const questionId = body.questionId ?? null;

  const existingCount = await prisma.reviewBox.count({ where: { userId: user.id } });
  if (existingCount >= 100) return apiError("REVIEW_BOX_LIMIT", 422);
  if (questionId && !await freeQuestionBelongsToSource(sourceId, questionId)) {
    return apiError("QUESTION_NOT_AVAILABLE", 404);
  }

  try {
    const box = await prisma.$transaction(async (tx) => {
      const created = await tx.reviewBox.create({
        data: { userId: user.id, name },
        select: { id: true, name: true, updatedAt: true },
      });
      if (questionId) await tx.reviewBoxQuestion.create({ data: { reviewBoxId: created.id, questionId } });
      return created;
    });
    return NextResponse.json({
      box: {
        id: box.id,
        name: box.name,
        questionCount: questionId ? 1 : 0,
        containsQuestion: Boolean(questionId),
        updatedAt: box.updatedAt.toISOString(),
      },
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint") || message.includes("Duplicate entry")) return apiError("NAME_ALREADY_EXISTS", 409);
    throw error;
  }
}
