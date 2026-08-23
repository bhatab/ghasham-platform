"use server";

import { createWriteStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import { logEvent } from "@/lib/logger";
import { prepareTrackablePdfTemplate } from "@/lib/pdf-tracking";
import prisma from "@/lib/prisma";

const PRIVATE_BOOK_DIR = path.join(process.cwd(), "storage", "books");
const LEGACY_UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_STATUSES = ["available", "coming_soon"] as const;
const ALLOWED_FILE_TYPES: Record<string, ReadonlySet<string>> = {
  ".pdf": new Set(["application/pdf"]),
  ".doc": new Set(["application/msword"]),
  ".docx": new Set(["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]),
  ".txt": new Set(["text/plain"]),
  ".ppt": new Set(["application/vnd.ms-powerpoint"]),
  ".pptx": new Set(["application/vnd.openxmlformats-officedocument.presentationml.presentation"]),
};

type AllowedStatus = (typeof ALLOWED_STATUSES)[number];
type PdfTemplateInfo = {
  metadataTemplateVersion: number;
  metadataOffset: number | null;
  metadataSlotSize: number;
};

async function streamFileToDisk(file: File, destination: string) {
  const source = Readable.fromWeb(file.stream() as never);
  await pipeline(source, createWriteStream(destination, { flags: "wx", mode: 0o600 }));
}

async function writeUploadedBookFile(file: File, destination: string, title: string): Promise<PdfTemplateInfo> {
  if (path.extname(file.name).toLowerCase() !== ".pdf") {
    await streamFileToDisk(file, destination);
    return { metadataTemplateVersion: 0, metadataOffset: null, metadataSlotSize: 1024 };
  }

  const input = Buffer.from(await file.arrayBuffer());
  const prepared = await prepareTrackablePdfTemplate(input, title);
  await fs.writeFile(destination, prepared.buffer, { flag: "wx", mode: 0o600 });
  return {
    metadataTemplateVersion: prepared.version,
    metadataOffset: prepared.metadataOffset,
    metadataSlotSize: prepared.metadataSlotSize,
  };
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
    let decoded = filePath;
    try { decoded = decodeURIComponent(filePath); } catch { /* keep raw */ }
    const extension = path.extname(decoded).toLowerCase();
    if (!(extension in ALLOWED_FILE_TYPES)) return null;
    return path.join(PRIVATE_BOOK_DIR, `${bookId}${extension}`);
  }

  if (filePath.startsWith("/uploads/")) return path.join(LEGACY_UPLOAD_DIR, path.basename(filePath));
  return null;
}

async function getBookCurriculum(courseId: string, curriculumId: string) {
  return prisma.curriculum.findFirst({
    where: { id: curriculumId, courseId, hasBooks: true },
    select: { id: true, subject: true },
  });
}

function revalidateBookPaths(courseId: string) {
  revalidatePath("/admin/content");
  revalidatePath(`/admin/courses/${courseId}`);
  revalidatePath(`/admin/courses/${courseId}/books`);
  revalidatePath("/books");
}

/** Uploads a book to a curriculum inside one course. */
export async function uploadCourseBook(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!courseId || !curriculumId) return;

  const guard = await getAdminCourseActor(courseId, { anyOf: ["BOOKS_CREATE", "FILES_UPLOAD"] });
  if (!guard) return;

  const title = String(formData.get("title") ?? "").trim();
  const status = String(formData.get("status") ?? "available") as AllowedStatus;
  const isSecondary = formData.get("bookType") === "secondary";
  const isVisible = formData.get("visibility") !== "hidden";
  const file = formData.get("file") as File | null;

  if (!title || title.length > 160 || !file || !ALLOWED_STATUSES.includes(status)) return;
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) return;

  const extension = path.extname(file.name).toLowerCase();
  if (!ALLOWED_FILE_TYPES[extension]?.has(file.type)) return;

  const curriculum = await getBookCurriculum(courseId, curriculumId);
  if (!curriculum) return;

  const lastBook = await prisma.books.findFirst({
    where: { courseId, subject: curriculum.subject },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });

  const bookId = randomUUID();
  const displayFileName = safeFileName(file.name);
  const savedFilePath = path.join(PRIVATE_BOOK_DIR, `${bookId}${extension}`);
  const protectedPath = `/api/files/books/${bookId}/${encodeURIComponent(displayFileName)}`;

  try {
    await fs.mkdir(PRIVATE_BOOK_DIR, { recursive: true });
    const tracking = await writeUploadedBookFile(file, savedFilePath, title);

    await prisma.books.create({
      data: {
        id: bookId,
        title,
        filePath: protectedPath,
        subject: curriculum.subject,
        status,
        isSecondary,
        isVisible,
        courseId,
        curriculumId: curriculum.id,
        sortOrder: (lastBook?.sortOrder ?? 0) + 10,
        ...tracking,
      },
    });

    await logEvent("ADMIN_UPLOAD_BOOK", {
      actorId: guard.user.id,
      courseId,
      curriculumId: curriculum.id,
      bookId,
      title,
      fileName: displayFileName,
      size: file.size,
      trackablePdf: extension === ".pdf",
    });
    revalidateBookPaths(courseId);
  } catch (error) {
    await fs.unlink(savedFilePath).catch(() => undefined);
    await logEvent("ADMIN_UPLOAD_BOOK_FAILED", {
      actorId: guard.user.id,
      courseId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Updates book metadata and optionally replaces its stored file. */
export async function updateCourseBook(formData: FormData): Promise<void> {
  const bookId = String(formData.get("bookId") ?? "");
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const status = String(formData.get("status") ?? "available") as AllowedStatus;
  const isSecondary = formData.get("bookType") === "secondary";
  const isVisible = formData.get("visibility") !== "hidden";
  const replacementFile = formData.get("file") as File | null;
  if (!bookId || !curriculumId || !title || title.length > 160 || !ALLOWED_STATUSES.includes(status)) return;

  const book = await prisma.books.findUnique({
    where: { id: bookId },
    select: { id: true, courseId: true, filePath: true, subject: true },
  });
  if (!book) return;

  const guard = await getAdminCourseActor(book.courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;
  const curriculum = await getBookCurriculum(book.courseId, curriculumId);
  if (!curriculum) return;

  let protectedPath: string | undefined;
  let replacementPath: string | undefined;
  let previousPath: string | null = null;
  let tracking: PdfTemplateInfo | undefined;
  let nextSortOrder: number | undefined;

  if (book.subject !== curriculum.subject) {
    const lastInSubject = await prisma.books.findFirst({
      where: { courseId: book.courseId, subject: curriculum.subject, id: { not: book.id } },
      orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
      select: { sortOrder: true },
    });
    nextSortOrder = (lastInSubject?.sortOrder ?? 0) + 10;
  }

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
      tracking = await writeUploadedBookFile(replacementFile, temporaryPath, title);
      await fs.rename(temporaryPath, replacementPath);
    } catch {
      await fs.unlink(temporaryPath).catch(() => undefined);
      return;
    }
  }

  try {
    await prisma.books.update({
      where: { id: bookId },
      data: {
        title,
        subject: curriculum.subject,
        curriculumId: curriculum.id,
        ...(nextSortOrder !== undefined ? { sortOrder: nextSortOrder } : {}),
        status,
        isSecondary,
        isVisible,
        ...(protectedPath ? { filePath: protectedPath } : {}),
        ...(tracking ?? {}),
      },
    });
  } catch {
    if (replacementPath && replacementPath !== previousPath) await fs.unlink(replacementPath).catch(() => undefined);
    return;
  }

  if (replacementPath && previousPath && replacementPath !== previousPath) {
    await fs.unlink(previousPath).catch(() => undefined);
  }

  await logEvent("ADMIN_UPDATE_BOOK", { actorId: guard.user.id, bookId, curriculumId: curriculum.id });
  revalidateBookPaths(book.courseId);
}

/** Reorders one book inside its subject. Admin-only, so a small normalization transaction is cheap and deterministic. */
export async function moveCourseBook(formData: FormData): Promise<void> {
  const bookId = String(formData.get("bookId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  if (!bookId) return;

  const book = await prisma.books.findUnique({ where: { id: bookId }, select: { id: true, courseId: true, subject: true } });
  if (!book) return;
  const guard = await getAdminCourseActor(book.courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;

  const rows = await prisma.books.findMany({
    where: { courseId: book.courseId, subject: book.subject },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const currentIndex = rows.findIndex((row) => row.id === book.id);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= rows.length) return;

  [rows[currentIndex], rows[nextIndex]] = [rows[nextIndex], rows[currentIndex]];
  await prisma.$transaction(
    rows.map((row, index) => prisma.books.update({ where: { id: row.id }, data: { sortOrder: (index + 1) * 10 } })),
  );

  await logEvent("ADMIN_REORDER_BOOK", { actorId: guard.user.id, bookId, direction: direction < 0 ? "up" : "down" });
  revalidateBookPaths(book.courseId);
}

export async function deleteCourseBook(formData: FormData): Promise<void> {
  const bookId = String(formData.get("bookId") ?? "");
  if (!bookId) return;

  const book = await prisma.books.findUnique({ where: { id: bookId }, select: { id: true, filePath: true, courseId: true } });
  if (!book) return;
  const guard = await getAdminCourseActor(book.courseId, { anyOf: ["BOOKS_DELETE", "FILES_DELETE"] });
  if (!guard) return;

  await prisma.books.delete({ where: { id: bookId } });
  try {
    const storedPath = getStoredFilePath(book.id, book.filePath);
    if (storedPath) await fs.unlink(storedPath);
  } catch {
    // Database deletion is the source of truth.
  }

  await logEvent("ADMIN_DELETE_BOOK", { actorId: guard.user.id, bookId, filePath: book.filePath });
  revalidateBookPaths(book.courseId);
}
