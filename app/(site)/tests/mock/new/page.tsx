import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import TestBuilder from "@/components/tests/TestBuilder";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getSelectedCourseForPage } from "@/lib/courses";
import { getNextMockTitle } from "@/lib/mock-tests";
import prisma from "@/lib/prisma";
import { normalizeSubjectKeys } from "@/lib/training-tests";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep");
  return getPrivatePageMetadata(t("builder.mockTitle"));
}

export default async function NewMockTestPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/tests/mock");

  const [course, previousTests, paperTitle, electronicTitle] = await Promise.all([
    prisma.availableCourses.findUnique({
      where: { id: selectedCourse.id },
      select: { mockTestCurriculumGroupId: true },
    }),
    prisma.trainingTest.findMany({
      where: {
        userId: user.id,
        courseId: selectedCourse.id,
        generationMode: "mock",
        status: "completed",
        retryRootTestId: null,
      },
      orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
      take: 30,
      select: { id: true, title: true, deliveryMode: true, questionCount: true, status: true, selectedSubjects: true, completedAt: true, createdAt: true },
    }),
    getNextMockTitle(user.id, selectedCourse.id, "paper", user.preferredLocale),
    getNextMockTitle(user.id, selectedCourse.id, "electronic", user.preferredLocale),
  ]);

  return (
    <TestBuilder
      mode="mock"
      defaultTitles={{ paper: paperTitle, electronic: electronicTitle }}
      sourceConfigured={Boolean(course?.mockTestCurriculumGroupId)}
      previousTests={previousTests.map((test) => ({
        id: test.id,
        title: test.title,
        questionCount: test.questionCount,
        deliveryMode: test.deliveryMode as "electronic" | "paper",
        status: test.status as "completed",
        subjects: normalizeSubjectKeys(test.selectedSubjects),
        date: (test.completedAt ?? test.createdAt).toISOString(),
      }))}
    />
  );
}
