import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import TrainingReviewBoxQuestions from "@/components/tests/TrainingReviewBoxQuestions";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getPrivatePageMetadata } from "@/lib/seo";
import { reviewBoxDisplayName } from "@/lib/automatic-error-box";

export async function generateMetadata({ params }: { params: Promise<{ boxId: string }> }) {
  const user = await getCurrentUser();
  const { boxId } = await params;
  const [box, locale, t] = await Promise.all([
    user ? prisma.reviewBox.findFirst({ where: { id: boxId, userId: user.id }, select: { name: true } }) : null,
    getLocale(),
    getTranslations("TestPrep.ui.reviewBoxes"),
  ]);
  return getPrivatePageMetadata(box ? reviewBoxDisplayName(box.name, locale) : t("title"));
}

export default async function TrainingReviewBoxQuestionsPage({ params }: { params: Promise<{ boxId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { boxId } = await params;

  const box = await prisma.reviewBox.findFirst({
    where: { id: boxId, userId: user.id },
    select: {
      id: true,
      name: true,
      items: {
        orderBy: { createdAt: "desc" },
        take: 1000,
        select: {
          question: {
            select: {
              id: true,
              prompt: true,
              optionA: true,
              optionB: true,
              optionC: true,
              optionD: true,
              correctOption: true,
              imageMimeType: true,
              lesson: {
                select: {
                  title: true,
                  section: { select: { title: true, curriculum: { select: { subject: true } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!box) notFound();
  const locale = await getLocale();

  return (
    <TrainingReviewBoxQuestions
      boxId={box.id}
      boxName={reviewBoxDisplayName(box.name, locale)}
      questions={box.items.map(({ question }) => ({
        id: question.id,
        prompt: question.prompt,
        options: [question.optionA, question.optionB, question.optionC, question.optionD],
        correctOption: question.correctOption,
        lessonTitle: question.lesson.title,
        sectionTitle: question.lesson.section.title,
        subject: question.lesson.section.curriculum.subject as "math" | "physics" | "chemistry" | "biology",
        imageUrl: question.imageMimeType ? `/api/tests/review-boxes/${box.id}/questions/${question.id}/image` : null,
      }))}
    />
  );
}
