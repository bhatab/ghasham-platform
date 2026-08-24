import { notFound, redirect } from "next/navigation";
import { getLocale } from "next-intl/server";

import PaperTestGrader from "@/components/tests/PaperTestGrader";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/prisma";

export default async function PaperTestGradePage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [{ testId }, locale] = await Promise.all([params, getLocale()]);
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id, deliveryMode: "paper" },
    select: { id: true, title: true, status: true, questionCount: true, paperGradingMethod: true },
  });
  if (!test) notFound();
  if (test.status === "completed") redirect(`/tests/run/${test.id}`);

  return <PaperTestGrader test={test} locale={locale} />;
}
