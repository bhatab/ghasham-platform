"use server";

import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";

import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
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

async function migrateBooks(sourceIds: string[], targetId: string) {
  const books = await prisma.books.findMany({
    where: { courseId: { in: sourceIds } },
    select: { id: true, title: true, filePath: true, subject: true, status: true, isVisible: true, isSecondary: true },
  });
  const privateDirectory = path.join(process.cwd(), "storage", "books");
  await fs.mkdir(privateDirectory, { recursive: true });
  let migrated = 0;

  for (const book of books) {
    let sourcePath: string | null = null;
    let displayName = `${book.title}.pdf`;
    if (book.filePath.startsWith(`/api/files/books/${book.id}/`)) {
      const encodedName = book.filePath.split("/").at(-1) ?? displayName;
      try { displayName = decodeURIComponent(encodedName); } catch { displayName = encodedName; }
      const extension = path.extname(displayName).toLowerCase();
      sourcePath = path.join(privateDirectory, `${book.id}${extension}`);
    } else if (book.filePath.startsWith("/uploads/")) {
      displayName = path.basename(book.filePath);
      sourcePath = path.join(process.cwd(), "public", "uploads", displayName);
    }
    if (!sourcePath) continue;
    const extension = path.extname(displayName).toLowerCase();
    if (![".pdf", ".doc", ".docx", ".txt", ".ppt", ".pptx"].includes(extension)) continue;
    const newId = randomUUID();
    const destination = path.join(privateDirectory, `${newId}${extension}`);
    try {
      await fs.copyFile(sourcePath, destination);
      await prisma.books.create({ data: { id: newId, title: book.title, filePath: `/api/files/books/${newId}/${encodeURIComponent(displayName)}`, subject: book.subject, status: book.status, isVisible: book.isVisible, isSecondary: book.isSecondary, courseId: targetId } });
      migrated += 1;
    } catch {
      await fs.unlink(destination).catch(() => undefined);
    }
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
  let migratedBooks = 0;
  let migratedStudents = 0;
  if (validSources.length === sourceIds.length && sourceIds.length > 0) {
    if (migrationScopes.has("books") && guard.permissions.canAny(["BOOKS_CREATE", "FILES_UPLOAD"])) migratedBooks = await migrateBooks(sourceIds, created.id);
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
    migratedBooks,
    migratedStudents,
  });

  revalidatePath("/admin/courses");
  revalidatePath("/admin/content");
  revalidatePath("/admin");
  revalidatePath("/my-content");
  revalidatePath("/books");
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
  const isActive = formData.get("isActive") === "true";

  if (!shortCode || !/^[EA][EN]\d{4}$/.test(shortCode)) return;
  if (startingDate && endingDate && !validDateRange(startingDate, endingDate)) return;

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
      isActive,
    },
  });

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
      if (book.filePath.startsWith(`/api/files/books/${book.id}/`)) {
        const extension = path.extname(decodeURIComponent(book.filePath));
        return fs.unlink(path.join(process.cwd(), "storage", "books", `${book.id}${extension}`));
      }
      if (book.filePath.startsWith("/uploads/")) {
        return fs.unlink(path.join(process.cwd(), "public", "uploads", path.basename(book.filePath)));
      }
      return Promise.resolve();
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
