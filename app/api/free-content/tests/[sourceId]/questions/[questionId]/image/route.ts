import { NextResponse } from "next/server";

import { freeQuestionBelongsToSource } from "@/lib/free-tests";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sourceId: string; questionId: string }> },
) {
  const { sourceId, questionId } = await params;
  if (!(await freeQuestionBelongsToSource(sourceId, questionId))) return new NextResponse(null, { status: 404 });
  const question = await prisma.practiceQuestion.findUnique({
    where: { id: questionId },
    select: { imageData: true, imageMimeType: true },
  });
  if (!question?.imageData || !question.imageMimeType) return new NextResponse(null, { status: 404 });
  return new NextResponse(question.imageData, {
    headers: {
      "Content-Type": question.imageMimeType,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
