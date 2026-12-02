"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import convert from "convert-units";
import SelectMenu from "@/components/ui/SelectMenu";

const categories = {
  length: ["mm", "cm", "m", "km", "in", "ft"],
  mass: ["mg", "g", "kg", "lb"],
  time: ["s", "min", "h"],
  temperature: ["C", "F", "K"],
} as const;
type Category = keyof typeof categories;
type Unit = (typeof categories)[Category][number];

export default function UnitConverter() {
  const t = useTranslations("Tools.unitConverter");
  const [category, setCategory] = useState<Category>("length");
  const [from, setFrom] = useState<Unit>("m");
  const [to, setTo] = useState<Unit>("km");
  const [value, setValue] = useState("");
  const units = categories[category] as readonly string[];
  const result = useMemo(() => {
    const number = Number(value);
    if (!value || !Number.isFinite(number)) return "—";
    const converted = convert(number).from(from).to(to);
    return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(converted);
  }, [from, to, value]);

  function changeCategory(next: Category) {
    setCategory(next);
    const nextUnits = categories[next];
    setFrom(nextUnits[0] as Unit);
    setTo(nextUnits[1] as Unit);
  }

  return <section className="w-full rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("category")}><SelectMenu value={category} onValueChange={changeCategory} options={(Object.keys(categories) as Category[]).map((key) => ({ value: key, label: t(key) }))} triggerClassName="h-12 w-full text-base" /></Field>
      <Field label={t("value")}><input type="number" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" dir="ltr" lang="en" placeholder="" /></Field>
      <Field label={t("from")}><SelectMenu value={from} onValueChange={(value) => setFrom(value as Unit)} options={units.map((unit) => ({ value: unit, label: t(`units.${unit}`) }))} triggerClassName="h-12 w-full text-base" /></Field>
      <Field label={t("to")}><SelectMenu value={to} onValueChange={(value) => setTo(value as Unit)} options={units.map((unit) => ({ value: unit, label: t(`units.${unit}`) }))} triggerClassName="h-12 w-full text-base" /></Field>
    </div>
    <div className="mt-6 rounded-2xl bg-brand/10 p-5"><p className="text-sm font-bold text-muted-foreground">{t("result")}</p><p className="mt-1 break-all text-3xl font-black tabular-nums" dir="ltr">{result}</p></div>
  </section>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-bold">{label}<span className="[&_input]:h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-background [&_input]:px-3 [&_input]:text-base [&_input]:font-semibold">{children}</span></label>;
}
