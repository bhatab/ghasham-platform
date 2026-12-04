"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;
type CalendarView = "days" | "months" | "years";

function parseDate(value?: string) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1]) && date.getMonth() + 1 === Number(match[2]) && date.getDate() === Number(match[3]) ? date : null;
}
function toValue(date: Date | null) {
  if (!date) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function sameDay(a: Date | null, b: Date) {
  return Boolean(a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
}

export function AdminDateField({ name, label, defaultValue, locale = "ar", required = false, min, max, onValueChange }: { name: string; label: string; defaultValue?: string; locale?: string; required?: boolean; min?: string; max?: string; onValueChange?: (value: string) => void }) {
  const initial = parseDate(defaultValue) ?? null;
  const [selected, setSelected] = useState<Date | null>(initial);
  const [month, setMonth] = useState(() => initial ?? new Date());
  const [view, setView] = useState<CalendarView>("days");
  const [open, setOpen] = useState(false);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const minDate = useMemo(() => parseDate(min), [min]);
  const maxDate = useMemo(() => parseDate(max), [max]);
  const dateLocale = locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-US-u-ca-gregory";

  useEffect(() => {
    const update = () => {
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>("dialog.admin-modal[open]"));
      setPortalContainer(dialogs.at(-1) ?? null);
    };
    update();
    const observer = new MutationObserver(update);
    document.querySelectorAll("dialog.admin-modal").forEach((dialog) => observer.observe(dialog, { attributes: true, attributeFilter: ["open"] }));
    return () => observer.disconnect();
  }, []);

  const formatter = useMemo(() => new Intl.DateTimeFormat(dateLocale, { year: "numeric", month: "long", day: "numeric" }), [dateLocale]);
  const monthOnlyFormatter = useMemo(() => new Intl.DateTimeFormat(dateLocale, { month: "long" }), [dateLocale]);
  const weekDays = useMemo(() => {
    const base = new Date(2026, 7, 30);
    return Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(dateLocale, { weekday: "short" }).format(new Date(base.getTime() + index * DAY_MS)));
  }, [dateLocale]);
  const monthNames = useMemo(() => Array.from({ length: 12 }, (_, index) => monthOnlyFormatter.format(new Date(2026, index, 1))), [monthOnlyFormatter]);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - first.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const yearBlockStart = Math.floor(month.getFullYear() / 12) * 12;
  const years = Array.from({ length: 12 }, (_, index) => yearBlockStart + index);
  const disabled = (date: Date) => Boolean((minDate && date < minDate) || (maxDate && date > maxDate));

  const navigate = (direction: -1 | 1) => {
    if (view === "days") setMonth((value) => new Date(value.getFullYear(), value.getMonth() + direction, 1));
    else if (view === "months") setMonth((value) => new Date(value.getFullYear() + direction, value.getMonth(), 1));
    else setMonth((value) => new Date(value.getFullYear() + direction * 12, value.getMonth(), 1));
  };

  return <label className="grid gap-2 text-sm font-bold text-foreground">
    <span>{label}</span><input type="hidden" name={name} value={toValue(selected)} required={required} />
    <PopoverPrimitive.Root open={open} onOpenChange={(next) => { setOpen(next); if (next) setView("days"); }}>
      <PopoverPrimitive.Trigger asChild><button type="button" className="flex h-[2.625rem] w-full items-center justify-between rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground outline-none transition hover:border-foreground/20 focus:border-brand focus:ring-2 focus:ring-brand/10"><span className={cn(!selected && "text-muted-foreground")}>{selected ? formatter.format(selected) : locale === "ar" ? "اختر التاريخ" : "Choose date"}</span><CalendarDays className="size-4 text-muted-foreground" /></button></PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal container={portalContainer ?? undefined}>
        <PopoverPrimitive.Content sideOffset={8} align="start" collisionPadding={12} style={{ direction: locale === "ar" ? "rtl" : "ltr" }} className="z-[130] w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button type="button" aria-label={locale === "ar" ? "السابق" : "Previous"} onClick={() => navigate(-1)} className="grid size-9 place-items-center rounded-lg border border-border bg-background hover:bg-muted">{locale === "ar" ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}</button>
            <div className="flex min-w-0 items-center justify-center gap-1">
              {view === "days" ? <><button type="button" onClick={() => setView("months")} className="rounded-lg px-2.5 py-1.5 text-sm font-black hover:bg-muted">{monthOnlyFormatter.format(month)}</button><button type="button" onClick={() => setView("years")} className="rounded-lg px-2.5 py-1.5 text-sm font-black tabular-nums hover:bg-muted">{month.getFullYear()}</button></> : view === "months" ? <button type="button" onClick={() => setView("years")} className="rounded-lg px-3 py-1.5 text-sm font-black tabular-nums hover:bg-muted">{month.getFullYear()}</button> : <span className="px-2 text-sm font-black tabular-nums">{yearBlockStart} – {yearBlockStart + 11}</span>}
            </div>
            <button type="button" aria-label={locale === "ar" ? "التالي" : "Next"} onClick={() => navigate(1)} className="grid size-9 place-items-center rounded-lg border border-border bg-background hover:bg-muted">{locale === "ar" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}</button>
          </div>

          {view === "days" && <>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-black text-muted-foreground">{weekDays.map((day, index) => <span key={`${day}-${index}`} className="py-1">{day}</span>)}</div>
            <div className="mt-1 grid grid-cols-7 gap-1">{days.map((date) => {
              const inMonth = date.getMonth() === month.getMonth();
              const isSelected = sameDay(selected, date);
              const isToday = sameDay(new Date(), date);
              const isDisabled = disabled(date);
              return <button type="button" key={toValue(date)} disabled={isDisabled} onClick={() => { setSelected(new Date(date.getFullYear(), date.getMonth(), date.getDate())); onValueChange?.(toValue(date)); setOpen(false); }} className={cn("grid h-9 place-items-center rounded-lg text-xs font-bold transition", inMonth ? "text-foreground hover:bg-muted" : "text-muted-foreground/45 hover:bg-muted/40", isToday && !isSelected && "ring-1 ring-inset ring-brand/35", isSelected && "bg-brand text-white hover:bg-brand-hover", isDisabled && "cursor-not-allowed opacity-30 hover:bg-transparent")}>{date.getDate()}</button>;
            })}</div>
          </>}

          {view === "months" && <div className="grid grid-cols-3 gap-2 py-1">{monthNames.map((nameValue, index) => <button type="button" key={nameValue} onClick={() => { setMonth((value) => new Date(value.getFullYear(), index, 1)); setView("days"); }} className={cn("h-11 rounded-xl border border-transparent px-2 text-xs font-black transition hover:border-border hover:bg-muted", month.getMonth() === index && "border-brand/25 bg-brand/10 text-brand")}>{nameValue}</button>)}</div>}

          {view === "years" && <div className="grid grid-cols-3 gap-2 py-1">{years.map((year) => <button type="button" key={year} onClick={() => { setMonth((value) => new Date(year, value.getMonth(), 1)); setView("months"); }} className={cn("h-11 rounded-xl border border-transparent text-sm font-black tabular-nums transition hover:border-border hover:bg-muted", month.getFullYear() === year && "border-brand/25 bg-brand/10 text-brand")}>{year}</button>)}</div>}

          {selected && view === "days" && <button type="button" onClick={() => { setSelected(null); onValueChange?.(""); setOpen(false); }} className="mt-3 h-9 w-full rounded-lg border border-border bg-background text-xs font-bold text-muted-foreground hover:bg-muted">{locale === "ar" ? "مسح التاريخ" : "Clear date"}</button>}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  </label>;
}
