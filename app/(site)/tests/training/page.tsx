import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import TrainingTestsDashboard from "@/components/tests/TrainingTestsDashboard";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import { getSelectedCourseForPage } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { getStudentAnalytics } from "@/lib/student-analytics";
import { reviewBoxDisplayName } from "@/lib/automatic-error-box";
import { finalizeExpiredTrainingTests, normalizeSubjectKeys } from "@/lib/training-tests";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep");
  return getPrivatePageMetadata(t("dashboard.title"));
}

export default async function TrainingTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourseForPage(user);
  if (!selectedCourse) redirect("/my-content");
  await finalizeExpiredTrainingTests(user.id, selectedCourse.id);
  const locale = await getLocale();

  const [tests, reviewBoxes, analytics] = await Promise.all([
    prisma.trainingTest.findMany({
      where: {
        userId: user.id,
        generationMode: { not: "mock" },
        retryRootTestId: null,
        courseId: selectedCourse.id,
        status: { in: ["active", "completed"] },
      },
      orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
      take: 100,
      select: {
        id: true,
        title: true,
        status: true,
        generationMode: true,
        deliveryMode: true,
        selectedSubjects: true,
        questionCount: true,
        currentPosition: true,
        answeredCount: true,
        correctCount: true,
        wrongCount: true,
        flaggedCount: true,
        scorePercent: true,
        lastActivityAt: true,
        completedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    }),
    prisma.reviewBox.findMany({
      where: { userId: user.id },
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
      take: 3,
      select: { id: true, name: true, _count: { select: { items: true } } },
    }),
    getStudentAnalytics(user.id, selectedCourse.id),
  ]);

  return (
    <TrainingTestsDashboard
      userId={user.id}
      analyticsSummary={{
        completedTests: analytics.completedTests,
        accuracy: analytics.accuracy,
        scoreTrend: analytics.scoreTrend,
        repeatedMistakeCount: analytics.repeatedMistakes.length,
        topRepeatedSubject: analytics.topRepeatedSubject,
        topRepeatedLesson: analytics.topRepeatedLesson,
      }}
      initialReviewBoxes={reviewBoxes.map((box) => ({ id: box.id, name: reviewBoxDisplayName(box.name, locale), questionCount: box._count.items }))}
      initialTests={tests.map((test) => ({
        ...test,
        status: test.status as "active" | "completed",
        subjects: normalizeSubjectKeys(test.selectedSubjects),
        lastActivityAt: test.lastActivityAt.toISOString(),
        completedAt: test.completedAt?.toISOString() ?? null,
        expiresAt: test.expiresAt?.toISOString() ?? null,
        createdAt: test.createdAt.toISOString(),
      }))}
    />
  );
}
