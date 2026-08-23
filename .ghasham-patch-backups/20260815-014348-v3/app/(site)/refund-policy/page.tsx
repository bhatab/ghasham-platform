import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LegalPage } from "@/components/legal/LegalPage";
import { getPageMetadata } from "@/lib/seo";

type LegalSection = { title: string; paragraphs?: string[]; bullets?: string[] };

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "refund", path: "/refund-policy" });
}

export default async function RefundPolicyPage() {
  const t = await getTranslations("Legal.refund");
  return <LegalPage title={t("title")} intro={t("intro")} updatedAt={t("updatedAt")} sections={t.raw("sections") as LegalSection[]} contactLabel={t("contactLabel")} />;
}
