import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { safeChoiceOrder, shuffled, TRAINING_TEST_MAX_QUESTIONS } from "@/lib/training-tests";
import { testCreateRateLimit } from "@/lib/ratelimit";
import type { TestPrepSubjectKey } from "@/lib/test-prep";

const SUBJECTS = new Set<TestPrepSubjectKey>(["math", "physics", "chemistry", "biology"]);

type PoolQuestion = {
  id: string;
  lessonId: string;
  subject: TestPrepSubjectKey;
};

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function riyadhDayStart(offsetDays = 0) {
  const threeHours = 3 * 60 * 60 * 1000;
  const shifted = new Date(Date.now() + threeHours);
  const utcMidnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + offsetDays);
  return new Date(utcMidnight - threeHours);
}

function errorRange(value: unknown) {
  if (value === "today") return { gte: riyadhDayStart(0) };
  // Product rule: «أخطاء أمس» includes yesterday + today through the current moment.
  if (value === "yesterday") return { gte: riyadhDayStart(-1), lte: new Date() };
  if (value === "3days") return { gte: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) };
  if (value === "7days") return { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
  return { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
}

function automaticTitle(mode: string, subject: TestPrepSubjectKey | null, count: number, locale: string) {
  const ar = locale.toLowerCase().startsWith("ar");
  const subjectNames: Record<TestPrepSubjectKey, string> = {
    math: ar ? "الرياضيات" : "Math",
    physics: ar ? "الفيزياء" : "Physics",
    chemistry: ar ? "الكيمياء" : "Chemistry",
    biology: ar ? "الأحياء" : "Biology",
  };
  if (mode === "subject" && subject) return ar ? `تدريب ${subjectNames[subject]} - ${count} سؤال` : `${subjectNames[subject]} practice - ${count} questions`;
  if (mode === "errors") return ar ? `مراجعة الأخطاء - ${count} سؤالًا` : `Mistake review - ${count} questions`;
  return ar ? `اختبار سريع - ${count} سؤالًا` : `Quick test - ${count} questions`;
}

export async function POST(request: NextRequest) {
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

  const mode = body.mode === "subject" || body.mode === "errors" ? body.mode : "count";
  const requested = Math.floor(Number(body.count));
  const requestedCount = Number.isFinite(requested) ? Math.min(TRAINING_TEST_MAX_QUESTIONS, Math.max(1, requested)) : 20;
  const subject = typeof body.subject === "string" && SUBJECTS.has(body.subject as TestPrepSubjectKey)
    ? body.subject as TestPrepSubjectKey
    : null;
  if (mode === "subject" && !subject) return jsonError("INVALID_SUBJECT", 422);

  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);

  const quickSource = await prisma.availableCourses.findUnique({
    where: { id: selectedCourse.id },
    select: { quickTestCurriculumGroupId: true },
  });
  const quickTestCurriculumGroupId = quickSource?.quickTestCurriculumGroupId ?? null;
  if (!quickTestCurriculumGroupId) return jsonError("QUICK_TEST_SOURCE_NOT_CONFIGURED", 422);

  const curriculumWhere = {
    courseId: selectedCourse.id,
    groupId: quickTestCurriculumGroupId,
    isVisible: true,
    hasLessons: true,
    hasOnlineTests: true,
    ...(subject ? { subject } : {}),
  };

  let pool: PoolQuestion[] = [];

  if (mode === "errors") {
    const wrongAnswers = await prisma.trainingTestAnswer.findMany({
      where: {
        userId: user.id,
        isCorrect: false,
        answeredAt: errorRange(body.range),
        question: {
          lesson: {
            section: {
              curriculum: curriculumWhere,
            },
          },
        },
      },
      orderBy: { answeredAt: "desc" },
      take: 2000,
      select: { questionId: true },
    });
    const questionIds = Array.from(new Set(wrongAnswers.map((answer) => answer.questionId)));
    if (!questionIds.length) return jsonError("NO_ERROR_QUESTIONS", 422);

    const questions = await prisma.practiceQuestion.findMany({
      where: {
        id: { in: questionIds },
        isActive: true,
        lesson: {
          section: {
            curriculum: curriculumWhere,
          },
        },
      },
      select: {
        id: true,
        lessonId: true,
        lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } },
      },
    });
    const byId = new Map(questions.map((question) => [question.id, question] as const));
    pool = questionIds.flatMap((id) => {
      const question = byId.get(id);
      return question ? [{ id: question.id, lessonId: question.lessonId, subject: question.lesson.section.curriculum.subject }] : [];
    });
  } else {
    const questions = await prisma.practiceQuestion.findMany({
      where: {
        isActive: true,
        lesson: {
          section: {
            curriculum: curriculumWhere,
          },
        },
      },
      select: {
        id: true,
        lessonId: true,
        lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } },
      },
    });
    pool = questions.map((question) => ({
      id: question.id,
      lessonId: question.lessonId,
      subject: question.lesson.section.curriculum.subject,
    }));
  }

  if (!pool.length) return jsonError(mode === "errors" ? "NO_ERROR_QUESTIONS" : "NO_QUESTIONS_AVAILABLE", 422);

  const selectedQuestions = shuffled(pool).slice(0, Math.min(requestedCount, pool.length));
  const selectedSubjects = Array.from(new Set(selectedQuestions.map((question) => question.subject)));
  const selectedLessonIds = Array.from(new Set(selectedQuestions.map((question) => question.lessonId)));
  const revealMode = body.revealMode === "immediate" ? "immediate" : "after_completion";
  const startedAt = new Date();
  const title = automaticTitle(mode, subject, selectedQuestions.length, user.preferredLocale);

  const test = await prisma.$transaction(async (tx) => {
    const created = await tx.trainingTest.create({
      data: {
        userId: user.id,
        courseId: selectedCourse.id,
        title,
        deliveryMode: "electronic",
        revealMode,
        generationMode: mode === "count" ? "quick_count" : mode === "subject" ? "quick_subject" : "error_review",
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
