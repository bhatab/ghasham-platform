"use server";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { refreshCurriculumPaths } from "@/features/admin/curricula/server/revalidate";

async function editableCurriculum(curriculumId: string) {
  return prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { id: true, courseId: true, lessonsSourceId: true } });
}

export async function createCurriculumSection(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 160);
  const curriculum = await editableCurriculum(curriculumId);
  if (!curriculum || curriculum.lessonsSourceId || !title) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const last = await prisma.curriculumSection.findFirst({ where: { curriculumId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  await prisma.curriculumSection.create({ data: { curriculumId, title, sortOrder: (last?.sortOrder ?? 0) + 10 } });
  refreshCurriculumPaths(curriculum.courseId, curriculumId);
}

export async function renameCurriculumSection(formData: FormData): Promise<void> {
  const sectionId = String(formData.get("sectionId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 160);
  if (!sectionId || !title) return;
  const section = await prisma.curriculumSection.findUnique({ where: { id: sectionId }, select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } });
  if (!section || section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.curriculumSection.update({ where: { id: sectionId }, data: { title } });
  refreshCurriculumPaths(section.curriculum.courseId, section.curriculumId);
}

export async function deleteCurriculumSection(formData: FormData): Promise<void> {
  const sectionId = String(formData.get("sectionId") ?? "");
  const section = await prisma.curriculumSection.findUnique({ where: { id: sectionId }, select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } });
  if (!section || section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.curriculumSection.delete({ where: { id: sectionId } });
  refreshCurriculumPaths(section.curriculum.courseId, section.curriculumId);
}

export async function moveCurriculumSection(formData: FormData): Promise<void> {
  const sectionId = String(formData.get("sectionId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  const section = await prisma.curriculumSection.findUnique({ where: { id: sectionId }, select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } });
  if (!section || section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const rows = await prisma.curriculumSection.findMany({ where: { curriculumId: section.curriculumId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const index = rows.findIndex((row) => row.id === sectionId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= rows.length) return;
  [rows[index], rows[target]] = [rows[target], rows[index]];
  await prisma.$transaction(rows.map((row, i) => prisma.curriculumSection.update({ where: { id: row.id }, data: { sortOrder: (i + 1) * 10 } })));
  refreshCurriculumPaths(section.curriculum.courseId, section.curriculumId);
}

export async function createLesson(formData: FormData): Promise<void> {
  const sectionId = String(formData.get("sectionId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 180);
  if (!sectionId || !title) return;
  const section = await prisma.curriculumSection.findUnique({ where: { id: sectionId }, select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } });
  if (!section || section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const last = await prisma.lesson.findFirst({ where: { sectionId }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });
  await prisma.lesson.create({ data: { sectionId, title, sortOrder: (last?.sortOrder ?? 0) + 10 } });
  refreshCurriculumPaths(section.curriculum.courseId, section.curriculumId);
}

export async function renameLesson(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 180);
  const rawStart = String(formData.get("bookPageStart") ?? "").trim();
  const rawEnd = String(formData.get("bookPageEnd") ?? "").trim();
  const isVisibleInVideos = formData.getAll("isVisibleInVideos").includes("true");
  const isVisibleInTests = formData.getAll("isVisibleInTests").includes("true");
  const bookPageStart = rawStart ? Number(rawStart) : null;
  const bookPageEnd = rawEnd ? Number(rawEnd) : null;
  if ((bookPageStart !== null && (!Number.isInteger(bookPageStart) || bookPageStart < 1)) || (bookPageEnd !== null && (!Number.isInteger(bookPageEnd) || bookPageEnd < 1))) return;
  if ((bookPageStart === null) !== (bookPageEnd === null) || (bookPageStart !== null && bookPageEnd !== null && bookPageStart > bookPageEnd)) return;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId || !title) return;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.lesson.update({ where: { id: lessonId }, data: { title, bookPageStart, bookPageEnd, isVisibleInVideos, isVisibleInTests } });
  refreshCurriculumPaths(lesson.section.curriculum.courseId, lesson.section.curriculumId);
}

export async function deleteLesson(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.lesson.delete({ where: { id: lessonId } });
  refreshCurriculumPaths(lesson.section.curriculum.courseId, lesson.section.curriculumId);
}

export async function moveLesson(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { sectionId: true, section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const rows = await prisma.lesson.findMany({ where: { sectionId: lesson.sectionId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const index = rows.findIndex((row) => row.id === lessonId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= rows.length) return;
  [rows[index], rows[target]] = [rows[target], rows[index]];
  await prisma.$transaction(rows.map((row, i) => prisma.lesson.update({ where: { id: row.id }, data: { sortOrder: (i + 1) * 10 } })));
  refreshCurriculumPaths(lesson.section.curriculum.courseId, lesson.section.curriculumId);
}


export async function reorderCurriculumSections(curriculumId: string, sourceId: string, targetId: string): Promise<void> {
  if (!curriculumId || !sourceId || !targetId || sourceId === targetId) return;
  const curriculum = await editableCurriculum(curriculumId);
  if (!curriculum || curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const rows = await prisma.curriculumSection.findMany({ where: { curriculumId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const from = rows.findIndex((row) => row.id === sourceId);
  const to = rows.findIndex((row) => row.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [moved] = rows.splice(from, 1);
  rows.splice(to, 0, moved);
  await prisma.$transaction(rows.map((row, index) => prisma.curriculumSection.update({ where: { id: row.id }, data: { sortOrder: (index + 1) * 10 } })));
  refreshCurriculumPaths(curriculum.courseId, curriculumId);
}

export async function reorderLesson(curriculumId: string, sourceLessonId: string, targetLessonId: string | null, targetSectionId: string): Promise<void> {
  if (!curriculumId || !sourceLessonId || !targetSectionId) return;
  const curriculum = await editableCurriculum(curriculumId);
  if (!curriculum || curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const [source, targetSection] = await Promise.all([
    prisma.lesson.findFirst({ where: { id: sourceLessonId, section: { curriculumId } }, select: { id: true, sectionId: true } }),
    prisma.curriculumSection.findFirst({ where: { id: targetSectionId, curriculumId }, select: { id: true } }),
  ]);
  if (!source || !targetSection) return;
  const sectionIds = Array.from(new Set([source.sectionId, targetSectionId]));
  const rows = await prisma.lesson.findMany({ where: { sectionId: { in: sectionIds } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, sectionId: true } });
  const sourceRows = rows.filter((row) => row.sectionId === source.sectionId && row.id !== sourceLessonId);
  const targetRows = source.sectionId === targetSectionId ? sourceRows : rows.filter((row) => row.sectionId === targetSectionId && row.id !== sourceLessonId);
  let targetIndex = targetLessonId ? targetRows.findIndex((row) => row.id === targetLessonId) : targetRows.length;
  if (targetIndex < 0) targetIndex = targetRows.length;
  targetRows.splice(targetIndex, 0, { id: sourceLessonId, sectionId: targetSectionId });
  const updates = source.sectionId === targetSectionId
    ? targetRows.map((row, index) => prisma.lesson.update({ where: { id: row.id }, data: { sortOrder: (index + 1) * 10 } }))
    : [
        ...sourceRows.map((row, index) => prisma.lesson.update({ where: { id: row.id }, data: { sortOrder: (index + 1) * 10 } })),
        ...targetRows.map((row, index) => prisma.lesson.update({ where: { id: row.id }, data: { sectionId: targetSectionId, sortOrder: (index + 1) * 10 } })),
      ];
  await prisma.$transaction(updates);
  refreshCurriculumPaths(curriculum.courseId, curriculumId);
}
