import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import PaperTestPrint from "@/components/tests/PaperTestPrint";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { normalizeSubjectKeys, safeChoiceOrder } from "@/lib/training-tests";

export default async function PaperTestPrintPage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  const locale = await getLocale();
  const t = await getTranslations("TestPrep");
  if (!user) redirect("/login");
  const { testId } = await params;

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      title: true,
      deliveryMode: true,
      questionCount: true,
      selectedSubjects: true,
      selectedLessonCount: true,
      durationSeconds: true,
      createdAt: true,
      items: {
        orderBy: { position: "asc" },
        select: {
          position: true,
          choiceOrder: true,
          question: {
            select: {
              id: true,
              prompt: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              imageMimeType: true,
            },
          },
        },
      },
    },
  });
  if (!test) notFound();
  if (test.deliveryMode !== "paper") redirect(`/tests/run/${test.id}`);

  const subjectNames = normalizeSubjectKeys(test.selectedSubjects).map((subject) => t(`subjects.${subject}`));
  const questions = test.items.map((item) => {
    const canonical = [item.question.optionA, item.question.optionB, item.question.optionC, item.question.optionD];
    const order = safeChoiceOrder(item.choiceOrder);
    return {
      id: item.question.id,
      position: item.position,
      prompt: item.question.prompt,
      options: order.map((index) => canonical[index] ?? ""),
      imageUrl: item.question.imageMimeType ? `/api/tests/training/${test.id}/questions/${item.question.id}/image` : null,
    };
  });

  return <PaperTestPrint locale={locale} test={{
    id: test.id,
    title: test.title,
    questionCount: test.questionCount,
    selectedLessonCount: test.selectedLessonCount,
    subjectNames,
    durationSeconds: test.durationSeconds,
    createdAt: test.createdAt.toISOString(),
    questions,
  }} />;
}
