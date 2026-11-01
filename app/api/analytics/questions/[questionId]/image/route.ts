import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const [{ questionId }, { selectedCourse }] = await Promise.all([params, getSelectedCourse(user)]);
  if (!selectedCourse) return new NextResponse(null, { status: 404 });

  const question = await prisma.practiceQuestion.findFirst({
    where: {
      id: questionId,
      lesson: { section: { curriculum: { courseId: selectedCourse.id } } },
    },
    select: { imageData: true, imageMimeType: true },
  });
  if (!question?.imageData || !question.imageMimeType) return new NextResponse(null, { status: 404 });

  return new NextResponse(question.imageData, {
    headers: {
      "Content-Type": question.imageMimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
