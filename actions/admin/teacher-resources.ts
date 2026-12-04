"use server";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

const MAX_PRESENTATION_BYTES = 20 * 1024 * 1024;

async function canEditLesson(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } });
  if (!lesson) return null;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  return guard ? { courseId: lesson.section.curriculum.courseId, curriculumId: lesson.section.curriculumId } : null;
}

export async function saveLessonPresentation(formData: FormData) {
  const lessonId = String(formData.get("lessonId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 180);
  const file = formData.get("file");
  const access = lessonId ? await canEditLesson(lessonId) : null;
  if (!access || !title || !(file instanceof File) || file.size < 8 || file.size > MAX_PRESENTATION_BYTES || file.type !== "application/pdf") return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return;
  await prisma.lessonPresentation.create({ data: { lessonId, title, fileData: bytes, fileName: file.name.replace(/[\\/\0]/g, "_").slice(0, 255) || "lesson.pdf" } });
  revalidatePath(`/admin/courses/${access.courseId}/lessons/${access.curriculumId}`);
  revalidatePath("/teacher");
}

export async function deleteLessonPresentation(formData: FormData) {
  const presentationId = String(formData.get("presentationId") ?? "");
  const presentation = await prisma.lessonPresentation.findUnique({ where: { id: presentationId }, select: { lessonId: true } });
  if (!presentation) return;
  const access = await canEditLesson(presentation.lessonId);
  if (!access) return;
  await prisma.lessonPresentation.delete({ where: { id: presentationId } });
  revalidatePath(`/admin/courses/${access.courseId}/lessons/${access.curriculumId}`);
  revalidatePath("/teacher");
}
