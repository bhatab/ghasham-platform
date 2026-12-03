"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BookOpen, Check, ChevronDown, GraduationCap, Sparkles } from "lucide-react";

import { StoreCarousel, type StoreSlide } from "@/components/store/StoreCarousel";

export type StoreProductView = {
  id: string;
  shortCode: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  bookCount: number;
  priceHalalas: number;
  compareAtHalalas: number | null;
  cover: string | null;
  features: string[];
  books: { subject: string; title: string; curriculum: string | null }[];
  instructors: { name: string; subject: string | null }[];
  testimonials: StoreSlide[];
  scores: StoreSlide[];
};

const subjects = [
  { key: "math", ar: "الرياضيات", en: "Mathematics", tone: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  { key: "physics", ar: "الفيزياء", en: "Physics", tone: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
  { key: "chemistry", ar: "الكيمياء", en: "Chemistry", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  { key: "biology", ar: "الأحياء", en: "Biology", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
];

function price(halalas: number, locale: string) {
  const amount = (halalas / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <span className="inline-flex items-baseline gap-1" dir="ltr"><span>{amount}</span><span aria-label={locale === "ar" ? "ريال سعودي" : "Saudi riyal"} className="font-sans">{"\uE900"}</span></span>;
}

export function Storefront({ products, locale, aboutLine }: { products: StoreProductView[]; locale: string; aboutLine: string }) {
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? "");
  const selected = useMemo(() => products.find((product) => product.id === selectedId) ?? products[0], [products, selectedId]);
  const english = locale !== "ar";
  return <main className="min-h-screen bg-background text-foreground">
    <section className="border-b border-brand/10 bg-gradient-to-br from-brand/10 via-background to-muted/30 px-5 py-14 sm:py-20">
      <div className="mx-auto max-w-5xl text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/20"><GraduationCap className="size-7" /></span>
        <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-5xl">{english ? "Welcome to Ghasham Educational Platform" : "أهلاً بك في منصة أ. غشام التعليمية"}</h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">{aboutLine}</p>
      </div>
    </section>

    <section className="mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
      <div className="mb-5 flex items-end justify-between gap-4"><div><p className="text-xs font-black uppercase tracking-widest text-brand">{english ? "Choose your preparation" : "اختر استعدادك"}</p><h2 className="mt-1 text-2xl font-black sm:text-3xl">{english ? "Our products" : "منتجاتنا"}</h2></div><ChevronDown className="hidden size-5 text-muted-foreground sm:block" /></div>
      {products.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {products.map((product) => <button key={product.id} type="button" onClick={() => setSelectedId(product.id)} aria-pressed={selected?.id === product.id} className={"group min-h-24 rounded-2xl border p-4 text-start transition sm:min-h-28 sm:p-5 " + (selected?.id === product.id ? "border-brand bg-brand/5 shadow-sm ring-2 ring-brand/20" : "border-border bg-card hover:border-brand/40 hover:bg-muted/20")}>
          <span className="block text-sm font-black leading-6 sm:text-base">{product.title}</span><span className="mt-1 block text-[11px] font-bold text-muted-foreground sm:text-xs">{product.subtitle || product.shortCode}</span>
        </button>)}
      </div> : <div className="rounded-2xl border border-dashed border-border p-10 text-center"><h3 className="font-black">{english ? "Courses are being prepared" : "نعمل على تجهيز المنتجات التعليمية"}</h3><p className="mt-2 text-sm text-muted-foreground">{english ? "New products will appear here soon." : "ستظهر المنتجات هنا فور نشرها."}</p></div>}
    </section>

    {selected && <>
      <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:px-8">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="relative aspect-square bg-gradient-to-br from-brand to-brand-hover">
            {selected.cover ? <Image src={selected.cover} alt={selected.title} fill unoptimized sizes="(max-width: 1024px) 100vw, 540px" className="object-cover" /> : <div className="grid h-full place-items-center text-white"><GraduationCap className="size-20 opacity-90" /></div>}
          </div>
          <div className="space-y-3 p-5 sm:p-6">
            <div><p className="text-xs font-black text-brand">{selected.shortCode}</p><h2 className="mt-1 text-2xl font-black">{selected.title}</h2>{selected.subtitle && <p className="mt-2 text-sm leading-6 text-muted-foreground">{selected.subtitle}</p>}</div>
            {selected.description && <p className="text-sm leading-7 text-muted-foreground">{selected.description}</p>}
            <div className="flex flex-wrap items-end gap-3">{selected.compareAtHalalas && selected.compareAtHalalas > selected.priceHalalas && <del className="text-sm text-muted-foreground">{price(selected.compareAtHalalas, locale)}</del>}<strong className="text-xl font-black text-brand">{price(selected.priceHalalas, locale)}</strong></div>
            <Link href={"/store/" + encodeURIComponent(selected.shortCode) + "/checkout"} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover">{english ? "Get course access" : "اشترك في الدورة"}<Check className="size-4" /></Link>
          </div>
        </div>

        <div className="space-y-8">
          <section>
            <div className="flex items-center gap-2"><BookOpen className="size-5 text-brand" /><h3 className="text-xl font-black">{english ? "Electronic books" : "كتب إلكترونية"}</h3></div>
            {selected.bookCount > 0 && <p className="mt-2 text-sm font-bold text-muted-foreground">{english ? "More than " + selected.bookCount + " books" : "أكثر من " + selected.bookCount + " كتاب إلكتروني"}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {subjects.map((subject) => {
                const books = selected.books.filter((book) => book.subject.toLowerCase() === subject.key);
                const subjectTitle = english ? subject.en : subject.ar;
                return <article key={subject.key} className={"rounded-2xl p-4 " + subject.tone}><h4 className="font-black">{subjectTitle}</h4><div className="mt-3 space-y-2">{books.length ? books.map((book, index) => <div key={book.title + "-" + index} className="rounded-xl border border-current/10 bg-background/70 px-3 py-2 text-xs font-bold leading-5"><span className="block">{book.title}</span>{book.curriculum && book.curriculum !== book.title && <span className="mt-0.5 block text-[10px] opacity-70">{book.curriculum}</span>}</div>) : <p className="text-xs opacity-70">{english ? "Coming soon" : "سيُضاف لاحقاً"}</p>}</div></article>;
              })}
            </div>
            <p className="mt-4 rounded-xl border border-border bg-muted/20 p-4 text-xs leading-6 text-muted-foreground">{english ? "Books are provided as electronic content. Some titles may be added later as they are completed." : "تتوفر الكتب بصيغة إلكترونية. وقد تُضاف بعض الكتب لاحقاً عند اكتمال إعدادها."}</p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center gap-2"><GraduationCap className="size-5 text-brand" /><h3 className="text-lg font-black">{english ? "Instructors" : "المعلمون"}</h3></div>
            {selected.instructors.length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{selected.instructors.map((instructor, index) => <div key={instructor.name + "-" + index} className="rounded-xl bg-muted/30 px-4 py-3"><p className="text-sm font-black">{instructor.name}</p>{instructor.subject && <p className="mt-1 text-xs text-muted-foreground">{subjects.find((subject) => subject.key === instructor.subject?.toLowerCase())?.[english ? "en" : "ar"] ?? instructor.subject}</p>}</div>)}</div> : <p className="mt-3 text-sm text-muted-foreground">{english ? "Instructor details will be added soon." : "ستُضاف أسماء المعلمين هنا."}</p>}
          </section>

          <section className="rounded-2xl border border-brand/15 bg-brand/5 p-5"><div className="flex items-center gap-2"><Sparkles className="size-5 text-brand" /><h3 className="font-black">{english ? "What is included" : "مميزات الدورة"}</h3></div><ul className="mt-4 grid gap-3 sm:grid-cols-2">{(selected.features.length ? selected.features : [english ? "Structured electronic books" : "كتب إلكترونية مرتبة حسب المواد", english ? "Course content inside the platform" : "المحتوى التعليمي داخل المنصة"]).map((feature, index) => <li key={feature + "-" + index} className="flex items-start gap-2 text-sm font-bold leading-6"><Check className="mt-1 size-4 shrink-0 text-brand" />{feature}</li>)}</ul></section>
        </div>
      </section>

      <section className="border-y border-border bg-muted/15 px-5 py-12 sm:py-16"><div className="mx-auto max-w-7xl"><div className="mb-6 text-center"><h2 className="text-2xl font-black">{english ? "What students say" : "آراء طلابنا"}</h2><p className="mt-2 text-sm text-muted-foreground">{english ? "Shared by our students" : "تجارب يشاركها طلاب المنصة"}</p></div><StoreCarousel slides={selected.testimonials} label={english ? "Student testimonials" : "آراء الطلاب"} emptyLabel={english ? "Testimonials will appear here when added." : "ستظهر آراء الطلاب هنا عند إضافتها."} /></div></section>
      <section className="px-5 py-12 sm:py-16"><div className="mx-auto max-w-7xl"><div className="mb-6 text-center"><h2 className="text-2xl font-black">{english ? "Our students’ results" : "درجات طلابنا"}</h2><p className="mt-2 text-sm text-muted-foreground">{english ? "Results shared with permission" : "نتائج يشاركها الطلاب بإذنهم"}</p></div><StoreCarousel slides={selected.scores} label={english ? "Student results" : "درجات الطلاب"} emptyLabel={english ? "Student results will appear here when added." : "ستظهر درجات الطلاب هنا عند إضافتها."} /></div></section>
    </>}
  </main>;
}
