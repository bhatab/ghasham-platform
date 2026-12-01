import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { findEquivalentLessonIds } from "@/lib/lesson-question-source";
import { apiError } from "@/lib/http/api";
import prisma from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);

  const lessonId = (request.nextUrl.searchParams.get("lessonId") ?? "").trim();
  const number = Math.max(1, Math.min(5000, Math.trunc(Number(request.nextUrl.searchParams.get("number") ?? 1))));
  if (!lessonId || !Number.isFinite(number)) return apiError("INVALID_REQUEST", 422);

  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true } } },
    select: { id: true },
  });
  if (!lesson) return apiError("LESSON_NOT_FOUND", 404);

  const equivalentIds = await findEquivalentLessonIds(lesson.id, selectedCourse.id);
  for (const candidateId of equivalentIds) {
    const count = await prisma.practiceQuestion.count({ where: { lessonId: candidateId, isActive: true } });
    if (count < number) continue;
    const question = await prisma.practiceQuestion.findFirst({
      where: { lessonId: candidateId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      skip: number - 1,
      select: {
        id: true,
        prompt: true,
        explanationVideos: {
            where: {
              instructor: { isActive: true },
              OR: [
                { youtubeVideoId: { not: null } },
                { lessonVideo: { is: { provider: "opencast", status: "ready", approvedAt: { not: null }, opencastEventId: { not: null } } } },
              ],
            },
          orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            youtubeVideoId: true,
              startSeconds: true,
              endSeconds: true,
              lessonVideoId: true,
              lessonVideo: { select: { provider: true, durationSeconds: true } },
            instructorId: true,
            isDefault: true,
            instructor: { select: { name: true } },
          },
        },
      },
    });
    if (!question) continue;
    return NextResponse.json({
      question: { id: question.id, prompt: question.prompt, number },
      videos: question.explanationVideos.map((video) => ({
        id: video.id,
        youtubeVideoId: video.youtubeVideoId,
        provider: video.lessonVideoId ? (video.lessonVideo?.provider ?? "opencast") : "youtube",
        mediaVideoId: video.lessonVideoId,
        durationSeconds: video.lessonVideo?.durationSeconds ?? null,
        startSeconds: video.startSeconds,
        endSeconds: video.endSeconds,
        instructorId: video.instructorId,
        instructorName: video.instructor.name,
        isDefault: video.isDefault,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  }

  return apiError("QUESTION_NUMBER_NOT_FOUND", 404);
}
