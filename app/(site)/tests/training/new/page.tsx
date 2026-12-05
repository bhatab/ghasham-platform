import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import TestBuilder from "@/components/tests/TestBuilder";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourseForPage } from "@/lib/courses";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { getTestPrepContentGroups } from "@/lib/test-prep";
import { finalizeExpiredTrainingTests, normalizeSubjectKeys } from "@/lib/training-tests";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const [{ source }, t] = await Promise.all([searchParams, getTranslations("TestPrep")]);
  return getPrivatePageMetadata(source === "review-boxes" ? t("ui.builder.reviewBuilderTitle") : t("builder.title"));
}

export default async function NewTrainingTestPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { selectedCourse } = await getSelectedCourseForPage(user);
  await finalizeExpiredTrainingTests(user.id, selectedCourse?.id ?? null);
  const { source } = await searchParams;

  if (source === "review-boxes") {
    const boxes = selectedCourse
      ? await prisma.reviewBox.findMany({
          where: { userId: user.id },
          orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
          take: 100,
          select: {
            id: true,
            name: true,
            items: {
              where: {
                question: {
                  isActive: true,
                  lesson: { section: { curriculum: { courseId: selectedCourse.id } } },
                },
              },
              select: { questionId: true },
            },
          },
        })
      : [];

    return (
      <TestBuilder
        mode="review_boxes"
        reviewBoxesSource={{
          backHref: "/tests/training/review-boxes",
          boxes: boxes.map((box) => ({
            id: box.id,
            name: box.name,
            questionCount: box.items.length,
            questionIds: box.items.map((item) => item.questionId),
          })),
        }}
      />
    );
  }

  const [contents, previousTests] = await Promise.all([
    getTestPrepContentGroups(selectedCourse?.id ?? null),
    selectedCourse
      ? prisma.trainingTest.findMany({
          where: {
            userId: user.id,
            courseId: selectedCourse.id,
            generationMode: { not: "mock" },
            status: "completed",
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
        status: test.status as "completed",
        subjects: normalizeSubjectKeys(test.selectedSubjects),
        date: (test.completedAt ?? test.createdAt).toISOString(),
      }))}
    />
  );
}
