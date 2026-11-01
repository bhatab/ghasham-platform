import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import PaperDownloadTab from "@/components/tests/PaperDownloadTab";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.paperDownloadPage");
  return getPrivatePageMetadata(t("title"));
}

export default async function PaperDownloadPage({ params }: { params: Promise<{ testId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { testId } = await params;
  const test = await prisma.trainingTest.findFirst({
    where: { id: testId, userId: user.id, deliveryMode: "paper" },
    select: { id: true, title: true },
  });
  if (!test) notFound();
  return <PaperDownloadTab testId={test.id} title={test.title} />;
}
