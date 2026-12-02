import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import TrainingReviewBoxes from "@/components/tests/TrainingReviewBoxes";
import { getCurrentUser } from "@/lib/auth";
import { getPrivatePageMetadata } from "@/lib/seo";
import prisma from "@/lib/prisma";
import { reviewBoxDisplayName } from "@/lib/automatic-error-box";

export async function generateMetadata() {
  const t = await getTranslations("TestPrep.ui.reviewBoxes");
  return getPrivatePageMetadata(t("title"));
}

export default async function TrainingReviewBoxesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const boxes = await prisma.reviewBox.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: { id: true, name: true, updatedAt: true, _count: { select: { items: true } } },
  });
  const locale = await getLocale();

  return <TrainingReviewBoxes initialBoxes={boxes.map((box) => ({ id: box.id, name: reviewBoxDisplayName(box.name, locale), questionCount: box._count.items, updatedAt: box.updatedAt.toISOString() }))} />;
}
