import { redirect } from "next/navigation";

import { getAdminMetadata } from "@/lib/seo";

export async function generateMetadata() {
  return getAdminMetadata("curriculumLessonsTitle");
}

export default async function LegacyCurriculumLessonsPage({
  params,
}: {
  params: Promise<{ courseId: string; curriculumId: string }>;
}) {
  const { courseId, curriculumId } = await params;
  redirect(`/admin/courses/${courseId}/lessons/${curriculumId}`);
}
