"use server";

import fs from "fs/promises";
import { randomUUID } from "crypto";

import { getAdminCourseActor } from "@/lib/admin";
import { resolveStoredBookPath } from "@/lib/book-files";
import { logEvent } from "@/lib/logger";
import prisma from "@/lib/prisma";
import { refreshCurriculumPaths } from "@/features/admin/curricula/server/revalidate";
import { notifySupervisorBots } from "@/lib/authentica";

const SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;
type Subject = (typeof SUBJECTS)[number];

async function canonicalLessonSource(
  courseId: string,
  subject: Subject,
  sourceId: string | null,
  selfId?: string,
) {
  if (!sourceId || sourceId === selfId) return null;
  const source = await prisma.curriculum.findFirst({
    where: {
      id: sourceId,
      courseId,
      subject,
      ...(selfId ? { id: { not: selfId } } : {}),
    },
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

/** Creates one curriculum group for one or more selected subjects. Subjects inherit the group name unless a custom name is enabled. */
export async function createCurriculum(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const requestedSubjects = formData
    .getAll("subjects")
    .map(String) as Subject[];
  const subjects = SUBJECTS.filter((subject) =>
    requestedSubjects.includes(subject),
  );
  if (!courseId || subjects.length === 0) return;

  const groupName = String(formData.get("groupName") ?? "")
    .trim()
    .slice(0, 120);
  if (!groupName) return;
  const names = new Map<Subject, string>();
  for (const subject of subjects) {
    const custom = String(formData.get(`custom_${subject}`) ?? "") === "true";
    const value = custom
      ? String(formData.get(`name_${subject}`) ?? "")
          .trim()
          .slice(0, 120)
      : groupName;
    if (!value) return;
    names.set(subject, value);
  }

  const guard = await getAdminCourseActor(courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;

  const duplicateChecks = await Promise.all(
    subjects.map((subject) =>
      prisma.curriculum.findFirst({
        where: { courseId, subject, name: names.get(subject)! },
        select: { id: true },
      }),
    ),
  );
  if (duplicateChecks.some(Boolean)) return;

  const lastGroup = await prisma.curriculum.findFirst({
    where: { courseId },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });
  const sortOrder = (lastGroup?.sortOrder ?? 0) + 10;
  const groupId = randomUUID();
  const bookOrders = await Promise.all(
    subjects.map(
      async (subject) =>
        [subject, await nextBookOrder(courseId, subject)] as const,
    ),
  );
  const orderBySubject = new Map(bookOrders);

  await prisma.$transaction(async (tx) => {
    for (const subject of subjects) {
      const name = names.get(subject)!;
      await tx.curriculum.create({
        data: {
          courseId,
          groupId,
          groupName,
          name,
          subject,
          isUnified: subjects.length > 1,
          hasLessons: true,
          hasExplanations: true,
          hasBooks: true,
          hasOnlineTests: true,
          isVisible: true,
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
    subjectCount: subjects.length,
    subjects,
  });
  await notifySupervisorBots(
    `🧩 <b>تمت إضافة محتوى جديد</b>\n\nالمحتوى: <b>${groupName}</b>\nعدد المواد: <b>${subjects.length}</b>`,
  );
  refreshCurriculumPaths(courseId);
}

/** Updates curriculum identity and subject membership while preserving removed subjects as standalone curricula. */
export async function updateCurriculum(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;

  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: {
      id: true,
      courseId: true,
      groupId: true,
      isUnified: true,
      sortOrder: true,
    },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;

  const members = await prisma.curriculum.findMany({
    where: current.isUnified
      ? { courseId: current.courseId, groupId: current.groupId }
      : { id: current.id },
    select: {
      id: true,
      subject: true,
      name: true,
      groupName: true,
      hasLessons: true,
      hasExplanations: true,
      hasBooks: true,
      hasOnlineTests: true,
      isVisible: true,
      bookVisible: true,
    },
  });
  const existingSubjects = members.map((item) => item.subject as Subject);
  const requestedSubjects = formData
    .getAll("subjects")
    .map(String) as Subject[];
  const desiredSubjects = SUBJECTS.filter((subject) =>
    requestedSubjects.includes(subject),
  );
  if (desiredSubjects.length === 0) return;

  const fallbackName = members[0]?.groupName ?? members[0]?.name ?? "";
  const groupName = String(formData.get("groupName") ?? fallbackName)
    .trim()
    .slice(0, 120);
  if (!groupName) return;
  const names = new Map<Subject, string>();
  for (const subject of desiredSubjects) {
    const existing = members.find((item) => item.subject === subject);
    const custom = String(formData.get(`custom_${subject}`) ?? "") === "true";
    const value = custom
      ? String(formData.get(`name_${subject}`) ?? existing?.name ?? groupName)
          .trim()
          .slice(0, 120)
      : groupName;
    if (!value) return;
    names.set(subject, value);
  }

  const memberIds = members.map((item) => item.id);
  const addedSubjects = desiredSubjects.filter(
    (subject) => !existingSubjects.includes(subject),
  );
  const removedMembers = members.filter(
    (item) => !desiredSubjects.includes(item.subject as Subject),
  );
  const removedSubjects = removedMembers.map((item) => item.subject as Subject);
  const duplicateChecks = await Promise.all(
    desiredSubjects.map((subject) =>
      prisma.curriculum.findFirst({
        where: {
          courseId: current.courseId,
          subject,
          name: names.get(subject)!,
          id: { notIn: memberIds },
        },
        select: { id: true },
      }),
    ),
  );
  if (duplicateChecks.some(Boolean)) return;

  const representative = members[0];
  if (!representative) return;
  const bookOrders = await Promise.all(
    addedSubjects.map(
      async (subject) =>
        [subject, await nextBookOrder(current.courseId, subject)] as const,
    ),
  );
  const orderBySubject = new Map(bookOrders);

  try {
    await prisma.$transaction(async (tx) => {
      for (const member of members.filter((item) =>
        desiredSubjects.includes(item.subject as Subject),
      )) {
        const name = names.get(member.subject as Subject)!;
        await tx.curriculum.update({
          where: { id: member.id },
          data: { groupName, name, isUnified: desiredSubjects.length > 1 },
        });
        await tx.books.updateMany({
          where: { curriculumId: member.id },
          data: { title: name },
        });
      }
      for (const member of removedMembers) {
        await tx.curriculum.update({
          where: { id: member.id },
          data: {
            groupId: randomUUID(),
            groupName: member.name,
            isUnified: false,
          },
        });
      }
      for (const subject of addedSubjects) {
        const name = names.get(subject)!;
        const order = orderBySubject.get(subject) ?? current.sortOrder;
        await tx.curriculum.create({
          data: {
            courseId: current.courseId,
            groupId: current.groupId,
            groupName,
            name,
            subject,
            isUnified: true,
            hasLessons: representative.hasLessons,
            hasExplanations: representative.hasExplanations,
            hasBooks: representative.hasBooks,
            hasOnlineTests: representative.hasOnlineTests,
            isVisible: representative.isVisible,
            bookVisible: representative.bookVisible,
            sortOrder: current.sortOrder,
            bookSortOrder: order,
            book: {
              create: {
                courseId: current.courseId,
                title: name,
                subject,
                filePath: null,
                isVisible:
                  representative.hasBooks && representative.bookVisible,
                sortOrder: order,
              },
            },
          },
        });
      }
    });
  } catch {
    return;
  }

  await logEvent("ADMIN_UPDATE_CURRICULUM", {
    actorId: guard.user.id,
    courseId: current.courseId,
    groupId: current.groupId,
    curriculumId,
    addedSubjects,
    removedSubjects,
    subjectCount: desiredSubjects.length,
  });
  refreshCurriculumPaths(current.courseId, curriculumId);
}

export async function updateCurriculumContentOptions(
  formData: FormData,
): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const current = curriculumId
    ? await prisma.curriculum.findUnique({
        where: { id: curriculumId },
        select: { id: true, courseId: true, groupId: true, isUnified: true },
      })
    : null;
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;
  const value = (key: string) =>
    formData.getAll(key).map(String).includes("true");
  const data = {
    isVisible: value("isVisible"),
    hasLessons: value("hasLessons"),
    hasExplanations: value("hasExplanations"),
    hasBooks: value("hasBooks"),
    hasOnlineTests: value("hasOnlineTests"),
  };
  const where = current.isUnified
    ? { courseId: current.courseId, groupId: current.groupId }
    : { id: current.id };
  const members = await prisma.curriculum.findMany({
    where,
    select: { id: true, bookVisible: true },
  });
  await prisma.$transaction([
    prisma.curriculum.updateMany({ where, data }),
    ...members.map((member) =>
      prisma.books.updateMany({
        where: { curriculumId: member.id },
        data: { isVisible: data.hasBooks && member.bookVisible },
      }),
    ),
  ]);
  await logEvent("ADMIN_UPDATE_CURRICULUM_CONTENT", {
    actorId: guard.user.id,
    courseId: current.courseId,
    curriculumId,
    ...data,
  });
  refreshCurriculumPaths(current.courseId, curriculumId);
}

export async function reorderCurriculumGroups(
  courseId: string,
  sourceId: string,
  targetId: string,
): Promise<void> {
  if (!courseId || !sourceId || !targetId || sourceId === targetId) return;
  const guard = await getAdminCourseActor(courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;
  const rows = await prisma.curriculum.findMany({
    where: { courseId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, groupId: true, isUnified: true },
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
  const source = rows.find((row) => row.id === sourceId);
  const target = rows.find((row) => row.id === targetId);
  if (!source || !target) return;
  const sourceKey = source.isUnified ? source.groupId : source.id;
  const targetKey = target.isUnified ? target.groupId : target.id;
  const from = groups.findIndex((group) => group.key === sourceKey);
  const to = groups.findIndex((group) => group.key === targetKey);
  if (from < 0 || to < 0 || from === to) return;
  const [moved] = groups.splice(from, 1);
  groups.splice(to, 0, moved);
  await prisma.$transaction(
    groups.map((group, index) =>
      prisma.curriculum.updateMany({
        where: { id: { in: group.ids } },
        data: { sortOrder: (index + 1) * 10 },
      }),
    ),
  );
  refreshCurriculumPaths(courseId);
}

export async function updateCurriculumLessonSource(
  formData: FormData,
): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;
  const current = await prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: { id: true, courseId: true, subject: true },
  });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;

  const sourceId = await canonicalLessonSource(
    current.courseId,
    current.subject,
    String(formData.get("lessonsSourceId") ?? "") || null,
    current.id,
  );

  if (!sourceId) {
    await prisma.curriculum.update({
      where: { id: current.id },
      data: { lessonsSourceId: null },
    });
    refreshCurriculumPaths(current.courseId, curriculumId);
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
      let targetSection =
        targetSections.find(
          (section) => section.title === sourceSection.title,
        ) ?? null;
      if (!targetSection) {
        const created = await tx.curriculumSection.create({
          data: {
            curriculumId: current.id,
            title: sourceSection.title,
            sortOrder: sourceSection.sortOrder,
          },
          select: { id: true },
        });
        targetSection = {
          id: created.id,
          title: sourceSection.title,
          lessons: [],
        };
      } else {
        await tx.curriculumSection.update({
          where: { id: targetSection.id },
          data: { sortOrder: sourceSection.sortOrder },
        });
      }

      const existingLessonTitles = new Set(
        targetSection.lessons.map((lesson) => lesson.title),
      );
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
  refreshCurriculumPaths(current.courseId, curriculumId);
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
  const guard = await getAdminCourseActor(current.courseId, {
    permission: "COURSES_EDIT",
  });
  if (!guard) return;

  const members = await prisma.curriculum.findMany({
    where: current.isUnified
      ? { courseId: current.courseId, groupId: current.groupId }
      : { id: current.id },
    select: { id: true, book: { select: { id: true, filePath: true } } },
  });
  const memberIds = members.map((item) => item.id);
  const files = members.flatMap((item) => (item.book ? [item.book] : []));

  await prisma.$transaction([
    ...(current.course.quickTestCurriculumGroupId === current.groupId
      ? [
          prisma.availableCourses.update({
            where: { id: current.courseId },
            data: { quickTestCurriculumGroupId: null },
          }),
        ]
      : []),
    prisma.books.deleteMany({ where: { curriculumId: { in: memberIds } } }),
    prisma.curriculum.deleteMany({ where: { id: { in: memberIds } } }),
  ]);
  await Promise.all(
    files.map(async (book) => {
      const stored = resolveStoredBookPath(book.id, book.filePath);
      if (stored) await fs.unlink(stored).catch(() => undefined);
    }),
  );

  await logEvent("ADMIN_DELETE_CURRICULUM", {
    actorId: guard.user.id,
    curriculumId,
    groupId: current.groupId,
    courseId: current.courseId,
    memberCount: memberIds.length,
  });
  refreshCurriculumPaths(current.courseId);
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
  const guard = await getAdminCourseActor(current.courseId, {
    permission: "COURSES_EDIT",
  });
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

  await prisma.$transaction(
    groups.map((group, position) =>
      prisma.curriculum.updateMany({
        where: { id: { in: group.ids } },
        data: { sortOrder: (position + 1) * 10 },
      }),
    ),
  );
  refreshCurriculumPaths(current.courseId);
}
