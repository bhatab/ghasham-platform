"use server";

import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { resolveStoredBookPath } from "@/lib/book-files";
import { logEvent } from "@/lib/logger";

export type CourseActionResult = { ok: boolean; error?: string };

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validDateRange(start: Date, end: Date): boolean {
  return end.getTime() >= start.getTime();
}

const MAX_EXAM_WINDOW_DAYS = 10;
const DAY_MS = 86_400_000;

function validExamWindow(start: Date | null, end: Date | null): start is Date {
  if (!start || !end) return false;
  const difference = end.getTime() - start.getTime();
  return difference >= 0 && difference <= (MAX_EXAM_WINDOW_DAYS - 1) * DAY_MS;
}

function shortCodeFromForm(formData: FormData): string | null {
  const examType = String(formData.get("examType") ?? "").toUpperCase();
  const scheduleType = String(formData.get("scheduleType") ?? "").toUpperCase();
  const year = String(formData.get("year") ?? "").trim();
  if (!/^[EA]$/.test(examType) || !/^[EN]$/.test(scheduleType) || !/^\d{4}$/.test(year)) return null;
  return `${examType}${scheduleType}${year}`;
}

async function migrateStudents(sourceIds: string[], targetId: string) {
  const enrollments = await prisma.activatedCourses.findMany({
    where: { courseId: { in: sourceIds }, user: { isAdmin: false, permissions: "0" } },
    select: { userId: true, isActive: true },
  });
  const unique = new Map<string, boolean>();
  for (const enrollment of enrollments) unique.set(enrollment.userId, (unique.get(enrollment.userId) ?? false) || enrollment.isActive);
  if (unique.size === 0) return 0;
  const result = await prisma.activatedCourses.createMany({
    data: [...unique].map(([userId, isActive]) => ({ userId, courseId: targetId, isActive, migratedFrom: sourceIds.join(",").slice(0, 190) })),
    skipDuplicates: true,
  });
  return result.count;
}

async function migrateCurriculaAndBooks(sourceIds: string[], targetId: string) {
  const sourceCurricula = await prisma.curriculum.findMany({
    where: { courseId: { in: sourceIds } },
    orderBy: [{ courseId: "asc" }, { sortOrder: "asc" }, { subject: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      courseId: true,
      groupId: true,
      name: true,
      subject: true,
      isUnified: true,
      hasLessons: true,
      hasOnlineTests: true,
      isVisible: true,
      bookVisible: true,
      sortOrder: true,
      bookSortOrder: true,
      lessonsSourceId: true,
      sections: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: {
          title: true,
          sortOrder: true,
          lessons: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: { title: true, sortOrder: true },
          },
        },
      },
      book: {
        select: {
          id: true,
          filePath: true,
          metadataTemplateVersion: true,
          metadataOffset: true,
          metadataSlotSize: true,
        },
      },
    },
  });
  if (!sourceCurricula.length) return 0;

  const privateDirectory = path.join(process.cwd(), "storage", "books");
  await fs.mkdir(privateDirectory, { recursive: true });
  const groupMap = new Map<string, string>();
  const curriculumMap = new Map<string, string>();
  const targetBySubjectName = new Map<string, string>();
  let migrated = 0;

  for (const source of sourceCurricula) {
    const duplicateKey = `${source.subject}:${source.name.trim().toLocaleLowerCase()}`;
    const alreadyMapped = targetBySubjectName.get(duplicateKey);
    if (alreadyMapped) {
      curriculumMap.set(source.id, alreadyMapped);
      continue;
    }

    const existing = await prisma.curriculum.findFirst({
      where: { courseId: targetId, subject: source.subject, name: source.name },
      select: { id: true },
    });
    if (existing) {
      curriculumMap.set(source.id, existing.id);
      targetBySubjectName.set(duplicateKey, existing.id);
      continue;
    }

    const sourceGroupKey = `${source.courseId}:${source.groupId}`;
    let targetGroupId = groupMap.get(sourceGroupKey);
    if (!targetGroupId) {
      targetGroupId = randomUUID();
      groupMap.set(sourceGroupKey, targetGroupId);
    }

    const created = await prisma.curriculum.create({
      data: {
        courseId: targetId,
        groupId: targetGroupId,
        name: source.name,
        subject: source.subject,
        isUnified: source.isUnified,
        hasLessons: source.hasLessons,
        hasOnlineTests: source.hasOnlineTests,
        isVisible: source.isVisible,
        bookVisible: source.bookVisible,
        sortOrder: source.sortOrder,
        bookSortOrder: source.bookSortOrder,
      },
      select: { id: true },
    });
    curriculumMap.set(source.id, created.id);
    targetBySubjectName.set(duplicateKey, created.id);
    migrated += 1;
  }

  // Copy owned lesson structures first, then reconnect linked curricula in a second pass.
  const copiedSectionsFor = new Set<string>();
  for (const source of sourceCurricula) {
    const targetCurriculumId = curriculumMap.get(source.id);
    if (!targetCurriculumId || source.lessonsSourceId || copiedSectionsFor.has(targetCurriculumId)) continue;
    copiedSectionsFor.add(targetCurriculumId);
    for (const section of source.sections) {
      await prisma.curriculumSection.create({
        data: {
          curriculumId: targetCurriculumId,
          title: section.title,
          sortOrder: section.sortOrder,
          lessons: { create: section.lessons.map((lesson) => ({ title: lesson.title, sortOrder: lesson.sortOrder })) },
        },
      });
    }
  }
  for (const source of sourceCurricula) {
    if (!source.lessonsSourceId) continue;
    const targetCurriculumId = curriculumMap.get(source.id);
    const targetSourceId = curriculumMap.get(source.lessonsSourceId);
    if (targetCurriculumId && targetSourceId && targetCurriculumId !== targetSourceId) {
      await prisma.curriculum.update({ where: { id: targetCurriculumId }, data: { lessonsSourceId: targetSourceId } });
    }
  }

  // Copy one book slot per curriculum. Missing files remain valid "coming soon" slots.
  const createdBookFor = new Set<string>();
  for (const source of sourceCurricula) {
    const targetCurriculumId = curriculumMap.get(source.id);
    if (!targetCurriculumId || createdBookFor.has(targetCurriculumId)) continue;
    createdBookFor.add(targetCurriculumId);
    const sourceBook = source.book ?? null;
    const newBookId = randomUUID();
    let nextFilePath: string | null = null;
    let tracking = { metadataTemplateVersion: 0, metadataOffset: null as number | null, metadataSlotSize: 1024 };

    if (sourceBook?.filePath) {
      const sourcePath = resolveStoredBookPath(sourceBook.id, sourceBook.filePath);
      let sourceName = sourceBook.filePath.split("/").at(-1) ?? `${source.name}.pdf`;
      try { sourceName = decodeURIComponent(sourceName); } catch { /* keep raw */ }
      const extension = path.extname(sourceName).toLowerCase();
      if (sourcePath && extension === ".pdf") {
        const destination = path.join(privateDirectory, `${newBookId}.pdf`);
        try {
          await fs.copyFile(sourcePath, destination);
          nextFilePath = `/api/files/books/${newBookId}/${encodeURIComponent(sourceName)}`;
          tracking = {
            metadataTemplateVersion: sourceBook.metadataTemplateVersion,
            metadataOffset: sourceBook.metadataOffset,
            metadataSlotSize: sourceBook.metadataSlotSize,
          };
        } catch {
          await fs.unlink(destination).catch(() => undefined);
        }
      }
    }

    await prisma.books.create({
      data: {
        id: newBookId,
        title: source.name,
        filePath: nextFilePath,
        subject: source.subject,
        isVisible: source.bookVisible,
        sortOrder: source.bookSortOrder,
        courseId: targetId,
        curriculumId: targetCurriculumId,
        ...tracking,
      },
    });
  }

  return migrated;
}

/**
 * Creates a new course.
 * Requires COURSES_CREATE.
 */
export async function createCourse(formData: FormData): Promise<void> {
  const guard = await getAdminActor({ permission: "COURSES_CREATE" });
  if (!guard) return;

  const shortCode = shortCodeFromForm(formData);
  const startingDate = parseDate(formData.get("startingDate")?.toString());
  const endingDate = parseDate(formData.get("endingDate")?.toString());
  const isActive = formData.get("isActive") === "true";

  if (!shortCode || !/^[EA][EN]\d{4}$/.test(shortCode)) return;

  const start = startingDate ?? new Date();
  const defaultEnd = new Date(start);
  defaultEnd.setFullYear(defaultEnd.getFullYear() + 1);
  const end = endingDate ?? defaultEnd;
  if (!validDateRange(start, end)) return;

  const existing = await prisma.availableCourses.findUnique({
    where: { shortCode },
    select: { id: true },
  });
  if (existing) return;

  const created = await prisma.availableCourses.create({
    data: {
      shortCode,
      startingDate: start,
      endingDate: end,
      isActive,
    },
  });

  const sourceIds = [...new Set(formData.getAll("migrateFromCourseIds").map(String).filter(Boolean))].slice(0, 20);
  const validSources = sourceIds.length ? await prisma.availableCourses.findMany({
    where: {
      id: { in: sourceIds },
      ...(guard.user.isAdmin ? {} : { activatedCourses: { some: { userId: guard.user.id, isActive: true } } }),
    },
    select: { id: true },
  }) : [];
  const migrationScopes = new Set(formData.getAll("migrationScopes").map(String));
  let migratedCurricula = 0;
  let migratedStudents = 0;
  if (validSources.length === sourceIds.length && sourceIds.length > 0) {
    if (migrationScopes.has("books") && guard.permissions.canAny(["BOOKS_CREATE", "FILES_UPLOAD"])) migratedCurricula = await migrateCurriculaAndBooks(sourceIds, created.id);
    if (migrationScopes.has("students") && guard.permissions.can("ENROLLMENTS_EDIT")) migratedStudents = await migrateStudents(sourceIds, created.id);
  }

  if (!guard.user.isAdmin) {
    await prisma.activatedCourses.upsert({
      where: { userId_courseId: { userId: guard.user.id, courseId: created.id } },
      create: { userId: guard.user.id, courseId: created.id, isActive: true },
      update: { isActive: true, activatedAt: new Date() },
    });
  }

  await logEvent("ADMIN_CREATE_COURSE", {
    actorId: guard.user.id,
    shortCode,
    sourceIds,
    migratedCurricula,
    migratedStudents,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
  revalidatePath("/profile");
  revalidatePath("/onboarding");
}

/**
 * Edits a course's short code, dates, and activation state. Its display name
 * is always derived from the validated short code.
 * Requires COURSES_EDIT.
 */
export async function updateCourse(formData: FormData): Promise<void> {
  const courseId = formData.get("courseId")?.toString();
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const shortCode = shortCodeFromForm(formData);
  const startingDate = parseDate(formData.get("startingDate")?.toString());
  const endingDate = parseDate(formData.get("endingDate")?.toString());
  const examScheduleIsApproximate = formData.get("examScheduleIsApproximate") === "true";
  const periodOneApproxExamDate = parseDate(formData.get("periodOneApproxExamDate")?.toString());
  const periodTwoApproxExamDate = parseDate(formData.get("periodTwoApproxExamDate")?.toString());
  const periodOneExamWindowStart = parseDate(formData.get("periodOneExamWindowStart")?.toString());
  const periodOneExamWindowEnd = parseDate(formData.get("periodOneExamWindowEnd")?.toString());
  const periodTwoExamWindowStart = parseDate(formData.get("periodTwoExamWindowStart")?.toString());
  const periodTwoExamWindowEnd = parseDate(formData.get("periodTwoExamWindowEnd")?.toString());
  const isActive = formData.get("isActive") === "true";

  if (!shortCode || !/^[EA][EN]\d{4}$/.test(shortCode)) return;
  if (startingDate && endingDate && !validDateRange(startingDate, endingDate)) return;
  if (!examScheduleIsApproximate) {
    if (!validExamWindow(periodOneExamWindowStart, periodOneExamWindowEnd)) return;
    if (!validExamWindow(periodTwoExamWindowStart, periodTwoExamWindowEnd)) return;
  }

  const existing = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: { id: true, shortCode: true },
  });
  if (!existing) return;

  if (shortCode !== existing.shortCode) {
    const duplicate = await prisma.availableCourses.findUnique({
      where: { shortCode },
      select: { id: true },
    });
    if (duplicate) return;
  }

  await prisma.availableCourses.update({
    where: { id: courseId },
    data: {
      shortCode,
      ...(startingDate ? { startingDate } : {}),
      ...(endingDate ? { endingDate } : {}),
      examScheduleIsApproximate,
      periodOneApproxExamDate,
      periodOneExamWindowStart,
      periodOneExamWindowEnd,
      periodTwoApproxExamDate,
      periodTwoExamWindowStart,
      periodTwoExamWindowEnd,
      // Keep the legacy flags synchronized for any older code path.
      periodOneDateSelectionOpen: !examScheduleIsApproximate,
      periodTwoDateSelectionOpen: !examScheduleIsApproximate,
      isActive,
    },
  });

  if (!examScheduleIsApproximate && periodOneExamWindowStart && periodOneExamWindowEnd && periodTwoExamWindowStart && periodTwoExamWindowEnd) {
    await Promise.all([
      prisma.activatedCourses.updateMany({
        where: {
          courseId,
          OR: [
            { periodOneExamDate: { lt: periodOneExamWindowStart } },
            { periodOneExamDate: { gt: periodOneExamWindowEnd } },
          ],
        },
        data: { periodOneExamDate: null },
      }),
      prisma.activatedCourses.updateMany({
        where: {
          courseId,
          OR: [
            { periodTwoExamDate: { lt: periodTwoExamWindowStart } },
            { periodTwoExamDate: { gt: periodTwoExamWindowEnd } },
          ],
        },
        data: { periodTwoExamDate: null },
      }),
    ]);
  }

  await logEvent("ADMIN_UPDATE_COURSE", {
    actorId: guard.user.id,
    courseId,
    shortCode,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
  revalidatePath("/profile");
  revalidatePath("/onboarding");
}

/**
 * Deletes a course and cascades its books/activations.
 * Requires COURSES_DELETE.
 */
export async function deleteCourse(formData: FormData): Promise<void> {
  const courseId = formData.get("courseId")?.toString();
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_DELETE" });
  if (!guard) return;

  const existing = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      shortCode: true,
      books: { select: { id: true, filePath: true } },
    },
  });
  if (!existing) return;
  if (String(formData.get("confirmation") ?? "") !== "DELETE") return;

  await prisma.availableCourses.delete({ where: { id: courseId } });

  await Promise.allSettled(
    existing.books.map((book) => {
      const storedPath = resolveStoredBookPath(book.id, book.filePath);
      return storedPath ? fs.unlink(storedPath) : Promise.resolve();
    }),
  );

  await logEvent("ADMIN_DELETE_COURSE", {
    actorId: guard.user.id,
    courseId,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
}
