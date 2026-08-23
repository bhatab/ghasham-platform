import { notFound, redirect } from "next/navigation";

import { requireAdminCourseAccess } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("lessonMediaTitle");
}

export default async function LegacyLessonMediaPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  await requireAdminCourseAccess(courseId, { permission: "COURSES_VIEW" });

  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, section: { curriculum: { courseId } } },
    select: { section: { select: { curriculumId: true } } },
  });
  if (!lesson) notFound();

  redirect(`/admin/courses/${courseId}/curricula/${lesson.section.curriculumId}#lesson-${lessonId}`);
}
