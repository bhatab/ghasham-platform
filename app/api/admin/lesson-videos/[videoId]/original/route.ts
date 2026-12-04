import { createReadStream } from "node:fs";
import { access, constants } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import path from "node:path";

import { adminVideoUploadRoot, statUploadFileOrNull } from "@/lib/admin-video-uploads";
import { getAdminCourseActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { withVideoUploadStorageErrors } from "@/lib/video-upload-storage-error";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function downloadOriginal(request: Request, { params }: { params: Promise<{ videoId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { videoId } = await params;
  const video = await prisma.lessonVideo.findUnique({ where: { id: videoId }, select: { originalFilePath: true, originalFileName: true, lesson: { select: { section: { select: { curriculum: { select: { courseId: true } } } } } } } });
  if (!video?.originalFilePath || !video.originalFileName) return NextResponse.json({ error: "ORIGINAL_NOT_FOUND" }, { status: 404 });
  if (!(await getAdminCourseActor(video.lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const filePath = path.resolve(video.originalFilePath);
  if (!filePath.startsWith(`${path.resolve(adminVideoUploadRoot)}${path.sep}`)) return NextResponse.json({ error: "ORIGINAL_NOT_FOUND" }, { status: 404 });
  const info = await statUploadFileOrNull(filePath);
  if (!info?.isFile()) return NextResponse.json({ error: "ORIGINAL_NOT_FOUND" }, { status: 404 });
  await access(filePath, constants.R_OK);
  const fileName = video.originalFileName.replace(/[\r\n"\\]/g, "_");
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, "_");
  const headers = new Headers({ "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes" });
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    const start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2] || 0));
    const end = match[2] && match[1] ? Math.min(info.size - 1, Number(match[2])) : info.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= info.size || end < start) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    headers.set("Content-Length", String(end - start + 1));
    headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
    return new NextResponse(Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(info.size));
  return new NextResponse(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { status: 200, headers });
}

export const GET = withVideoUploadStorageErrors(downloadOriginal);
