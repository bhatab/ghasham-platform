import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getAdminCourseActor } from "@/lib/admin";

export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const { assetId } = await params;
  const asset = await prisma.practiceQuestionContentAsset.findUnique({
    where: { id: assetId },
    select: {
      questionId: true,
      data: true,
      mimeType: true,
      question: { select: { lesson: { select: { section: { select: { curriculum: { select: { courseId: true } } } } } } } },
    },
  });
  if (!asset) return new Response(null, { status: 404 });
  const courseId = asset.question.lesson.section.curriculum.courseId;
  const [adminAccess, courseAccess, testAccess, reviewAccess] = await Promise.all([
    getAdminCourseActor(courseId, { permission: "COURSES_VIEW" }),
    prisma.activatedCourses.findFirst({ where: { userId: user.id, courseId, isActive: true }, select: { id: true } }),
    prisma.trainingTestQuestion.findFirst({ where: { questionId: asset.questionId, test: { userId: user.id } }, select: { id: true } }),
    prisma.reviewBoxQuestion.findFirst({ where: { questionId: asset.questionId, reviewBox: { userId: user.id } }, select: { id: true } }),
  ]);
  if (!adminAccess && !courseAccess && !testAccess && !reviewAccess) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
