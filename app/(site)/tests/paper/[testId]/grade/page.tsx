import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import PaperTestGrader from "@/components/tests/PaperTestGrader";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { ensurePaperTestCode } from "@/lib/paper-test-code";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.paperGrader");
  return getPrivatePageMetadata(t("title"));
}

export default async function PaperTestGradePage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [{ testId }, locale] = await Promise.all([params, getLocale()]);
  const ensuredPaperCode = await ensurePaperTestCode(testId, user.id);

  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id, deliveryMode: "paper" },
    select: { id: true, title: true, status: true, questionCount: true, paperGradingMethod: true, paperCode: true, generationMode: true },
  });
  if (!test) notFound();
  if (test.status === "completed") redirect(`/tests/run/${test.id}`);

  const paperCode = test.paperCode ?? ensuredPaperCode;
  if (paperCode === null) throw new Error("PAPER_TEST_CODE_UNAVAILABLE");

  const isMock = test.generationMode === "mock";

  return (
    <PaperTestGrader
      test={{
        id: test.id,
        title: test.title,
        status: test.status,
        questionCount: test.questionCount,
        paperGradingMethod: test.paperGradingMethod,
        paperCode,
        generationMode: test.generationMode,
      }}
      locale={locale}
      omrEnabled
      backHref={isMock ? "/tests/mock" : "/tests/training/history"}
    />
  );
}
