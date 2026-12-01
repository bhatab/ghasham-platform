"use server";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { parseYoutubeVideoId } from "@/lib/youtube";
import { parseQuestionContent, questionContentAssetIds, questionContentFromText, replaceQuestionContentAssetIds, type QuestionContentDocument } from "@/features/question-content/model/content";
import { randomUUID } from "node:crypto";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CONTENT_FIELDS = ["prompt", "optionA", "optionB", "optionC", "optionD"] as const;

function cleanText(value: FormDataEntryValue | null, max = 20_000) {
  return String(value ?? "").trim().slice(0, max);
}

function parseCorrectOption(value: FormDataEntryValue | null) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 3 ? parsed : null;
}

function parseDifficulty(value: FormDataEntryValue | null): "easy" | "medium" | "hard" {
  const difficulty = String(value ?? "medium");
  return difficulty === "easy" || difficulty === "hard" ? difficulty : "medium";
}

function questionContent(formData: FormData, field: string, text: string) {
  const raw = formData.get(`${field}Content`);
  if (typeof raw === "string" && raw.length <= 120_000) {
    try {
      const parsed = parseQuestionContent(JSON.parse(raw));
      if (parsed) return parsed;
    } catch { /* fall back to converting the compatible text field */ }
  }
  return questionContentFromText(text);
}

type ContentAssetData = { id: string; data: Uint8Array<ArrayBuffer>; mimeType: string; fileName: string; altText: string };

async function inlineContent(formData: FormData, values: Record<(typeof CONTENT_FIELDS)[number], string>, existingAssetIds: Set<string> = new Set()) {
  const docs = {} as Record<(typeof CONTENT_FIELDS)[number], QuestionContentDocument>;
  const assets: ContentAssetData[] = [];
  const seen = new Set<string>();
  for (const field of CONTENT_FIELDS) {
    const doc = questionContent(formData, field, values[field]);
    docs[field] = doc;
    const rawIds = formData.get(`${field}InlineAssetIds`);
    let ids: unknown = [];
    try { ids = typeof rawIds === "string" ? JSON.parse(rawIds) : []; } catch { return null; }
    if (!Array.isArray(ids) || ids.length > 30) return null;
    for (const rawId of ids) {
      if (typeof rawId !== "string" || !/^[a-zA-Z0-9_-]{1,191}$/.test(rawId) || seen.has(rawId)) return null;
      seen.add(rawId);
      const file = formData.get(`inlineAsset_${rawId}`);
      if (!(file instanceof File) || !IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) return null;
      if (assets.reduce((sum, asset) => sum + asset.data.byteLength, file.size) > 12 * 1024 * 1024) return null;
      assets.push({ id: rawId, data: new Uint8Array(await file.arrayBuffer()), mimeType: file.type, fileName: file.name.slice(0, 180), altText: file.name.slice(0, 300) });
    }
  }
  const allowed = new Set([...existingAssetIds, ...assets.map((asset) => asset.id)]);
  for (const doc of Object.values(docs)) if (questionContentAssetIds(doc).some((assetId) => !allowed.has(assetId))) return null;
  return { docs, assets };
}

async function teacherExplanationPayload(formData: FormData, courseId: string, lessonId: string) {
  type Candidate = { instructorId: string; lessonVideoId: string | null; startSeconds: number | null; endSeconds: number | null; youtubeVideoId: string | null };
  const candidates = Array.from(formData.entries()).flatMap<Candidate>(([key, value]) => {
    if (!key.startsWith("teacherVideo_")) return [];
    const instructorId = key.slice("teacherVideo_".length);
    const lessonVideoId = cleanText(formData.get(`teacherLessonVideo_${instructorId}`), 191);
    if (lessonVideoId) {
      const startSeconds = Number(formData.get(`teacherStart_${instructorId}`));
      const endSeconds = Number(formData.get(`teacherEnd_${instructorId}`));
      if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || startSeconds < 0 || endSeconds <= startSeconds) return [];
      return [{ instructorId, lessonVideoId, startSeconds, endSeconds, youtubeVideoId: null }];
    }
    const youtubeVideoId = parseYoutubeVideoId(cleanText(value, 500));
    return instructorId && youtubeVideoId ? [{ instructorId, lessonVideoId: null, startSeconds: null, endSeconds: null, youtubeVideoId }] : [];
  });
  if (!candidates.length) return [];
  const allowed = await prisma.instructor.findMany({
    where: { courseId, isActive: true, id: { in: candidates.map((item) => item.instructorId) } },
    select: { id: true },
  });
  const allowedIds = new Set(allowed.map((item) => item.id));
  const selectedVideos = await prisma.lessonVideo.findMany({
    where: { id: { in: candidates.flatMap((item) => item.lessonVideoId ? [item.lessonVideoId] : []) }, lessonId, provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null } },
    select: { id: true, instructorId: true, durationSeconds: true },
  });
  const videosById = new Map(selectedVideos.map((video) => [video.id, video]));
  return candidates.filter((item) => {
    if (!allowedIds.has(item.instructorId)) return false;
    if (!item.lessonVideoId) return true;
    const video = videosById.get(item.lessonVideoId);
    if (!video || video.instructorId !== item.instructorId) return false;
    return video.durationSeconds === null || (item.endSeconds !== null && item.endSeconds <= video.durationSeconds);
  }).map((item, index) => ({
    ...item,
    isDefault: index === 0,
    sortOrder: index * 10,
  }));
}

async function getLessonContext(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      section: {
        select: {
          curriculumId: true,
          curriculum: { select: { courseId: true } },
        },
      },
    },
  });
  if (!lesson) return null;
  const courseId = lesson.section.curriculum.courseId;
  const access = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  return access ? { lesson, courseId, access } : null;
}

async function getQuestionContext(questionId: string) {
  const question = await prisma.practiceQuestion.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      lessonId: true,
      lesson: {
        select: {
          section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } },
        },
      },
      _count: { select: { testItems: true } },
      contentAssets: { select: { id: true } },
    },
  });
  if (!question) return null;
  const courseId = question.lesson.section.curriculum.courseId;
  const access = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  return access ? { question, courseId, access } : null;
}

function refresh(courseId: string, curriculumId?: string) {
  revalidatePath(`/admin/courses/${courseId}/test-bank`);
  revalidatePath(`/admin/courses/${courseId}/curricula`);
  if (curriculumId) revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
  revalidatePath("/tests/training/new");
}

async function imagePayload(formData: FormData, fieldName = "image") {
  const file = formData.get(fieldName);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_IMAGE_BYTES || !IMAGE_TYPES.has(file.type)) return null;
  return {
    imageData: new Uint8Array(await file.arrayBuffer()),
    imageMimeType: file.type,
    imageFileName: file.name.slice(0, 180),
  };
}

export async function createPracticeQuestion(formData: FormData): Promise<boolean> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const context = await getLessonContext(lessonId);
  if (!context) return false;

  const prompt = cleanText(formData.get("prompt"));
  const options = ["optionA", "optionB", "optionC", "optionD"].map((key) => cleanText(formData.get(key), 10_000));
  const correctOption = parseCorrectOption(formData.get("correctOption"));
  if (!prompt || options.some((option) => !option) || correctOption === null) return false;
  const values = { prompt, optionA: options[0]!, optionB: options[1]!, optionC: options[2]!, optionD: options[3]! };
  const inline = await inlineContent(formData, values);
  if (!inline) return false;

  const last = await prisma.practiceQuestion.findFirst({
    where: { lessonId },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });
  const image = await imagePayload(formData);
  const teacherVideos = await teacherExplanationPayload(formData, context.courseId, lessonId);

  await prisma.practiceQuestion.create({
    data: {
      lessonId,
      authorId: context.access.user.id,
      prompt,
      promptContent: inline.docs.prompt,
      optionA: options[0]!,
      optionAContent: inline.docs.optionA,
      optionB: options[1]!,
      optionBContent: inline.docs.optionB,
      optionC: options[2]!,
      optionCContent: inline.docs.optionC,
      optionD: options[3]!,
      optionDContent: inline.docs.optionD,
      correctOption,
      difficulty: parseDifficulty(formData.get("difficulty")),
      ...(teacherVideos.length ? { explanationVideos: { create: teacherVideos } } : {}),
      sortOrder: (last?.sortOrder ?? 0) + 10,
      ...(image ?? {}),
      ...(inline.assets.length ? { contentAssets: { create: inline.assets } } : {}),
    },
  });
  refresh(context.courseId, context.lesson.section.curriculumId);
  return true;
}

export async function updatePracticeQuestion(formData: FormData): Promise<boolean> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionContext(questionId);
  if (!context) return false;

  const prompt = cleanText(formData.get("prompt"));
  const options = ["optionA", "optionB", "optionC", "optionD"].map((key) => cleanText(formData.get(key), 10_000));
  const correctOption = parseCorrectOption(formData.get("correctOption"));
  if (!prompt || options.some((option) => !option) || correctOption === null) return false;

  const existingVersion = context.question._count.testItems > 0
    ? await prisma.practiceQuestion.findUnique({
        where: { id: questionId },
        select: {
          lessonId: true,
          sortOrder: true,
          versionGroupId: true,
          versionNumber: true,
          imageData: true,
          imageMimeType: true,
          imageFileName: true,
          contentAssets: { select: { id: true, data: true, mimeType: true, fileName: true, altText: true } },
        },
      })
    : null;
  if (context.question._count.testItems > 0 && !existingVersion) return false;

  const values = { prompt, optionA: options[0]!, optionB: options[1]!, optionC: options[2]!, optionD: options[3]! };
  const inline = await inlineContent(formData, values, new Set(context.question.contentAssets.map((asset) => asset.id)));
  if (!inline) return false;

  const image = await imagePayload(formData);
  const removeImage = String(formData.get("removeImage") ?? "") === "true";
  const teacherVideos = await teacherExplanationPayload(formData, context.courseId, context.question.lessonId);
  const sharedData = {
    prompt,
    promptContent: inline.docs.prompt,
    optionA: options[0]!,
    optionAContent: inline.docs.optionA,
    optionB: options[1]!,
    optionBContent: inline.docs.optionB,
    optionC: options[2]!,
    optionCContent: inline.docs.optionC,
    optionD: options[3]!,
    optionDContent: inline.docs.optionD,
    correctOption,
    difficulty: parseDifficulty(formData.get("difficulty")),
  };

  if (context.question._count.testItems > 0) {
    // Version questions that have already appeared in a test. Old attempts keep the exact old row,
    // while future tests see the replacement version.
    const nextImage = removeImage
      ? { imageData: null, imageMimeType: null, imageFileName: null }
      : image ?? {
          imageData: existingVersion!.imageData,
          imageMimeType: existingVersion!.imageMimeType,
          imageFileName: existingVersion!.imageFileName,
        };
    const assetIdMap = new Map((existingVersion?.contentAssets ?? []).map((asset) => [asset.id, randomUUID()]));
    const nextSharedData = {
      ...sharedData,
      promptContent: replaceQuestionContentAssetIds(sharedData.promptContent, assetIdMap),
      optionAContent: replaceQuestionContentAssetIds(sharedData.optionAContent, assetIdMap),
      optionBContent: replaceQuestionContentAssetIds(sharedData.optionBContent, assetIdMap),
      optionCContent: replaceQuestionContentAssetIds(sharedData.optionCContent, assetIdMap),
      optionDContent: replaceQuestionContentAssetIds(sharedData.optionDContent, assetIdMap),
    };
    const copiedAssets = (existingVersion?.contentAssets ?? []).map((asset) => ({ ...asset, id: assetIdMap.get(asset.id)! }));
    await prisma.$transaction(async (tx) => {
      await tx.practiceQuestion.update({ where: { id: questionId }, data: { isActive: false } });
      await tx.practiceQuestion.create({
        data: {
          lessonId: existingVersion!.lessonId,
          authorId: context.access.user.id,
          sortOrder: existingVersion!.sortOrder,
          versionGroupId: existingVersion!.versionGroupId,
          versionNumber: existingVersion!.versionNumber + 1,
          isActive: true,
          ...nextSharedData,
          ...nextImage,
          ...(copiedAssets.length || inline.assets.length ? { contentAssets: { create: [...copiedAssets, ...inline.assets] } } : {}),
          ...(teacherVideos.length ? { explanationVideos: { create: teacherVideos } } : {}),
        },
      });
    });
  } else {
    const referencedAssetIds = Array.from(new Set(Object.values(inline.docs).flatMap(questionContentAssetIds)));
    await prisma.$transaction(async (tx) => {
      await tx.practiceQuestion.update({
        where: { id: questionId },
        data: {
          ...sharedData,
          explanationVideos: { deleteMany: {}, ...(teacherVideos.length ? { create: teacherVideos } : {}) },
          ...(removeImage ? { imageData: null, imageMimeType: null, imageFileName: null } : image ?? {}),
        },
      });
      if (inline.assets.length) await tx.practiceQuestionContentAsset.createMany({ data: inline.assets.map((asset) => ({ ...asset, questionId })) });
      await tx.practiceQuestionContentAsset.deleteMany({ where: { questionId, id: { notIn: referencedAssetIds } } });
    });
  }
  refresh(context.courseId, context.question.lesson.section.curriculumId);
  return true;
}

export async function setPracticeQuestionActive(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionContext(questionId);
  if (!context) return;
  await prisma.practiceQuestion.update({
    where: { id: questionId },
    data: { isActive: String(formData.get("active") ?? "") === "true" },
  });
  refresh(context.courseId, context.question.lesson.section.curriculumId);
}

export async function deletePracticeQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionContext(questionId);
  if (!context) return;

  if (context.question._count.testItems > 0) {
    // Keep historical tests reproducible. Questions already used in a test are retired, never hard-deleted.
    await prisma.practiceQuestion.update({ where: { id: questionId }, data: { isActive: false } });
  } else {
    await prisma.practiceQuestion.delete({ where: { id: questionId } });
  }
  refresh(context.courseId, context.question.lesson.section.curriculumId);
}
