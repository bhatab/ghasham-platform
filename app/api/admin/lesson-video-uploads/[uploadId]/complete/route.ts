import { createReadStream } from "node:fs";
import { access, constants, rename, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Readable } from "node:stream";
import path from "node:path";
import { after, NextResponse } from "next/server";

import { readVideoUpload, statUploadFileOrNull, uploadVideoPath, writeVideoUpload } from "@/lib/admin-video-uploads";
import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { logEvent } from "@/lib/logger";
import { withVideoUploadStorageErrors } from "@/lib/video-upload-storage-error";

export const maxDuration = 3600;
const execFileAsync = promisify(execFile);

async function authorized(uploadId: string) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }) };
  const upload = await readVideoUpload(uploadId);
  if (!upload || upload.userId !== user.id) return { response: NextResponse.json({ error: "UPLOAD_NOT_FOUND" }, { status: 404 }) };
  if (upload.freeExplanationLessonId) {
    const actor = await getAdminActor({ permission: "COURSES_EDIT" });
    const freeLesson = await prisma.freeExplanationLesson.findUnique({ where: { id: upload.freeExplanationLessonId }, select: { id: true, title: true } });
    if (!actor || !freeLesson) return { response: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
    return { user, upload, lesson: freeLesson, instructor: { name: "Ghasham" } };
  }
  const lesson = await prisma.lesson.findUnique({ where: { id: upload.lessonId }, select: { id: true, title: true, section: { select: { curriculumId: true, curriculum: { select: { courseId: true, subject: true } } } } } });
  if (!lesson || !(await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return { response: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
  const instructor = await prisma.instructor.findFirst({ where: { id: upload.instructorId, courseId: lesson.section.curriculum.courseId, subject: lesson.section.curriculum.subject, isActive: true }, select: { id: true, name: true } });
  if (!instructor) return { response: NextResponse.json({ error: "INSTRUCTOR_NOT_FOUND" }, { status: 404 }) };
  return { user, upload, lesson, instructor };
}

function multipartStream(fields: Array<[string, string]>, filePath: string, fileName: string, boundary: string) {
  async function* generate() {
    for (const [name, value] of fields) yield Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
    yield Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="BODY"; filename="${fileName.replace(/["\\\r\n]/g, "_")}"\r\nContent-Type: application/octet-stream\r\n\r\n`);
    for await (const chunk of createReadStream(filePath)) yield chunk;
    yield Buffer.from(`\r\n--${boundary}--\r\n`);
  }
  return generate();
}

async function sendToOpencast(args: { upload: Awaited<ReturnType<typeof readVideoUpload>> & {}; filePath: string; fileName: string; fileSize: number; lessonTitle: string | null; creator: string; apiBase: string; username: string; password: string }) {
  const { upload, filePath, fileName, fileSize, lessonTitle, creator, apiBase, username, password } = args;
  const endpoint = new URL("ingest/addMediaPackage/schedule-and-upload", apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
  const boundary = `----ghasham-${crypto.randomUUID().replaceAll("-", "")}`;
  const fields: Array<[string, string]> = [
    ["title", lessonTitle ?? upload.fileName.replace(/\.[^.]+$/, "").slice(0, 180)],
    ["creator", creator],
    ["identifier", upload.eventId!],
    ["flavor", "presenter/source"],
    ["straightToPublishing", "true"],
  ];
  const prefixBytes = fields.reduce((sum, [name, value]) => sum + Buffer.byteLength(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`), 0)
    + Buffer.byteLength(`--${boundary}\r\nContent-Disposition: form-data; name="BODY"; filename="${fileName.replace(/["\\\r\n]/g, "_")}\"\r\nContent-Type: application/octet-stream\r\n\r\n`)
    + Buffer.byteLength(`\r\n--${boundary}--\r\n`);
  try {
    const streamBody = Readable.toWeb(Readable.from(multipartStream(fields, filePath, fileName, boundary)));
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": String(fileSize + prefixBytes),
        Accept: "application/xml, text/xml",
      },
      body: streamBody as unknown as BodyInit,
      duplex: "half",
      signal: AbortSignal.timeout(60 * 60 * 1000),
      cache: "no-store",
    } as RequestInit & { duplex: "half" });
    const responseText = await response.text();
    if (!response.ok) {
      const detail = responseText.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
      await writeVideoUpload({ ...upload, state: "failed", errorCode: `OPENCAST_INGEST_${response.status}`, errorDetail: detail || `OpenCast returned HTTP ${response.status}`, updatedAt: new Date().toISOString() });
      await logEvent("ADMIN_LESSON_VIDEO_INGEST_FAILED", { uploadId: upload.id, status: response.status, detail });
      return;
    }
    await writeVideoUpload({ ...upload, state: "processing", errorCode: undefined, errorDetail: undefined, updatedAt: new Date().toISOString() });
  } catch (error) {
    const detail = error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 400) : String(error).slice(0, 400);
    await writeVideoUpload({ ...upload, state: "failed", errorCode: "OPENCAST_UNREACHABLE", errorDetail: detail, updatedAt: new Date().toISOString() }).catch(() => undefined);
    await logEvent("ADMIN_LESSON_VIDEO_INGEST_FAILED", { uploadId: upload.id, error: detail }).catch(() => undefined);
  }
}

async function completeUpload(request: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const { uploadId } = await params;
  const context = await authorized(uploadId);
  if ("response" in context) return context.response;
  const { upload, instructor, user } = context;
  const lessonTitle = "lesson" in context ? context.lesson.title : null;
  if (upload.state === "processing" && upload.eventId) return NextResponse.json({ id: upload.id, state: upload.state, eventId: upload.eventId }, { status: 202 });
  if (upload.state !== "uploading" || upload.offset !== upload.fileSize) return NextResponse.json({ error: "UPLOAD_INCOMPLETE", offset: upload.offset, fileSize: upload.fileSize }, { status: 409 });
  const filePath = uploadVideoPath(upload.id);
  const info = await statUploadFileOrNull(filePath);
  if (!info || info.size !== upload.fileSize) return NextResponse.json({ error: "UPLOAD_FILE_MISMATCH" }, { status: 409 });
  await access(filePath, constants.R_OK);
  let body: { cutRange?: { startMs?: unknown; endMs?: unknown } } = {};
  try { body = await request.json() as typeof body; } catch { /* A missing body means no cut. */ }
  let mediaPath = filePath;
  let mediaName = upload.fileName;
  const requested = body.cutRange ?? upload.cutRange;
  if (requested) {
    const startMs = Number(requested.startMs);
    const endMs = Number(requested.endMs);
    if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs < 0 || endMs <= startMs || endMs - startMs < 1000) return NextResponse.json({ error: "INVALID_CUT_RANGE" }, { status: 400 });
    if (upload.cutRange && (upload.cutRange.startMs !== startMs || upload.cutRange.endMs !== endMs)) return NextResponse.json({ error: "CUT_RANGE_LOCKED" }, { status: 409 });
    const outputPath = path.join(path.dirname(filePath), "prepared.mp4");
    const cached = await statUploadFileOrNull(outputPath);
    if (!cached) {
      const temporaryOutput = path.join(path.dirname(filePath), `prepared-${crypto.randomUUID()}.mp4`);
      try {
        const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath], { timeout: 60_000, maxBuffer: 1024 * 1024 });
        const durationMs = Math.round(Number(stdout.trim()) * 1000);
        if (!Number.isFinite(durationMs) || endMs > durationMs) return NextResponse.json({ error: "INVALID_CUT_RANGE" }, { status: 400 });
        await execFileAsync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", (startMs / 1000).toFixed(3), "-i", filePath, "-t", ((endMs - startMs) / 1000).toFixed(3), "-map", "0:v:0", "-map", "0:a?", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-c:a", "aac", "-movflags", "+faststart", temporaryOutput], { timeout: 60 * 60 * 1000, maxBuffer: 8 * 1024 * 1024 });
        await rename(temporaryOutput, outputPath);
      } catch {
        await rm(temporaryOutput, { force: true }).catch(() => undefined);
        return NextResponse.json({ error: "VIDEO_PREPARATION_FAILED", reference: upload.id }, { status: 422 });
      }
    }
    mediaPath = outputPath;
    mediaName = `${upload.fileName.replace(/\.[^.]+$/, "")}-edited.mp4`;
    await writeVideoUpload({ ...upload, cutRange: { startMs, endMs }, updatedAt: new Date().toISOString() });
  }
  const mediaInfo = await statUploadFileOrNull(mediaPath);
  if (!mediaInfo) return NextResponse.json({ error: "UPLOAD_FILE_MISMATCH" }, { status: 409 });
  await access(mediaPath, constants.R_OK);
  const apiBase = process.env.OPENCAST_API_URL?.trim();
  const username = process.env.OPENCAST_API_USERNAME;
  const password = process.env.OPENCAST_API_PASSWORD;
  if (!apiBase || !username || !password) return NextResponse.json({ error: "VIDEO_SERVICE_UNAVAILABLE" }, { status: 503 });
  const eventId = upload.eventId ?? crypto.randomUUID();
  if (!upload.eventId) await writeVideoUpload({ ...upload, eventId, updatedAt: new Date().toISOString() });
  else {
    // A lost response must not create a second OpenCast event. The fixed event
    // identifier is checked before retrying a previously ambiguous ingest.
    try {
      const knownEvent = new URL(`api/events/${encodeURIComponent(eventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
      const check = await fetch(knownEvent, { headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (check.ok) {
        const updated = { ...upload, eventId, state: "processing" as const, updatedAt: new Date().toISOString() };
        await writeVideoUpload(updated);
        return NextResponse.json({ id: upload.id, state: "processing", eventId }, { status: 202 });
      }
      if (check.status !== 404) return NextResponse.json({ error: "VIDEO_SERVICE_UNAVAILABLE", reference: upload.id }, { status: 503 });
    } catch { return NextResponse.json({ error: "VIDEO_SERVICE_UNAVAILABLE", reference: upload.id }, { status: 503 }); }
  }
  const queued = { ...upload, eventId, state: "processing" as const, updatedAt: new Date().toISOString() };
  await writeVideoUpload(queued);
  after(() => sendToOpencast({ upload: queued, filePath: mediaPath, fileName: mediaName, fileSize: mediaInfo.size, lessonTitle, creator: [user.firstName, user.lastName].filter(Boolean).join(" ") || instructor.name, apiBase, username, password }));
  return NextResponse.json({ id: upload.id, state: "processing", eventId }, { status: 202, headers: { "Cache-Control": "no-store" } });
}

export const POST = withVideoUploadStorageErrors(completeUpload);
