"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

export type PeriodicElement = {
  name: string; symbol: string; atomic_number: number; atomic_mass: number; group?: number; period?: number;
  series?: string; electron_configuration?: string; electronegativity_pauling?: number;
};

const colors: Record<string, string> = {
  "Noble gas": "border-violet-400 bg-violet-500/10", "Noble gases": "border-violet-400 bg-violet-500/10",
  "Alkali metal": "border-red-400 bg-red-500/10", "Alkaline earth metal": "border-orange-400 bg-orange-500/10",
  "Transition metal": "border-amber-400 bg-amber-500/10", "Metalloid": "border-emerald-400 bg-emerald-500/10",
  "Nonmetal": "border-sky-400 bg-sky-500/10", "Halogen": "border-cyan-400 bg-cyan-500/10",
  "Lanthanide": "border-pink-400 bg-pink-500/10", "Actinide": "border-fuchsia-400 bg-fuchsia-500/10",
  "noble gas": "border-violet-400 bg-violet-500/10", "alkali metal": "border-red-400 bg-red-500/10",
  "alkaline earth metal": "border-orange-400 bg-orange-500/10", "transition metal": "border-amber-400 bg-amber-500/10",
  "metalloid": "border-emerald-400 bg-emerald-500/10", "nonmetal": "border-sky-400 bg-sky-500/10",
  "halogen": "border-cyan-400 bg-cyan-500/10", "lanthanide": "border-pink-400 bg-pink-500/10",
  "actinide": "border-fuchsia-400 bg-fuchsia-500/10",
};

export default function PeriodicTable({ elements }: { elements: PeriodicElement[] }) {
  const t = useTranslations("Tools.periodicTable");
  const [query, setQuery] = useState("");
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const filtered = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return elements;
    return elements.filter((e) => e.name.toLowerCase().includes(clean) || e.symbol.toLowerCase() === clean || String(e.atomic_number) === clean);
  }, [elements, query]);
  const selected = elements.find((e) => e.atomic_number === selectedNumber) ?? null;
  const shown = new Set(filtered.map((e) => e.atomic_number));
  return <div className="grid gap-5">
    <p className="max-w-3xl text-sm leading-6 text-muted-foreground">{t("description")}</p>
    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("search")} className="h-12 max-w-xl rounded-xl border border-border bg-card px-4" />
    {filtered.length === 0 ? <p className="rounded-xl border border-border p-5 text-sm">{t("noResults")}</p> : <div className="overflow-x-auto rounded-2xl border border-border bg-card p-3 shadow-sm"><div className="grid min-w-[900px] grid-cols-[repeat(18,minmax(42px,1fr))] gap-1">
      {elements.map((e) => {
        const isLanthanide = e.series?.toLowerCase().includes("lanthan") ?? false;
        const isActinide = e.series?.toLowerCase().includes("actin") ?? false;
        const group = e.group ?? 1;
        const period = isLanthanide ? 8 : isActinide ? 9 : e.period ?? 7;
        const isF = isLanthanide || isActinide;
        const column = isF ? e.atomic_number - (isLanthanide ? 54 : 86) + 3 : group;
        return <button key={e.atomic_number} type="button" onClick={() => setSelectedNumber(e.atomic_number)} title={`${e.name} (${e.symbol})`} className={`min-h-14 rounded-lg border p-1 text-start transition hover:ring-2 hover:ring-brand ${selectedNumber === e.atomic_number ? "ring-2 ring-brand" : ""} ${colors[e.series ?? ""] ?? "border-border bg-background"}`} style={{ gridColumn: `${column} / span 1`, gridRow: `${isF ? period : period} / span 1`, opacity: shown.has(e.atomic_number) ? 1 : 0.22 }}>
          <span className="block text-[9px] leading-none">{e.atomic_number}</span><span className="block text-sm font-black leading-tight">{e.symbol}</span><span className="block truncate text-[8px]">{e.name}</span>
        </button>;
      })}
    </div></div>}
    <section aria-live="polite" className="min-h-24 rounded-2xl border border-border bg-card p-5 shadow-sm">
      {!selected ? <p className="text-sm text-muted-foreground">{t("selectElement")}</p> : <><div className="flex flex-wrap items-baseline gap-3"><h2 className="text-2xl font-black">{selected.name}</h2><span className="text-lg font-bold text-muted-foreground">{selected.symbol}</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4"><Detail label={t("atomicNumber")} value={String(selected.atomic_number)} /><Detail label={t("mass")} value={String(selected.atomic_mass)} /><Detail label={t("group")} value={selected.group ? String(selected.group) : "—"} /><Detail label={t("period")} value={selected.period ? String(selected.period) : "—"} /><Detail label={t("category")} value={selected.series ?? "—"} /><Detail label={t("configuration")} value={selected.electron_configuration ?? "—"} /><Detail label={t("electronegativity")} value={selected.electronegativity_pauling == null ? "—" : String(selected.electronegativity_pauling)} /></dl></>}
    </section>
  </div>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-muted/50 p-3"><dt className="text-xs font-bold text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold">{value}</dd></div>; }
