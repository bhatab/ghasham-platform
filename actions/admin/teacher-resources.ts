"use server";

import { revalidatePath } from "next/cache";

import { validatePresentationPdf, type PresentationFileError } from "@/features/teacher-resources/model/presentation-pdf";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

type PresentationActionError = "FORBIDDEN" | "INVALID_TITLE" | "NOT_FOUND" | "STORAGE_FAILED" | PresentationFileError;
type PresentationActionResult = { success: true; presentation?: { id: string; title: string } } | { success: false; error: PresentationActionError };

async function canEditLesson(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } });
  if (!lesson) return null;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  return guard ? { courseId: lesson.section.curriculum.courseId, curriculumId: lesson.section.curriculumId } : null;
}

function refreshPresentationLists(courseId: string, curriculumId: string) {
  revalidatePath(`/admin/courses/${courseId}/lessons/${curriculumId}`);
  revalidatePath("/teacher");
}

function storageFailure(operation: "save" | "delete", error: unknown): PresentationActionResult {
  console.error(`[ghasham] Teacher presentation ${operation} failed`, { type: error instanceof Error ? error.name : "unknown" });
  return { success: false, error: "STORAGE_FAILED" };
}

export async function saveLessonPresentation(formData: FormData): Promise<PresentationActionResult> {
  const lessonId = String(formData.get("lessonId") ?? "");
  let access: Awaited<ReturnType<typeof canEditLesson>>;
  try { access = lessonId ? await canEditLesson(lessonId) : null; }
  catch (error) { return storageFailure("save", error); }
  if (!access) return { success: false, error: "FORBIDDEN" };
  const title = String(formData.get("title") ?? "").trim();
  if (!title || title.length > 180) return { success: false, error: "INVALID_TITLE" };
  const pdf = await validatePresentationPdf(formData.get("file"));
  if (!pdf.ok) return { success: false, error: pdf.error };
  let saved: { id: string; title: string };
  try {
    saved = await prisma.lessonPresentation.create({ data: { lessonId, title, fileData: pdf.bytes, fileName: pdf.fileName }, select: { id: true, title: true } });
  } catch (error) { return storageFailure("save", error); }
  refreshPresentationLists(access.courseId, access.curriculumId);
  return { success: true, presentation: saved };
}

export async function deleteLessonPresentation(formData: FormData): Promise<PresentationActionResult> {
  const presentationId = String(formData.get("presentationId") ?? "");
  let presentation: { lessonId: string } | null;
  try { presentation = presentationId ? await prisma.lessonPresentation.findUnique({ where: { id: presentationId }, select: { lessonId: true } }) : null; }
  catch (error) { return storageFailure("delete", error); }
  if (!presentation) return { success: false, error: "NOT_FOUND" };
  let access: Awaited<ReturnType<typeof canEditLesson>>;
  try { access = await canEditLesson(presentation.lessonId); }
  catch (error) { return storageFailure("delete", error); }
  if (!access) return { success: false, error: "FORBIDDEN" };
  try {
    await prisma.lessonPresentation.delete({ where: { id: presentationId } });
  } catch (error) { return storageFailure("delete", error); }
  refreshPresentationLists(access.courseId, access.curriculumId);
  return { success: true };
}
