import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { apiError } from "@/lib/http/api";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ testId: string; questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return apiError("UNAUTHORIZED", 401);
  const { testId, questionId } = await params;

  const item = await prisma.trainingTestQuestion.findFirst({
    where: { testId, questionId, test: { userId: user.id, generationMode: { not: "mock" } } },
    select: {
      question: {
        select: {
          explanationVideos: {
            where: { instructor: { isActive: true } },
            orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              youtubeVideoId: true,
              instructorId: true,
              isDefault: true,
              instructor: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  if (!item) return apiError("QUESTION_NOT_FOUND", 404);

  const videos = item.question.explanationVideos.map((video) => ({
    id: video.id,
    youtubeVideoId: video.youtubeVideoId,
    instructorId: video.instructorId,
    instructorName: video.instructor.name,
    isDefault: video.isDefault,
  }));

  return NextResponse.json({ videos }, { headers: { "Cache-Control": "no-store" } });
}
