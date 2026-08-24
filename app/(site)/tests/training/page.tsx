import { redirect } from "next/navigation";

import TrainingTestsDashboard from "@/components/tests/TrainingTestsDashboard";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { finalizeExpiredTrainingTests, normalizeSubjectKeys } from "@/lib/training-tests";

export default async function TrainingTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourse(user);
  await finalizeExpiredTrainingTests(user.id, selectedCourse?.id ?? null);

  const [tests, reviewBoxes] = await Promise.all([
    prisma.trainingTest.findMany({
      where: {
        userId: user.id,
        retryRootTestId: null,
        ...(selectedCourse ? { courseId: selectedCourse.id } : {}),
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
  ]);

  return (
    <TrainingTestsDashboard
      initialReviewBoxes={reviewBoxes.map((box) => ({ id: box.id, name: box.name, questionCount: box._count.items }))}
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
