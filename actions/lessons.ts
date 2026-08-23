"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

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

  if (!user.isAdmin) {
    const access = await prisma.activatedCourses.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: lesson.section.curriculum.courseId } },
      select: { isActive: true },
    });
    if (!access?.isActive) return null;
  }

  return { user, lesson };
}

export async function updateLessonProgress(
  lessonId: string,
  watchedSeconds: number,
  completed: boolean,
): Promise<void> {
  const access = await getLessonForUser(lessonId);
  if (!access) return;

  const seconds = Math.max(0, Math.min(Math.floor(Number(watchedSeconds) || 0), 24 * 60 * 60));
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
}

export async function setLessonCompletion(lessonId: string, completed: boolean): Promise<void> {
  const access = await getLessonForUser(lessonId);
  if (!access) return;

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

  revalidatePath("/lessons");
}

export async function askLessonQuestion(lessonId: string, content: string): Promise<{ ok: boolean }> {
  const access = await getLessonForUser(lessonId);
  if (!access) return { ok: false };

  const clean = String(content ?? "").trim().slice(0, 1500);
  if (clean.length < 3) return { ok: false };

  await prisma.lessonQuestion.create({
    data: {
      userId: access.user.id,
      lessonId,
      content: clean,
    },
  });
  revalidatePath("/lessons");
  return { ok: true };
}
