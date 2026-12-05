"use client";

import Image from "next/image";
import { useLocale } from "next-intl";
import { StarRating } from "@/components/ui/StarRating";

export type StoreSlide =
  | { kind: "review"; id: string; src: string | null; alt: string; studentName: string; quote: string; rating: number }
  | { kind: "score"; id: string; src: string; alt: string };

function SlideCard({ slide }: { slide: StoreSlide }) {
  const locale = useLocale();
  return <article dir={locale === "ar" ? "rtl" : "ltr"} className="flex h-80 w-[min(84vw,22rem)] shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:w-[22rem]">
    {slide.kind === "score" ? <div className="relative min-h-0 flex-1 bg-muted/15"><Image src={slide.src} alt={slide.alt} fill unoptimized sizes="352px" className="object-contain p-3" /></div> : <>
      {slide.src && <div className="relative h-28 shrink-0 bg-muted/15"><Image src={slide.src} alt={slide.alt} fill unoptimized sizes="352px" className="object-contain" /></div>}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 py-5 text-center"><StarRating value={slide.rating} /><blockquote className="mt-3 line-clamp-4 whitespace-pre-line text-sm font-bold leading-7">{slide.quote}</blockquote><p className="mt-3 text-sm font-black text-brand">{slide.studentName}</p></div>
    </>}
  </article>;
}

export function StoreCarousel({ slides, label, emptyLabel }: { slides: StoreSlide[]; label: string; emptyLabel: string }) {
  if (!slides.length) return <div className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">{emptyLabel}</div>;
  // Each half must cover the widest storefront column so the loop has no empty gap.
  const loopSlides = Array.from({ length: Math.max(4, slides.length) }, (_, index) => slides[index % slides.length]);
  return <div dir="ltr" className="store-marquee overflow-hidden motion-reduce:overflow-x-auto" role="region" tabIndex={slides.length > 1 ? 0 : undefined} aria-label={label}>
    <div className="store-marquee-track store-marquee-animated flex w-max">
      {[0, 1].map((copy) => <div key={copy} className={`flex shrink-0 gap-4 pe-4 ${copy ? "store-marquee-copy" : ""}`} aria-hidden={copy === 1}>{loopSlides.map((slide, index) => <SlideCard key={`${slide.id}-${index}`} slide={slide} />)}</div>)}
    </div>
  </div>;
}
