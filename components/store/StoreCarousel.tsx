"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { StarRating } from "@/components/ui/StarRating";

export type StoreSlide =
  | { kind: "review"; id: string; src: string | null; alt: string; studentName: string; quote: string; rating: number }
  | { kind: "score"; id: string; src: string; alt: string };

export function StoreCarousel({ slides, label, emptyLabel }: { slides: StoreSlide[]; label: string; emptyLabel: string }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % slides.length), 5500);
    return () => window.clearInterval(timer);
  }, [slides.length]);
  if (!slides.length) return <div className="grid min-h-40 place-items-center rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">{emptyLabel}</div>;
  const current = slides[index % slides.length];
  return <div className="relative mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label={label} aria-live="polite">
    {current.kind === "score" ? <div className="relative aspect-square w-full bg-muted/20"><Image src={current.src} alt={current.alt} fill unoptimized sizes="(max-width: 768px) 100vw, 672px" className="object-contain" /></div> : <>
      {current.src && <div className="relative aspect-[16/9] w-full bg-muted/20"><Image src={current.src} alt={current.alt} fill unoptimized sizes="(max-width: 768px) 100vw, 672px" className="object-contain" /></div>}
      <div className={`flex flex-col items-center justify-center px-5 py-7 text-center sm:px-8 ${current.src ? "" : "min-h-48"}`}>
        <StarRating value={current.rating} />
        <blockquote className="mt-4 max-w-xl whitespace-pre-line text-base font-bold leading-8 sm:text-lg">{current.quote}</blockquote>
        <p className="mt-4 text-sm font-black text-brand">{current.studentName}</p>
      </div>
    </>}
    {slides.length > 1 && <div className="flex items-center justify-center gap-2 pb-4" aria-label={label}>{slides.map((slide, dot) => <button key={slide.id} type="button" aria-label={label + " " + (dot + 1)} aria-current={index === dot} onClick={() => setIndex(dot)} className={"size-2.5 rounded-full transition " + (index === dot ? "bg-brand" : "bg-muted-foreground/30")} />)}</div>}
  </div>;
}
