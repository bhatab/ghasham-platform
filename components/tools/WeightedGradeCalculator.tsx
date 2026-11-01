"use client";

import { Calculator, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

type GradeKey = "highSchool" | "qudurat" | "tahsili" | "step";
type GradeState = Record<GradeKey, string>;
type WeightState = Record<GradeKey, number>;

const defaults: WeightState = { highSchool: 30, qudurat: 30, tahsili: 40, step: 0 };
const withStepDefaults: WeightState = { highSchool: 30, qudurat: 30, tahsili: 30, step: 10 };

function clampGrade(value: string) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, number));
}

export default function WeightedGradeCalculator() {
  const t = useTranslations("Tools.weightedGrade");
  const [grades, setGrades] = useState<GradeState>({ highSchool: "", qudurat: "", tahsili: "", step: "" });
  const [weights, setWeights] = useState<WeightState>(defaults);
  const [stepEnabled, setStepEnabled] = useState(false);

  const activeKeys = useMemo(() => (["highSchool", "qudurat", "tahsili", ...(stepEnabled ? ["step"] : [])] as GradeKey[]), [stepEnabled]);
  const totalWeight = activeKeys.reduce((sum, key) => sum + weights[key], 0);
  const result = activeKeys.reduce((sum, key) => sum + clampGrade(grades[key]) * weights[key] / 100, 0);

  const toggleStep = () => {
    setStepEnabled((value) => {
      const next = !value;
      setWeights(next ? withStepDefaults : defaults);
      if (!next) setGrades((current) => ({ ...current, step: "" }));
      return next;
    });
  };

  const reset = () => {
    setGrades({ highSchool: "", qudurat: "", tahsili: "", step: "" });
    setStepEnabled(false);
    setWeights(defaults);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
          <h2 className="font-black">{t("inputsTitle")}</h2>
          <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-black transition hover:bg-muted"><RotateCcw className="size-4" />{t("reset")}</button>
        </div>
        <div className="grid gap-4 p-4 sm:p-5">
          {(["highSchool", "qudurat", "tahsili"] as GradeKey[]).map((key) => (
            <GradeRow key={key} label={t(key)} grade={grades[key]} weight={weights[key]} onGrade={(value) => setGrades((current) => ({ ...current, [key]: value }))} onWeight={(value) => setWeights((current) => ({ ...current, [key]: value }))} gradeLabel={t("grade")} weightLabel={t("weight")} />
          ))}

          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-black">{t("includeStep")}</p>
              <button
                type="button"
                role="switch"
                aria-checked={stepEnabled}
                onClick={toggleStep}
                className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${stepEnabled ? "justify-end bg-brand" : "justify-start bg-muted"}`}
              >
                <span className="grid size-5 place-items-center rounded-full bg-white shadow-sm">
                  <span className={`size-2 rounded-full transition-colors ${stepEnabled ? "bg-brand" : "bg-border"}`} />
                </span>
              </button>
            </div>
            {stepEnabled && <div className="mt-4"><GradeRow label={t("step")} grade={grades.step} weight={weights.step} onGrade={(value) => setGrades((current) => ({ ...current, step: value }))} onWeight={(value) => setWeights((current) => ({ ...current, step: value }))} gradeLabel={t("grade")} weightLabel={t("weight")} /></div>}
          </div>
        </div>
      </section>

      <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-24">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><Calculator className="size-6" /></span>
        <p className="mt-5 text-sm font-black text-muted-foreground">{t("result")}</p>
        <p className="mt-1 text-4xl font-black tabular-nums text-foreground">{result.toFixed(2)}%</p>
        {totalWeight !== 100 && <div className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-xs font-black text-destructive">{t("invalidWeights", { value: totalWeight })}</div>}
      </aside>
      <p className="text-xs font-semibold leading-6 text-muted-foreground lg:col-span-2">{t("note")}</p>
    </div>
  );
}

function GradeRow({ label, grade, weight, onGrade, onWeight, gradeLabel, weightLabel }: { label: string; grade: string; weight: number; onGrade: (value: string) => void; onWeight: (value: number) => void; gradeLabel: string; weightLabel: string }) {
  return (
    <div className="grid min-w-0 gap-4 rounded-2xl border border-border bg-background p-4 md:grid-cols-[minmax(140px,1fr)_minmax(135px,180px)_minmax(135px,180px)] md:items-end">
      <p className="min-w-0 self-center text-sm font-black">{label}</p>
      <label className="grid min-w-0 gap-1.5 text-[11px] font-black text-muted-foreground">{gradeLabel}
        <input inputMode="decimal" value={grade} onChange={(event) => onGrade(event.target.value.replace(/[^\d.]/g, "").slice(0, 6))} placeholder="0 - 100" className="h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm font-black text-foreground outline-none focus:border-brand" />
      </label>
      <label className="grid min-w-0 gap-1.5 text-[11px] font-black text-muted-foreground">{weightLabel}
        <div className="relative min-w-0"><input type="number" min={0} max={100} value={weight} onChange={(event) => onWeight(Math.min(100, Math.max(0, Number(event.target.value) || 0)))} className="h-10 w-full min-w-0 rounded-xl border border-border bg-card pe-9 ps-3 text-sm font-black outline-none focus:border-brand" /><span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-black text-muted-foreground">%</span></div>
      </label>
    </div>
  );
}
