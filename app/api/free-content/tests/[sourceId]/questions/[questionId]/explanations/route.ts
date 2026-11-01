import { NextResponse } from "next/server";

import { freeQuestionBelongsToSource } from "@/lib/free-tests";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sourceId: string; questionId: string }> },
) {
  const { sourceId, questionId } = await params;
  if (!(await freeQuestionBelongsToSource(sourceId, questionId))) {
    return NextResponse.json({ videos: [] }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const videos = await prisma.practiceQuestionExplanationVideo.findMany({
    where: { questionId, instructor: { isActive: true } },
    orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      youtubeVideoId: true,
      instructorId: true,
      isDefault: true,
      instructor: { select: { name: true } },
    },
  });
  return NextResponse.json(
    {
      videos: videos.map((video) => ({
        id: video.id,
        youtubeVideoId: video.youtubeVideoId,
        instructorId: video.instructorId,
        instructorName: video.instructor.name,
        isDefault: video.isDefault,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
