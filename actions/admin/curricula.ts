"use server";

import fs from "fs/promises";
import { randomUUID } from "crypto";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import { resolveStoredBookPath } from "@/lib/book-files";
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

async function nextBookOrder(courseId: string, subject: Subject) {
  const last = await prisma.curriculum.findFirst({
    where: { courseId, subject },
    orderBy: [{ bookSortOrder: "desc" }, { createdAt: "desc" }],
    select: { bookSortOrder: true },
  });
  return (last?.bookSortOrder ?? 0) + 10;
}

/** Creates one curriculum group for one or more selected subjects. */
export async function createCurriculum(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const requestedSubjects = formData.getAll("subjects").map(String) as Subject[];
  const subjects = SUBJECTS.filter((subject) => requestedSubjects.includes(subject));
  if (!courseId || !name || subjects.length === 0) return;

  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const duplicate = await prisma.curriculum.findFirst({
    where: { courseId, name, subject: { in: subjects } },
    select: { id: true },
  });
  if (duplicate) return;

  const lastGroup = await prisma.curriculum.findFirst({
    where: { courseId },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });
  const sortOrder = (lastGroup?.sortOrder ?? 0) + 10;
  const groupId = randomUUID();
  const hasLessons = formData.get("hasLessons") === "on";
  const hasOnlineTests = formData.get("hasOnlineTests") === "on";
  const useForQuickTests = formData.get("useForQuickTests") === "on" && hasOnlineTests;
  const isVisible = formData.get("isVisible") === "on";
  const bookOrders = await Promise.all(subjects.map(async (subject) => [subject, await nextBookOrder(courseId, subject)] as const));
  const orderBySubject = new Map(bookOrders);

  await prisma.$transaction(async (tx) => {
    if (useForQuickTests) {
      await tx.availableCourses.update({
        where: { id: courseId },
        data: { quickTestCurriculumGroupId: groupId },
      });
    }
    for (const subject of subjects) {
      await tx.curriculum.create({
        data: {
          courseId,
          groupId,
          name,
          subject,
          isUnified: subjects.length > 1,
          hasLessons,
          hasOnlineTests,
          isVisible,
          bookVisible: true,
          sortOrder,
          bookSortOrder: orderBySubject.get(subject) ?? sortOrder,
          book: {
            create: {
              courseId,
              title: name,
              subject,
              filePath: null,
              isVisible: true,
              sortOrder: orderBySubject.get(subject) ?? sortOrder,
            },
          },
        },
      });
    }
  });

  await logEvent("ADMIN_CREATE_CURRICULUM", {
    actorId: guard.user.id,
    courseId,
    groupId,
    name,
    subjectCount: subjects.length,
    subjects,
  });
  refresh(courseId);
}

/** Updates curriculum group settings and can safely add new linked subjects. Existing linked subjects are kept to avoid destructive data loss. */
export async function updateCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  if (!curriculumId || !name) return;

  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: {
      id: true,
      courseId: true,
      groupId: true,
      isUnified: true,
      sortOrder: true,
      course: { select: { quickTestCurriculumGroupId: true } },
    },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const members = await prisma.curriculum.findMany({
    where: current.isUnified ? { courseId: current.courseId, groupId: current.groupId } : { id: current.id },
    select: { id: true, subject: true },
  });
  const memberIds = members.map((item) => item.id);
  const existingSubjects = members.map((item) => item.subject as Subject);
  const requestedSubjects = formData.getAll("subjects").map(String) as Subject[];
  const desiredSubjects = SUBJECTS.filter((subject) => existingSubjects.includes(subject) || requestedSubjects.includes(subject));
  const addedSubjects = desiredSubjects.filter((subject) => !existingSubjects.includes(subject));
  const hasLessons = formData.get("hasLessons") === "on";
  const hasOnlineTests = formData.get("hasOnlineTests") === "on";
  const useForQuickTests = formData.get("useForQuickTests") === "on" && hasOnlineTests;
  const isVisible = formData.get("isVisible") === "on";

  if (addedSubjects.length) {
    const duplicate = await prisma.curriculum.findFirst({
      where: {
        courseId: current.courseId,
        name,
        subject: { in: addedSubjects },
        id: { notIn: memberIds },
      },
      select: { id: true },
    });
    if (duplicate) return;
  }

  const bookOrders = await Promise.all(addedSubjects.map(async (subject) => [subject, await nextBookOrder(current.courseId, subject)] as const));
  const orderBySubject = new Map(bookOrders);

  try {
    const nextQuickTestGroupId = useForQuickTests
      ? current.groupId
      : current.course.quickTestCurriculumGroupId === current.groupId
        ? null
        : current.course.quickTestCurriculumGroupId;

    await prisma.$transaction([
      prisma.availableCourses.update({
        where: { id: current.courseId },
        data: { quickTestCurriculumGroupId: nextQuickTestGroupId },
      }),
      prisma.curriculum.updateMany({
        where: { id: { in: memberIds } },
        data: { name, hasLessons, hasOnlineTests, isVisible, isUnified: desiredSubjects.length > 1 },
      }),
      prisma.books.updateMany({ where: { curriculumId: { in: memberIds } }, data: { title: name } }),
      ...addedSubjects.map((subject) => prisma.curriculum.create({
        data: {
          courseId: current.courseId,
          groupId: current.groupId,
          name,
          subject,
          isUnified: true,
          hasLessons,
          hasOnlineTests,
          isVisible,
          bookVisible: true,
          sortOrder: current.sortOrder,
          bookSortOrder: orderBySubject.get(subject) ?? current.sortOrder,
          book: {
            create: {
              courseId: current.courseId,
              title: name,
              subject,
              filePath: null,
              isVisible: true,
              sortOrder: orderBySubject.get(subject) ?? current.sortOrder,
            },
          },
        },
      })),
    ]);
  } catch {
    return;
  }

  await logEvent("ADMIN_UPDATE_CURRICULUM", {
    actorId: guard.user.id,
    courseId: current.courseId,
    groupId: current.groupId,
    curriculumId,
    addedSubjects,
    subjectCount: desiredSubjects.length,
  });
  refresh(current.courseId, curriculumId);
}

export async function updateCurriculumLessonSource(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;
  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: { id: true, courseId: true, subject: true },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const sourceId = await canonicalLessonSource(
    current.courseId,
    current.subject,
    String(formData.get("lessonsSourceId") ?? "") || null,
    current.id,
  );

  if (!sourceId) {
    await prisma.curriculum.update({ where: { id: current.id }, data: { lessonsSourceId: null } });
    refresh(current.courseId, curriculumId);
    return;
  }

  const [sourceSections, targetSections] = await Promise.all([
    prisma.curriculumSection.findMany({
      where: { curriculumId: sourceId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: {
        title: true,
        sortOrder: true,
        lessons: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { title: true, sortOrder: true },
        },
      },
    }),
    prisma.curriculumSection.findMany({
      where: { curriculumId: current.id },
      select: {
        id: true,
        title: true,
        lessons: { select: { id: true, title: true } },
      },
    }),
  ]);

  await prisma.$transaction(async (tx) => {
    for (const sourceSection of sourceSections) {
      let targetSection = targetSections.find((section) => section.title === sourceSection.title) ?? null;
      if (!targetSection) {
        const created = await tx.curriculumSection.create({
          data: {
            curriculumId: current.id,
            title: sourceSection.title,
            sortOrder: sourceSection.sortOrder,
          },
          select: { id: true },
        });
        targetSection = { id: created.id, title: sourceSection.title, lessons: [] };
      } else {
        await tx.curriculumSection.update({
          where: { id: targetSection.id },
          data: { sortOrder: sourceSection.sortOrder },
        });
      }

      const existingLessonTitles = new Set(targetSection.lessons.map((lesson) => lesson.title));
      for (const sourceLesson of sourceSection.lessons) {
        if (existingLessonTitles.has(sourceLesson.title)) continue;
        await tx.lesson.create({
          data: {
            sectionId: targetSection.id,
            title: sourceLesson.title,
            sortOrder: sourceLesson.sortOrder,
          },
        });
      }
    }

    await tx.curriculum.update({
      where: { id: current.id },
      data: { lessonsSourceId: sourceId },
    });
  });

  await logEvent("ADMIN_COPY_CURRICULUM_LESSONS", {
    actorId: guard.user.id,
    curriculumId,
    sourceId,
    copiedStructureOnly: true,
  });
  refresh(current.courseId, curriculumId);
}

export async function deleteCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;
  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: {
      id: true,
      courseId: true,
      groupId: true,
      isUnified: true,
      course: { select: { quickTestCurriculumGroupId: true } },
    },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const members = await prisma.curriculum.findMany({
    where: current.isUnified ? { courseId: current.courseId, groupId: current.groupId } : { id: current.id },
    select: { id: true, book: { select: { id: true, filePath: true } } },
  });
  const memberIds = members.map((item) => item.id);
  const files = members.flatMap((item) => item.book ? [item.book] : []);

  await prisma.$transaction([
    ...(current.course.quickTestCurriculumGroupId === current.groupId
      ? [prisma.availableCourses.update({
          where: { id: current.courseId },
          data: { quickTestCurriculumGroupId: null },
        })]
      : []),
    prisma.books.deleteMany({ where: { curriculumId: { in: memberIds } } }),
    prisma.curriculum.deleteMany({ where: { id: { in: memberIds } } }),
  ]);
  await Promise.all(files.map(async (book) => {
    const stored = resolveStoredBookPath(book.id, book.filePath);
    if (stored) await fs.unlink(stored).catch(() => undefined);
  }));

  await logEvent("ADMIN_DELETE_CURRICULUM", {
    actorId: guard.user.id,
    curriculumId,
    groupId: current.groupId,
    courseId: current.courseId,
    memberCount: memberIds.length,
  });
  refresh(current.courseId);
}

/** Reorders curriculum groups without changing subject-specific book order. */
export async function moveCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: { id: true, courseId: true, groupId: true, isUnified: true },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;

  const rows = await prisma.curriculum.findMany({
    where: { courseId: current.courseId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, groupId: true, isUnified: true, sortOrder: true },
  });
  const groups: Array<{ key: string; ids: string[] }> = [];
  const byKey = new Map<string, { key: string; ids: string[] }>();
  for (const row of rows) {
    const key = row.isUnified ? row.groupId : row.id;
    let group = byKey.get(key);
    if (!group) {
      group = { key, ids: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.ids.push(row.id);
  }
  const currentKey = current.isUnified ? current.groupId : current.id;
  const index = groups.findIndex((group) => group.key === currentKey);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= groups.length) return;
  [groups[index], groups[target]] = [groups[target], groups[index]];

  await prisma.$transaction(groups.map((group, position) => prisma.curriculum.updateMany({
    where: { id: { in: group.ids } },
    data: { sortOrder: (position + 1) * 10 },
  })));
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
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true, lessonsSourceId: true } } } } } });
  if (!lesson || lesson.section.curriculum.lessonsSourceId || !title) return;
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
