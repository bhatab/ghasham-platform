"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import convert from "convert-units";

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
  const [value, setValue] = useState("1");
  const units = categories[category] as readonly string[];
  const result = useMemo(() => {
    const number = Number(value);
    if (!Number.isFinite(number)) return "—";
    const converted = convert(number).from(from).to(to);
    return new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(converted);
  }, [from, to, value]);

  function changeCategory(next: Category) {
    setCategory(next);
    const nextUnits = categories[next];
    setFrom(nextUnits[0] as Unit);
    setTo(nextUnits[1] as Unit);
  }

  return <section className="max-w-3xl rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
    <p className="mb-6 text-sm text-muted-foreground">{t("description")}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("category")}><select value={category} onChange={(e) => changeCategory(e.target.value as Category)}>{(Object.keys(categories) as Category[]).map((key) => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
      <Field label={t("value")}><input type="number" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" /></Field>
      <Field label={t("from")}><select value={from} onChange={(e) => setFrom(e.target.value as Unit)}>{units.map((unit) => <option key={unit} value={unit}>{t(`units.${unit}`)}</option>)}</select></Field>
      <Field label={t("to")}><select value={to} onChange={(e) => setTo(e.target.value as Unit)}>{units.map((unit) => <option key={unit} value={unit}>{t(`units.${unit}`)}</option>)}</select></Field>
    </div>
    <div className="mt-6 rounded-2xl bg-brand/10 p-5"><p className="text-sm font-bold text-muted-foreground">{t("result")}</p><p className="mt-1 break-all text-3xl font-black tabular-nums" dir="ltr">{result}</p></div>
  </section>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-bold">{label}<span className="[&_input]:h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-border [&_input]:bg-background [&_input]:px-3 [&_input]:text-base [&_input]:font-semibold [&_select]:h-12 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-border [&_select]:bg-background [&_select]:px-3 [&_select]:text-base [&_select]:font-semibold">{children}</span></label>;
}
