import { redirect } from "next/navigation";

import TestBuilder from "@/components/tests/TestBuilder";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import prisma from "@/lib/prisma";
import { getTestPrepContentGroups } from "@/lib/test-prep";
import { finalizeExpiredTrainingTests, normalizeSubjectKeys } from "@/lib/training-tests";

export default async function NewTrainingTestPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourse(user);
  await finalizeExpiredTrainingTests(user.id, selectedCourse?.id ?? null);

  const [contents, previousTests] = await Promise.all([
    getTestPrepContentGroups(selectedCourse?.id ?? null),
    selectedCourse
      ? prisma.trainingTest.findMany({
          where: {
            userId: user.id,
            courseId: selectedCourse.id,
            status: { in: ["completed", "abandoned"] },
          },
          orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
          take: 30,
          select: {
            id: true,
            title: true,
            questionCount: true,
            status: true,
            selectedSubjects: true,
            completedAt: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  return (
    <TestBuilder
      mode="training"
      contents={contents}
      previousTests={previousTests.map((test) => ({
        id: test.id,
        title: test.title,
        questionCount: test.questionCount,
        status: test.status as "completed" | "abandoned",
        subjects: normalizeSubjectKeys(test.selectedSubjects),
        date: (test.completedAt ?? test.createdAt).toISOString(),
      }))}
    />
  );
}
