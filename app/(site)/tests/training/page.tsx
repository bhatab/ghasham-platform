import { redirect } from "next/navigation";

import TrainingTestsDashboard from "@/components/tests/TrainingTestsDashboard";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { finalizeExpiredTrainingTests } from "@/lib/training-tests";

export default async function TrainingTestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourse(user);
  await finalizeExpiredTrainingTests(user.id, selectedCourse?.id ?? null);

  const tests = await prisma.trainingTest.findMany({
    where: {
      userId: user.id,
      ...(selectedCourse ? { courseId: selectedCourse.id } : {}),
      status: { in: ["active", "completed"] },
    },
    orderBy: [{ lastActivityAt: "desc" }, { createdAt: "desc" }],
    take: 12,
    select: {
      id: true,
      title: true,
      status: true,
      questionCount: true,
      currentPosition: true,
      correctCount: true,
      scorePercent: true,
      lastActivityAt: true,
      completedAt: true,
      expiresAt: true,
    },
  });

  return (
    <TrainingTestsDashboard
      initialTests={tests.map((test) => ({
        ...test,
        status: test.status as "active" | "completed",
        lastActivityAt: test.lastActivityAt.toISOString(),
        completedAt: test.completedAt?.toISOString() ?? null,
        expiresAt: test.expiresAt?.toISOString() ?? null,
      }))}
    />
  );
}
