import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import {
  buildAutomaticTestTitle,
  normalizeIdArray,
  normalizeSubjectKeys,
  safeChoiceOrder,
  shuffled,
  TRAINING_TEST_MAX_QUESTIONS,
} from "@/lib/training-tests";
import { testCreateRateLimit } from "@/lib/ratelimit";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 256_000) return jsonError("PAYLOAD_TOO_LARGE", 413);

  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);

  const rate = await testCreateRateLimit.limit(user.id);
  if (!rate.success) return jsonError("RATE_LIMITED", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("INVALID_JSON", 400);
  }

  const deliveryMode = body.deliveryMode === "paper" ? "paper" : "electronic";
  if (deliveryMode !== "electronic") return jsonError("PAPER_TESTS_NOT_AVAILABLE", 422);

  const contentGroupId = typeof body.contentGroupId === "string" ? body.contentGroupId.trim().slice(0, 64) : "";
  const subjectKeys = normalizeSubjectKeys(body.subjectKeys);
  const lessonIds = normalizeIdArray(body.lessonIds);
  const requestedExcludedTestIds = normalizeIdArray(body.excludeTestIds, 50);
  if (!contentGroupId || subjectKeys.length === 0 || lessonIds.length === 0) {
    return jsonError("INCOMPLETE_SELECTION", 422);
  }

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);

  const curricula = await prisma.curriculum.findMany({
    where: {
      courseId: selectedCourse.id,
      isVisible: true,
      hasLessons: true,
      hasOnlineTests: true,
      subject: { in: subjectKeys },
      OR: [
        { isUnified: true, groupId: contentGroupId },
        { isUnified: false, id: contentGroupId },
      ],
    },
    select: {
      id: true,
      subject: true,
      sections: {
        select: {
          lessons: { select: { id: true } },
        },
      },
    },
  });

  const availableSubjects = new Set(curricula.map((curriculum) => curriculum.subject));
  if (subjectKeys.some((subject) => !availableSubjects.has(subject))) {
    return jsonError("INVALID_SUBJECT_SELECTION", 422);
  }

  const allowedLessonIds = new Set(
    curricula.flatMap((curriculum) => curriculum.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id))),
  );
  if (lessonIds.some((lessonId) => !allowedLessonIds.has(lessonId))) {
    return jsonError("INVALID_LESSON_SELECTION", 422);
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

  const pool = await prisma.practiceQuestion.findMany({
    where: {
      lessonId: { in: lessonIds },
      isActive: true,
      ...(excludeTestIds.length ? { testItems: { none: { testId: { in: excludeTestIds } } } } : {}),
    },
    select: {
      id: true,
      sortOrder: true,
      createdAt: true,
      lessonId: true,
    },
  });
  if (pool.length === 0) return jsonError("NO_QUESTIONS_AVAILABLE", 422);

  const requestedCountRaw = typeof body.questionCount === "number" ? body.questionCount : Number(body.questionCount);
  const requestedCount = Number.isFinite(requestedCountRaw) ? Math.floor(requestedCountRaw) : pool.length;
  const questionCount = Math.min(Math.max(requestedCount, 1), pool.length, TRAINING_TEST_MAX_QUESTIONS);
  // A partial/custom draw must be randomized server-side so clients cannot request
  // a deterministic subset by tampering with the browser payload. Full-pool tests
  // may keep the stored lesson/question order when the student leaves shuffling off.
  const shuffleQuestions = questionCount < pool.length ? true : body.shuffleQuestions === true;
  const shuffleChoices = body.shuffleChoices === true;
  const revealMode = body.revealMode === "immediate" ? "immediate" : "after_completion";

  const durationRaw = Number(body.durationMinutes);
  const durationSeconds = Number.isFinite(durationRaw) && durationRaw > 0
    ? Math.min(36_000, Math.max(60, Math.round(durationRaw * 60)))
    : null;
  const startedAt = new Date();
  const expiresAt = durationSeconds ? new Date(startedAt.getTime() + durationSeconds * 1000) : null;

  const lessonPosition = new Map(lessonIds.map((lessonId, index) => [lessonId, index] as const));
  const orderedPool = shuffleQuestions
    ? shuffled(pool)
    : [...pool].sort((a, b) => {
        const lessonDelta = (lessonPosition.get(a.lessonId) ?? 999999) - (lessonPosition.get(b.lessonId) ?? 999999);
        if (lessonDelta !== 0) return lessonDelta;
        if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });
  const selectedQuestions = orderedPool.slice(0, questionCount);

  const customTitle = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ").slice(0, 180) : "";
  const title = customTitle || buildAutomaticTestTitle(subjectKeys, user.preferredLocale);

  const test = await prisma.$transaction(async (tx) => {
    const created = await tx.trainingTest.create({
      data: {
        userId: user.id,
        courseId: selectedCourse.id,
        title,
        deliveryMode,
        revealMode,
        contentGroupId,
        selectedSubjects: subjectKeys,
        selectedLessonIds: lessonIds,
        selectedSubjectCount: subjectKeys.length,
        selectedLessonCount: lessonIds.length,
        shuffleQuestions,
        shuffleChoices,
        questionCount: selectedQuestions.length,
        unansweredCount: selectedQuestions.length,
        durationSeconds,
        expiresAt,
        startedAt,
        lastActivityAt: startedAt,
      },
      select: { id: true, title: true },
    });

    await tx.trainingTestQuestion.createMany({
      data: selectedQuestions.map((question, position) => ({
        testId: created.id,
        questionId: question.id,
        position,
        choiceOrder: shuffleChoices ? shuffled([0, 1, 2, 3]) : safeChoiceOrder([0, 1, 2, 3]),
      })),
    });
    return created;
  });

  return NextResponse.json(
    { id: test.id, title: test.title, href: `/tests/run/${test.id}` },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
