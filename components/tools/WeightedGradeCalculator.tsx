"use client";

import { Building2, Calculator, ExternalLink, RotateCcw } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import SelectMenu from "@/components/ui/SelectMenu";

type GradeKey = "highSchool" | "qudurat" | "tahsili" | "step";
type GradeState = Record<GradeKey, string>;
type WeightState = Record<GradeKey, number>;
type Rule = { gender: string; track: string; highSchool: number; qudurat: number; tahsili: number; step: number; noteAr: string | null; noteEn: string | null };
type University = { id: string; nameAr: string; nameEn: string; logoUrl: string | null; academicYear: string; sourceUrl: string; rules: Rule[] };

const defaults: WeightState = { highSchool: 30, qudurat: 30, tahsili: 40, step: 0 };
const withStepDefaults: WeightState = { highSchool: 30, qudurat: 30, tahsili: 30, step: 10 };

function clampGrade(value: string) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, number));
}

export default function WeightedGradeCalculator({ universities, preferredGender }: { universities: University[]; preferredGender?: string | null }) {
  const t = useTranslations("Tools.weightedGrade");
  const [grades, setGrades] = useState<GradeState>({ highSchool: "", qudurat: "", tahsili: "", step: "" });
  const [weights, setWeights] = useState<WeightState>(defaults);
  const [stepEnabled, setStepEnabled] = useState(false);
  const [selectedUniversityId, setSelectedUniversityId] = useState("");
  const [gender, setGender] = useState<"ALL" | "MALE" | "FEMALE">(preferredGender === "male" ? "MALE" : preferredGender === "female" ? "FEMALE" : "ALL");
  const [track, setTrack] = useState("SCIENCE");

  const selectedUniversity = universities.find((item) => item.id === selectedUniversityId) ?? null;
  const matchingRules = selectedUniversity?.rules.filter((rule) => rule.gender === gender) ?? [];
  const profileRule = matchingRules.find((rule) => rule.track === track) ?? matchingRules.find((rule) => rule.track === "ALL") ?? selectedUniversity?.rules.find((rule) => rule.gender === "ALL" && rule.track === "ALL");
  const activeWeights: WeightState = profileRule ? { highSchool: profileRule.highSchool, qudurat: profileRule.qudurat, tahsili: profileRule.tahsili, step: profileRule.step } : weights;
  const genderOptions = [...new Set(selectedUniversity?.rules.map((rule) => rule.gender) ?? [])];
  const trackOptions = [...new Set(matchingRules.map((rule) => rule.track))];

  const activeKeys = useMemo(() => (["highSchool", "qudurat", "tahsili", ...((profileRule ? profileRule.step > 0 : stepEnabled) ? ["step"] : [])] as GradeKey[]), [stepEnabled, profileRule]);
  const totalWeight = selectedUniversity && !profileRule ? 0 : activeKeys.reduce((sum, key) => sum + activeWeights[key], 0);
  const result = selectedUniversity && !profileRule ? 0 : activeKeys.reduce((sum, key) => sum + clampGrade(grades[key]) * activeWeights[key] / 100, 0);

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
    setSelectedUniversityId("");
    setGender(preferredGender === "male" ? "MALE" : preferredGender === "female" ? "FEMALE" : "ALL");
    setTrack("SCIENCE");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
          <h2 className="font-black">{t("inputsTitle")}</h2>
          <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-black transition hover:bg-muted"><RotateCcw className="size-4" />{t("reset")}</button>
        </div>
        <div className="border-b border-border p-4 sm:p-5">
          <h3 className="mb-3 text-sm font-black">{t("universitiesTitle")}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {universities.map((university) => <button key={university.id} type="button" aria-pressed={selectedUniversityId === university.id} onClick={() => { setSelectedUniversityId(university.id); setGender(preferredGender === "male" ? "MALE" : preferredGender === "female" ? "FEMALE" : "ALL"); setTrack("SCIENCE"); }} className={`flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-start transition ${selectedUniversityId === university.id ? "border-brand bg-brand/5 ring-2 ring-brand/10" : "border-border bg-background hover:border-brand/40"}`}>
              {university.logoUrl ? <Image src={university.logoUrl} alt={university.nameAr} width={44} height={44} unoptimized className="size-11 shrink-0 rounded-xl border border-border bg-white object-contain p-1" /> : <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Building2 className="size-5" /></span>}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-black">{university.nameAr}</span><span className="block truncate text-[11px] text-muted-foreground">{university.nameEn}</span></span>
            </button>)}
            <button type="button" aria-pressed={!selectedUniversityId} onClick={() => setSelectedUniversityId("")} className={`flex min-h-16 items-center gap-3 rounded-2xl border p-3 text-start transition ${!selectedUniversityId ? "border-brand bg-brand/5 ring-2 ring-brand/10" : "border-border bg-background hover:border-brand/40"}`}><span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground"><Calculator className="size-5"/></span><span className="text-sm font-black">{t("customWeights")}</span></button>
          </div>
          {selectedUniversity && <div className="mt-4 grid gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-2">
            {genderOptions.some((value) => value !== "ALL") && <label className="grid gap-1.5 text-xs font-black text-muted-foreground">{t("admissionGender")}<SelectMenu value={gender} onValueChange={(value) => { const nextGender = value as "ALL" | "MALE" | "FEMALE"; setGender(nextGender); const candidates = selectedUniversity?.rules.filter((rule) => rule.gender === nextGender) ?? []; const firstTrack = candidates.find((rule) => rule.track === "SCIENCE")?.track ?? candidates.find((rule) => rule.track === "ALL")?.track ?? candidates[0]?.track; setTrack(firstTrack ?? "ALL"); }} options={[{ value: "ALL", label: t("selectGender") }, { value: "MALE", label: t("male") }, { value: "FEMALE", label: t("female") }]} ariaLabel={t("admissionGender")}/></label>}
            {trackOptions.length > 1 && <label className="grid gap-1.5 text-xs font-black text-muted-foreground">{t("admissionTrack")}<SelectMenu value={track} onValueChange={setTrack} options={trackOptions.map((value) => ({ value, label: t(value === "SCIENCE" ? "scienceTrack" : value === "GENERAL" ? "generalTrack" : value === "MEDICAL" ? "medicalTrack" : value === "ENGINEERING" ? "engineeringTrack" : "allTracks") }))} ariaLabel={t("admissionTrack")}/></label>}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground sm:col-span-2"><span>{t("admissionYear")}: {selectedUniversity.academicYear}</span><a href={selectedUniversity.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-brand hover:underline">{t("officialSource")}<ExternalLink className="size-3"/></a></div>
            {profileRule?.noteAr && <p className="text-xs leading-6 text-muted-foreground sm:col-span-2">{profileRule.noteAr}</p>}
            {!profileRule && <p className="text-xs leading-6 text-amber-700 dark:text-amber-400 sm:col-span-2">{t("chooseUniversityTrack")}</p>}
          </div>}
        </div>
        <div className="grid gap-4 p-4 sm:p-5">
          {(["highSchool", "qudurat", "tahsili"] as GradeKey[]).map((key) => (
            <GradeRow key={key} label={t(key)} grade={grades[key]} weight={activeWeights[key]} weightDisabled={Boolean(selectedUniversity)} onGrade={(value) => setGrades((current) => ({ ...current, [key]: value }))} onWeight={(value) => setWeights((current) => ({ ...current, [key]: value }))} gradeLabel={t("grade")} weightLabel={t("weight")} />
          ))}

          {!selectedUniversity && <div className="rounded-2xl border border-border bg-background p-4">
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
          </div>}
          {((selectedUniversity && (profileRule?.step ?? 0) > 0) || (!selectedUniversity && stepEnabled)) && <div className="mt-4"><GradeRow label={t("step")} grade={grades.step} weight={activeWeights.step} weightDisabled={Boolean(selectedUniversity)} onGrade={(value) => setGrades((current) => ({ ...current, step: value }))} onWeight={(value) => setWeights((current) => ({ ...current, step: value }))} gradeLabel={t("grade")} weightLabel={t("weight")} /></div>}
        </div>
      </section>

      <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-24">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><Calculator className="size-6" /></span>
        <p className="mt-5 text-sm font-black text-muted-foreground">{t("result")}</p>
        <p className="mt-1 text-4xl font-black tabular-nums text-foreground">{selectedUniversity && !profileRule ? "—" : `${result.toFixed(2)}%`}</p>
        {selectedUniversity && !profileRule && <p className="mt-3 text-xs leading-6 text-muted-foreground">{t("chooseUniversityTrack")}</p>}
        {(!selectedUniversity || profileRule) && totalWeight !== 100 && <div className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-xs font-black text-destructive">{t("invalidWeights", { value: totalWeight })}</div>}
      </aside>
      <p className="text-xs font-semibold leading-6 text-muted-foreground lg:col-span-2">{t("note")}</p>
    </div>
  );
}

function GradeRow({ label, grade, weight, onGrade, onWeight, gradeLabel, weightLabel, weightDisabled = false }: { label: string; grade: string; weight: number; onGrade: (value: string) => void; onWeight: (value: number) => void; gradeLabel: string; weightLabel: string; weightDisabled?: boolean }) {
  return (
    <div className="grid min-w-0 gap-4 rounded-2xl border border-border bg-background p-4 md:grid-cols-[minmax(140px,1fr)_minmax(135px,180px)_minmax(135px,180px)] md:items-end">
      <p className="min-w-0 self-center text-sm font-black">{label}</p>
      <label className="grid min-w-0 gap-1.5 text-[11px] font-black text-muted-foreground">{gradeLabel}
        <input inputMode="decimal" value={grade} onChange={(event) => onGrade(event.target.value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[^\d.]/g, "").slice(0, 6))} placeholder="0 - 100" className="h-10 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm font-black !text-foreground caret-foreground outline-none focus:border-brand" />
      </label>
      <label className="grid min-w-0 gap-1.5 text-[11px] font-black text-muted-foreground">{weightLabel}
        <div className="relative min-w-0"><input type="text" inputMode="decimal" value={String(weight)} disabled={weightDisabled} onChange={(event) => { const digits = event.target.value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[^\d.]/g, ""); if (digits === "") { onWeight(0); return; } const value = Number(digits); if (Number.isFinite(value)) onWeight(Math.min(100, Math.max(0, value))); }} className="h-10 w-full min-w-0 rounded-xl border border-border bg-card pe-9 ps-3 text-sm font-black !text-foreground caret-foreground outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-65" /><span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-black text-muted-foreground">%</span></div>
      </label>
    </div>
  );
}
