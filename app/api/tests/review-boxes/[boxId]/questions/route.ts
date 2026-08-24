import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ boxId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const { boxId } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("INVALID_JSON", 400);
  }

  const questionId = typeof body.questionId === "string" ? body.questionId.trim() : "";
  if (!questionId || questionId.length > 191 || !/^[A-Za-z0-9_-]+$/.test(questionId)) return jsonError("INVALID_QUESTION_ID", 422);

  const [box, course] = await Promise.all([
    prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { id: true } }),
    getSelectedCourse(user),
  ]);
  if (!box) return jsonError("REVIEW_BOX_NOT_FOUND", 404);
  if (!course.selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);

  const question = await prisma.practiceQuestion.findFirst({
    where: { id: questionId, lesson: { section: { curriculum: { courseId: course.selectedCourse.id } } } },
    select: { id: true },
  });
  if (!question) return jsonError("QUESTION_NOT_AVAILABLE", 404);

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
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const { boxId } = await params;
  const questionId = request.nextUrl.searchParams.get("questionId")?.trim() ?? "";
  if (!questionId || questionId.length > 191 || !/^[A-Za-z0-9_-]+$/.test(questionId)) return jsonError("INVALID_QUESTION_ID", 422);

  const box = await prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { id: true } });
  if (!box) return jsonError("REVIEW_BOX_NOT_FOUND", 404);

  const item = await prisma.reviewBoxQuestion.findUnique({
    where: { reviewBoxId_questionId: { reviewBoxId: box.id, questionId } },
    select: { id: true },
  });
  if (!item) return jsonError("QUESTION_NOT_IN_BOX", 404);

  await prisma.$transaction([
    prisma.reviewBoxQuestion.delete({ where: { id: item.id } }),
    prisma.reviewBox.update({ where: { id: box.id }, data: { updatedAt: new Date() } }),
  ]);
  return NextResponse.json({ removed: true }, { headers: { "Cache-Control": "no-store" } });
}
