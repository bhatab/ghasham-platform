import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Footer");
  return { title: t("about") };
}

export default async function AboutPage() {
  const t = await getTranslations("Footer");
  return <main className="container mx-auto min-h-[60vh] max-w-4xl px-5 py-12"><h1 className="text-3xl font-black">{t("about")}</h1><p className="mt-5 max-w-2xl text-base leading-8 text-muted-foreground">{t("aboutDescription")}</p></main>;
}
