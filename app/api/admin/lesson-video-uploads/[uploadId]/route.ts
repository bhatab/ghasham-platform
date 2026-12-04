import { open, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { adminVideoUploadRoot, deleteVideoUpload, readVideoUpload, statUploadFileOrNull, uploadVideoPath, writeVideoUpload } from "@/lib/admin-video-uploads";
import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { videoUploadStorageErrorResponse, withVideoUploadStorageErrors } from "@/lib/video-upload-storage-error";

const CHUNK_LIMIT = 8 * 1024 * 1024;
const locks = new Map<string, Promise<void>>();

async function authorize(uploadId: string) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }) };
  const upload = await readVideoUpload(uploadId);
  if (!upload || upload.userId !== user.id) return { response: NextResponse.json({ error: "UPLOAD_NOT_FOUND" }, { status: 404 }) };
  if (upload.freeExplanationLessonId) {
    const actor = await getAdminActor({ permission: "COURSES_EDIT" });
    const freeLesson = await prisma.freeExplanationLesson.findUnique({ where: { id: upload.freeExplanationLessonId }, select: { id: true, title: true } });
    if (!actor || !freeLesson) return { response: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
    return { user, upload, freeLesson };
  }
  const lesson = await prisma.lesson.findUnique({ where: { id: upload.lessonId }, select: { section: { select: { curriculum: { select: { courseId: true } } } } } });
  if (!lesson || !(await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" }))) return { response: NextResponse.json({ error: "FORBIDDEN" }, { status: 403 }) };
  return { user, upload, lesson };
}

async function getUpload(_: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const { uploadId } = await params;
  const context = await authorize(uploadId);
  if ("response" in context) return context.response;
  let upload = context.upload;
  if (upload.state === "processing" && upload.eventId) {
    const apiBase = process.env.OPENCAST_API_URL?.trim();
    const username = process.env.OPENCAST_API_USERNAME;
    const password = process.env.OPENCAST_API_PASSWORD;
    if (apiBase && username && password) {
      const headers = { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`, Accept: "application/json" };
      try {
        const eventUrl = new URL(`api/events/${encodeURIComponent(upload.eventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
        eventUrl.searchParams.set("withpublications", "true");
        const eventResponse = await fetch(eventUrl, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (eventResponse.ok) {
          const event = await eventResponse.json() as Record<string, unknown>;
          const workflowState = String(event.processing_state ?? event.processingState ?? event.workflow_state ?? event.workflowState ?? "").toUpperCase();
          if (["FAILED", "FAILING", "STOPPED"].includes(workflowState)) {
            upload = { ...upload, state: "failed", errorCode: "OPENCAST_PROCESSING_FAILED", updatedAt: new Date().toISOString() };
            await writeVideoUpload(upload);
          } else if (["SUCCEEDED", "SUCCEEDED_WITH_WARNINGS"].includes(workflowState)) {
            const playbackUrl = new URL("search/episode.json", apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
            playbackUrl.searchParams.set("id", upload.eventId);
            playbackUrl.searchParams.set("limit", "1");
            playbackUrl.searchParams.set("sign", "true");
            const mediaResponse = await fetch(playbackUrl, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
            if (mediaResponse.ok) {
              const media = await mediaResponse.json() as unknown;
              const hasPlayback = (value: unknown): boolean => {
                if (!value || typeof value !== "object") return false;
                if (Array.isArray(value)) return value.some(hasPlayback);
                const record = value as Record<string, unknown>;
                for (const [key, child] of Object.entries(record)) {
                  if (["url", "src"].includes(key) && typeof child === "string" && /\.(?:m3u8|mpd|mp4)(?:[?#]|$)/i.test(child)) return true;
                  if (hasPlayback(child)) return true;
                }
                return false;
              };
              if (hasPlayback(media)) {
                if (upload.freeExplanationLessonId) {
                  const freeLesson = await prisma.freeExplanationLesson.findUnique({ where: { id: upload.freeExplanationLessonId }, select: { id: true } });
                  if (freeLesson) await prisma.freeExplanationLesson.update({ where: { id: freeLesson.id }, data: { opencastEventId: upload.eventId, status: "ready", originalFilePath: uploadVideoPath(upload.id), originalFileName: upload.fileName } });
                  upload = { ...upload, state: "ready", updatedAt: new Date().toISOString() };
                  await writeVideoUpload(upload);
                } else {
                const existing = await prisma.lessonVideo.findUnique({ where: { lessonId_instructorId: { lessonId: upload.lessonId, instructorId: upload.instructorId } }, select: { opencastEventId: true, originalFilePath: true } });
                const saved = await prisma.lessonVideo.upsert({
                  where: { lessonId_instructorId: { lessonId: upload.lessonId, instructorId: upload.instructorId } },
                  create: { lessonId: upload.lessonId, instructorId: upload.instructorId, youtubeVideoId: null, provider: "opencast", opencastEventId: upload.eventId, status: "ready", processedAt: new Date(), approvedAt: new Date(), originalFilePath: uploadVideoPath(upload.id), originalFileName: upload.fileName, isDefault: false, sortOrder: 10 },
                  update: { provider: "opencast", opencastEventId: upload.eventId, streamingFlavor: null, status: "ready", processedAt: new Date(), approvedAt: new Date(), originalFilePath: uploadVideoPath(upload.id), originalFileName: upload.fileName },
                  select: {
                    id: true,
                    lesson: { select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } },
                  },
                });
                upload = { ...upload, state: "ready", updatedAt: new Date().toISOString() };
                await writeVideoUpload(upload);
                revalidatePath(`/admin/courses/${saved.lesson.section.curriculum.courseId}/explanations/${saved.lesson.section.curriculumId}`);
                revalidatePath(`/admin/courses/${saved.lesson.section.curriculum.courseId}/explanations`);
                const lessonAvailability = await prisma.lessonAvailabilitySubscription.findMany({ where: { lessonId: upload.lessonId, notifiedAt: null }, select: { id: true, userId: true, lesson: { select: { title: true } } } });
                for (const subscription of lessonAvailability) {
                  await prisma.appNotification.upsert({
                    where: { sourceType_sourceId_targetUserId: { sourceType: "lesson-ready", sourceId: upload.lessonId, targetUserId: subscription.userId } },
                    create: { sourceType: "lesson-ready", sourceId: upload.lessonId, targetUserId: subscription.userId, titleAr: "أصبح الدرس متاحاً", titleEn: "Lesson is now available", bodyAr: `تمت إضافة فيديو لدرس ${subscription.lesson.title}.`, bodyEn: `A video is now available for ${subscription.lesson.title}.` },
                    update: {},
                  });
                  await prisma.lessonAvailabilitySubscription.update({ where: { id: subscription.id }, data: { notifiedAt: new Date() } });
                }
                if (existing?.opencastEventId && existing.opencastEventId !== upload.eventId) {
                  const oldEventUrl = new URL(`api/events/${encodeURIComponent(existing.opencastEventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
                  const oldDelete = await fetch(oldEventUrl, { method: "DELETE", headers, cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null);
                  const oldPath = existing.originalFilePath;
                  if (oldDelete && (oldDelete.ok || oldDelete.status === 404) && oldPath?.startsWith(`${adminVideoUploadRoot}/`)) await unlink(oldPath).catch(() => undefined);
                }
                }
              }
            }
          }
        }
      } catch { /* Keep the processing session and retry status synchronization later. */ }
    }
  }
  const file = await statUploadFileOrNull(uploadVideoPath(uploadId));
  // The manifest offset is the last fsync-confirmed byte. A longer partial
  // chunk is rolled back by the next PATCH, so it is never reported as saved.
  return NextResponse.json({ id: upload.id, offset: upload.offset, fileName: upload.fileName, fileSize: upload.fileSize, state: upload.state, eventId: upload.eventId, errorCode: upload.errorCode, chunkSha256: upload.chunkSha256 ?? [], fileBytes: Math.min(file?.size ?? 0, upload.offset) }, { headers: { "Cache-Control": "no-store" } });
}

async function patchUpload(request: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const { uploadId } = await params;
  const context = await authorize(uploadId);
  if ("response" in context) return context.response;
  const { upload } = context;
  if (upload.state !== "uploading") return NextResponse.json({ error: "UPLOAD_NOT_WRITABLE", offset: upload.offset }, { status: 409 });
  const offset = Number(request.headers.get("upload-offset"));
  const declaredLength = Number(request.headers.get("content-length"));
  const expectedChecksum = request.headers.get("upload-checksum") ?? "";
  if (!Number.isSafeInteger(offset) || offset !== upload.offset) return NextResponse.json({ error: "OFFSET_MISMATCH", offset: upload.offset }, { status: 409 });
  if (!Number.isSafeInteger(declaredLength) || declaredLength < 1 || declaredLength > CHUNK_LIMIT || offset + declaredLength > upload.fileSize || !request.body || !/^[a-f0-9]{64}$/i.test(expectedChecksum)) return NextResponse.json({ error: "INVALID_CHUNK" }, { status: 400 });

  const prior = locks.get(uploadId) ?? Promise.resolve();
  let release!: () => void;
  const turn = new Promise<void>((resolve) => { release = resolve; });
  const queued = prior.then(() => turn);
  locks.set(uploadId, queued);
  await prior;
  const fresh = await readVideoUpload(uploadId);
  if (!fresh || fresh.userId !== context.user.id || fresh.state !== "uploading" || fresh.offset !== offset) {
    release();
    if (locks.get(uploadId) === queued) locks.delete(uploadId);
    return NextResponse.json({ error: "OFFSET_MISMATCH", offset: fresh?.offset ?? 0 }, { status: 409 });
  }
  let handle;
  let written = 0;
  const checksum = createHash("sha256");
  try {
    handle = await open(uploadVideoPath(uploadId), "a+", 0o600);
    const actual = (await handle.stat()).size;
    if (actual !== fresh.offset) await handle.truncate(fresh.offset);
    const reader = request.body.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const bytes = Buffer.from(value);
      if (written + bytes.length > declaredLength) throw new Error("CHUNK_TOO_LARGE");
      checksum.update(bytes);
      let localOffset = 0;
      while (localOffset < bytes.length) {
        const result = await handle.write(bytes, localOffset, bytes.length - localOffset, fresh.offset + written + localOffset);
        if (!result.bytesWritten) throw new Error("CHUNK_WRITE_FAILED");
        localOffset += result.bytesWritten;
      }
      written += bytes.length;
    }
    if (written !== declaredLength) throw new Error("CHUNK_LENGTH_MISMATCH");
    if (checksum.digest("hex") !== expectedChecksum.toLowerCase()) throw new Error("CHUNK_CHECKSUM_MISMATCH");
    await handle.sync();
    const updated = { ...fresh, offset: fresh.offset + written, chunkSha256: [...(fresh.chunkSha256 ?? []), expectedChecksum.toLowerCase()], updatedAt: new Date().toISOString() };
    await writeVideoUpload(updated);
    return NextResponse.json({ id: upload.id, offset: updated.offset, fileSize: upload.fileSize, state: updated.state, chunkSha256: updated.chunkSha256 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await handle?.truncate(fresh.offset).catch(() => undefined);
    const storageResponse = videoUploadStorageErrorResponse(error);
    if (storageResponse) return storageResponse;
    return NextResponse.json({ error: "CHUNK_WRITE_FAILED", offset: fresh.offset }, { status: 500 });
  } finally {
    await handle?.close();
    release();
    if (locks.get(uploadId) === queued) locks.delete(uploadId);
  }
}

async function deleteUpload(_: Request, { params }: { params: Promise<{ uploadId: string }> }) {
  const { uploadId } = await params;
  const context = await authorize(uploadId);
  if ("response" in context) return context.response;
  if (context.upload.state === "ready") return NextResponse.json({ error: "VIDEO_ALREADY_SAVED" }, { status: 409 });
  if (["processing", "failed"].includes(context.upload.state) && context.upload.eventId) {
    const apiBase = process.env.OPENCAST_API_URL?.trim();
    const username = process.env.OPENCAST_API_USERNAME;
    const password = process.env.OPENCAST_API_PASSWORD;
    if (!apiBase || !username || !password) return NextResponse.json({ error: "VIDEO_SERVICE_UNAVAILABLE" }, { status: 503 });
    try {
      const endpoint = new URL(`api/events/${encodeURIComponent(context.upload.eventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
      const response = await fetch(endpoint, { method: "DELETE", headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok && response.status !== 404) return NextResponse.json({ error: "OPENCAST_CANCEL_FAILED" }, { status: 502 });
    } catch { return NextResponse.json({ error: "OPENCAST_CANCEL_FAILED" }, { status: 502 }); }
  }
  await deleteVideoUpload(uploadId);
  return new NextResponse(null, { status: 204 });
}

export const GET = withVideoUploadStorageErrors(getUpload);
export const PATCH = withVideoUploadStorageErrors(patchUpload);
export const DELETE = withVideoUploadStorageErrors(deleteUpload);
