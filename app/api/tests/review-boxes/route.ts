import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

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
  if (!user) return jsonError("UNAUTHORIZED", 401);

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
      name: box.name,
      questionCount: box._count.items,
      containsQuestion: memberIds.has(box.id),
      updatedAt: box.updatedAt.toISOString(),
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("INVALID_JSON", 400);
  }

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (!name) return jsonError("INVALID_NAME", 422);

  const existingCount = await prisma.reviewBox.count({ where: { userId: user.id } });
  if (existingCount >= 100) return jsonError("REVIEW_BOX_LIMIT", 422);

  const questionId = body.questionId === undefined ? null : normalizeQuestionId(body.questionId);
  if (body.questionId !== undefined && !questionId) return jsonError("INVALID_QUESTION_ID", 422);

  if (questionId) {
    const { selectedCourse } = await getSelectedCourse(user);
    if (!selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);
    if (!await questionBelongsToCourse(questionId, selectedCourse.id)) return jsonError("QUESTION_NOT_AVAILABLE", 404);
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
    if (message.includes("Unique constraint") || message.includes("Duplicate entry")) return jsonError("NAME_ALREADY_EXISTS", 409);
    throw error;
  }
}
