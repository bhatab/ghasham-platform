"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function StoreMetric({ value, locale, compact = false, plus = true }: { value: number; locale: string; compact?: boolean; plus?: boolean }) {
  const [display, setDisplay] = useState(0);
  const [started, setStarted] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || started) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setStarted(true);
      const start = performance.now();
      const duration = 1100;
      const frame = (time: number) => {
        const progress = Math.min(1, (time - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setDisplay(Math.round(value * eased));
        if (progress < 1) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [started, value]);

  const formatter = new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    ...(compact ? { notation: "compact" as const, maximumFractionDigits: 1 } : {}),
  });
  return <span ref={ref} dir="ltr" className="inline-flex items-baseline gap-0.5 tabular-nums"><bdi dir={locale === "ar" ? "rtl" : "ltr"}>{formatter.format(display)}</bdi>{plus ? <span aria-hidden="true">+</span> : null}</span>;
}

export function StoreReveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        node.classList.add("store-revealed");
        observer.disconnect();
      }
    }, { threshold: 0.08 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`store-reveal ${className}`}>{children}</div>;
}
