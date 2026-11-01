import { NextRequest, NextResponse } from "next/server";

import { createMockTestSchema } from "@/features/test-prep/schemas/api";
import { MOCK_TEST_SECTION_SECONDS } from "@/features/test-prep/model/mock-test-contract";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { apiError, parseJsonBody } from "@/lib/http/api";
import {
  buildPaperMockQuestionSet,
  getNextMockTitle,
  MOCK_TEST_DURATION_SECONDS,
  MOCK_TEST_QUESTION_COUNT,
  MOCK_TEST_SUBJECTS,
} from "@/lib/mock-tests";
import { allocatePaperTestCode } from "@/lib/paper-test-code";
import prisma from "@/lib/prisma";
import { testCreateRateLimit } from "@/lib/ratelimit";
import { normalizeIdArray, safeChoiceOrder, shuffled } from "@/lib/training-tests";

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 64_000) return apiError("PAYLOAD_TOO_LARGE", 413);

  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);

  const rate = await testCreateRateLimit.limit(user.id);
  if (!rate.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, createMockTestSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);

  const course = await prisma.availableCourses.findUnique({
    where: { id: selectedCourse.id },
    select: { id: true, mockTestCurriculumGroupId: true },
  });
  if (!course?.mockTestCurriculumGroupId) return apiError("MOCK_SOURCE_NOT_CONFIGURED", 422);

  const requestedExcludedIds = normalizeIdArray(body.excludeTestIds, 50);
  const ownedExcluded = requestedExcludedIds.length
    ? await prisma.trainingTest.findMany({
        where: {
          id: { in: requestedExcludedIds },
          userId: user.id,
          courseId: course.id,
          generationMode: "mock",
          deliveryMode: body.deliveryMode,
          status: "completed",
          retryRootTestId: null,
        },
        select: { id: true },
      })
    : [];
  const excludedTestIds = ownedExcluded.map((test) => test.id);

  const selection = await buildPaperMockQuestionSet({
    courseId: course.id,
    groupId: course.mockTestCurriculumGroupId,
    excludedTestIds,
  });
  if (!selection.ok) {
    return NextResponse.json(
      { error: selection.error, ...(selection.error === "MOCK_SOURCE_INSUFFICIENT_QUESTIONS" ? { availableBySubject: selection.availableBySubject } : {}) },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (selection.questions.length !== MOCK_TEST_QUESTION_COUNT) return apiError("MOCK_QUESTION_SET_INVALID", 500);

  const customTitle = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ").slice(0, 180) : "";
  const title = customTitle || await getNextMockTitle(user.id, course.id, body.deliveryMode, user.preferredLocale);
  const startedAt = new Date();
  const isPaper = body.deliveryMode === "paper";

  const test = await prisma.$transaction(async (tx) => {
    const paperCode = isPaper ? await allocatePaperTestCode(tx, user.id) : null;
    const created = await tx.trainingTest.create({
      data: {
        userId: user.id,
        courseId: course.id,
        title,
        deliveryMode: body.deliveryMode,
        paperCode,
        revealMode: "after_completion",
        contentGroupId: course.mockTestCurriculumGroupId,
        generationMode: "mock",
        selectedSubjects: [...MOCK_TEST_SUBJECTS],
        selectedLessonIds: selection.source.lessonIds,
        selectedSubjectCount: MOCK_TEST_SUBJECTS.length,
        selectedLessonCount: selection.source.lessonIds.length,
        shuffleQuestions: true,
        shuffleChoices: body.shuffleChoices === true,
        questionCount: MOCK_TEST_QUESTION_COUNT,
        unansweredCount: MOCK_TEST_QUESTION_COUNT,
        durationSeconds: MOCK_TEST_DURATION_SECONDS,
        expiresAt: isPaper ? null : new Date(startedAt.getTime() + MOCK_TEST_SECTION_SECONDS * 1000),
        startedAt,
        lastActivityAt: startedAt,
      },
      select: { id: true, title: true },
    });

    await tx.trainingTestQuestion.createMany({
      data: selection.questions.map((question, position) => ({
        testId: created.id,
        questionId: question.id,
        position,
        choiceOrder: body.shuffleChoices ? shuffled([0, 1, 2, 3]) : safeChoiceOrder([0, 1, 2, 3]),
      })),
    });
    return created;
  });

  return NextResponse.json(
    {
      id: test.id,
      title: test.title,
      deliveryMode: body.deliveryMode,
      href: isPaper ? `/api/tests/paper/${test.id}/pdf` : `/tests/run/${test.id}`,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
