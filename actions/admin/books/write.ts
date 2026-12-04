"use server";

import { createWriteStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import { resolveStoredBookPath } from "@/lib/book-files";
import { logEvent } from "@/lib/logger";
import { prepareTrackablePdfTemplate } from "@/lib/pdf-tracking";
import prisma from "@/lib/prisma";

const PRIVATE_BOOK_DIR = path.join(process.cwd(), "storage", "books");
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const PDF_TYPE = "application/pdf";

type PdfTemplateInfo = {
  metadataTemplateVersion: number;
  metadataOffset: number | null;
  metadataSlotSize: number;
};

async function streamFileToDisk(file: File, destination: string) {
  const source = Readable.fromWeb(file.stream() as never);
  await pipeline(source, createWriteStream(destination, { flags: "wx", mode: 0o600 }));
}

async function writePreparedPdf(file: File, destination: string, title: string): Promise<PdfTemplateInfo> {
  // This expensive step only happens on upload/replace, never on normal student downloads.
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
  return normalized.slice(-120) || "book.pdf";
}

function revalidateBookPaths(courseId: string) {
  revalidatePath("/admin/content");
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  revalidatePath(`/admin/courses/${courseId}/books`);
  revalidatePath("/books");
}

async function getCurriculumSlot(curriculumId: string) {
  return prisma.curriculum.findUnique({
    where: { id: curriculumId },
    select: {
      id: true,
      courseId: true,
      name: true,
      subject: true,
      hasBooks: true,
      bookVisible: true,
      bookSortOrder: true,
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
}

/** Uploads or replaces the single book file owned by a curriculum. */
export async function saveCurriculumBookFile(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const file = formData.get("file") as File | null;
  if (!curriculumId || !file || file.size <= 0 || file.size > MAX_FILE_SIZE) return;
  if (path.extname(file.name).toLowerCase() !== ".pdf") return;
  if (file.type && file.type !== PDF_TYPE && file.type !== "application/octet-stream") return;

  const curriculum = await getCurriculumSlot(curriculumId);
  if (!curriculum || !curriculum.hasBooks) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { anyOf: ["BOOKS_CREATE", "BOOKS_EDIT", "FILES_UPLOAD"] });
  if (!guard) return;

  const existing = curriculum.book ?? null;
  const bookId = existing?.id ?? randomUUID();
  const displayFileName = safeFileName(file.name.endsWith(".pdf") ? file.name : `${file.name}.pdf`);
  const finalPath = path.join(PRIVATE_BOOK_DIR, `${bookId}.pdf`);
  const tempPath = `${finalPath}.${randomUUID()}.tmp`;
  // Keep the database path short and ASCII-safe. User supplied Arabic names
  // expand several times when URL encoded and can overflow the DB VARCHAR.
  const protectedPath = `/api/files/books/${bookId}/book.pdf`;
  const previousPath = existing ? resolveStoredBookPath(existing.id, existing.filePath) : null;

  try {
    await fs.mkdir(PRIVATE_BOOK_DIR, { recursive: true });
    const tracking = await writePreparedPdf(file, tempPath, curriculum.name);
    await fs.rename(tempPath, finalPath);

    if (existing) {
      await prisma.books.update({
        where: { id: existing.id },
        data: {
          title: curriculum.name,
          filePath: protectedPath,
          subject: curriculum.subject,
          isVisible: curriculum.bookVisible,
          sortOrder: curriculum.bookSortOrder,
          ...tracking,
        },
      });
    } else {
      await prisma.books.create({
        data: {
          id: bookId,
          title: curriculum.name,
          filePath: protectedPath,
          subject: curriculum.subject,
          isVisible: curriculum.bookVisible,
          sortOrder: curriculum.bookSortOrder,
          courseId: curriculum.courseId,
          curriculumId: curriculum.id,
          ...tracking,
        },
      });
    }

    if (previousPath && previousPath !== finalPath) await fs.unlink(previousPath).catch(() => undefined);
    await logEvent(existing ? "ADMIN_REPLACE_CURRICULUM_BOOK" : "ADMIN_UPLOAD_CURRICULUM_BOOK", {
      actorId: guard.user.id,
      courseId: curriculum.courseId,
      curriculumId,
      bookId,
      fileName: displayFileName,
      size: file.size,
    });
    revalidateBookPaths(curriculum.courseId);
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    await logEvent("ADMIN_SAVE_CURRICULUM_BOOK_FAILED", {
      actorId: guard.user.id,
      curriculumId,
      error: error instanceof Error ? error.message.slice(0, 500) : String(error),
    });
  }
}

/** Removes only the uploaded file. The curriculum book slot and historical download records remain. */
export async function removeCurriculumBookFile(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  if (!curriculumId) return;
  const curriculum = await getCurriculumSlot(curriculumId);
  const book = curriculum?.book;
  if (!curriculum || !book) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { anyOf: ["BOOKS_DELETE", "FILES_DELETE"] });
  if (!guard) return;

  const stored = resolveStoredBookPath(book.id, book.filePath);
  await prisma.books.update({
    where: { id: book.id },
    data: {
      filePath: null,
      metadataTemplateVersion: 0,
      metadataOffset: null,
      metadataSlotSize: 1024,
    },
  });
  if (stored) await fs.unlink(stored).catch(() => undefined);

  await logEvent("ADMIN_REMOVE_CURRICULUM_BOOK_FILE", {
    actorId: guard.user.id,
    courseId: curriculum.courseId,
    curriculumId,
    bookId: book.id,
  });
  revalidateBookPaths(curriculum.courseId);
}

export async function setCurriculumBookVisibility(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const visible = formData.get("visible") === "true";
  if (!curriculumId) return;
  const curriculum = await prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { courseId: true } });
  if (!curriculum) return;
  const guard = await getAdminCourseActor(curriculum.courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;

  await prisma.$transaction([
    prisma.curriculum.update({ where: { id: curriculumId }, data: { bookVisible: visible } }),
    prisma.books.updateMany({ where: { curriculumId }, data: { isVisible: visible } }),
  ]);
  await logEvent("ADMIN_SET_CURRICULUM_BOOK_VISIBILITY", { actorId: guard.user.id, curriculumId, visible });
  revalidateBookPaths(curriculum.courseId);
}

/** Reorders the book slots for one subject; curriculum lesson order is kept separate. */
export async function moveCurriculumBook(formData: FormData): Promise<void> {
  const curriculumId = String(formData.get("curriculumId") ?? "");
  const direction = String(formData.get("direction") ?? "") === "up" ? -1 : 1;
  if (!curriculumId) return;

  const current = await prisma.curriculum.findUnique({ where: { id: curriculumId }, select: { id: true, courseId: true, subject: true } });
  if (!current) return;
  const guard = await getAdminCourseActor(current.courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;

  const rows = await prisma.curriculum.findMany({
    where: { courseId: current.courseId, subject: current.subject },
    orderBy: [{ bookSortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const index = rows.findIndex((row) => row.id === curriculumId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= rows.length) return;
  [rows[index], rows[target]] = [rows[target], rows[index]];

  await prisma.$transaction(rows.flatMap((row, position) => [
    prisma.curriculum.update({ where: { id: row.id }, data: { bookSortOrder: (position + 1) * 10 } }),
    prisma.books.updateMany({ where: { curriculumId: row.id }, data: { sortOrder: (position + 1) * 10 } }),
  ]));
  await logEvent("ADMIN_REORDER_CURRICULUM_BOOK", { actorId: guard.user.id, curriculumId, direction: direction < 0 ? "up" : "down" });
  revalidateBookPaths(current.courseId);
}

/** Reorders book slots by dragging within the same subject. */
export async function reorderCurriculumBooks(courseId: string, sourceCurriculumId: string, targetCurriculumId: string): Promise<void> {
  if (!courseId || !sourceCurriculumId || !targetCurriculumId || sourceCurriculumId === targetCurriculumId) return;
  const guard = await getAdminCourseActor(courseId, { permission: "BOOKS_EDIT" });
  if (!guard) return;
  const [source, target] = await Promise.all([
    prisma.curriculum.findFirst({ where: { id: sourceCurriculumId, courseId, hasBooks: true }, select: { id: true, subject: true } }),
    prisma.curriculum.findFirst({ where: { id: targetCurriculumId, courseId, hasBooks: true }, select: { id: true, subject: true } }),
  ]);
  if (!source || !target || source.subject !== target.subject) return;
  const rows = await prisma.curriculum.findMany({
    where: { courseId, subject: source.subject, hasBooks: true },
    orderBy: [{ bookSortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const sourceIndex = rows.findIndex((row) => row.id === sourceCurriculumId);
  const targetIndex = rows.findIndex((row) => row.id === targetCurriculumId);
  if (sourceIndex < 0 || targetIndex < 0) return;
  const [moved] = rows.splice(sourceIndex, 1);
  if (!moved) return;
  rows.splice(targetIndex, 0, moved);
  await prisma.$transaction(rows.flatMap((row, position) => [
    prisma.curriculum.update({ where: { id: row.id }, data: { bookSortOrder: (position + 1) * 10 } }),
    prisma.books.updateMany({ where: { curriculumId: row.id }, data: { sortOrder: (position + 1) * 10 } }),
  ]));
  await logEvent("ADMIN_REORDER_CURRICULUM_BOOK", { actorId: guard.user.id, courseId, sourceCurriculumId, targetCurriculumId });
  revalidateBookPaths(courseId);
}

// Kept small and streaming-friendly for non-PDF legacy migration helpers that may still import it.
export async function streamLegacyFile(file: File, destination: string) {
  await streamFileToDisk(file, destination);
}
