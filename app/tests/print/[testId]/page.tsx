import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import PaperTestPrint from "@/components/tests/PaperTestPrint";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { ensurePaperTestCode } from "@/lib/paper-test-code";
import { normalizeSubjectKeys, safeChoiceOrder } from "@/lib/training-tests";

export async function generateMetadata({ params }: { params: Promise<{ testId: string }> }) {
  const [{ testId }, t] = await Promise.all([params, getTranslations("TestPrep.ui.paperPrint")]);
  const test = await prisma.trainingTest.findUnique({ where: { id: testId }, select: { title: true } });
  return getPrivatePageMetadata(test?.title ?? t("paperTest"));
}

export default async function PaperTestPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ testId: string }>;
  searchParams: Promise<{
    download?: string;
    render?: string;
    serverPdf?: string;
  }>;
}) {
  const user = await getCurrentUser();
  const locale = await getLocale();
  const t = await getTranslations("TestPrep");
  if (!user) redirect("/login");

  const [{ testId }, query] = await Promise.all([params, searchParams]);

  // This route is now an internal Chromium render template only.
  // Users always download the generated PDF directly.
  if (query.serverPdf !== "1") {
    redirect(
      `/api/tests/paper/${testId}/pdf`,
    );
  }

  const ensuredPaperCode = await ensurePaperTestCode(testId, user.id);

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id },
    select: {
      id: true,
      title: true,
      deliveryMode: true,
      questionCount: true,
      paperCode: true,
      generationMode: true,
      durationSeconds: true,
      selectedSubjects: true,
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

  const paperCode = test.paperCode ?? ensuredPaperCode;
  if (paperCode === null) throw new Error("PAPER_TEST_CODE_UNAVAILABLE");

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

  return (
    <PaperTestPrint
      locale={locale}
      renderOnly={query.render === "1"}
      autoDownload={query.download === "1"}
      test={{
        id: test.id,
        title: test.title,
        questionCount: test.questionCount,
        paperCode,
        generationMode: test.generationMode,
        durationSeconds: test.durationSeconds,
        subjectNames,
        studentName: [user.firstName, user.lastName].filter(Boolean).join(" ") || t("studentFallback"),
        createdAt: test.createdAt.toISOString(),
        questions,
      }}
    />
  );
}
