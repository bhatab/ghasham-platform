"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

export type PeriodicElement = {
  name: string; symbol: string; atomic_number: number; atomic_mass: number; group?: number; period?: number;
  series?: string; electron_configuration?: string; electronegativity_pauling?: number;
};

const metalCategories = new Set(["alkali metal", "alkaline earth metal", "transition metal", "post-transition metal", "lanthanide", "actinide", "metal"]);
const categoryColor = (series?: string) => series?.toLowerCase() === "metalloid" ? "border-amber-400 bg-amber-500/10" : metalCategories.has(series?.toLowerCase() ?? "") ? "border-sky-400 bg-sky-500/10" : "border-emerald-400 bg-emerald-500/10";
const arabicNames = "|هيدروجين|هيليوم|ليثيوم|بيريليوم|بورون|كربون|نيتروجين|أكسجين|فلور|نيون|صوديوم|مغنيسيوم|ألومنيوم|سيليكون|فوسفور|كبريت|كلور|أرجون|بوتاسيوم|كالسيوم|سكانديوم|تيتانيوم|فاناديوم|كروم|منغنيز|حديد|كوبالت|نيكل|نحاس|زنك|غاليوم|جرمانيوم|زرنيخ|سيلينيوم|بروم|كريبتون|روبيديوم|سترونتيوم|إيتريوم|زركونيوم|نيوبيوم|موليبدينوم|تكنيتيوم|روثينيوم|روديوم|بلاديوم|فضة|كادميوم|إنديوم|قصدير|أنتيمون|تيلوريوم|يود|زينون|سيزيوم|باريوم|لانثانوم|سيريوم|براسيوديميوم|نيوديميوم|بروميثيوم|ساماريوم|يوروبيوم|غادولينيوم|تيربيوم|ديسبروسيوم|هولميوم|إربيوم|ثوليوم|إيتربيوم|لوتيتيوم|هافنيوم|تانتالوم|تنغستن|رينيوم|أوزميوم|إيريديوم|بلاتين|ذهب|زئبق|ثاليوم|رصاص|بزموت|بولونيوم|أستاتين|رادون|فرانسيوم|راديوم|أكتينيوم|ثوريوم|بروتكتينيوم|يورانيوم|نبتونيوم|بلوتونيوم|أمريسيوم|كوريوم|بركيليوم|كاليفورنيوم|أينشتاينيوم|فيرميوم|مندليفيوم|نوبليوم|لورنسيوم|رذرفورديوم|دوبنيوم|سيبورغيوم|بوهريوم|هاسيوم|مايتنريوم|دارمشتاتيوم|رونتجينيوم|كوبيرنيسيوم|نيهونيوم|فليروفيوم|موسكوفيوم|ليفرموريوم|تينيسين|أوغانيسون".split("|");
const blockFor = (e: PeriodicElement) => e.atomic_number === 2 ? "s" : e.series?.toLowerCase().includes("lanthan") || e.series?.toLowerCase().includes("actin") ? "f" : (e.group ?? 0) <= 2 ? "s" : (e.group ?? 0) >= 13 ? "p" : "d";

export default function PeriodicTable({ elements }: { elements: PeriodicElement[] }) {
  const t = useTranslations("Tools.periodicTable");
  const [query, setQuery] = useState("");
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const filtered = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return elements;
    return elements.filter((e) => e.name.toLowerCase().includes(clean) || (arabicNames[e.atomic_number] ?? "").includes(clean) || e.symbol.toLowerCase() === clean || String(e.atomic_number) === clean);
  }, [elements, query]);
  const selected = elements.find((e) => e.atomic_number === selectedNumber) ?? null;
  const shown = new Set(filtered.map((e) => e.atomic_number));
  return <div className="grid gap-5">
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("search")} className="h-12 max-w-xl rounded-xl border border-border bg-card px-4" />
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"><Legend color="bg-sky-500" label={t("categories.metal")} /><Legend color="bg-emerald-500" label={t("categories.nonmetal")} /><Legend color="bg-amber-500" label={t("categories.metalloid")} /></div>
    {filtered.length === 0 ? <p className="rounded-xl border border-border p-5 text-sm">{t("noResults")}</p> : <div className="overflow-x-auto rounded-2xl border border-border bg-card p-3 shadow-sm"><div className="grid min-w-[900px] grid-cols-[repeat(18,minmax(42px,1fr))] gap-1">
      {elements.map((e) => {
        const isLanthanide = e.series?.toLowerCase().includes("lanthan") ?? false;
        const isActinide = e.series?.toLowerCase().includes("actin") ?? false;
        const group = e.group ?? 1;
        const period = isLanthanide ? 8 : isActinide ? 9 : e.period ?? 7;
        const isF = isLanthanide || isActinide;
        const column = isF ? e.atomic_number - (isLanthanide ? 54 : 86) + 3 : group;
        const arabicName = arabicNames[e.atomic_number] || e.name;
        return <button key={e.atomic_number} type="button" onClick={() => setSelectedNumber(e.atomic_number)} title={`${arabicName} (${e.symbol})`} className={`min-h-14 rounded-lg border p-1 text-start transition hover:ring-2 hover:ring-brand ${selectedNumber === e.atomic_number ? "ring-2 ring-brand" : ""} ${categoryColor(e.series)}`} style={{ gridColumn: `${column} / span 1`, gridRow: `${period} / span 1`, opacity: shown.has(e.atomic_number) ? 1 : 0.22 }}>
          <span className="block text-[9px] leading-none">{e.atomic_number}</span><span className="block text-sm font-black leading-tight">{e.symbol}</span><span className="block truncate text-[8px]">{arabicName}</span>
        </button>;
      })}
    </div></div>}
    <section aria-live="polite" className="min-h-24 rounded-2xl border border-border bg-card p-5 shadow-sm">
      {!selected ? <p className="text-sm text-muted-foreground">{t("selectElement")}</p> : <><div className="flex flex-wrap items-baseline gap-3"><h2 className="text-2xl font-black">{arabicNames[selected.atomic_number] || selected.name}</h2><span className="text-lg font-bold text-muted-foreground">{selected.symbol}</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><Detail label={t("atomicNumber")} value={String(selected.atomic_number)} /><Detail label={t("mass")} value={String(selected.atomic_mass)} /><Detail label={t("group")} value={selected.group ? String(selected.group) : "—"} /><Detail label={t("period")} value={selected.period ? String(selected.period) : "—"} /><Detail label={t("category")} value={t(`categories.${selected.series?.toLowerCase() === "metalloid" ? "metalloid" : metalCategories.has(selected.series?.toLowerCase() ?? "") ? "metal" : "nonmetal"}`)} /><Detail label={t("block")} value={t(`blocks.${blockFor(selected)}`)} /><Detail label={t("configuration")} value={selected.electron_configuration ?? "—"} /><Detail label={t("electronegativity")} value={selected.electronegativity_pauling == null ? "—" : String(selected.electronegativity_pauling)} /></dl></>}
    </section>
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground"><a href="https://www.npmjs.com/package/periodic-table-data-complete" target="_blank" rel="noopener noreferrer" className="hover:text-brand hover:underline">{t("dataAttribution")}</a><span>{t("allRightsReserved")}</span></footer>
  </div>;
}

function Legend({ color, label }: { color: string; label: string }) { return <span className="inline-flex items-center gap-2"><span className={`size-2.5 rounded-full ${color}`} />{label}</span>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-muted/50 p-3"><dt className="text-xs font-bold text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold">{value}</dd></div>; }
