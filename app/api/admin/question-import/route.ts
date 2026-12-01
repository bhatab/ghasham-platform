import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { getAdminCourseActor } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { parseQuestionContent, plainTextFromQuestionContent, questionContentAssetIds } from "@/features/question-content/model/content";
import { testMutationRateLimit } from "@/lib/ratelimit";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_REQUEST_BYTES = 48 * 1024 * 1024;
const MAX_QUESTIONS = 250;

type ImportItem = { prompt?: unknown; options?: unknown; correctOption?: unknown; lessonId?: unknown };

function cleanText(value: string, max: number) {
  return value.normalize("NFKC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return NextResponse.json({ error: "IMPORT_TOO_LARGE" }, { status: 413 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const rate = await testMutationRateLimit.limit(`${user.id}:word-question-import`);
  if (!rate.success) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "INVALID_IMPORT" }, { status: 422 });
  const fallbackLessonId = String(form.get("lessonId") ?? "").slice(0, 191);
  const rawItems = form.get("items");
  if (typeof rawItems !== "string" || rawItems.length > 6_000_000) return NextResponse.json({ error: "INVALID_IMPORT" }, { status: 422 });
  let parsed: unknown;
  try { parsed = JSON.parse(rawItems); } catch { return NextResponse.json({ error: "INVALID_IMPORT" }, { status: 422 }); }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > MAX_QUESTIONS) return NextResponse.json({ error: "INVALID_IMPORT" }, { status: 422 });

  const requestedLessonIds = Array.from(new Set((parsed as ImportItem[]).map((item) => String(item?.lessonId ?? fallbackLessonId).slice(0, 191)).filter(Boolean)));
  if (!requestedLessonIds.length || requestedLessonIds.length > 100) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 422 });
  const lessons = await prisma.lesson.findMany({ where: { id: { in: requestedLessonIds } }, select: { id: true, section: { select: { curriculumId: true, curriculum: { select: { courseId: true } } } } } });
  if (lessons.length !== requestedLessonIds.length) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 404 });
  const lessonMap = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const courseIds = new Set(lessons.map((lesson) => lesson.section.curriculum.courseId));
  if (courseIds.size !== 1) return NextResponse.json({ error: "MIXED_COURSE_IMPORT" }, { status: 422 });
  const courseId = lessons[0]!.section.curriculum.courseId;
  const actor = await getAdminCourseActor(courseId, { permission: "COURSES_EDIT" });
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const items = parsed as ImportItem[];
  const prepared = [] as Array<{ lessonId: string; prompt: string; promptContent: NonNullable<ReturnType<typeof parseQuestionContent>>; options: [string, string, string, string]; optionsContent: [NonNullable<ReturnType<typeof parseQuestionContent>>, NonNullable<ReturnType<typeof parseQuestionContent>>, NonNullable<ReturnType<typeof parseQuestionContent>>, NonNullable<ReturnType<typeof parseQuestionContent>>]; correctOption: number; assets: Array<{ id: string; data: Uint8Array<ArrayBuffer>; mimeType: string; fileName: string; altText: string }> }>;
  const referencedIds = new Set<string>();
  let totalAssetBytes = 0;

  for (const item of items) {
    const lessonId = String(item?.lessonId ?? fallbackLessonId).slice(0, 191);
    if (!lessonMap.has(lessonId)) return NextResponse.json({ error: "LESSON_NOT_FOUND" }, { status: 404 });
    const promptContent = parseQuestionContent(item?.prompt);
    const optionsRaw = Array.isArray(item?.options) ? item.options : [];
    const optionDocs = optionsRaw.map(parseQuestionContent);
    const correctOption = Number(item?.correctOption);
    if (!promptContent || optionDocs.length !== 4 || optionDocs.some((doc) => !doc) || !Number.isInteger(correctOption) || correctOption < 0 || correctOption > 3) {
      return NextResponse.json({ error: "INVALID_QUESTION_CONTENT" }, { status: 422 });
    }
    const rawPromptText = plainTextFromQuestionContent(promptContent);
    const rawOptionTexts = optionDocs.map((doc) => plainTextFromQuestionContent(doc));
    if (rawPromptText.length > 20_000 || rawOptionTexts.some((text) => text.length > 10_000)) return NextResponse.json({ error: "QUESTION_TEXT_TOO_LONG" }, { status: 422 });
    const prompt = cleanText(rawPromptText, 20_000);
    const options = rawOptionTexts.map((text) => cleanText(text, 10_000)) as [string, string, string, string];
    if (!prompt || options.some((text) => !text)) return NextResponse.json({ error: "EMPTY_QUESTION" }, { status: 422 });
    const docs = [promptContent, ...optionDocs] as NonNullable<ReturnType<typeof parseQuestionContent>>[];
    const ids = docs.flatMap(questionContentAssetIds);
    if (ids.length > 30) return NextResponse.json({ error: "TOO_MANY_IMAGES" }, { status: 422 });
    const assets = [] as Array<{ id: string; data: Uint8Array<ArrayBuffer>; mimeType: string; fileName: string; altText: string }>;
    const localIds = new Set<string>();
    for (const id of ids) {
      if (localIds.has(id) || referencedIds.has(id)) return NextResponse.json({ error: "DUPLICATE_IMAGE_REFERENCE" }, { status: 422 });
      localIds.add(id);
      referencedIds.add(id);
      const file = form.get(`asset_${id}`);
      if (!(file instanceof File) || !IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_FILE_BYTES) return NextResponse.json({ error: "INVALID_INLINE_IMAGE" }, { status: 422 });
      totalAssetBytes += file.size;
      if (totalAssetBytes > MAX_REQUEST_BYTES - 1_000_000) return NextResponse.json({ error: "IMPORT_TOO_LARGE" }, { status: 413 });
      assets.push({ id, data: new Uint8Array(await file.arrayBuffer()), mimeType: file.type, fileName: file.name.slice(0, 180), altText: file.name.slice(0, 300) });
    }
    prepared.push({ lessonId, prompt, promptContent, options, optionsContent: optionDocs as typeof prepared[number]["optionsContent"], correctOption, assets });
  }

  const allUploaded = Array.from(form.keys()).filter((key) => key.startsWith("asset_")).map((key) => key.slice(6));
  if (allUploaded.some((id) => !referencedIds.has(id))) return NextResponse.json({ error: "UNUSED_IMAGE_DATA" }, { status: 422 });
  try {
    await prisma.$transaction(async (tx) => {
      const questionIds = prepared.map(() => randomUUID());
      const byLesson = new Map<string, number[]>();
      prepared.forEach((item, index) => byLesson.set(item.lessonId, [...(byLesson.get(item.lessonId) ?? []), index]));
      for (const [lessonId, indices] of byLesson) {
        const lastQuestion = await tx.practiceQuestion.findFirst({ where: { lessonId }, orderBy: [{ sortOrder: "desc" }, { createdAt: "desc" }], select: { sortOrder: true } });
        const firstSortOrder = lastQuestion?.sortOrder ?? 0;
        await tx.practiceQuestion.createMany({
          data: indices.map((index, order) => {
            const item = prepared[index]!;
            return {
              id: questionIds[index], lessonId, authorId: actor.user.id,
              prompt: item.prompt, promptContent: item.promptContent,
              optionA: item.options[0], optionAContent: item.optionsContent[0],
              optionB: item.options[1], optionBContent: item.optionsContent[1],
              optionC: item.options[2], optionCContent: item.optionsContent[2],
              optionD: item.options[3], optionDContent: item.optionsContent[3],
              correctOption: item.correctOption, difficulty: "medium", sortOrder: firstSortOrder + (order + 1) * 10,
            };
          }),
        });
      }
      const assets = prepared.flatMap((item, index) => item.assets.map((asset) => ({ ...asset, questionId: questionIds[index]! })));
      if (assets.length) await tx.practiceQuestionContentAsset.createMany({ data: assets });
    });
  } catch {
    return NextResponse.json({ error: "IMPORT_SAVE_FAILED" }, { status: 500 });
  }

  revalidatePath(`/admin/courses/${courseId}/test-bank`);
  for (const curriculumId of new Set(lessons.map((lesson) => lesson.section.curriculumId))) revalidatePath(`/admin/courses/${courseId}/curricula/${curriculumId}`);
  revalidatePath("/tests/training/new");
  return NextResponse.json({ ok: true, imported: prepared.length }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
