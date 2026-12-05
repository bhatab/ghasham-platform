"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { ArrowDown, BookOpen } from "lucide-react";
import { StoreProductTabs } from "@/components/store/StoreProductTabs";
import { StoreCarousel, type StoreSlide } from "@/components/store/StoreCarousel";
import { StoreMetric, StoreReveal } from "@/components/store/StoreMetric";

export type StoreProductView = {
  id: string; shortCode: string; title: string; displayName: string; subtitle: string | null;
  bookCount: number; instructorCount: number; priceHalalas: number; compareAtHalalas: number | null; cover: string | null;
  accessMessage: string | null;
  features: string[]; books: { subject: string; title: string; available: boolean }[]; onlineTests: boolean; tools: string[];
  samples: { id: string; title: string; subject: string; pageLimit: number; cover: string | null }[];
  instructors: { name: string; subject: string | null }[];
};

export function Storefront({ products, testimonials, scores, locale, telegramUrl }: { products: StoreProductView[]; testimonials: StoreSlide[]; scores: StoreSlide[]; locale: string; telegramUrl: string | null }) {
  const english = locale !== "ar";
  const socialT = useTranslations("StoreSocial");
  const bookCount = products.reduce((sum, product) => sum + product.bookCount, 0);
  const yearsWithStudents = Math.max(8, new Date().getFullYear() - 2018);
  return <main className="min-h-screen overflow-hidden bg-background text-foreground">
    <section className="relative isolate overflow-hidden bg-[#071d3c] px-5 py-16 text-white sm:py-24"><div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_0%,rgba(31,123,226,.38),transparent_45%),radial-gradient(ellipse_at_5%_100%,rgba(10,94,188,.22),transparent_42%)]"/><div className="absolute -end-24 top-16 -z-10 size-72 rounded-full border border-white/[0.07] sm:size-[28rem]"/><div className="absolute -start-32 -bottom-52 -z-10 size-96 rounded-full border border-white/[0.06] sm:size-[34rem]"/><StoreReveal className="mx-auto max-w-6xl text-center">
      <Image src="/brand/logo-white.svg" alt={english ? "Ghasham Educational Platform" : "منصة أ. غشام التعليمية"} width={190} height={80} className="mx-auto h-14 w-auto object-contain sm:h-16" priority/><p className="mx-auto mt-8 inline-flex rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-bold text-blue-100">{english ? "Your academic future starts here" : "مستقبلك الدراسي يبدأ من هنا"}</p><h1 className="mx-auto mt-5 max-w-4xl text-3xl font-black leading-tight tracking-tight sm:text-5xl sm:leading-[1.2]">{english ? "Welcome to Ghasham Educational Platform" : "أهلاً بك في منصة أ. غشام التعليمية"}</h1><p className="mx-auto mt-5 max-w-3xl text-sm leading-7 text-blue-100/85 sm:text-base">{english ? "Explore the books and learning resources currently available in each course." : "تعرّف على الكتب والموارد التعليمية المتاحة فعلياً في كل دورة."}</p><div className="mt-8 flex flex-wrap items-center justify-center gap-3"><a href="#courses" className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm font-black text-[#0b4388] shadow-xl shadow-black/15 transition hover:-translate-y-0.5 hover:bg-blue-50">{english ? "Start your journey now" : "ابدأ رحلتك الآن"}<ArrowDown className="size-4"/></a>{telegramUrl && <a href={telegramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center rounded-2xl border border-white/25 bg-white/[0.07] px-6 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-white/[0.13]">{english ? "Follow us on Telegram" : "تابعنا على تيليجرام"}</a>}</div>
      <div className="mx-auto mt-12 grid max-w-4xl grid-cols-1 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] sm:grid-cols-3 sm:divide-x sm:divide-y-0 rtl:sm:divide-x-reverse"><div className="px-3 py-4"><p className="text-2xl font-black"><StoreMetric value={1_200_000} locale={locale} compact /></p><p className="mt-1 text-[11px] font-bold text-blue-100/70">{english ? "Students reached" : "طالب وطالبة استفادوا"}</p></div><div className="px-3 py-4"><p className="text-2xl font-black"><StoreMetric value={bookCount} locale={locale} /></p><p className="mt-1 text-[11px] font-bold text-blue-100/70">{english ? "Digital books" : "كتاب إلكتروني"}</p></div><div className="px-3 py-4"><p className="text-2xl font-black"><StoreMetric value={yearsWithStudents} locale={locale} /></p><p className="mt-1 text-[11px] font-bold text-blue-100/70">{english ? "Years with you" : "سنوات معكم منذ 2018"}</p></div></div>
    </StoreReveal></section>
    <section id="courses" className="scroll-mt-8 mx-auto max-w-7xl px-5 pb-14 lg:px-8"><header className="mb-7 flex flex-wrap items-center justify-center gap-4 text-center sm:justify-between sm:text-start"><div><p className="text-xs font-black tracking-wide text-brand">{english ? "Choose your course" : "اختر الدورة المناسبة لك"}</p><h2 className="mt-1 text-2xl font-black sm:text-3xl">{english ? "Our courses" : "منتجاتنا التعليمية"}</h2></div><p className="mx-auto max-w-md text-xs leading-6 text-muted-foreground sm:mx-0">{english ? "Course contents, books, instructors, and pricing are all shown here." : "تعرّف هنا على الكتب والمعلمين ومميزات كل دورة وسعرها."}</p></header>
      {products.length ? <StoreProductTabs products={products} locale={locale} /> : <div className="rounded-[1.75rem] border border-dashed border-border bg-card p-12 text-center"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground"><BookOpen className="size-6"/></span><h3 className="mt-4 text-lg font-black">{english ? "Courses are being prepared" : "نعمل على تجهيز الدورات"}</h3><p className="mt-2 text-sm text-muted-foreground">{english ? "Published courses will appear here." : "ستظهر الدورات هنا بعد نشرها."}</p></div>}
    </section>
    <section className="border-y border-border bg-muted/[0.15] px-5 py-14 sm:py-18"><StoreReveal className="mx-auto max-w-7xl"><div className="mb-7 text-center"><p className="text-xs font-black tracking-wide text-brand">{socialT("reviewsEyebrow")}</p><h2 className="mt-1 text-2xl font-black sm:text-3xl">{socialT("reviewsTitle")}</h2></div><StoreCarousel slides={testimonials} label={socialT("reviewsTitle")} emptyLabel={socialT("reviewsEmpty")}/></StoreReveal></section>
    <section className="px-5 py-14 sm:py-18"><StoreReveal className="mx-auto max-w-7xl"><div className="mb-7 text-center"><p className="text-xs font-black tracking-wide text-brand">{socialT("scoresEyebrow")}</p><h2 className="mt-1 text-2xl font-black sm:text-3xl">{socialT("scoresTitle")}</h2></div><StoreCarousel slides={scores} label={socialT("scoresTitle")} emptyLabel={socialT("scoresEmpty")}/></StoreReveal></section>
  </main>;
}
