"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { lessonQuestionAccountRateLimit, lessonQuestionRateLimit } from "@/lib/ratelimit";
import { validateLessonQuestionText } from "@/lib/lesson-question-text";
import { containsLessonProfanity } from "@/lib/lesson-question-moderation";
import { awardXpOnce, XP_SOURCE } from "@/lib/xp";
import { dispatchLessonQuestionToTelegram } from "@/lib/telegram-question-dispatch";

async function getLessonForUser(lessonId: string) {
  const user = await getCurrentUser();
  if (!user) return null;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      section: {
        select: {
          curriculumId: true,
          curriculum: { select: { courseId: true } },
        },
      },
    },
  });
  if (!lesson) return null;

  let canSubmitQuestions = true;
  if (!user.isAdmin) {
    const access = await prisma.activatedCourses.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: lesson.section.curriculum.courseId,
        },
      },
      select: { isActive: true, canSubmitQuestions: true },
    });
    if (!access?.isActive) return null;
    canSubmitQuestions = access.canSubmitQuestions;
  }

  return { user, lesson, canSubmitQuestions };
}

export async function updateLessonProgress(
  lessonId: string,
  watchedSeconds: number,
  completed: boolean,
): Promise<void> {
  const access = await getLessonForUser(lessonId);
  if (!access) return;

  const seconds = Math.max(
    0,
    Math.min(Math.floor(Number(watchedSeconds) || 0), 24 * 60 * 60),
  );
  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: access.user.id, lessonId } },
    create: {
      userId: access.user.id,
      lessonId,
      watchedSeconds: seconds,
      isCompleted: completed,
      completedAt: completed ? new Date() : null,
    },
    update: {
      watchedSeconds: seconds,
      ...(completed ? { isCompleted: true, completedAt: new Date() } : {}),
    },
  });

  if (completed) {
    await awardXpOnce({
      userId: access.user.id,
      courseId: access.lesson.section.curriculum.courseId,
      sourceType: XP_SOURCE.lessonCompletion,
      sourceId: lessonId,
      xp: 30,
      metadata: { lessonId },
    });
  }
}

export async function setLessonCompletion(
  lessonId: string,
  completed: boolean,
): Promise<{ ok: boolean }> {
  const access = await getLessonForUser(lessonId);
  if (!access) return { ok: false };

  await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: access.user.id, lessonId } },
    create: {
      userId: access.user.id,
      lessonId,
      isCompleted: completed,
      completedAt: completed ? new Date() : null,
    },
    update: {
      isCompleted: completed,
      completedAt: completed ? new Date() : null,
    },
  });

  if (completed) {
    await awardXpOnce({
      userId: access.user.id,
      courseId: access.lesson.section.curriculum.courseId,
      sourceType: XP_SOURCE.lessonCompletion,
      sourceId: lessonId,
      xp: 30,
      metadata: { lessonId },
    });
  }

  revalidatePath("/lessons");
  return { ok: true };
}

export async function askLessonQuestion(
  lessonId: string,
  content: string,
): Promise<{
  ok: boolean;
  error?: "RATE_LIMITED" | "INVALID_CONTENT" | "FORBIDDEN_CONTENT";
}> {
  const access = await getLessonForUser(lessonId);
  if (!access) return { ok: false, error: "INVALID_CONTENT" };
  if (!access.canSubmitQuestions)
    return { ok: false, error: "FORBIDDEN_CONTENT" };

  const parsed = validateLessonQuestionText(content);
  if (!parsed.ok) return { ok: false, error: parsed.reason };
  if (containsLessonProfanity(parsed.clean)) return { ok: false, error: "FORBIDDEN_CONTENT" };

  const availableVideo = await prisma.lessonVideo.findFirst({
    where: {
      lessonId,
      provider: "opencast",
      status: "ready",
      approvedAt: { not: null },
      opencastEventId: { not: null },
      instructor: { isActive: true },
      lesson: { section: { curriculum: { hasExplanations: true } } },
    },
    select: { id: true },
  });
  if (!availableVideo) return { ok: false, error: "INVALID_CONTENT" };

  const [accountRate, lessonRate] = await Promise.all([
    lessonQuestionAccountRateLimit.limit(access.user.id),
    lessonQuestionRateLimit.limit(`${access.user.id}:${lessonId}`),
  ]);
  if (!accountRate.success || !lessonRate.success)
    return { ok: false, error: "RATE_LIMITED" };

  const recentDuplicate = await prisma.lessonQuestion.findFirst({
    where: {
      userId: access.user.id,
      lessonId,
      content: parsed.clean,
      createdAt: { gte: new Date(Date.now() - 10 * 60 * 1_000) },
    },
    select: { id: true },
  });
  if (recentDuplicate) return { ok: false, error: "RATE_LIMITED" };

  const created = await prisma.lessonQuestion.create({
    data: {
      userId: access.user.id,
      lessonId,
      content: parsed.clean,
    },
    select: { id: true },
  });
  void dispatchLessonQuestionToTelegram(created.id).catch(() => undefined);
  revalidatePath("/lessons");
  return { ok: true };
}
