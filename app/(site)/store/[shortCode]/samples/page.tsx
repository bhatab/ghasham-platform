import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import prisma from "@/lib/prisma";
import { getStoreProductTitle } from "@/lib/store-product-title";

const subjects = ["math", "physics", "chemistry", "biology"] as const;

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function StoreSamplesPage({ params }: { params: Promise<{ shortCode: string }> }) {
  const { shortCode } = await params;
  const title = getStoreProductTitle(shortCode);
  if (!title) notFound();
  const [t, product] = await Promise.all([
    getTranslations("StoreSamples"),
    prisma.storeProduct.findFirst({
      where: { course: { shortCode: shortCode.toUpperCase(), isActive: true }, isPublished: true, OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }] },
      select: { pdfSamples: { where: { isVisible: true }, orderBy: [{ subject: "asc" }, { sortOrder: "asc" }, { id: "asc" }], select: { id: true, title: true, subject: true, pageLimit: true } } },
    }),
  ]);
  if (!product) notFound();
  return <main className="container mx-auto max-w-7xl px-5 py-10 lg:px-8"><Link href="/store" className="text-sm font-bold text-brand">{t("back")}</Link><h1 className="mt-5 text-3xl font-black">{t("title", { course: title })}</h1><div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-4">{subjects.map((subject) => { const samples = product.pdfSamples.filter((sample) => sample.subject === subject); return <section key={subject} className="overflow-hidden rounded-2xl border border-border bg-card"><h2 className="bg-brand p-5 text-xl font-black text-white">{t(subject)}</h2><div className="space-y-2 p-4">{samples.map((sample) => <a key={sample.id} href={`/api/store/samples/${sample.id}`} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-border p-4 text-sm font-bold text-brand">{sample.title}<span className="mt-1 block text-xs text-muted-foreground">{t("pages", { count: sample.pageLimit })}</span></a>)}{!samples.length && <p className="p-4 text-sm text-muted-foreground">{t("emptySubject")}</p>}</div></section>; })}</div></main>;
}
