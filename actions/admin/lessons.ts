"use server";

import { revalidatePath } from "next/cache";

import { BookSubject, type BookSubject as BookSubjectValue } from "@/app/generated/prisma/enums";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

function cleanName(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function parseSubject(value: FormDataEntryValue | null): BookSubjectValue | null {
  const subject = String(value ?? "");
  return Object.values(BookSubject).includes(subject as BookSubjectValue) ? (subject as BookSubjectValue) : null;
}

function parseYoutubeVideoId(value: string) {
  const input = value.trim();
  if (/^[A-Za-z0-9_-]{6,32}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? "";
    if (url.hostname.includes("youtube.com")) {
      if (url.searchParams.get("v")) return url.searchParams.get("v") ?? "";
      const parts = url.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => ["embed", "shorts", "live"].includes(part));
      if (marker >= 0) return parts[marker + 1] ?? "";
    }
  } catch {
    return "";
  }
  return "";
}

function refreshCourseLessonAdmin(courseId: string, curriculumId?: string) {
  revalidatePath(`/admin/courses/${courseId}/instructors`);
  revalidatePath(`/admin/courses/${courseId}/questions`);
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  if (curriculumId) revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
  revalidatePath("/lessons");
}

export async function createInstructor(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const name = cleanName(formData.get("name"));
  const subject = parseSubject(formData.get("subject"));
  const guard = courseId ? await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }) : null;
  if (!guard || !name || !subject) return;

  const existing = await prisma.instructor.findFirst({ where: { courseId, name }, select: { id: true } });
  if (existing) {
    await prisma.instructor.update({ where: { id: existing.id }, data: { subject, isActive: true } });
    refreshCourseLessonAdmin(courseId);
    return;
  }

  const last = await prisma.instructor.findFirst({
    where: { courseId, subject },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  await prisma.instructor.create({
    data: { courseId, subject, name, sortOrder: (last?.sortOrder ?? 0) + 10 },
  });
  refreshCourseLessonAdmin(courseId);
}

export async function renameInstructor(formData: FormData): Promise<void> {
  const instructorId = String(formData.get("instructorId") ?? "");
  const name = cleanName(formData.get("name"));
  const subject = parseSubject(formData.get("subject"));
  const instructor = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { courseId: true } });
  if (!instructor || !name || !subject) return;
  const guard = await getAdminCourseActor(instructor.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const duplicate = await prisma.instructor.findFirst({
    where: { courseId: instructor.courseId, name, id: { not: instructorId } },
    select: { id: true },
  });
  if (duplicate) return;

  await prisma.instructor.update({ where: { id: instructorId }, data: { name, subject } });
  refreshCourseLessonAdmin(instructor.courseId);
}

export async function setInstructorActive(formData: FormData): Promise<void> {
  const instructorId = String(formData.get("instructorId") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  const instructor = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { courseId: true } });
  if (!instructor) return;
  const guard = await getAdminCourseActor(instructor.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.instructor.update({ where: { id: instructorId }, data: { isActive: active } });
  refreshCourseLessonAdmin(instructor.courseId);
}

async function getLessonAdminContext(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      section: { select: { curriculumId: true, curriculum: { select: { courseId: true, subject: true } } } },
    },
  });
  if (!lesson) return null;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  return guard ? { lesson, guard } : null;
}

export async function saveLessonVideo(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const instructorId = String(formData.get("instructorId") ?? "");
  const youtubeVideoId = parseYoutubeVideoId(String(formData.get("youtube") ?? ""));
  const context = await getLessonAdminContext(lessonId);
  if (!context || !instructorId || !youtubeVideoId) return;

  const instructor = await prisma.instructor.findFirst({
    where: {
      id: instructorId,
      courseId: context.lesson.section.curriculum.courseId,
      subject: context.lesson.section.curriculum.subject,
      isActive: true,
    },
    select: { id: true },
  });
  if (!instructor) return;

  const existingCount = await prisma.lessonVideo.count({ where: { lessonId } });
  const shouldDefault = existingCount === 0;
  await prisma.$transaction(async (tx) => {
    if (shouldDefault) await tx.lessonVideo.updateMany({ where: { lessonId }, data: { isDefault: false } });
    await tx.lessonVideo.upsert({
      where: { lessonId_instructorId: { lessonId, instructorId } },
      create: {
        lessonId,
        instructorId,
        youtubeVideoId,
        isDefault: shouldDefault,
        sortOrder: (existingCount + 1) * 10,
      },
      update: { youtubeVideoId, ...(shouldDefault ? { isDefault: true } : {}) },
    });
  });
  refreshCourseLessonAdmin(context.lesson.section.curriculum.courseId, context.lesson.section.curriculumId);
}

export async function setDefaultLessonVideo(formData: FormData): Promise<void> {
  const videoId = String(formData.get("videoId") ?? "");
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: { lessonId: true, lesson: { select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } } },
  });
  if (!video) return;
  const courseId = video.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.$transaction([
    prisma.lessonVideo.updateMany({ where: { lessonId: video.lessonId }, data: { isDefault: false } }),
    prisma.lessonVideo.update({ where: { id: videoId }, data: { isDefault: true } }),
  ]);
  refreshCourseLessonAdmin(courseId, video.lesson.section.curriculumId);
}

export async function deleteLessonVideo(formData: FormData): Promise<void> {
  const videoId = String(formData.get("videoId") ?? "");
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: { lessonId: true, isDefault: true, lesson: { select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } } },
  });
  if (!video) return;
  const courseId = video.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  await prisma.lessonVideo.delete({ where: { id: videoId } });
  if (video.isDefault) {
    const next = await prisma.lessonVideo.findFirst({ where: { lessonId: video.lessonId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
    if (next) await prisma.lessonVideo.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  refreshCourseLessonAdmin(courseId, video.lesson.section.curriculumId);
}

async function getQuestionAdminContext(questionId: string) {
  const question = await prisma.lessonQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, lesson: { select: { section: { select: { curriculum: { select: { courseId: true } } } } } } },
  });
  if (!question) return null;
  const courseId = question.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  return guard ? { question, guard, courseId } : null;
}

export async function answerLessonQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const content = String(formData.get("content") ?? "").trim().slice(0, 2500);
  const context = await getQuestionAdminContext(questionId);
  if (!context || !content) return;

  await prisma.lessonQuestionAnswer.upsert({
    where: { questionId },
    create: { questionId, authorId: context.guard.user.id, content },
    update: { authorId: context.guard.user.id, content },
  });
  refreshCourseLessonAdmin(context.courseId);
}

export async function setLessonQuestionVisibility(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const visible = String(formData.get("visible") ?? "") === "true";
  const context = await getQuestionAdminContext(questionId);
  if (!context) return;
  await prisma.lessonQuestion.update({ where: { id: questionId }, data: { isVisible: visible } });
  refreshCourseLessonAdmin(context.courseId);
}

export async function deleteLessonQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionAdminContext(questionId);
  if (!context) return;
  await prisma.lessonQuestion.delete({ where: { id: questionId } });
  refreshCourseLessonAdmin(context.courseId);
}
