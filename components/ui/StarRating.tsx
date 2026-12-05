"use client";

import { Star } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { useLocale, useTranslations } from "next-intl";

import { nextStarRatingValue } from "@/components/ui/star-rating-keyboard";

const values = [1, 2, 3, 4, 5] as const;

export function StarRating({ value = 0, name, label }: { value?: number; name?: string; label?: string }) {
  const t = useTranslations("StarRating");
  const rtl = useLocale() === "ar";
  const [selected, setSelected] = useState(value);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const rating = Math.min(5, Math.max(0, Math.trunc(name ? selected : value)));

  if (!name) return <span role="img" aria-label={rating ? t("value", { value: rating }) : t("unselected")} className="inline-flex items-center gap-0.5 text-amber-500" dir={rtl ? "rtl" : "ltr"}>
    {values.map((star) => <Star key={star} aria-hidden="true" className="size-4" fill={star <= rating ? "currentColor" : "none"} />)}
  </span>;

  const keyDown = (event: KeyboardEvent<HTMLButtonElement>, current: number) => {
    const next = nextStarRatingValue(current, event.key, rtl);
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    buttons.current[next - 1]?.focus();
  };

  return <div role="radiogroup" aria-label={label ?? t("label")} aria-required="true" className="grid gap-1.5">
    <input type="hidden" name={name} value={rating || ""} />
    <div className="flex items-center gap-1" dir={rtl ? "rtl" : "ltr"}>
      {values.map((star) => <button key={star} ref={(node) => { buttons.current[star - 1] = node; }} type="button" role="radio" aria-checked={rating === star} aria-label={t("value", { value: star })} tabIndex={rating === star || (rating === 0 && star === 1) ? 0 : -1} onClick={() => setSelected(star)} onKeyDown={(event) => keyDown(event, star)} className="grid size-11 place-items-center rounded-lg text-amber-500 outline-none transition hover:bg-amber-500/10 focus-visible:ring-2 focus-visible:ring-brand/60">
        <Star aria-hidden="true" className="size-7" fill={star <= rating ? "currentColor" : "none"} />
      </button>)}
    </div>
    <span aria-live="polite" className="sr-only">{rating ? t("value", { value: rating }) : t("unselected")}</span>
  </div>;
}
