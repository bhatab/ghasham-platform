import prisma from "@/lib/prisma";

export const AUTOMATIC_ERROR_BOX_KEY = "__ghasham_automatic_errors__";

export function reviewBoxDisplayName(name: string, locale: string) {
  if (name !== AUTOMATIC_ERROR_BOX_KEY) return name;
  return locale.toLowerCase().startsWith("ar") ? "صندوق الأخطاء" : "Mistake Box";
}

export async function addTestMistakesToAutomaticBox(userId: string, testId: string) {
  const wrongAnswers = await prisma.trainingTestAnswer.findMany({
    where: { userId, testId, isCorrect: false },
    select: { questionId: true },
  });
  if (!wrongAnswers.length) return;

  const box = await prisma.reviewBox.upsert({
    where: { userId_name: { userId, name: AUTOMATIC_ERROR_BOX_KEY } },
    create: { userId, name: AUTOMATIC_ERROR_BOX_KEY },
    update: { updatedAt: new Date() },
    select: { id: true },
  });
  await prisma.reviewBoxQuestion.createMany({
    data: wrongAnswers.map(({ questionId }) => ({ reviewBoxId: box.id, questionId })),
    skipDuplicates: true,
  });
  await prisma.reviewBox.update({ where: { id: box.id }, data: { updatedAt: new Date() } });
}
