import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Legal.refund");
  return { title: t("title") };
}

export default async function RefundPolicyPage() {
  const t = await getTranslations("Legal.refund");
  return <main className="container mx-auto min-h-[60vh] max-w-4xl px-5 py-12"><h1 className="text-3xl font-black">{t("title")}</h1><p className="mt-5 text-base leading-8 text-muted-foreground">{t("comingSoon")}</p></main>;
}
