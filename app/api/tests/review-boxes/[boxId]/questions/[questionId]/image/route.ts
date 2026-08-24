import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ boxId: string; questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { boxId, questionId } = await params;

  const item = await prisma.reviewBoxQuestion.findFirst({
    where: { reviewBoxId: boxId, questionId, reviewBox: { userId: user.id } },
    select: { question: { select: { imageData: true, imageMimeType: true } } },
  });
  if (!item?.question.imageData || !item.question.imageMimeType) return new NextResponse(null, { status: 404 });

  return new NextResponse(item.question.imageData, {
    headers: {
      "Content-Type": item.question.imageMimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
