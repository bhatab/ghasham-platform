import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";

import { after, NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PermissionSet } from "@/lib/permissions";
import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf", ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8", ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ bookId: string; fileName: string }> }) {
  const sessionUser = await getCurrentUser();
  if (!sessionUser) return new NextResponse("Unauthorized", { status: 401 });
  const { bookId, fileName } = await params;
  if (!/^[a-z0-9-]{20,40}$/i.test(bookId) || fileName !== path.basename(fileName)) return new NextResponse("Not found", { status: 404 });

  const [user, book] = await Promise.all([
    prisma.user.findUnique({ where: { id: sessionUser.id }, select: { id: true, phone: true, firstName: true, lastName: true, isActive: true, isAdmin: true, permissions: true } }),
    prisma.books.findUnique({ where: { id: bookId }, select: { id: true, title: true, courseId: true, filePath: true, status: true, isVisible: true } }),
  ]);
  if (!user?.isActive || !book) return new NextResponse("Not found", { status: 404 });

  const hasAdminPermission = user.isAdmin || PermissionSet.fromHex(user.permissions).canAny(["BOOKS_VIEW", "FILES_VIEW"]);
  const courseAccess = user.isAdmin
    ? { id: "full-admin" }
    : await prisma.activatedCourses.findFirst({
        where: { userId: user.id, courseId: book.courseId, isActive: true, course: { isActive: true } },
        select: { id: true },
      });

  if (!courseAccess) return new NextResponse("Forbidden", { status: 403 });
  if (!hasAdminPermission && (!book.isVisible || book.status !== "available")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const extension = path.extname(fileName).toLowerCase();
  const mimeType = MIME_TYPES[extension];
  if (!mimeType) return new NextResponse("Not found", { status: 404 });
  const expected = `/api/files/books/${bookId}/${encodeURIComponent(fileName)}`;
  const protectedRecord = book.filePath === expected;
  const legacyRecord = book.filePath.startsWith("/uploads/") && path.basename(book.filePath) === fileName;
  if (!protectedRecord && !legacyRecord) return new NextResponse("Not found", { status: 404 });

  const storedPath = protectedRecord ? path.join(process.cwd(), "storage", "books", `${bookId}${extension}`) : path.join(process.cwd(), "public", "uploads", path.basename(book.filePath));
  try {
    const stat = await fsp.stat(storedPath);
    if (!stat.isFile()) throw new Error("not a file");
    const downloadedAt = new Date().toISOString();
    after(async () => {
      await logEvent("BOOK_DOWNLOADED", {
        userId: user.id,
        studentPhone: user.phone,
        studentName: [user.firstName, user.lastName].filter(Boolean).join(" "),
        bookId,
        bookTitle: book.title,
        fileName,
        downloadedAt,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      });
    });
    const stream = Readable.toWeb(fs.createReadStream(storedPath)) as ReadableStream;
    return new NextResponse(stream, { headers: {
      "Content-Type": mimeType,
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    }});
  } catch { return new NextResponse("Not found", { status: 404 }); }
}
