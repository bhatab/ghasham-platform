"use server";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";

const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;
type Subject = (typeof SUBJECTS)[number];

function refresh(courseId: string, curriculumId?: string) {
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  if (curriculumId) revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
  revalidatePath(`/admin/courses/${courseId}/books`);
  revalidatePath("/lessons");
  revalidatePath("/books");
}

async function canonicalLessonSource(courseId: string, subject: Subject, sourceId: string | null, selfId?: string) {
  if (!sourceId || sourceId === selfId) return null;
  const source = await prisma.curriculum.findFirst({
    where: { id: sourceId, courseId, subject, ...(selfId ? { id: { not: selfId } } : {}) },
    select: { id: true, lessonsSourceId: true },
  });
  if (!source) return null;
  const canonical = source.lessonsSourceId ?? source.id;
  return canonical === selfId ? null : canonical;
}

export async function createCurriculum(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const subject = String(formData.get("subject") ?? "") as Subject;
  if (!courseId || !name || !SUBJECTS.includes(subject)) return;

  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const sourceId = await canonicalLessonSource(courseId, subject, String(formData.get("lessonsSourceId") ?? "") || null);
  const last = await prisma.curriculum.findFirst({ where: { courseId, subject }, orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });

  const created = await prisma.curriculum.create({
    data: {
      courseId,
      name,
      subject,
      hasBooks: formData.get("hasBooks") === "on",
      hasLessons: formData.get("hasLessons") === "on",
      hasOnlineTests: formData.get("hasOnlineTests") === "on",
      isVisible: formData.get("isVisible") === "on",
      lessonsSourceId: sourceId,
      sortOrder: (last?.sortOrder ?? 0) + 10,
    },
    select: { id: true },
  });
  await logEvent("ADMIN_CREATE_CURRICULUM", { actorId: guard.user.id, courseId, curriculumId: created.id, name, subject });
  refresh(courseId, created.id);
}

export async function updateCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const subject = String(formData.get("subject") ?? "") as Subject;
  if (!curriculumId || !name || !SUBJECTS.includes(subject)) return;

  const current = await prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { courseId: true } });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const sourceId = await canonicalLessonSource(current.courseId, subject, String(formData.get("lessonsSourceId") ?? "") || null, curriculumId);
  await prisma.$transaction([
    prisma.curriculum.update({
      where: { id: curriculumId },
      data: {
        name,
        subject,
        hasBooks: formData.get("hasBooks") === "on",
        hasLessons: formData.get("hasLessons") === "on",
        hasOnlineTests: formData.get("hasOnlineTests") === "on",
        isVisible: formData.get("isVisible") === "on",
        lessonsSourceId: sourceId,
      },
    }),
    prisma.books.updateMany({ where: { curriculumId }, data: { subject } }),
  ]);
  await logEvent("ADMIN_UPDATE_CURRICULUM", { actorId: guard.user.id, curriculumId, courseId: current.courseId });
  refresh(current.courseId, curriculumId);
}

export async function deleteCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;
  const current = await prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { courseId: true } });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.curriculum.delete({ where: { id: curriculumId } });
  await logEvent("ADMIN_DELETE_CURRICULUM", { actorId: guard.user.id, curriculumId, courseId: current.courseId });
  refresh(current.courseId);
}

export async function moveCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  const current = await prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { courseId: true, subject: true } });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const rows = await prisma.curriculum.findMany({ where: { courseId: current.courseId, subject: current.subject }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const index = rows.findIndex((row) => row.id === curriculumId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= rows.length) return;
  [rows[index], rows[target]] = [rows[target], rows[index]];
  await prisma.$transaction(rows.map((row, i) => prisma.curriculum.update({ where: { id: row.id }, data: { sortOrder: (i + 1) * 10 } })));
  refresh(current.courseId);
}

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
  refresh(curriculum.courseId, curriculumId);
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
  refresh(section.curriculum.courseId, section.curriculumId);
}

export async function deleteCurriculumSection(formData: FormData): Promise<void> {
  const sectionId = String(formData.get("sectionId") ?? "");
  const section = await prisma.curriculumSection.findUnique({ where: { id: sectionId }, select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } });
  if (!section || section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.curriculumSection.delete({ where: { id: sectionId } });
  refresh(section.curriculum.courseId, section.curriculumId);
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
  refresh(section.curriculum.courseId, section.curriculumId);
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
  refresh(section.curriculum.courseId, section.curriculumId);
}

export async function renameLesson(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 180);
  if (!lessonId || !title) return;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.lesson.update({ where: { id: lessonId }, data: { title } });
  refresh(lesson.section.curriculum.courseId, lesson.section.curriculumId);
}

export async function deleteLesson(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId) return;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.lesson.delete({ where: { id: lessonId } });
  refresh(lesson.section.curriculum.courseId, lesson.section.curriculumId);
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
  refresh(lesson.section.curriculum.courseId, lesson.section.curriculumId);
}
