"use server";

import { revalidatePath } from "next/cache";
import { unlink } from "node:fs/promises";
import path from "node:path";

import { BookSubject, type BookSubject as BookSubjectValue } from "@/app/generated/prisma/enums";
import { getAdminActor, getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { telegramApi, telegramTokenFromEncrypted } from "@/lib/telegram";
import { adminVideoUploadRoot } from "@/lib/admin-video-uploads";
import { normalizePhoneE164 } from "@/lib/utils";

function cleanName(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function parseSubject(value: FormDataEntryValue | null): BookSubjectValue | null {
  const subject = String(value ?? "");
  return Object.values(BookSubject).includes(subject as BookSubjectValue) ? (subject as BookSubjectValue) : null;
}

function refreshCourseLessonAdmin(courseId: string, curriculumId?: string) {
  revalidatePath(`/admin/courses/${courseId}/instructors`);
  revalidatePath(`/admin/courses/${courseId}/questions`);
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  revalidatePath(`/admin/courses/${courseId}/explanations`);
  if (curriculumId) {
    revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
    revalidatePath(`/admin/courses/${courseId}/explanations/${curriculumId}`);
  }
  revalidatePath("/lessons");
  revalidatePath("/admin/teachers");
  revalidatePath("/teacher");
}

export async function createInstructor(formData: FormData): Promise<void> {
  const courseId = String(formData.get("courseId") ?? "");
  const name = cleanName(formData.get("name"));
  const subject = parseSubject(formData.get("subject"));
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  const phone = phoneRaw ? normalizePhoneE164(phoneRaw) : null;
  const guard = courseId ? await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" }) : null;
  if (!guard || !name || !subject || (phoneRaw && !phone)) return;

  if (phone) {
    const linked = await prisma.instructor.findFirst({ where: { phone }, select: { name: true } });
    if (linked && linked.name !== name) return;
    const sameAssignment = await prisma.instructor.findFirst({ where: { phone, courseId, subject }, select: { name: true } });
    if (sameAssignment && sameAssignment.name !== name) return;
  }
  const existing = await prisma.instructor.findFirst({ where: { courseId, name, subject }, select: { id: true, phone: true } });
  if (existing) {
    if (existing.phone && existing.phone !== phone) return;
    await prisma.instructor.update({ where: { id: existing.id }, data: { subject, phone, isActive: true } });
    refreshCourseLessonAdmin(courseId);
    return;
  }

  const last = await prisma.instructor.findFirst({
    where: { courseId, subject },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  await prisma.instructor.create({
    data: { courseId, subject, name, phone, sortOrder: (last?.sortOrder ?? 0) + 10 },
  });
  refreshCourseLessonAdmin(courseId);
}

export async function renameInstructor(formData: FormData): Promise<void> {
  const instructorId = String(formData.get("instructorId") ?? "");
  const instructor = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { courseId: true } });
  if (!instructor) return;
  const guard = await getAdminCourseActor(instructor.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.instructor.update({
    where: { id: instructorId },
    data: { isActive: String(formData.get("isActive") ?? "") === "true" },
  });
  refreshCourseLessonAdmin(instructor.courseId);
}

export async function deleteInstructor(formData: FormData): Promise<void> {
  const instructorId = String(formData.get("instructorId") ?? "");
  const instructor = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { courseId: true } });
  if (!instructor) return;
  const guard = await getAdminCourseActor(instructor.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.instructor.delete({ where: { id: instructorId } });
  refreshCourseLessonAdmin(instructor.courseId);
}

export async function setInstructorActive(formData: FormData): Promise<void> {
  const instructorId = String(formData.get("instructorId") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  const instructor = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { courseId: true } });
  if (!instructor) return;
  const guard = await getAdminCourseActor(instructor.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.instructor.update({ where: { id: instructorId }, data: { isActive: active } });
  refreshCourseLessonAdmin(instructor.courseId);
}

async function getLessonAdminContext(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      section: { select: { curriculumId: true, curriculum: { select: { courseId: true, subject: true } } } },
    },
  });
  if (!lesson) return null;
  const guard = await getAdminCourseActor(lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  return guard ? { lesson, guard } : null;
}

async function getOpenCastWorkflowStatus(eventId: string): Promise<"processing" | "failed" | "waiting_approval" | null> {
  const apiBase = process.env.OPENCAST_API_URL?.trim();
  const username = process.env.OPENCAST_API_USERNAME;
  const password = process.env.OPENCAST_API_PASSWORD;
  if (!apiBase || !username || !password) return null;

  let endpoint: URL;
  try {
    endpoint = new URL(`api/events/${encodeURIComponent(eventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
  } catch { return null; }
  endpoint.searchParams.set("withpublications", "true");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(endpoint, {
      headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`, Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const event = await response.json() as {
      workflow_state?: unknown;
      workflowState?: unknown;
      processing_state?: unknown;
      processingState?: unknown;
      publication_status?: unknown;
      publicationStatus?: unknown;
    };
    // OpenCast's Events API exposes `processing_state` (workflow_state is
    // also used as a sort/filter name in some API versions).
    const state = String(event.processing_state ?? event.processingState ?? event.workflow_state ?? event.workflowState ?? "").toUpperCase();
    if (["SUCCEEDED", "SUCCEEDED_WITH_WARNINGS"].includes(state)) return "waiting_approval";
    if (["FAILED", "FAILING", "STOPPED"].includes(state)) return "failed";
    if (["RUNNING", "INSTANTIATED", "PAUSED"].includes(state)) return "processing";
    // Some deployments expose publication state even when no workflow state
    // is included. A public publication is sufficient to move the video to
    // review, but never directly to student-visible `ready`.
    const publicationStatus = event.publication_status ?? event.publicationStatus;
    if (Array.isArray(publicationStatus) && publicationStatus.some((publication) =>
      typeof publication === "string" && publication.trim() && publication.toLowerCase() !== "internal"
    )) return "waiting_approval";
    return null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}

export async function saveOpenCastLessonVideo(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const instructorId = String(formData.get("instructorId") ?? "");
  const eventId = String(formData.get("opencastEventId") ?? "").trim();
  const submissionId = String(formData.get("submissionId") ?? "");
  const context = await getLessonAdminContext(lessonId);
  if (!context || !instructorId || !/^[a-zA-Z0-9_-]{1,191}$/.test(eventId)) return;
  const instructor = await prisma.instructor.findFirst({
    where: { id: instructorId, courseId: context.lesson.section.curriculum.courseId, subject: context.lesson.section.curriculum.subject, isActive: true },
    select: { id: true },
  });
  if (!instructor) return;
  const existingCount = await prisma.lessonVideo.count({ where: { lessonId } });
  const existingVideo = await prisma.lessonVideo.findUnique({
    where: { lessonId_instructorId: { lessonId, instructorId } },
    select: { provider: true, opencastEventId: true, status: true, processedAt: true, approvedAt: true },
  });
  const workflowStatus = await getOpenCastWorkflowStatus(eventId);
  const sameEvent = existingVideo?.provider === "opencast" && existingVideo.opencastEventId === eventId;
  const nextStatus = workflowStatus ?? (sameEvent ? existingVideo?.status ?? "uploaded" : "uploaded");
  await prisma.$transaction(async (tx) => {
    await tx.lessonVideo.upsert({
      where: { lessonId_instructorId: { lessonId, instructorId } },
      create: { lessonId, instructorId, youtubeVideoId: null, provider: "opencast", opencastEventId: eventId, status: workflowStatus ?? "uploaded", processedAt: workflowStatus === "waiting_approval" ? new Date() : null, approvedAt: null, isDefault: false, sortOrder: (existingCount + 1) * 10 },
      update: {
        provider: "opencast",
        opencastEventId: eventId,
        streamingFlavor: null,
        durationSeconds: null,
        ...((workflowStatus || !sameEvent) ? {
          status: nextStatus,
          processedAt: workflowStatus === "waiting_approval" ? new Date() : null,
          approvedAt: null,
        } : {}),
        isDefault: false,
      },
    });
    if (submissionId) await tx.telegramTeacherSubmission.updateMany({ where: { id: submissionId, lessonId, status: "pending" }, data: { status: "approved", rejectionReason: null } });
  });
  refreshCourseLessonAdmin(context.lesson.section.curriculum.courseId, context.lesson.section.curriculumId);
}

export async function syncOpenCastLessonVideoStatus(formData: FormData): Promise<void> {
  const videoId = String(formData.get("videoId") ?? "");
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: { provider: true, status: true, opencastEventId: true, lesson: { select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } } },
  });
  if (!video || video.provider !== "opencast" || !video.opencastEventId || video.status === "ready") return;
  const courseId = video.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  const workflowStatus = await getOpenCastWorkflowStatus(video.opencastEventId);
  if (!workflowStatus) return;
  await prisma.lessonVideo.updateMany({
    where: { id: videoId, provider: "opencast", opencastEventId: video.opencastEventId, status: { in: ["uploaded", "processing", "failed", "waiting_approval"] } },
    data: { status: workflowStatus, ...(workflowStatus === "waiting_approval" ? { processedAt: new Date(), approvedAt: null } : {}) },
  });
  refreshCourseLessonAdmin(courseId, video.lesson.section.curriculumId);
}

export async function approveOpenCastLessonVideo(formData: FormData): Promise<void> {
  const videoId = String(formData.get("videoId") ?? "");
  const video = await prisma.lessonVideo.findUnique({
    where: { id: videoId },
    select: { provider: true, status: true, opencastEventId: true, lesson: { select: { id: true, section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } } },
  });
  if (!video || video.provider !== "opencast" || video.status !== "waiting_approval" || !video.opencastEventId) return;
  const courseId = video.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.lessonVideo.updateMany({ where: { id: videoId, provider: "opencast", status: "waiting_approval", opencastEventId: video.opencastEventId }, data: { status: "ready", approvedAt: new Date() } });
  refreshCourseLessonAdmin(courseId, video.lesson.section.curriculumId);
}

export async function rejectTeacherExplanation(formData: FormData): Promise<void> {
  const submissionId = String(formData.get("submissionId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!submissionId || !reason) return;
  const submission = await prisma.telegramTeacherSubmission.findUnique({
    where: { id: submissionId },
    select: { id: true, status: true, botId: true, lesson: { select: { title: true, section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } }, identity: { select: { telegramUserId: true } }, bot: { select: { tokenEncrypted: true } } },
  });
  if (!submission || submission.status !== "pending") return;
  const guard = await getAdminCourseActor(submission.lesson.section.curriculum.courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  await prisma.telegramTeacherSubmission.update({ where: { id: submission.id }, data: { status: "rejected", rejectionReason: reason } });
  const token = telegramTokenFromEncrypted(submission.bot.tokenEncrypted);
  if (token && submission.identity.telegramUserId) {
    await telegramApi(token, "sendMessage", { chat_id: submission.identity.telegramUserId, text: `تم رفض شرح درس «${submission.lesson.title}».\nالسبب: ${reason}` }).catch(() => undefined);
  }
  refreshCourseLessonAdmin(submission.lesson.section.curriculum.courseId, submission.lesson.section.curriculumId);
}

export async function deleteLessonVideo(formData: FormData): Promise<void> {
  const videoId = String(formData.get("videoId") ?? "");
  const video = await prisma.lessonVideo.findUnique({ where: { id: videoId }, select: { provider: true, opencastEventId: true, originalFilePath: true, lesson: { select: { section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } } } });
  if (!video) return;
  const courseId = video.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!guard) return;
  if (video.provider === "opencast" && video.opencastEventId) {
    const apiBase = process.env.OPENCAST_API_URL?.trim();
    const username = process.env.OPENCAST_API_USERNAME;
    const password = process.env.OPENCAST_API_PASSWORD;
    if (!apiBase || !username || !password) return;
    try {
      const endpoint = new URL(`api/events/${encodeURIComponent(video.opencastEventId)}`, apiBase.endsWith("/") ? apiBase : `${apiBase}/`);
      const response = await fetch(endpoint, { method: "DELETE", headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok && response.status !== 404) return;
    } catch { return; }
  }
  await prisma.lessonVideo.delete({ where: { id: videoId } });
  if (video.originalFilePath && path.resolve(video.originalFilePath).startsWith(`${path.resolve(adminVideoUploadRoot)}${path.sep}`)) {
    await unlink(video.originalFilePath).catch(() => undefined);
  }
  refreshCourseLessonAdmin(courseId, video.lesson.section.curriculumId);
}

async function getQuestionAdminContext(questionId: string) {
  const question = await prisma.lessonQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, lesson: { select: { section: { select: { curriculum: { select: { courseId: true } } } } } } },
  });
  if (!question) return null;
  const courseId = question.lesson.section.curriculum.courseId;
  const guard = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  return guard ? { question, guard, courseId } : null;
}

export async function answerLessonQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const content = String(formData.get("content") ?? "").trim().slice(0, 2500);
  const context = await getQuestionAdminContext(questionId);
  if (!context || !content) return;

  await prisma.lessonQuestionAnswer.upsert({
    where: { questionId },
    create: { questionId, authorId: context.guard.user.id, content },
    update: { authorId: context.guard.user.id, content },
  });
  refreshCourseLessonAdmin(context.courseId);
}

export async function setLessonQuestionVisibility(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const visible = String(formData.get("visible") ?? "") === "true";
  const context = await getQuestionAdminContext(questionId);
  if (!context) return;
  await prisma.lessonQuestion.update({ where: { id: questionId }, data: { isVisible: visible } });
  refreshCourseLessonAdmin(context.courseId);
}

export async function deleteLessonQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionAdminContext(questionId);
  if (!context) return;
  await prisma.lessonQuestion.delete({ where: { id: questionId } });
  refreshCourseLessonAdmin(context.courseId);
}

export async function updateTeacherIdentity(formData: FormData): Promise<void> {
  const actor = await getAdminActor({ isRootAdmin: true });
  if (!actor) return;
  const instructorId = String(formData.get("instructorId") ?? "");
  const name = cleanName(formData.get("name"));
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  const phone = phoneRaw ? normalizePhoneE164(phoneRaw) : null;
  if (!name || (phoneRaw && !phone)) return;
  const leader = await prisma.instructor.findUnique({ where: { id: instructorId }, select: { id: true, phone: true } });
  if (!leader) return;
  const where = leader.phone ? { phone: leader.phone } : { id: leader.id };
  const assignments = await prisma.instructor.findMany({ where, select: { id: true, courseId: true, subject: true } });
  if (phone && await prisma.instructor.count({ where: { phone, id: { notIn: assignments.map((item) => item.id) } } })) return;
  for (const assignment of assignments) {
    if (await prisma.instructor.count({ where: { courseId: assignment.courseId, subject: assignment.subject, name, id: { notIn: assignments.map((item) => item.id) } } })) return;
  }
  await prisma.$transaction(async (tx) => {
    for (const assignment of assignments) {
      await tx.instructor.update({ where: { id: assignment.id }, data: { name, phone } });
    }
  });
  for (const assignment of assignments) refreshCourseLessonAdmin(assignment.courseId);
  revalidatePath("/admin/teachers");
  revalidatePath(`/admin/teachers/${instructorId}`);
  revalidatePath("/teacher");
}
