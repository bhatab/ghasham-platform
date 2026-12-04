import { randomUUID } from "node:crypto";
import path from "node:path";
import { statfs } from "node:fs/promises";
import { NextResponse } from "next/server";

import { adminVideoUploadRoot, createVideoUpload, deleteVideoUpload, listVideoUploads, type AdminVideoUpload } from "@/lib/admin-video-uploads";
import { getAdminCourseActor } from "@/lib/admin";
import { getAdminActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { withVideoUploadStorageErrors } from "@/lib/video-upload-storage-error";

const MAX_VIDEO_BYTES = 10 * 1024 * 1024 * 1024;
const cleanFileName = (value: unknown) => String(value ?? "video.mp4").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 180) || "video.mp4";

async function createUpload(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 }); }
  const lessonId = String(body.lessonId ?? "");
  const instructorId = String(body.instructorId ?? "");
  const freeExplanationLessonId = String(body.freeExplanationLessonId ?? "");
  const fileName = cleanFileName(body.fileName);
  const fileSize = Number(body.fileSize);
  if ((!freeExplanationLessonId && (!lessonId || !instructorId)) || !Number.isSafeInteger(fileSize) || fileSize < 1 || fileSize > MAX_VIDEO_BYTES || !/\.(mp4|mov|m4v|webm)$/i.test(fileName)) {
    return NextResponse.json({ error: "INVALID_VIDEO" }, { status: 400 });
  }
  if (freeExplanationLessonId) {
    const actor = await getAdminActor({ permission: "COURSES_EDIT" });
    const freeLesson = await prisma.freeExplanationLesson.findUnique({ where: { id: freeExplanationLessonId }, select: { id: true } });
    if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    if (!freeLesson) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 404 });
  } else {
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { id: true, section: { select: { curriculum: { select: { courseId: true, subject: true } } } } } });
    if (!lesson) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 404 });
    const courseId = lesson.section.curriculum.courseId;
    const actor = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
    if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    const instructor = await prisma.instructor.findFirst({ where: { id: instructorId, courseId, subject: lesson.section.curriculum.subject, isActive: true }, select: { id: true } });
    if (!instructor) return NextResponse.json({ error: "INSTRUCTOR_NOT_FOUND" }, { status: 404 });
  }
  const openUploads = await listVideoUploads(freeExplanationLessonId ? `free:${freeExplanationLessonId}` : lessonId, freeExplanationLessonId ? "free" : instructorId, user.id);
  const unfinished = openUploads.find((item) => item.state !== "ready" && item.state !== "failed");
  if (unfinished) return NextResponse.json({ error: "UPLOAD_ALREADY_EXISTS", upload: { id: unfinished.id, offset: unfinished.offset, fileName: unfinished.fileName, fileSize: unfinished.fileSize, state: unfinished.state, eventId: unfinished.eventId } }, { status: 409 });
  await Promise.all(openUploads.filter((item) => item.state === "failed").map((item) => deleteVideoUpload(item.id)));
  try {
    const storage = await statfs(path.dirname(adminVideoUploadRoot));
    const freeBytes = Number(storage.bavail) * Number(storage.bsize);
    if (fileSize + 512 * 1024 * 1024 > freeBytes) return NextResponse.json({ error: "NOT_ENOUGH_DISK_SPACE" }, { status: 507 });
  } catch { return NextResponse.json({ error: "UPLOAD_STORAGE_UNAVAILABLE" }, { status: 503 }); }
  const id = randomUUID();
  const now = new Date().toISOString();
  const manifest: AdminVideoUpload = { id, userId: user.id, lessonId: freeExplanationLessonId ? `free:${freeExplanationLessonId}` : lessonId, instructorId: freeExplanationLessonId ? "free" : instructorId, ...(freeExplanationLessonId ? { freeExplanationLessonId } : {}), fileName, fileSize, offset: 0, chunkSha256: [], state: "uploading", eventId: null, createdAt: now, updatedAt: now };
  await createVideoUpload(manifest);
  return NextResponse.json({ id, offset: 0, chunkSize: 8 * 1024 * 1024, state: "uploading" }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

async function listUploads(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const url = new URL(request.url);
  const lessonId = url.searchParams.get("lessonId") ?? "";
  const instructorId = url.searchParams.get("instructorId") ?? "";
  const freeExplanationLessonId = url.searchParams.get("freeExplanationLessonId") ?? "";
  if (freeExplanationLessonId) {
    const actor = await getAdminActor({ permission: "COURSES_EDIT" });
    if (!actor || !(await prisma.freeExplanationLesson.findUnique({ where: { id: freeExplanationLessonId }, select: { id: true } }))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    const uploads = await listVideoUploads(`free:${freeExplanationLessonId}`, "free", user.id);
    return NextResponse.json({ uploads: uploads.map(({ id, fileName, fileSize, offset, chunkSha256, state, eventId, createdAt }) => ({ id, fileName, fileSize, offset, chunkSha256, state, eventId, createdAt })) }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!lessonId || !instructorId) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { section: { select: { curriculum: { select: { courseId: true } } } } } });
  if (!lesson || !(await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const uploads = await listVideoUploads(lessonId, instructorId, user.id);
  return NextResponse.json({ uploads: uploads.map(({ id, fileName, fileSize, offset, chunkSha256, state, eventId, createdAt }) => ({ id, fileName, fileSize, offset, chunkSha256, state, eventId, createdAt })) }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withVideoUploadStorageErrors(createUpload);
export const GET = withVideoUploadStorageErrors(listUploads);
