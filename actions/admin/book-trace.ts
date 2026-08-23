"use server";

import { getAdminActor } from "@/lib/admin";
import { extractLegacyPdfDownloadId, extractPdfTrackingPayload } from "@/lib/pdf-tracking";
import prisma from "@/lib/prisma";

export type BookTraceResult = {
  ok: boolean;
  error?: string;
  download?: {
    id: string;
    studentId: string;
    studentName: string;
    phone: string;
    studentActive: boolean;
    bookId: string;
    bookTitle: string;
    curriculumName: string | null;
    courseCode: string;
    ipAddress: string | null;
    userAgent: string | null;
    status: string;
    failureCode: string | null;
    createdAt: string;
    completedAt: string | null;
  };
};

export async function traceStudentBookPdf(_previous: BookTraceResult, formData: FormData): Promise<BookTraceResult> {
  const guard = await getAdminActor({ allOf: ["USERS_VIEW", "BOOKS_VIEW"] });
  if (!guard) return { ok: false, error: "NO_PERMISSION" };
  const file = formData.get("file") as File | null;
  const fileName = file?.name.toLowerCase() ?? "";
  const allowedMime = !file?.type || file.type === "application/pdf" || file.type === "application/octet-stream";
  if (!file || file.size <= 0 || file.size > 20 * 1024 * 1024 || !fileName.endsWith(".pdf") || !allowedMime) {
    return { ok: false, error: "INVALID_FILE" };
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const payload = extractPdfTrackingPayload(bytes);
  const legacyDownloadId = payload ? null : extractLegacyPdfDownloadId(bytes);
  const downloadId = payload?.downloadId ?? legacyDownloadId;
  if (!downloadId) return { ok: false, error: "NO_TRACKING_DATA" };

  const download = await prisma.bookDownload.findFirst({
    where: { id: downloadId, ...(payload ? { userId: payload.userId, bookId: payload.bookId } : {}) },
    select: {
      id: true, ipAddress: true, userAgent: true, status: true, failureCode: true, createdAt: true, completedAt: true,
      user: { select: { id: true, firstName: true, lastName: true, phone: true, isActive: true } },
      book: { select: { id: true, title: true, curriculum: { select: { name: true } }, course: { select: { shortCode: true } } } },
    },
  });
  if (!download) return { ok: false, error: "RECORD_NOT_FOUND" };

  return {
    ok: true,
    download: {
      id: download.id,
      studentId: download.user.id,
      studentName: [download.user.firstName, download.user.lastName].filter(Boolean).join(" ") || "—",
      phone: download.user.phone,
      studentActive: download.user.isActive,
      bookId: download.book.id,
      bookTitle: download.book.title,
      curriculumName: download.book.curriculum?.name ?? null,
      courseCode: download.book.course.shortCode,
      ipAddress: download.ipAddress,
      userAgent: download.userAgent,
      status: download.status,
      failureCode: download.failureCode,
      createdAt: download.createdAt.toISOString(),
      completedAt: download.completedAt?.toISOString() ?? null,
    },
  };
}
