import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ questionId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { selectedCourse } = await getSelectedCourse(user);
  if (!selectedCourse) return NextResponse.json({ error: "NO_ACTIVE_COURSE" }, { status: 403 });
  const { questionId } = await params;

  const question = await prisma.practiceQuestion.findFirst({
    where: {
      id: questionId,
      isActive: true,
      lesson: { section: { curriculum: { courseId: selectedCourse.id, isVisible: true, hasLessons: true, hasOnlineTests: true } } },
    },
    select: { imageData: true, imageMimeType: true },
  });
  if (!question?.imageData || !question.imageMimeType) return new NextResponse(null, { status: 404 });
  return new NextResponse(question.imageData, {
    headers: { "Content-Type": question.imageMimeType, "Cache-Control": "private, max-age=3600" },
  });
}
