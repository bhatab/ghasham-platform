import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import path from "node:path";

import { adminVideoUploadRoot } from "@/lib/admin-video-uploads";
import { getAdminCourseActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(_: Request, { params }: { params: Promise<{ videoId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { videoId } = await params;
  const video = await prisma.lessonVideo.findUnique({ where: { id: videoId }, select: { originalFilePath: true, originalFileName: true, lesson: { select: { section: { select: { curriculum: { select: { courseId: true } } } } } } } });
  if (!video?.originalFilePath || !video.originalFileName) return new NextResponse(null, { status: 404 });
  if (!(await getAdminCourseActor(video.lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return new NextResponse(null, { status: 403 });
  const filePath = path.resolve(video.originalFilePath);
  if (!filePath.startsWith(`${path.resolve(adminVideoUploadRoot)}${path.sep}`)) return new NextResponse(null, { status: 404 });
  const info = await stat(filePath).catch(() => null);
  if (!info?.isFile()) return new NextResponse(null, { status: 404 });
  const fileName = video.originalFileName.replace(/[\r\n"\\]/g, "_");
  return new NextResponse(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(info.size), "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
