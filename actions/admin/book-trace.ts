"use server";

import { getAdminActor } from "@/lib/admin";
import {
  extractLegacyPdfDownloadId,
  extractPlatformPdfTracking,
} from "@/lib/pdf-tracking";
import prisma from "@/lib/prisma";

export type BookTraceResult = {
  ok: boolean;
  error?: string;
  download?: {
    documentType: "book" | "paper_test";
    id: string;
    studentId: string;
    studentName: string;
    phone: string;
    studentActive: boolean;
    fileName: string;
    bookId?: string;
    bookTitle?: string;
    curriculumName?: string | null;
    testId?: string;
    testTitle?: string;
    paperCode?: number;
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

  const uploaded = Buffer.from(await file.arrayBuffer());
  const tracking = await extractPlatformPdfTracking(uploaded);

  if (tracking?.kind === "paper_test") {
    const payload = tracking.payload;
    const [student, paperTest] = await Promise.all([
      prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, firstName: true, lastName: true, phone: true, isActive: true },
      }),
      prisma.trainingTest.findFirst({
        where: {
          id: payload.testId,
          userId: payload.userId,
          courseId: payload.courseId,
          deliveryMode: "paper",
        },
        select: {
          id: true,
          title: true,
          status: true,
          paperCode: true,
          createdAt: true,
          course: { select: { shortCode: true } },
        },
      }),
    ]);

    if (!student || !paperTest) return { ok: false, error: "RECORD_NOT_FOUND" };
    if (paperTest.paperCode !== null && paperTest.paperCode !== payload.paperCode) {
      return { ok: false, error: "RECORD_NOT_FOUND" };
    }

    return {
      ok: true,
      download: {
        documentType: "paper_test",
        id: payload.downloadId,
        studentId: student.id,
        studentName: [student.firstName, student.lastName].filter(Boolean).join(" ") || payload.name || "—",
        phone: student.phone,
        studentActive: student.isActive,
        fileName: tracking.title ?? payload.testTitle,
        testId: paperTest.id,
        testTitle: paperTest.title,
        paperCode: payload.paperCode,
        courseCode: paperTest.course.shortCode,
        ipAddress: null,
        userAgent: null,
        status: paperTest.status,
        failureCode: null,
        createdAt: payload.generatedAt,
        completedAt: null,
      },
    };
  }

  if (tracking?.kind === "book") {
    const payload = tracking.payload;
    const download = await prisma.bookDownload.findFirst({
      where: { id: payload.downloadId, userId: payload.userId, bookId: payload.bookId },
      select: {
        id: true, fileName: true, ipAddress: true, userAgent: true, status: true, failureCode: true, createdAt: true, completedAt: true,
        user: { select: { id: true, firstName: true, lastName: true, phone: true, isActive: true } },
        book: { select: { id: true, title: true, curriculum: { select: { name: true } }, course: { select: { shortCode: true } } } },
      },
    });
    if (!download) return { ok: false, error: "RECORD_NOT_FOUND" };

    return {
      ok: true,
      download: {
        documentType: "book",
        id: download.id,
        studentId: download.user.id,
        studentName: [download.user.firstName, download.user.lastName].filter(Boolean).join(" ") || "—",
        phone: download.user.phone,
        studentActive: download.user.isActive,
        fileName: tracking.title ?? download.fileName,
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

  // Legacy book copies predate the structured info dictionary marker.
  const legacyDownloadId = extractLegacyPdfDownloadId(uploaded);
  if (!legacyDownloadId) return { ok: false, error: "NO_TRACKING_DATA" };

  const download = await prisma.bookDownload.findFirst({
    where: { id: legacyDownloadId },
    select: {
      id: true, fileName: true, ipAddress: true, userAgent: true, status: true, failureCode: true, createdAt: true, completedAt: true,
      user: { select: { id: true, firstName: true, lastName: true, phone: true, isActive: true } },
      book: { select: { id: true, title: true, curriculum: { select: { name: true } }, course: { select: { shortCode: true } } } },
    },
  });
  if (!download) return { ok: false, error: "RECORD_NOT_FOUND" };

  return {
    ok: true,
    download: {
      documentType: "book",
      id: download.id,
      studentId: download.user.id,
      studentName: [download.user.firstName, download.user.lastName].filter(Boolean).join(" ") || "—",
      phone: download.user.phone,
      studentActive: download.user.isActive,
      fileName: download.fileName,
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
