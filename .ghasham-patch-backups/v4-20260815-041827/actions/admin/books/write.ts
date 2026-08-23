"use server";

import { createWriteStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";

const PRIVATE_BOOK_DIR = path.join(process.cwd(), "storage", "books");
const LEGACY_UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_SUBJECTS = ["math", "physics", "chemistry", "biology"] as const;
const ALLOWED_STATUSES = ["available", "coming_soon"] as const;
const ALLOWED_FILE_TYPES: Record<string, ReadonlySet<string>> = {
  ".pdf": new Set(["application/pdf"]),
  ".doc": new Set(["application/msword"]),
  ".docx": new Set(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
  ".txt": new Set(["text/plain"]),
  ".ppt": new Set(["application/vnd.ms-powerpoint"]),
  ".pptx": new Set(["application/vnd.openxmlformats-officedocument.presentationml.presentation"]),
};

type AllowedSubject = (typeof ALLOWED_SUBJECTS)[number];
type AllowedStatus = (typeof ALLOWED_STATUSES)[number];

async function streamFileToDisk(file: File, destination: string) {
  const source = Readable.fromWeb(file.stream() as any);
  await pipeline(source, createWriteStream(destination, { flags: "wx", mode: 0o600 }));
}

function safeFileName(name: string): string {
  const normalized = name
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}.\-_]/gu, "_")
    .replace(/_+/g, "_");
  return normalized.slice(-120) || "file";
}

function getStoredFilePath(bookId: string, filePath: string): string | null {
  if (filePath.startsWith(`/api/files/books/${bookId}/`)) {
    const extension = path.extname(decodeURIComponent(filePath)).toLowerCase();
    if (!(extension in ALLOWED_FILE_TYPES)) return null;
    return path.join(PRIVATE_BOOK_DIR, `${bookId}${extension}`);
  }

  if (filePath.startsWith("/uploads/")) {
    return path.join(LEGACY_UPLOAD_DIR, path.basename(filePath));
  }

  return null;
}

/**
 * Uploads a new book/file to a course.
 * Requires BOOKS_CREATE or FILES_UPLOAD.
 */
export async function uploadCourseBook(formData: FormData): Promise<void> {
  const courseId = formData.get("courseId")?.toString();
  if (!courseId) return;
  const guard = await getAdminCourseActor(courseId, {
    anyOf: ["BOOKS_CREATE", "FILES_UPLOAD"],
  });
  if (!guard) return;
  const title = formData.get("title")?.toString().trim();
  const subject = formData.get("subject")?.toString() as
    | AllowedSubject
    | undefined;
  const status = String(formData.get("status") ?? "available") as AllowedStatus;
  const isSecondary = formData.get("bookType") === "secondary";
  const isVisible = formData.get("visibility") !== "hidden";
  const file = formData.get("file") as File | null;

  if (!title || !subject || !file || title.length > 160) return;
  if (!ALLOWED_SUBJECTS.includes(subject)) return;
  if (!ALLOWED_STATUSES.includes(status)) return;
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) return;

  const extension = path.extname(file.name).toLowerCase();
  const allowedMimeTypes = ALLOWED_FILE_TYPES[extension];
  if (!allowedMimeTypes?.has(file.type)) return;

  const course = await prisma.availableCourses.findUnique({
    where: { id: courseId },
    select: { id: true },
  });
  if (!course) return;

  const bookId = randomUUID();
  const displayFileName = safeFileName(file.name);
  const savedFilePath = path.join(PRIVATE_BOOK_DIR, `${bookId}${extension}`);
  const protectedPath = `/api/files/books/${bookId}/${encodeURIComponent(displayFileName)}`;

  try {
    await fs.mkdir(PRIVATE_BOOK_DIR, { recursive: true });
    await streamFileToDisk(file, savedFilePath);

    await prisma.books.create({
      data: {
        id: bookId,
        title,
        filePath: protectedPath,
        subject,
        status,
        isSecondary,
        isVisible,
        courseId,
      },
    });

    await logEvent("ADMIN_UPLOAD_BOOK", {
      actorId: guard.user.id,
      courseId,
      title,
      fileName: displayFileName,
      size: file.size,
    });

    revalidatePath("/admin/books");
    revalidatePath("/admin/courses");
    revalidatePath(`/admin/courses/${courseId}`);
    revalidatePath(`/admin/courses/${courseId}/books`);
    revalidatePath("/books");
  } catch (error) {
    await fs.unlink(savedFilePath).catch(() => undefined);
    await logEvent("ADMIN_UPLOAD_BOOK_FAILED", {
      actorId: guard.user.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Updates book metadata without trusting course or file paths from the client. */
export async function updateCourseBook(formData: FormData): Promise<void> {
  const bookId = String(formData.get("bookId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const subject = String(formData.get("subject") ?? "") as AllowedSubject;
  const status = String(formData.get("status") ?? "available") as AllowedStatus;
  const isSecondary = formData.get("bookType") === "secondary";
  const isVisible = formData.get("visibility") !== "hidden";
  const replacementFile = formData.get("file") as File | null;
  if (!bookId || !title || title.length > 160 || !ALLOWED_SUBJECTS.includes(subject) || !ALLOWED_STATUSES.includes(status)) return;

  const book = await prisma.books.findUnique({
    where: { id: bookId },
    select: { id: true, courseId: true, filePath: true },
  });
  if (!book) return;
  const guard = await getAdminCourseActor(book.courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;

  let protectedPath: string | undefined;
  let replacementPath: string | undefined;
  let previousPath: string | null = null;

  if (replacementFile?.size) {
    if (replacementFile.size > MAX_FILE_SIZE) return;
    const extension = path.extname(replacementFile.name).toLowerCase();
    if (!ALLOWED_FILE_TYPES[extension]?.has(replacementFile.type)) return;
    const displayFileName = safeFileName(replacementFile.name);
    replacementPath = path.join(PRIVATE_BOOK_DIR, `${book.id}${extension}`);
    protectedPath = `/api/files/books/${book.id}/${encodeURIComponent(displayFileName)}`;
    previousPath = getStoredFilePath(book.id, book.filePath);
    await fs.mkdir(PRIVATE_BOOK_DIR, { recursive: true });
    const temporaryPath = `${replacementPath}.${randomUUID()}.tmp`;
    try {
      await streamFileToDisk(replacementFile, temporaryPath);
      await fs.rename(temporaryPath, replacementPath);
    } catch {
      await fs.unlink(temporaryPath).catch(() => undefined);
      return;
    }
  }

  try {
    await prisma.books.update({
      where: { id: bookId },
      data: { title, subject, status, isSecondary, isVisible, ...(protectedPath ? { filePath: protectedPath } : {}) },
    });
  } catch {
    if (replacementPath && replacementPath !== previousPath) await fs.unlink(replacementPath).catch(() => undefined);
    return;
  }

  if (replacementPath && previousPath && replacementPath !== previousPath) {
    await fs.unlink(previousPath).catch(() => undefined);
  }

  await logEvent("ADMIN_UPDATE_BOOK", {
    actorId: guard.user.id,
    bookId,
  });
  revalidatePath("/admin/books");
  revalidatePath("/admin/courses");
  revalidatePath(`/admin/courses/${book.courseId}/books`);
  revalidatePath("/books");
}

/**
 * Deletes a book record and its file from disk.
 * Requires BOOKS_DELETE or FILES_DELETE.
 */
export async function deleteCourseBook(formData: FormData): Promise<void> {
  const bookId = formData.get("bookId")?.toString();
  if (!bookId) return;

  const book = await prisma.books.findUnique({
    where: { id: bookId },
    select: { id: true, filePath: true, courseId: true },
  });
  if (!book) return;
  const guard = await getAdminCourseActor(book.courseId, {
    anyOf: ["BOOKS_DELETE", "FILES_DELETE"],
  });
  if (!guard) return;

  await prisma.books.delete({ where: { id: bookId } });

  // Best-effort cleanup of the uploaded file.
  try {
    const storedPath = getStoredFilePath(book.id, book.filePath);
    if (storedPath) await fs.unlink(storedPath);
  } catch {
    // File may already be missing; DB removal is the source of truth.
  }

  await logEvent("ADMIN_DELETE_BOOK", {
    actorId: guard.user.id,
    bookId,
    filePath: book.filePath,
  });

  revalidatePath("/admin/books");
  revalidatePath("/admin/courses");
  revalidatePath(`/admin/courses/${book.courseId}/books`);
  revalidatePath("/books");
}
