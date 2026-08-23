import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LegalPage } from "@/components/legal/LegalPage";
import { getPageMetadata } from "@/lib/seo";

type LegalSection = { title: string; paragraphs?: string[]; bullets?: string[] };

export async function generateMetadata(): Promise<Metadata> {
  return getPageMetadata({ page: "terms", path: "/terms" });
}

export default async function TermsPage() {
  const t = await getTranslations("Legal.terms");
  return <LegalPage title={t("title")} intro={t("intro")} updatedAt={t("updatedAt")} sections={t.raw("sections") as LegalSection[]} contactLabel={t("contactLabel")} contentsLabel={t("contentsLabel")} />;
}
