import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BookOpenCheck, GraduationCap, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { siteConfig } from "@/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Footer");
  return { title: t("about") };
}

export default async function AboutPage() {
  const t = await getTranslations("Footer");
  return <main className="container mx-auto min-h-[60vh] max-w-5xl px-5 py-12 lg:px-8">
    <header className="overflow-hidden rounded-3xl border border-brand/15 bg-gradient-to-br from-brand/10 via-card to-card p-7 sm:p-10">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand text-white"><GraduationCap className="size-6"/></span>
      <h1 className="mt-5 text-3xl font-black sm:text-4xl">{t("about")}</h1>
      <h2 className="mt-3 text-xl font-black text-brand sm:text-2xl">{t("aboutHeading")}</h2>
      <p className="mt-4 max-w-3xl text-sm leading-8 text-muted-foreground sm:text-base">{t("aboutIntro")}</p>
    </header>
    <div className="mt-6 grid gap-4 md:grid-cols-2">
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm"><BookOpenCheck className="size-6 text-brand"/><h2 className="mt-4 text-lg font-black">{t("aboutMaterialsTitle")}</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">{t("aboutMaterials")}</p></section>
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm"><GraduationCap className="size-6 text-brand"/><h2 className="mt-4 text-lg font-black">{t("aboutMethodTitle")}</h2><p className="mt-2 text-sm leading-7 text-muted-foreground">{t("aboutMethod")}</p></section>
    </div>
    <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-brand/15 bg-brand/5 p-5 sm:flex-row sm:items-center sm:px-6"><p className="text-sm leading-7 text-muted-foreground">{t("aboutShopNote")}</p><Link href={siteConfig.storeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand-hover"><ShoppingBag className="size-4"/>{t("shopCta")}</Link></div>
  </main>;
}
