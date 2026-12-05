import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import MockTestsDashboard from "@/components/tests/MockTestsDashboard";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.mockDashboard");
  return getPrivatePageMetadata(t("title"));
}

export default async function MockTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");

  const course = await prisma.availableCourses.findUnique({ where: { id: selectedCourse.id }, select: { mockTestCurriculumGroupId: true } });
  return <MockTestsDashboard userId={user.id} mockGroupId={course?.mockTestCurriculumGroupId ?? null} />;
}
