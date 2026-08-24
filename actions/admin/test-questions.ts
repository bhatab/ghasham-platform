"use server";

import { revalidatePath } from "next/cache";

import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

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

function parseYoutubeVideoId(value: string) {
  const input = value.trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{6,32}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
    if (url.hostname.includes("youtube.com")) {
      const direct = url.searchParams.get("v");
      if (direct) return direct;
      const parts = url.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => ["embed", "shorts", "live"].includes(part));
      if (marker >= 0) return parts[marker + 1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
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

export async function createPracticeQuestion(formData: FormData): Promise<void> {
  const lessonId = String(formData.get("lessonId") ?? "");
  const context = await getLessonContext(lessonId);
  if (!context) return;

  const prompt = cleanText(formData.get("prompt"));
  const options = ["optionA", "optionB", "optionC", "optionD"].map((key) => cleanText(formData.get(key), 10_000));
  const correctOption = parseCorrectOption(formData.get("correctOption"));
  if (!prompt || options.some((option) => !option) || correctOption === null) return;

  const last = await prisma.practiceQuestion.findFirst({
    where: { lessonId },
    orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }],
    select: { sortOrder: true },
  });
  const image = await imagePayload(formData);
  const youtube = parseYoutubeVideoId(cleanText(formData.get("youtube"), 500));

  await prisma.practiceQuestion.create({
    data: {
      lessonId,
      authorId: context.access.user.id,
      prompt,
      optionA: options[0]!,
      optionB: options[1]!,
      optionC: options[2]!,
      optionD: options[3]!,
      correctOption,
      difficulty: parseDifficulty(formData.get("difficulty")),
      explanationYoutubeVideoId: youtube,
      sortOrder: (last?.sortOrder ?? 0) + 10,
      ...(image ?? {}),
    },
  });
  refresh(context.courseId, context.lesson.section.curriculumId);
}

export async function updatePracticeQuestion(formData: FormData): Promise<void> {
  const questionId = String(formData.get("questionId") ?? "");
  const context = await getQuestionContext(questionId);
  if (!context) return;

  const prompt = cleanText(formData.get("prompt"));
  const options = ["optionA", "optionB", "optionC", "optionD"].map((key) => cleanText(formData.get(key), 10_000));
  const correctOption = parseCorrectOption(formData.get("correctOption"));
  if (!prompt || options.some((option) => !option) || correctOption === null) return;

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
        },
      })
    : null;
  if (context.question._count.testItems > 0 && !existingVersion) return;

  const image = await imagePayload(formData);
  const removeImage = String(formData.get("removeImage") ?? "") === "true";
  const sharedData = {
    prompt,
    optionA: options[0]!,
    optionB: options[1]!,
    optionC: options[2]!,
    optionD: options[3]!,
    correctOption,
    difficulty: parseDifficulty(formData.get("difficulty")),
    explanationYoutubeVideoId: parseYoutubeVideoId(cleanText(formData.get("youtube"), 500)),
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
    await prisma.$transaction([
      prisma.practiceQuestion.update({ where: { id: questionId }, data: { isActive: false } }),
      prisma.practiceQuestion.create({
        data: {
          lessonId: existingVersion!.lessonId,
          authorId: context.access.user.id,
          sortOrder: existingVersion!.sortOrder,
          versionGroupId: existingVersion!.versionGroupId,
          versionNumber: existingVersion!.versionNumber + 1,
          isActive: true,
          ...sharedData,
          ...nextImage,
        },
      }),
    ]);
  } else {
    await prisma.practiceQuestion.update({
      where: { id: questionId },
      data: {
        ...sharedData,
        ...(removeImage ? { imageData: null, imageMimeType: null, imageFileName: null } : image ?? {}),
      },
    });
  }
  refresh(context.courseId, context.question.lesson.section.curriculumId);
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
