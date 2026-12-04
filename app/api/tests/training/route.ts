import { buildAutomaticTrainingTestTitle } from "@/features/test-prep/server/test-title";

import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { allocatePaperTestCode } from "@/lib/paper-test-code";
import {
  normalizeIdArray,
  normalizeSubjectKeys,
  safeChoiceOrder,
  shuffled,
  TRAINING_TEST_MAX_QUESTIONS,
} from "@/lib/training-tests";
import { testCreateRateLimit } from "@/lib/ratelimit";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { createTrainingTestSchema } from "@/features/test-prep/schemas/api";

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 256_000) return apiError("PAYLOAD_TOO_LARGE", 413);

  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);

  const rate = await testCreateRateLimit.limit(user.id);
  if (!rate.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, createTrainingTestSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);

  const generationMode = body.generationMode === "review_boxes" ? "review_boxes" : "custom";
  const deliveryMode = body.deliveryMode === "paper" && generationMode !== "review_boxes" ? "paper" : "electronic";

  let contentGroupId: string | null = null;
  let subjectKeys: ReturnType<typeof normalizeSubjectKeys> = [];
  let lessonIds: string[] = [];
  let pool: Array<{ id: string; sortOrder: number; createdAt: Date; lessonId: string }> = [];
  let excludeTestIds: string[] = [];

  if (generationMode === "review_boxes") {
    const reviewBoxIds = normalizeIdArray(body.reviewBoxIds, 100);
    if (!reviewBoxIds.length) return apiError("INCOMPLETE_SELECTION", 422);

    const boxes = await prisma.reviewBox.findMany({
      where: { id: { in: reviewBoxIds }, userId: user.id },
      select: {
        id: true,
        items: {
          where: {
            question: {
              isActive: true,
              lesson: { isVisibleInTests: true, section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasOnlineTests: true } } },
            },
          },
          select: {
            question: {
              select: {
                id: true,
                sortOrder: true,
                createdAt: true,
                lessonId: true,
                lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } },
              },
            },
          },
        },
      },
    });

    if (boxes.length !== reviewBoxIds.length) return apiError("INVALID_REVIEW_BOX_SELECTION", 422);
    const byId = new Map(boxes.map((box) => [box.id, box] as const));
    const uniqueQuestions = new Map<string, { id: string; sortOrder: number; createdAt: Date; lessonId: string; subject: unknown }>();
    for (const boxId of reviewBoxIds) {
      const box = byId.get(boxId);
      if (!box) continue;
      for (const item of box.items) {
        const question = item.question;
        if (!uniqueQuestions.has(question.id)) {
          uniqueQuestions.set(question.id, {
            id: question.id,
            sortOrder: question.sortOrder,
            createdAt: question.createdAt,
            lessonId: question.lessonId,
            subject: question.lesson.section.curriculum.subject,
          });
        }
      }
    }

    const uniqueValues = Array.from(uniqueQuestions.values());
    pool = uniqueValues.map(({ id, sortOrder, createdAt, lessonId }) => ({ id, sortOrder, createdAt, lessonId }));
    if (!pool.length) return apiError("NO_QUESTIONS_AVAILABLE", 422);
    lessonIds = Array.from(new Set(uniqueValues.map((question) => question.lessonId)));
    subjectKeys = normalizeSubjectKeys(Array.from(new Set(uniqueValues.map((question) => question.subject))));
  } else {
    contentGroupId = typeof body.contentGroupId === "string" ? body.contentGroupId.trim().slice(0, 64) : "";
    subjectKeys = normalizeSubjectKeys(body.subjectKeys);
    lessonIds = normalizeIdArray(body.lessonIds);
    const requestedExcludedTestIds = normalizeIdArray(body.excludeTestIds, 50);
    if (!contentGroupId || subjectKeys.length === 0 || lessonIds.length === 0) {
      return apiError("INCOMPLETE_SELECTION", 422);
    }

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
            lessons: { where: { isVisibleInTests: true }, select: { id: true } },
          },
        },
      },
    });

    const availableSubjects = new Set(curricula.map((curriculum) => curriculum.subject));
    if (subjectKeys.some((subject) => !availableSubjects.has(subject))) {
      return apiError("INVALID_SUBJECT_SELECTION", 422);
    }

    const allowedLessonIds = new Set(
      curricula.flatMap((curriculum) => curriculum.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id))),
    );
    if (lessonIds.some((lessonId) => !allowedLessonIds.has(lessonId))) {
      return apiError("INVALID_LESSON_SELECTION", 422);
    }

    const ownedExcludedTests = requestedExcludedTestIds.length
      ? await prisma.trainingTest.findMany({
          where: {
            id: { in: requestedExcludedTestIds },
            userId: user.id,
            courseId: selectedCourse.id,
            generationMode: { not: "mock" },
            status: "completed",
          },
          select: { id: true },
        })
      : [];
    excludeTestIds = ownedExcludedTests.map((test) => test.id);

    pool = await prisma.practiceQuestion.findMany({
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
    if (pool.length === 0) return apiError("NO_QUESTIONS_AVAILABLE", 422);
  }

  const explicitQuestionCount = body.questionCount !== undefined;
  const requestedCountRaw = explicitQuestionCount ? Number(body.questionCount) : pool.length;
  const requestedCount = Number.isFinite(requestedCountRaw) ? Math.floor(requestedCountRaw) : pool.length;
  const questionCount = Math.min(Math.max(requestedCount, 1), pool.length, TRAINING_TEST_MAX_QUESTIONS);
  const shuffleQuestions = explicitQuestionCount || body.shuffleQuestions === true;
  const shuffleChoices = explicitQuestionCount || body.shuffleChoices === true;
  const revealMode = body.revealMode === "immediate" ? "immediate" : "after_completion";

  const durationRaw = Number(body.durationMinutes);
  const durationSeconds = deliveryMode === "paper"
    ? null
    : Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.min(36_000, Math.max(60, Math.round(durationRaw * 60)))
      : null;
  const startedAt = new Date();
  const expiresAt = deliveryMode === "electronic" && durationSeconds ? new Date(startedAt.getTime() + durationSeconds * 1000) : null;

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
  const title = customTitle || await buildAutomaticTrainingTestTitle(subjectKeys, user.preferredLocale);

  const test = await prisma.$transaction(async (tx) => {
    const paperCode = deliveryMode === "paper"
      ? await allocatePaperTestCode(tx, user.id)
      : null;

    const created = await tx.trainingTest.create({
      data: {
        userId: user.id,
        courseId: selectedCourse.id,
        title,
        deliveryMode,
        paperCode,
        revealMode,
        contentGroupId,
        generationMode,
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
    { id: test.id, title: test.title, href: deliveryMode === "paper" ? `/api/tests/paper/${test.id}/pdf` : `/tests/run/${test.id}` },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
