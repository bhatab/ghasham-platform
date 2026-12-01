import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import { apiError } from "@/lib/http/api";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return apiError("NO_ACTIVE_COURSE", 403);
  const { questionId } = await params;

  const question = await prisma.practiceQuestion.findFirst({
    where: {
      id: questionId,
      isActive: true,
      lesson: { section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasOnlineTests: true } } },
    },
    select: {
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
  if (!question) return apiError("QUESTION_NOT_FOUND", 404);
  return NextResponse.json({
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
