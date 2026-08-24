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

  const tests = await prisma.trainingTest.findMany({
    where: {
      userId: user.id,
      ...(selectedCourse ? { courseId: selectedCourse.id } : {}),
    },
    orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true,
      title: true,
      status: true,
      generationMode: true,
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
  });

  return (
    <TrainingTestsDashboard
      initialTests={tests.map((test) => ({
        ...test,
        status: test.status as "active" | "completed" | "abandoned",
        subjects: normalizeSubjectKeys(test.selectedSubjects),
        lastActivityAt: test.lastActivityAt.toISOString(),
        completedAt: test.completedAt?.toISOString() ?? null,
        expiresAt: test.expiresAt?.toISOString() ?? null,
        createdAt: test.createdAt.toISOString(),
      }))}
    />
  );
}
