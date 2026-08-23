import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";

import { PDFDocument } from "pdf-lib";
import { after, NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { logEvent } from "@/lib/logger";
import { PermissionSet } from "@/lib/permissions";
import prisma from "@/lib/prisma";

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

type DownloadErrorCode =
  | "UNAUTHORIZED"
  | "ACCOUNT_INACTIVE"
  | "ACCOUNT_BANNED"
  | "NO_ACCESS"
  | "BOOK_UNAVAILABLE"
  | "NOT_FOUND"
  | "DOWNLOAD_PREPARATION_FAILED";

function errorResponse(error: DownloadErrorCode, status: number) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

function getRequestIp(request: NextRequest) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    null
  );
}

function studentDisplayName(firstName: string | null, lastName: string | null) {
  return [firstName, lastName].filter(Boolean).join(" ").trim() || "Student";
}

async function personalizePdf(
  input: Buffer,
  metadata: {
    bookTitle: string;
    downloadId: string;
    userId: string;
    phone: string;
    firstName: string | null;
    lastName: string | null;
  },
) {
  const pdf = await PDFDocument.load(input, { updateMetadata: true });
  const name = studentDisplayName(metadata.firstName, metadata.lastName);
  const marker = [
    `Licensed to: ${name}`,
    `Phone: ${metadata.phone}`,
    `User ID: ${metadata.userId}`,
    `Download ID: ${metadata.downloadId}`,
  ].join(" | ");

  pdf.setTitle(metadata.bookTitle);
  pdf.setAuthor("Ghasham Educational Platform");
  pdf.setSubject(marker);
  pdf.setCreator("Ghasham Educational Platform");
  pdf.setProducer("Ghasham Educational Platform");
  pdf.setKeywords([
    "ghasham-educational-platform",
    `download:${metadata.downloadId}`,
    `user:${metadata.userId}`,
    `phone:${metadata.phone}`,
  ]);
  pdf.setModificationDate(new Date());

  return Buffer.from(await pdf.save());
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ bookId: string; fileName: string }> },
) {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) return errorResponse("UNAUTHORIZED", 401);

  const { bookId, fileName } = await params;
  if (!/^[a-z0-9-]{20,40}$/i.test(bookId) || fileName !== path.basename(fileName)) {
    return errorResponse("NOT_FOUND", 404);
  }

  const [user, book] = await Promise.all([
    prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        phone: true,
        firstName: true,
        lastName: true,
        isActive: true,
        isAdmin: true,
        permissions: true,
      },
    }),
    prisma.books.findUnique({
      where: { id: bookId },
      select: {
        id: true,
        title: true,
        courseId: true,
        filePath: true,
        status: true,
        isVisible: true,
      },
    }),
  ]);

  if (!user) return errorResponse("UNAUTHORIZED", 401);
  if (!book) return errorResponse("NOT_FOUND", 404);

  const ipAddress = getRequestIp(request);
  const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  const banned = await prisma.bannedUsers.findUnique({
    where: { phone: user.phone },
    select: { id: true, reason: true },
  });

  if (!user.isActive || banned) {
    const failureCode = banned ? "ACCOUNT_BANNED" : "ACCOUNT_INACTIVE";
    const download = await prisma.bookDownload.create({
      data: {
        userId: user.id,
        bookId: book.id,
        fileName,
        ipAddress,
        userAgent,
        status: "blocked",
        failureCode,
        completedAt: new Date(),
      },
      select: { id: true },
    });

    after(() =>
      logEvent("BOOK_DOWNLOAD_BLOCKED", {
        downloadId: download.id,
        userId: user.id,
        phone: user.phone,
        bookId: book.id,
        bookTitle: book.title,
        reason: failureCode,
      }),
    );

    return errorResponse(banned ? "ACCOUNT_BANNED" : "ACCOUNT_INACTIVE", 403);
  }

  const hasAdminPermission =
    user.isAdmin ||
    PermissionSet.fromHex(user.permissions).canAny(["BOOKS_VIEW", "FILES_VIEW"]);

  const courseAccess = hasAdminPermission
    ? true
    : Boolean(
        await prisma.activatedCourses.findFirst({
          where: {
            userId: user.id,
            courseId: book.courseId,
            isActive: true,
            course: { isActive: true },
          },
          select: { id: true },
        }),
      );

  if (!courseAccess) {
    const download = await prisma.bookDownload.create({
      data: {
        userId: user.id,
        bookId: book.id,
        fileName,
        ipAddress,
        userAgent,
        status: "blocked",
        failureCode: "NO_ACCESS",
        completedAt: new Date(),
      },
      select: { id: true },
    });

    after(() =>
      logEvent("BOOK_DOWNLOAD_BLOCKED", {
        downloadId: download.id,
        userId: user.id,
        phone: user.phone,
        bookId: book.id,
        reason: "NO_ACCESS",
      }),
    );

    return errorResponse("NO_ACCESS", 403);
  }

  if (!hasAdminPermission && (!book.isVisible || book.status !== "available")) {
    return errorResponse("BOOK_UNAVAILABLE", 404);
  }

  const extension = path.extname(fileName).toLowerCase();
  const mimeType = MIME_TYPES[extension];
  if (!mimeType) return errorResponse("NOT_FOUND", 404);

  const expected = `/api/files/books/${bookId}/${encodeURIComponent(fileName)}`;
  const protectedRecord = book.filePath === expected;
  const legacyRecord =
    book.filePath.startsWith("/uploads/") && path.basename(book.filePath) === fileName;

  if (!protectedRecord && !legacyRecord) return errorResponse("NOT_FOUND", 404);

  const storedPath = protectedRecord
    ? path.join(process.cwd(), "storage", "books", `${bookId}${extension}`)
    : path.join(process.cwd(), "public", "uploads", path.basename(book.filePath));

  let stat: Awaited<ReturnType<typeof fsp.stat>>;
  try {
    stat = await fsp.stat(storedPath);
    if (!stat.isFile()) return errorResponse("NOT_FOUND", 404);
  } catch {
    return errorResponse("NOT_FOUND", 404);
  }

  const download = await prisma.bookDownload.create({
    data: {
      userId: user.id,
      bookId: book.id,
      fileName,
      ipAddress,
      userAgent,
      status: "preparing",
    },
    select: { id: true, createdAt: true },
  });

  try {
    let body: BodyInit;
    let contentLength = stat.size;

    if (extension === ".pdf") {
      const source = await fsp.readFile(storedPath);
      const personalized = await personalizePdf(source, {
        bookTitle: book.title,
        downloadId: download.id,
        userId: user.id,
        phone: user.phone,
        firstName: user.firstName,
        lastName: user.lastName,
      });
      body = new Uint8Array(personalized);
      contentLength = personalized.byteLength;
    } else {
      body = Readable.toWeb(fs.createReadStream(storedPath)) as ReadableStream;
    }

    await prisma.bookDownload.update({
      where: { id: download.id },
      data: { status: "success", completedAt: new Date(), failureCode: null },
    });

    after(() =>
      logEvent("BOOK_DOWNLOADED", {
        downloadId: download.id,
        userId: user.id,
        studentPhone: user.phone,
        studentName: studentDisplayName(user.firstName, user.lastName),
        bookId: book.id,
        bookTitle: book.title,
        fileName,
        personalizedPdf: extension === ".pdf",
        requestedAt: download.createdAt.toISOString(),
        ip: ipAddress,
        userAgent,
      }),
    );

    return new NextResponse(body, {
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(contentLength),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Ghasham-Download-Id": download.id,
      },
    });
  } catch (error) {
    await prisma.bookDownload.update({
      where: { id: download.id },
      data: {
        status: "failed",
        failureCode: "DOWNLOAD_PREPARATION_FAILED",
        completedAt: new Date(),
      },
    });

    after(() =>
      logEvent("BOOK_DOWNLOAD_FAILED", {
        downloadId: download.id,
        userId: user.id,
        bookId: book.id,
        bookTitle: book.title,
        fileName,
        error: error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
      }),
    );

    return errorResponse("DOWNLOAD_PREPARATION_FAILED", 500);
  }
}
