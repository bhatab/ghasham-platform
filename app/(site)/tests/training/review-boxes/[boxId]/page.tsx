import { notFound, redirect } from "next/navigation";

import TrainingReviewBoxQuestions from "@/components/tests/TrainingReviewBoxQuestions";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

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

  return (
    <TrainingReviewBoxQuestions
      boxId={box.id}
      boxName={box.name}
      questions={box.items.map(({ question }) => ({
        id: question.id,
        prompt: question.prompt,
        options: [question.optionA, question.optionB, question.optionC, question.optionD],
        lessonTitle: question.lesson.title,
        sectionTitle: question.lesson.section.title,
        subject: question.lesson.section.curriculum.subject as "math" | "physics" | "chemistry" | "biology",
        imageUrl: question.imageMimeType ? `/api/tests/review-boxes/${box.id}/questions/${question.id}/image` : null,
      }))}
    />
  );
}
