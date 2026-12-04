import { createReadStream } from "node:fs";
import { access, constants } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { NextResponse } from "next/server";
import { readVideoUpload, statUploadFileOrNull, uploadVideoPath } from "@/lib/admin-video-uploads";
import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { withVideoUploadStorageErrors } from "@/lib/video-upload-storage-error";

async function previewUpload(_: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { uploadId } = await params;
  const upload = await readVideoUpload(uploadId);
  if (!upload || upload.userId !== user.id || upload.offset !== upload.fileSize) return new NextResponse(null, { status: 404 });
  if (upload.freeExplanationLessonId) {
    const actor = await getAdminActor({ permission: "COURSES_EDIT" });
    const lesson = await prisma.freeExplanationLesson.findUnique({ where: { id: upload.freeExplanationLessonId }, select: { id: true } });
    if (!actor || !lesson) return new NextResponse(null, { status: 403 });
  } else {
    const lesson = await prisma.lesson.findUnique({ where: { id: upload.lessonId }, select: { section: { select: { curriculum: { select: { courseId: true } } } } } });
    if (!lesson || !(await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return new NextResponse(null, { status: 403 });
  }
  const filePath = uploadVideoPath(uploadId);
  const info = await statUploadFileOrNull(filePath);
  if (!info || info.size !== upload.fileSize) return new NextResponse(null, { status: 404 });
  await access(filePath, constants.R_OK);
  const mime = ({ ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm" } as Record<string, string>)[path.extname(upload.fileName).toLowerCase()] ?? "application/octet-stream";
  const range = _.headers.get("range");
  const headers = new Headers({ "Content-Type": mime, "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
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
  return new NextResponse(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { headers });
}

export const GET = withVideoUploadStorageErrors(previewUpload);
