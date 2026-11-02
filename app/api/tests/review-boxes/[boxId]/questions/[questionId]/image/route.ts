import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { privateImageResponse } from "@/lib/http/private-image";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ boxId: string; questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { boxId, questionId } = await params;

  const item = await prisma.reviewBoxQuestion.findFirst({
    where: { reviewBoxId: boxId, questionId, reviewBox: { userId: user.id } },
    select: { question: { select: { imageData: true, imageMimeType: true } } },
  });
  return privateImageResponse(item?.question);
}
