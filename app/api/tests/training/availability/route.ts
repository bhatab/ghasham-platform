import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { normalizeIdArray } from "@/lib/training-tests";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const lessonIds = normalizeIdArray(body.lessonIds);
  const requestedExcludedTestIds = normalizeIdArray(body.excludeTestIds, 50);
  if (!lessonIds.length) return NextResponse.json({ count: 0 }, { headers: { "Cache-Control": "no-store" } });

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return NextResponse.json({ error: "NO_ACTIVE_COURSE" }, { status: 403 });

  const allowedLessons = await prisma.lesson.findMany({
    where: {
      id: { in: lessonIds },
      section: {
        curriculum: {
          courseId: selectedCourse.id,
          isVisible: true,
          hasLessons: true,
          hasOnlineTests: true,
        },
      },
    },
    select: { id: true },
  });
  const allowedLessonIds = allowedLessons.map((lesson) => lesson.id);
  if (allowedLessonIds.length !== lessonIds.length) {
    return NextResponse.json({ error: "INVALID_LESSON_SELECTION" }, { status: 422 });
  }

  const ownedExcludedTests = requestedExcludedTestIds.length
    ? await prisma.trainingTest.findMany({
        where: {
          id: { in: requestedExcludedTestIds },
          userId: user.id,
          courseId: selectedCourse.id,
          status: { in: ["completed", "abandoned"] },
        },
        select: { id: true },
      })
    : [];
  const excludeTestIds = ownedExcludedTests.map((test) => test.id);

  const count = await prisma.practiceQuestion.count({
    where: {
      lessonId: { in: allowedLessonIds },
      isActive: true,
      ...(excludeTestIds.length ? { testItems: { none: { testId: { in: excludeTestIds } } } } : {}),
    },
  });

  return NextResponse.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
