"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { StoreProductView } from "@/components/store/Storefront";

const subjects = ["math", "physics", "chemistry", "biology"] as const;

export function StoreProductTabs({ products, locale }: { products: StoreProductView[]; locale: string }) {
  const t = useTranslations("StoreProductDetails");
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? "");
  const product = products.find((entry) => entry.id === selectedId) ?? products[0];
  if (!product) return null;
  const money = (halalas: number) => new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", { style: "currency", currency: "SAR" }).format(halalas / 100);
  const hasSamples = product.samples.length > 0;
  const moveTab = (key: string) => {
    const current = products.findIndex((entry) => entry.id === product.id);
    const direction = key === "ArrowRight" ? (locale === "ar" ? -1 : 1) : key === "ArrowLeft" ? (locale === "ar" ? 1 : -1) : 0;
    const index = key === "Home" ? 0 : key === "End" ? products.length - 1 : (current + direction + products.length) % products.length;
    const next = products[index];
    if (next) { setSelectedId(next.id); document.getElementById(`store-tab-${next.id}`)?.focus(); }
  };

  return <div className="space-y-6">
    <div role="tablist" aria-label={t("courses")} className="flex gap-2 overflow-x-auto pb-2">
      {products.map((entry) => <button key={entry.id} id={`store-tab-${entry.id}`} role="tab" tabIndex={entry.id === product.id ? 0 : -1} aria-selected={entry.id === product.id} aria-controls="store-product-panel" type="button" onClick={() => setSelectedId(entry.id)} onKeyDown={(event) => { if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) { event.preventDefault(); moveTab(event.key); } }} className={`shrink-0 rounded-xl border px-5 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-brand ${entry.id === product.id ? "border-brand bg-brand text-white" : "border-border bg-card"}`}>{entry.title}</button>)}
    </div>
    <article id="store-product-panel" role="tabpanel" aria-labelledby={`store-tab-${product.id}`} className="space-y-6 rounded-3xl border border-border bg-card p-5 sm:p-8">
      <div className="grid gap-6 md:grid-cols-[minmax(0,16rem)_1fr] md:items-center">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-brand/10">{product.cover ? <Image src={product.cover} alt={product.title} fill unoptimized sizes="256px" className="object-cover" /> : <div className="grid h-full place-items-center text-4xl font-black text-brand">{product.title}</div>}</div>
        <div><h3 className="text-2xl font-black">{product.title}</h3>{product.subtitle && <p className="mt-2 font-bold text-muted-foreground">{product.subtitle}</p>}{product.description && <p className="mt-3 text-sm leading-7 text-muted-foreground">{product.description}</p>}<p className="mt-4 text-sm font-bold">{t("bookSummary", { planned: product.books.length, available: product.bookCount })}</p></div>
      </div>
      <section><h4 className="text-lg font-black">{t("books")}</h4><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{subjects.map((subject) => <div key={subject} className="rounded-2xl border border-border bg-muted/20 p-4"><h5 className="font-black">{t(subject)}</h5><ul className="mt-3 space-y-2 text-sm">{product.books.filter((book) => book.subject === subject).map((book, index) => <li key={`${book.title}-${index}`} className="rounded-lg bg-card p-2"><span className="font-bold">{book.title}</span><span className={`mt-1 block text-xs ${book.available ? "text-success" : "text-muted-foreground"}`}>{t(book.available ? "available" : "comingSoon")}</span></li>)}{!product.books.some((book) => book.subject === subject) && <li className="text-muted-foreground">{t("noTitles")}</li>}</ul></div>)}</div><p className="mt-3 text-xs leading-6 text-muted-foreground">{t("bookNotice")}</p></section>
      <section><h4 className="text-lg font-black">{t("teachers", { count: product.instructors.length })}</h4><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{subjects.map((subject) => { const teachers = product.instructors.filter((teacher) => teacher.subject === subject); return <div key={subject} className="rounded-xl border border-border p-3"><h5 className="font-bold">{t(subject)}</h5><p className="mt-2 text-sm text-muted-foreground">{teachers.length ? teachers.map((teacher) => teacher.name).join(locale === "ar" ? "، " : ", ") : t("noTeachers")}</p></div>; })}</div></section>
      {(product.features.length > 0 || product.tools.length > 0 || product.onlineTests) && <section><h4 className="text-lg font-black">{t("features")}</h4><ul className="mt-3 grid gap-2 sm:grid-cols-2">{product.tools.map((tool) => <li key={tool} className="rounded-xl border border-border p-3 text-sm font-bold">{t(tool as "weighted-grade" | "study-timer" | "unit-converter" | "periodic-table")}</li>)}{product.onlineTests && <li className="rounded-xl border border-border p-3 text-sm font-bold">{t("onlineTests")}</li>}{product.features.filter(Boolean).map((feature, index) => <li key={`${feature}-${index}`} className="rounded-xl border border-border p-3 text-sm font-bold">{feature}</li>)}</ul></section>}
      {product.accessMessage && <p className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm">{product.accessMessage}</p>}
      {hasSamples && <section id="store-product-previews"><h4 className="text-lg font-black">{t("previews")}</h4><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{product.samples.map((sample) => <a key={sample.id} href={`/api/store/samples/${sample.id}`} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-xl border border-border text-sm font-bold text-brand">{sample.cover && <Image src={sample.cover} alt="" width={180} height={180} unoptimized className="aspect-square w-full object-cover" />}<span className="block p-3">{sample.title} · {t("previewPages", { count: sample.pageLimit })}</span></a>)}</div></section>}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5"><div className="me-auto">{product.compareAtHalalas && product.compareAtHalalas > product.priceHalalas && <del className="block text-xs text-muted-foreground">{money(product.compareAtHalalas)}</del>}<strong className="text-xl text-brand">{money(product.priceHalalas)}</strong></div>{hasSamples ? <a href="#store-product-previews" className="rounded-xl border border-border px-4 py-3 text-sm font-bold">{t("previews")}</a> : <button type="button" disabled title={t("noPreviews")} className="rounded-xl border border-border px-4 py-3 text-sm font-bold opacity-50">{t("previews")}</button>}<Link href={`/store/${encodeURIComponent(product.shortCode)}/checkout`} className="rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white">{t("buy")}</Link></div>
    </article>
  </div>;
}
