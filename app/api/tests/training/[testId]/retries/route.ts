import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { normalizeSubjectKeys, safeChoiceOrder, shuffled } from "@/lib/training-tests";
import { testCreateRateLimit } from "@/lib/ratelimit";

function jsonError(error: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

function isArabicLocale(locale: string | null | undefined) {
  return (locale ?? "ar").toLowerCase().startsWith("ar");
}

async function resolveRetryContext(userId: string, courseId: string, testId: string) {
  const clicked = await prisma.trainingTest.findFirst({
    where: { id: testId, userId, courseId },
    select: {
      id: true,
      title: true,
      status: true,
      deliveryMode: true,
      retryRootTestId: true,
      retryAttemptNumber: true,
    },
  });
  if (!clicked) return null;

  const rootId = clicked.retryRootTestId ?? clicked.id;
  const [root, retries] = await Promise.all([
    prisma.trainingTest.findFirst({
      where: { id: rootId, userId, courseId },
      select: { id: true, title: true, status: true, deliveryMode: true },
    }),
    prisma.trainingTest.findMany({
      where: { userId, courseId, retryRootTestId: rootId },
      orderBy: [{ retryAttemptNumber: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        status: true,
        deliveryMode: true,
        questionCount: true,
        correctCount: true,
        wrongCount: true,
        scorePercent: true,
        retryAttemptNumber: true,
        retrySourceTestId: true,
        createdAt: true,
        completedAt: true,
      },
    }),
  ]);
  if (!root) return null;

  const activeRetry = retries.find((retry) => retry.status === "active") ?? null;
  const latestCompletedRetry = [...retries].reverse().find((retry) => retry.status === "completed") ?? null;
  const source = latestCompletedRetry ?? root;
  return { clicked, root, rootId, retries, activeRetry, source };
}

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const { testId } = await params;
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);

  const context = await resolveRetryContext(user.id, selectedCourse.id, testId);
  if (!context) return jsonError("TEST_NOT_FOUND", 404);
  const { root, retries, activeRetry, source } = context;

  const wrongCount = source.status === "completed" && source.deliveryMode === "electronic"
    ? await prisma.trainingTestAnswer.count({ where: { testId: source.id, userId: user.id, isCorrect: false } })
    : 0;

  return NextResponse.json({
    source: {
      id: source.id,
      title: source.title,
      status: source.status,
      deliveryMode: source.deliveryMode,
      retryAttemptNumber: "retryAttemptNumber" in source ? source.retryAttemptNumber ?? null : null,
      wrongCount,
    },
    root: { id: root.id, title: root.title },
    activeRetry: activeRetry ? { id: activeRetry.id, retryAttemptNumber: activeRetry.retryAttemptNumber } : null,
    canRetry: source.status === "completed" && source.deliveryMode === "electronic" && wrongCount > 0 && !activeRetry,
    retries: retries.map((retry) => ({
      id: retry.id,
      title: retry.title,
      status: retry.status,
      questionCount: retry.questionCount,
      correctCount: retry.correctCount,
      wrongCount: retry.wrongCount,
      scorePercent: retry.scorePercent,
      retryAttemptNumber: retry.retryAttemptNumber,
      retrySourceTestId: retry.retrySourceTestId,
      createdAt: retry.createdAt.toISOString(),
      completedAt: retry.completedAt?.toISOString() ?? null,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(_request: Request, { params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError("UNAUTHORIZED", 401);
  const rate = await testCreateRateLimit.limit(user.id);
  if (!rate.success) return jsonError("RATE_LIMITED", 429);

  const { testId } = await params;
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return jsonError("NO_ACTIVE_COURSE", 403);

  const context = await resolveRetryContext(user.id, selectedCourse.id, testId);
  if (!context) return jsonError("TEST_NOT_FOUND", 404);
  const { root, rootId, retries, activeRetry, source } = context;

  if (activeRetry) return jsonError("ACTIVE_RETRY_EXISTS", 409, { id: activeRetry.id, href: `/tests/run/${activeRetry.id}` });
  if (source.status !== "completed" || source.deliveryMode !== "electronic") return jsonError("RETRY_SOURCE_NOT_AVAILABLE", 422);

  const sourceDetails = await prisma.trainingTest.findFirst({
    where: { id: source.id, userId: user.id, courseId: selectedCourse.id },
    select: { id: true, revealMode: true, contentGroupId: true },
  });
  if (!sourceDetails) return jsonError("RETRY_SOURCE_NOT_AVAILABLE", 422);

  const wrongAnswers = await prisma.trainingTestAnswer.findMany({
    where: { testId: source.id, userId: user.id, isCorrect: false },
    select: { questionId: true },
  });
  const wrongIds = Array.from(new Set(wrongAnswers.map((answer) => answer.questionId)));
  if (!wrongIds.length) return jsonError("NO_WRONG_ANSWERS", 422);

  const items = await prisma.trainingTestQuestion.findMany({
    where: { testId: source.id, questionId: { in: wrongIds } },
    orderBy: { position: "asc" },
    select: {
      questionId: true,
      question: {
        select: {
          lessonId: true,
          lesson: { select: { section: { select: { curriculum: { select: { subject: true } } } } } },
        },
      },
    },
  });
  if (!items.length) return jsonError("NO_WRONG_ANSWERS", 422);

  const maxAttempt = retries.reduce((max, retry) => Math.max(max, retry.retryAttemptNumber ?? 0), 0);
  const attemptNumber = maxAttempt + 1;
  const isArabic = isArabicLocale(user.preferredLocale);
  const title = `${isArabic ? "إعادة أخطاء" : "Retry mistakes"}: ${root.title} — ${isArabic ? `المحاولة ${attemptNumber}` : `Attempt ${attemptNumber}`}`.slice(0, 180);
  const lessonIds = Array.from(new Set(items.map((item) => item.question.lessonId)));
  const subjects = normalizeSubjectKeys(Array.from(new Set(items.map((item) => item.question.lesson.section.curriculum.subject))));
  const ordered = shuffled(items);
  const now = new Date();

  try {
    const retry = await prisma.$transaction(async (tx) => {
      const created = await tx.trainingTest.create({
        data: {
          userId: user.id,
          courseId: selectedCourse.id,
          title,
          deliveryMode: "electronic",
          revealMode: sourceDetails.revealMode,
          status: "active",
          contentGroupId: sourceDetails.contentGroupId,
          generationMode: "retry_errors",
          selectedSubjects: subjects,
          selectedLessonIds: lessonIds,
          selectedSubjectCount: subjects.length,
          selectedLessonCount: lessonIds.length,
          shuffleQuestions: true,
          shuffleChoices: true,
          questionCount: ordered.length,
          unansweredCount: ordered.length,
          startedAt: now,
          lastActivityAt: now,
          retryRootTestId: rootId,
          retrySourceTestId: source.id,
          retryAttemptNumber: attemptNumber,
        },
        select: { id: true, title: true },
      });

      await tx.trainingTestQuestion.createMany({
        data: ordered.map((item, position) => ({
          testId: created.id,
          questionId: item.questionId,
          position,
          choiceOrder: shuffled(safeChoiceOrder([0, 1, 2, 3])),
        })),
      });
      return created;
    });

    return NextResponse.json({ id: retry.id, title: retry.title, href: `/tests/run/${retry.id}`, attemptNumber }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      return jsonError("RETRY_CONFLICT", 409);
    }
    throw error;
  }
}
