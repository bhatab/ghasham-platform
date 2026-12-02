import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalPage } from "@/components/legal/LegalPage";

type LegalSection = { title: string; paragraphs?: string[]; bullets?: string[] };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal.refund");
  return { title: t("title") };
}

export default async function RefundPolicyPage() {
  const t = await getTranslations("Legal.refund");
  return <LegalPage title={t("title")} intro={t("intro")} updatedAt={t("updatedAt")} sections={t.raw("sections") as LegalSection[]} contactLabel={t("contactLabel")} contentsLabel={t("contentsLabel")} />;
}
