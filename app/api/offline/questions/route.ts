import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { questionContentAssetIds } from "@/features/question-content/model/content";
import prisma from "@/lib/prisma";

const requestSchema = z.object({
  sectionKey: z.string().min(3).max(140),
  curriculumIds: z.array(z.string().min(1).max(191)).min(1).max(20),
  questionIds: z.array(z.string().min(1).max(191)).min(1).max(100),
}).strict();

function toDataUrl(mimeType: string, bytes: Uint8Array) {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}

export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length") ?? 0) > 64_000) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return NextResponse.json({ error: "NO_ACTIVE_COURSE" }, { status: 403 });

  let rawBody: unknown;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 64_000) return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    rawBody = JSON.parse(body);
  } catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 422 });
  const { sectionKey, curriculumIds, questionIds } = parsed.data;
  const uniqueQuestionIds = Array.from(new Set(questionIds));
  const uniqueCurriculumIds = Array.from(new Set(curriculumIds));

  const curricula = await prisma.curriculum.findMany({
    where: {
      id: { in: uniqueCurriculumIds },
      courseId: selectedCourse.id,
      isVisible: true,
      hasLessons: true,
      hasOnlineTests: true,
    },
    select: { id: true, groupId: true, subject: true },
  });
  if (curricula.length !== uniqueCurriculumIds.length) return NextResponse.json({ error: "SECTION_CHANGED" }, { status: 409 });
  const first = curricula[0];
  if (curricula.some((item) => item.subject !== first.subject || item.groupId !== first.groupId) || `${first.subject}|${first.groupId}` !== sectionKey) {
    return NextResponse.json({ error: "SECTION_CHANGED" }, { status: 409 });
  }

  const questions = await prisma.practiceQuestion.findMany({
    where: {
      id: { in: uniqueQuestionIds },
      isActive: true,
      lesson: { isVisibleInTests: true, section: { curriculum: { id: { in: uniqueCurriculumIds }, courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasOnlineTests: true } } },
    },
    orderBy: [{ lesson: { sortOrder: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      prompt: true,
      promptContent: true,
      optionA: true,
      optionAContent: true,
      optionB: true,
      optionBContent: true,
      optionC: true,
      optionCContent: true,
      optionD: true,
      optionDContent: true,
      imageData: true,
      imageMimeType: true,
      updatedAt: true,
      lesson: { select: { id: true, title: true, section: { select: { curriculum: { select: { subject: true } } } } } },
      contentAssets: { select: { id: true, data: true, mimeType: true } },
    },
  });
  if (questions.length !== uniqueQuestionIds.length) return NextResponse.json({ error: "QUESTIONS_CHANGED" }, { status: 409 });

  return NextResponse.json({
    questions: questions.map((question) => {
      const assetIds = new Set([
        ...questionContentAssetIds(question.promptContent),
        ...questionContentAssetIds(question.optionAContent),
        ...questionContentAssetIds(question.optionBContent),
        ...questionContentAssetIds(question.optionCContent),
        ...questionContentAssetIds(question.optionDContent),
      ]);
      const assetUrls = Object.fromEntries(question.contentAssets
        .filter((asset) => assetIds.has(asset.id))
        .map((asset) => [asset.id, toDataUrl(asset.mimeType, asset.data)]));
      return {
        id: question.id,
        lessonId: question.lesson.id,
        lessonTitle: question.lesson.title,
        subject: question.lesson.section.curriculum.subject,
        prompt: question.prompt,
        promptContent: question.promptContent,
        options: [question.optionA, question.optionB, question.optionC, question.optionD],
        optionsContent: [question.optionAContent, question.optionBContent, question.optionCContent, question.optionDContent],
        imageDataUrl: question.imageData && question.imageMimeType ? toDataUrl(question.imageMimeType, question.imageData) : null,
        assetUrls,
        version: question.updatedAt.toISOString(),
      };
    }),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
