import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { reviewBoxRateLimit } from "@/lib/ratelimit";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { reviewBoxQuestionSchema } from "@/features/test-prep/schemas/api";


export async function POST(request: NextRequest, { params }: { params: Promise<{ boxId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { boxId } = await params;
  const rateLimit = await reviewBoxRateLimit.limit(`${user.id}:${boxId}`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, reviewBoxQuestionSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const questionId = parsedBody.data.questionId;

  const [box, course] = await Promise.all([
    prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { id: true } }),
    getSelectedCourse(user),
  ]);
  if (!box) return apiError("REVIEW_BOX_NOT_FOUND", 404);
  if (!course.selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);

  const question = await prisma.practiceQuestion.findFirst({
    where: { id: questionId, lesson: { section: { curriculum: { courseId: course.selectedCourse.id } } } },
    select: { id: true },
  });
  if (!question) return apiError("QUESTION_NOT_AVAILABLE", 404);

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


export async function DELETE(request: NextRequest, { params }: { params: Promise<{ boxId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { boxId } = await params;
  const rateLimit = await reviewBoxRateLimit.limit(`${user.id}:${boxId}`);
  if (!rateLimit.success) return apiError("RATE_LIMITED", 429);
  const questionId = request.nextUrl.searchParams.get("questionId")?.trim() ?? "";
  if (!questionId || questionId.length > 191 || !/^[A-Za-z0-9_-]+$/.test(questionId)) return apiError("INVALID_QUESTION_ID", 422);

  const box = await prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { id: true } });
  if (!box) return apiError("REVIEW_BOX_NOT_FOUND", 404);

  const item = await prisma.reviewBoxQuestion.findUnique({
    where: { reviewBoxId_questionId: { reviewBoxId: box.id, questionId } },
    select: { id: true },
  });
  if (!item) return apiError("QUESTION_NOT_IN_BOX", 404);

  await prisma.$transaction([
    prisma.reviewBoxQuestion.delete({ where: { id: item.id } }),
    prisma.reviewBox.update({ where: { id: box.id }, data: { updatedAt: new Date() } }),
  ]);
  return NextResponse.json({ removed: true }, { headers: { "Cache-Control": "no-store" } });
}
