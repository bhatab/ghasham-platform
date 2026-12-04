"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export type StoreSlide = { id: string; src: string | null; title: string; alt?: string; square?: boolean; courseTitle?: string };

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
    <div className={`relative w-full bg-muted/20 ${current.square ? "aspect-square" : "aspect-[16/9]"}`}>
      {current.src ? <Image src={current.src} alt={current.alt || current.title || label} fill unoptimized sizes="(max-width: 768px) 100vw, 672px" className={current.square ? "object-cover" : "object-contain"} /> : <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-brand/10 via-card to-brand/5 p-8"><div className="max-w-lg text-center"><p className="text-3xl text-amber-500" aria-label="5 stars">{current.title.match(/★+/)?.[0] ?? "★"}</p><p className="mt-4 text-lg font-black leading-8">{current.title.replace(/\s*·\s*★+/, "")}</p></div></div>}
    </div>
    {(current.title || current.courseTitle) && <div className="px-4 py-3 text-center">{current.courseTitle && <p className="text-[10px] font-black text-brand">{current.courseTitle}</p>}{current.title && <p className="mt-1 text-sm font-bold">{current.title}</p>}</div>}
    {slides.length > 1 && <div className="flex items-center justify-center gap-2 pb-4" aria-label={label}>{slides.map((slide, dot) => <button key={slide.id} type="button" aria-label={label + " " + (dot + 1)} aria-current={index === dot} onClick={() => setIndex(dot)} className={"size-2.5 rounded-full transition " + (index === dot ? "bg-brand" : "bg-muted-foreground/30")} />)}</div>}
  </div>;
}
