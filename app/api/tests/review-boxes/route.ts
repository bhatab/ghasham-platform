import { NextRequest, NextResponse } from "next/server";
import { getLocale } from "next-intl/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { reviewBoxRateLimit } from "@/lib/ratelimit";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { createReviewBoxSchema } from "@/features/test-prep/schemas/api";
import { AUTOMATIC_ERROR_BOX_KEY, reviewBoxDisplayName } from "@/lib/automatic-error-box";


function normalizeQuestionId(value: unknown) {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return id && id.length <= 191 && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

async function questionBelongsToCourse(questionId: string, courseId: string) {
  return prisma.practiceQuestion.findFirst({
    where: {
      id: questionId,
      lesson: { section: { curriculum: { courseId } } },
    },
    select: { id: true },
  });
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const locale = await getLocale();

  const questionId = normalizeQuestionId(request.nextUrl.searchParams.get("questionId"));
  const memberships = questionId
    ? await prisma.reviewBoxQuestion.findMany({
        where: { questionId, reviewBox: { userId: user.id } },
        select: { reviewBoxId: true },
      })
    : [];
  const memberIds = new Set(memberships.map((item) => item.reviewBoxId));

  const boxes = await prisma.reviewBox.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      name: true,
      updatedAt: true,
      _count: { select: { items: true } },
    },
  });

  return NextResponse.json({
    boxes: boxes.map((box) => ({
      id: box.id,
      name: reviewBoxDisplayName(box.name, locale),
      questionCount: box._count.items,
      containsQuestion: memberIds.has(box.id),
      updatedAt: box.updatedAt.toISOString(),
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const rateLimit = await reviewBoxRateLimit.limit(`${user.id}:create`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, createReviewBoxSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const name = body.name.replace(/\s+/g, " ");
  if (name === AUTOMATIC_ERROR_BOX_KEY) return apiError("INVALID_REVIEW_BOX_NAME", 422);

  const existingCount = await prisma.reviewBox.count({ where: { userId: user.id } });
  if (existingCount >= 100) return apiError("REVIEW_BOX_LIMIT", 422);

  const questionId = body.questionId ?? null;

  if (questionId) {
    const { selectedCourse } = await getSelectedCourse(user);
    if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);
    if (!await questionBelongsToCourse(questionId, selectedCourse.id)) return apiError("QUESTION_NOT_AVAILABLE", 404);
  }

  try {
    const box = await prisma.$transaction(async (tx) => {
      const created = await tx.reviewBox.create({
        data: { userId: user.id, name },
        select: { id: true, name: true, updatedAt: true },
      });
      if (questionId) {
        await tx.reviewBoxQuestion.create({
          data: { reviewBoxId: created.id, questionId },
        });
      }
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
