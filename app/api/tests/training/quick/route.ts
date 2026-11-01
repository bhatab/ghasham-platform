import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { findEquivalentLessonIds } from "@/lib/lesson-question-source";
import prisma from "@/lib/prisma";
import { safeChoiceOrder, shuffled, TRAINING_TEST_MAX_QUESTIONS } from "@/lib/training-tests";
import { testCreateRateLimit } from "@/lib/ratelimit";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import { apiError, parseJsonBody } from "@/lib/http/api";
import { quickTrainingTestSchema } from "@/features/test-prep/schemas/api";
import { buildQuickTrainingTestTitle } from "@/features/test-prep/server/test-title";

const SUBJECTS = new Set<TestPrepSubjectKey>(["math", "physics", "chemistry", "biology"]);

type QuickMode = "count" | "subject" | "errors" | "repeated_mistakes" | "lesson";
type PoolQuestion = { id: string; lessonId: string; subject: TestPrepSubjectKey };

function riyadhDayStart(offsetDays = 0) {
  const threeHours = 3 * 60 * 60 * 1000;
  const shifted = new Date(Date.now() + threeHours);
  const utcMidnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + offsetDays);
  return new Date(utcMidnight - threeHours);
}

function errorRange(value: unknown) {
  if (value === "today") return { gte: riyadhDayStart(0) };
  if (value === "yesterday") return { gte: riyadhDayStart(-1), lte: new Date() };
  if (value === "3days") return { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) };
  if (value === "7days") return { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
  return { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const rate = await testCreateRateLimit.limit(user.id);
  if (!rate.success) return apiError("RATE_LIMITED", 429);

  const parsedBody = await parseJsonBody(request, quickTrainingTestSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const mode: QuickMode = body.mode;
  const requested = Math.floor(Number(body.count));
  const requestedCount = Number.isFinite(requested)
    ? Math.min(mode === "lesson" ? 20 : TRAINING_TEST_MAX_QUESTIONS, Math.max(1, requested))
    : 20;
  const subject = typeof body.subject === "string" && SUBJECTS.has(body.subject as TestPrepSubjectKey)
    ? body.subject as TestPrepSubjectKey
    : null;
  if (mode === "subject" && !subject) return apiError("INVALID_SUBJECT", 422);
  if (mode === "lesson" && !body.lessonId) return apiError("INVALID_LESSON", 422);

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);

  let pool: PoolQuestion[] = [];
  let lessonTitle: string | null = null;

  if (mode === "lesson") {
    const lesson = await prisma.lesson.findFirst({
      where: {
        id: body.lessonId,
        section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true } },
      },
      select: {
        id: true,
        title: true,
        section: { select: { curriculum: { select: { subject: true } } } },
      },
    });
    if (!lesson) return apiError("INVALID_LESSON", 422);
    lessonTitle = lesson.title;
    const equivalentLessonIds = await findEquivalentLessonIds(lesson.id, selectedCourse.id);
    if (equivalentLessonIds.length) {
      const questions = await prisma.practiceQuestion.findMany({
        where: { lessonId: { in: equivalentLessonIds }, isActive: true },
        select: { id: true, lessonId: true },
      });
      pool = questions.map((question) => ({
        id: question.id,
        lessonId: question.lessonId,
        subject: lesson.section.curriculum.subject,
      }));
    }
  } else {
    const quickSource = await prisma.availableCourses.findUnique({
      where: { id: selectedCourse.id },
      select: { quickTestCurriculumGroupId: true },
    });
    const quickTestCurriculumGroupId = quickSource?.quickTestCurriculumGroupId ?? null;
    if (!quickTestCurriculumGroupId) return apiError("QUICK_TEST_SOURCE_NOT_CONFIGURED", 422);

    const curriculumWhere = {
      courseId: selectedCourse.id,
      groupId: quickTestCurriculumGroupId,
      isVisible: true,
      hasLessons: true,
      hasOnlineTests: true,
      ...(subject ? { subject } : {}),
    };

    if (mode === "errors" || mode === "repeated_mistakes") {
      const wrongAnswers = await prisma.trainingTestAnswer.findMany({
        where: {
          userId: user.id,
          isCorrect: false,
          answeredAt: mode === "repeated_mistakes"
            ? { gte: new Date(Date.now() - body.days * 24 * 60 * 60 * 1000) }
            : errorRange(body.range),
          question: { lesson: { section: { curriculum: curriculumWhere } } },
        },
        orderBy: { answeredAt: "desc" },
        take: 4000,
        select: { questionId: true, answeredAt: true },
      });
      let questionIds: string[];
      if (mode === "repeated_mistakes") {
        const counts = new Map<string, number>();
        for (const answer of wrongAnswers) counts.set(answer.questionId, (counts.get(answer.questionId) ?? 0) + 1);
        questionIds = [...counts.entries()].filter(([, count]) => count >= 2).map(([id]) => id);
        if (!questionIds.length) return apiError("NO_REPEATED_ERROR_QUESTIONS", 422);
      } else {
        questionIds = Array.from(new Set(wrongAnswers.map((answer) => answer.questionId)));
        if (!questionIds.length) return apiError("NO_ERROR_QUESTIONS", 422);
      }

      const questions = await prisma.practiceQuestion.findMany({
        where: { id: { in: questionIds }, isActive: true, lesson: { section: { curriculum: curriculumWhere } } },
        select: { id: true, lessonId: true, lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } } },
      });
      pool = questions.map((question) => ({ id: question.id, lessonId: question.lessonId, subject: question.lesson.section.curriculum.subject }));
    } else {
      const questions = await prisma.practiceQuestion.findMany({
        where: { isActive: true, lesson: { section: { curriculum: curriculumWhere } } },
        select: { id: true, lessonId: true, lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } } },
      });
      pool = questions.map((question) => ({ id: question.id, lessonId: question.lessonId, subject: question.lesson.section.curriculum.subject }));
    }
  }

  if (!pool.length) return apiError(mode === "repeated_mistakes" ? "NO_REPEATED_ERROR_QUESTIONS" : mode === "errors" ? "NO_ERROR_QUESTIONS" : "NO_QUESTIONS_AVAILABLE", 422);

  // Randomize the full eligible pool BEFORE taking the requested count.
  const selectedQuestions = shuffled(pool).slice(0, Math.min(requestedCount, pool.length));
  const selectedSubjects = Array.from(new Set(selectedQuestions.map((question) => question.subject)));
  const selectedLessonIds = Array.from(new Set(selectedQuestions.map((question) => question.lessonId)));
  const revealMode = body.revealMode === "immediate" ? "immediate" : "after_completion";
  const startedAt = new Date();
  const title = await buildQuickTrainingTestTitle({ mode, subject, lessonTitle, count: selectedQuestions.length, locale: user.preferredLocale });

  const test = await prisma.$transaction(async (tx) => {
    const created = await tx.trainingTest.create({
      data: {
        userId: user.id,
        courseId: selectedCourse.id,
        title,
        deliveryMode: "electronic",
        revealMode,
        generationMode: mode === "count" ? "quick_count" : mode === "subject" ? "quick_subject" : mode === "lesson" ? "lesson_practice" : mode === "repeated_mistakes" ? "repeated_mistakes" : "error_review",
        selectedSubjects,
        selectedLessonIds,
        selectedSubjectCount: selectedSubjects.length,
        selectedLessonCount: selectedLessonIds.length,
        shuffleQuestions: true,
        shuffleChoices: true,
        questionCount: selectedQuestions.length,
        unansweredCount: selectedQuestions.length,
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
        choiceOrder: shuffled(safeChoiceOrder([0, 1, 2, 3])),
      })),
    });
    return created;
  });

  return NextResponse.json({ id: test.id, title: test.title, href: `/tests/run/${test.id}` }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
