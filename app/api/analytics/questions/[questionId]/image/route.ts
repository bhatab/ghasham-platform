import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { privateImageResponse } from "@/lib/http/private-image";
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
  return privateImageResponse(question);
}
