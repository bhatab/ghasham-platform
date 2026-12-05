"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { ArrowUpRight, Atom, Beaker, BookOpen, Calculator, Check, Dna, GraduationCap, Sparkles } from "lucide-react";
import type { StoreProductView } from "@/components/store/Storefront";
import { StoreReveal } from "@/components/store/StoreMetric";
import { SaudiRiyalIcon } from "@/components/store/SaudiRiyalIcon";

const subjects = [
  { key: "math", icon: Calculator, band: "bg-math", soft: "bg-math/10 text-math", line: "border-math/20" },
  { key: "physics", icon: Atom, band: "bg-physics", soft: "bg-physics/10 text-physics", line: "border-physics/20" },
  { key: "chemistry", icon: Beaker, band: "bg-chemistry", soft: "bg-chemistry/10 text-chemistry", line: "border-chemistry/20" },
  { key: "biology", icon: Dna, band: "bg-biology", soft: "bg-biology/10 text-biology", line: "border-biology/20" },
] as const;

type Subject = (typeof subjects)[number];

function SubjectCard({ subject, names, empty, kind }: { subject: Subject; names: string[]; empty: string; kind: "books" | "teachers" }) {
  const Icon = subject.icon;
  const t = useTranslations("StoreProductDetails");
  return <section className={`overflow-hidden rounded-[1.6rem] border ${subject.line} bg-card shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg`}>
    <div className={`flex flex-col items-center gap-2 ${subject.band} px-4 py-5 text-center text-white`}><Icon className="size-7" aria-hidden="true"/><h5 className="text-lg font-black">{t(subject.key)}</h5></div>
    <ul className="grid gap-2 p-3 sm:p-4">{names.length ? names.map((name, index) => <li key={`${name}-${index}`} className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-border/70 bg-background px-3 py-3 text-center text-sm font-bold leading-6"><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${subject.soft}`}>{kind === "books" ? <BookOpen className="size-4" aria-hidden="true"/> : <GraduationCap className="size-4" aria-hidden="true"/>}</span><span>{name}</span></li>) : <li className="py-5 text-center text-sm text-muted-foreground">{empty}</li>}</ul>
  </section>;
}

export function StoreProductTabs({ products, locale }: { products: StoreProductView[]; locale: string }) {
  const t = useTranslations("StoreProductDetails");
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? "");
  const product = products.find((entry) => entry.id === selectedId) ?? products[0];
  if (!product) return null;
  const moveTab = (key: string) => {
    const current = products.findIndex((entry) => entry.id === product.id);
    const direction = key === "ArrowRight" ? (locale === "ar" ? -1 : 1) : key === "ArrowLeft" ? (locale === "ar" ? 1 : -1) : 0;
    const index = key === "Home" ? 0 : key === "End" ? products.length - 1 : (current + direction + products.length) % products.length;
    const next = products[index];
    if (next) { setSelectedId(next.id); document.getElementById(`store-tab-${next.id}`)?.focus(); }
  };

  return <div className="space-y-6">
    <div role="tablist" aria-label={t("courses")} className={`grid gap-2 rounded-[1.4rem] border border-border bg-muted/35 p-2 lg:flex lg:gap-1.5 ${products.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
      {products.map((entry) => <button key={entry.id} id={`store-tab-${entry.id}`} role="tab" tabIndex={entry.id === product.id ? 0 : -1} aria-selected={entry.id === product.id} aria-controls="store-product-panel" type="button" onClick={() => setSelectedId(entry.id)} onKeyDown={(event) => { if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) { event.preventDefault(); moveTab(event.key); } }} className={`min-h-13 min-w-0 rounded-xl px-3 py-3 text-center text-sm font-black transition duration-200 focus-visible:outline-2 focus-visible:outline-brand lg:flex-1 ${entry.id === product.id ? "bg-card text-brand shadow-sm ring-1 ring-border" : "text-muted-foreground hover:bg-card/70 hover:text-foreground"}`}>{entry.title}</button>)}
    </div>
    <NextIntlClientProvider locale={product.contentLocale} messages={{ StoreProductDetails: product.contentMessages }}><StoreProductPanel product={product} /></NextIntlClientProvider>
  </div>;
}

function StoreProductPanel({ product }: { product: StoreProductView }) {
  const t = useTranslations("StoreProductDetails");
  const locale = product.contentLocale;
  const money = (halalas: number) => {
    const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(halalas / 100);
    return <span dir={locale === "ar" ? "rtl" : "ltr"} className="inline-flex items-center gap-1 tabular-nums" aria-label={`${amount} ${t("currency")}`}><span dir="ltr" className="[text-decoration:inherit]">{amount}</span><SaudiRiyalIcon className="h-[0.85em] w-auto shrink-0" /></span>;
  };
  const hasSamples = product.samples.length > 0;
  const uniqueTeachers = product.instructorCount;
  return <article id="store-product-panel" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} role="tabpanel" aria-labelledby={`store-tab-${product.id}`} className="space-y-10 overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm sm:space-y-12">
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-brand/[0.10] via-card to-chemistry/[0.06] px-5 py-10 sm:px-9 sm:py-12">
        <div className="pointer-events-none absolute -end-16 -top-20 -z-10 size-60 rounded-full border-[26px] border-brand/[0.05] motion-safe:animate-[spin_40s_linear_infinite]"/>
        <div className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-[minmax(0,18rem)_1fr] md:gap-12">
          <div className="relative mx-auto aspect-square w-full max-w-64 overflow-hidden rounded-[1.8rem] bg-brand/10 shadow-2xl shadow-brand/10 ring-1 ring-border transition duration-500 hover:rotate-1 hover:scale-[1.02] md:max-w-none">{product.cover ? <Image src={product.cover} alt={product.displayName} fill unoptimized sizes="(max-width: 768px) 256px, 288px" className="object-cover" /> : <div className="grid h-full place-items-center p-5 text-center text-3xl font-black text-brand">{product.title}</div>}</div>
          <div className="text-center md:text-start"><p className="inline-flex items-center gap-2 rounded-full border border-brand/15 bg-card px-4 py-2 text-xs font-black text-brand"><Sparkles className="size-4" aria-hidden="true"/>{t("courseLabel")}</p><h3 className="mt-5 text-3xl font-black leading-tight sm:text-4xl">{product.displayName}</h3>{product.subtitle && <p className="mt-4 text-base font-bold leading-8 text-muted-foreground">{product.subtitle}</p>}</div>
        </div>
      </div>
      <div className="space-y-10 px-5 pb-8 sm:space-y-12 sm:px-9 sm:pb-10">
        <StoreReveal><section className="text-center"><div className="mb-6"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><BookOpen className="size-6" aria-hidden="true"/></span><h4 className="mt-3 text-2xl font-black">{t("books")}</h4><p className="mt-2 text-sm text-muted-foreground">{product.books.length > 5 ? t("booksIntroMore", { count: Math.floor((product.books.length - 1) / 5) * 5 }) : t("booksIntroExact", { count: product.books.length })}</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{subjects.map((subject) => <SubjectCard key={subject.key} subject={subject} names={product.books.filter((book) => book.subject === subject.key).map((book) => book.title)} empty={t("noTitles")} kind="books" />)}</div><p className="mt-5 rounded-2xl border border-brand/10 bg-brand/[0.04] px-4 py-3 text-xs leading-6 text-muted-foreground">{t("bookNotice")}</p></section></StoreReveal>
        <StoreReveal><section className="text-center"><div className="mb-6"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-physics/10 text-physics"><GraduationCap className="size-6" aria-hidden="true"/></span><h4 className="mt-3 text-2xl font-black">{t("teachers")}</h4><p className="mt-2 text-sm text-muted-foreground">{uniqueTeachers ? t("teachersIntro", { count: uniqueTeachers }) : t("noTeachersOverall")}</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{subjects.map((subject) => <SubjectCard key={subject.key} subject={subject} names={product.instructors.filter((teacher) => teacher.subject === subject.key).map((teacher) => teacher.name)} empty={t("noTeachers")} kind="teachers" />)}</div></section></StoreReveal>
        <StoreReveal><section className="rounded-[1.75rem] bg-[#071d3c] p-6 text-white sm:p-8"><div className="text-center"><span className="mx-auto grid size-11 place-items-center rounded-xl bg-white/10 text-blue-100"><Sparkles className="size-5" aria-hidden="true"/></span><h4 className="mt-3 text-2xl font-black">{t("features")}</h4></div><ul className="mt-6 grid gap-3 sm:grid-cols-2">{product.onlineTests && <li className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{t("onlineTests")}</li>}<li className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{t("leaderboard")}</li><li className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{t("badges")}</li><li className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{t("offlineStudy")}</li>{product.tools.map((tool) => <li key={tool} className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{t(tool as "weighted-grade" | "study-timer" | "unit-converter" | "periodic-table" | "question-search" | "ai-tools")}</li>)}{product.features.filter(Boolean).map((feature, index) => <li key={`${feature}-${index}`} className="flex items-center gap-3 rounded-xl bg-white/[0.08] p-4 text-sm font-bold"><Check className="size-5 shrink-0 text-emerald-300" aria-hidden="true"/>{feature}</li>)}</ul></section></StoreReveal>
        {product.accessMessage && <div className="rounded-2xl border border-border bg-muted/30 p-5 text-center text-sm leading-7"><p className="font-black">{t("accessTitle")}</p><p className="mt-1 text-muted-foreground">{product.accessMessage}</p></div>}
        <div className="flex flex-col items-center gap-5 rounded-[1.75rem] border border-border bg-muted/25 p-5 text-center sm:flex-row sm:justify-between sm:p-6 sm:text-start"><div>{product.compareAtHalalas && product.compareAtHalalas > product.priceHalalas && <del className="block text-sm text-muted-foreground [&_span_span]:line-through">{money(product.compareAtHalalas)}</del>}<strong className="block text-3xl font-black text-brand tabular-nums">{money(product.priceHalalas)}</strong></div><div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">{hasSamples ? <Link href={`/store/${encodeURIComponent(product.shortCode)}/samples`} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border bg-card px-5 text-sm font-black transition hover:-translate-y-0.5 hover:shadow-md">{t("previews")}</Link> : <button type="button" disabled title={t("noPreviews")} className="min-h-12 rounded-xl border border-border bg-card px-5 text-sm font-bold opacity-50">{t("previews")}</button>}<Link href={`/store/${encodeURIComponent(product.shortCode)}/checkout`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-black text-white shadow-lg shadow-brand/15 transition hover:-translate-y-0.5 hover:bg-brand-hover"><span>{t("buy")}</span><ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true"/></Link></div></div>
      </div>
    </article>;
}
