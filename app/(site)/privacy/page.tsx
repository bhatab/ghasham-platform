import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LegalPage } from "@/components/legal/LegalPage";
import { getPageMetadata } from "@/lib/seo";

type LegalSection = { title: string; paragraphs?: string[]; bullets?: string[] };

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "privacy", path: "/privacy" });
}

export default async function PrivacyPage() {
  const t = await getTranslations("Legal.privacy");
  return <LegalPage title={t("title")} intro={t("intro")} updatedAt={t("updatedAt")} sections={t.raw("sections") as LegalSection[]} contactLabel={t("contactLabel")} contentsLabel={t("contentsLabel")} />;
}
