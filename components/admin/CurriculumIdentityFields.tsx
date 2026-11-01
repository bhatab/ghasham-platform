"use client";

import { useMemo, useState } from "react";
import { Check, Layers3 } from "lucide-react";

export type CurriculumSubject = "math" | "physics" | "chemistry" | "biology";

type SubjectOption = { value: CurriculumSubject; label: string };

export function CurriculumIdentityFields({
  subjects,
  defaultSelected,
  defaultName,
  defaultNames,
  lockDefault = false,
  subjectLabel,
  selectAllLabel,
  nameLabel,
  customNameLabel,
}: {
  subjects: SubjectOption[];
  defaultSelected?: CurriculumSubject[];
  defaultName?: string;
  defaultNames?: Partial<Record<CurriculumSubject, string>>;
  lockDefault?: boolean;
  subjectLabel: string;
  selectAllLabel: string;
  nameLabel: string;
  customNameLabel: string;
  customNameHint: string;
}) {
  const initialSelected = defaultSelected?.length ? defaultSelected : [subjects[0]?.value].filter(Boolean) as CurriculumSubject[];
  const [selected, setSelected] = useState<CurriculumSubject[]>(initialSelected);
  const baseName = defaultName ?? defaultNames?.[initialSelected[0]] ?? "";
  const [customSubjects, setCustomSubjects] = useState<CurriculumSubject[]>(() =>
    initialSelected.filter((subject) => Boolean(defaultNames?.[subject]) && defaultNames?.[subject] !== baseName),
  );
  const locked = useMemo(() => new Set(lockDefault ? initialSelected : []), [initialSelected, lockDefault]);

  const toggle = (subject: CurriculumSubject) => {
    setSelected((current) => {
      if (locked.has(subject)) return current;
      if (current.includes(subject)) {
        if (current.length === 1) return current;
        setCustomSubjects((custom) => custom.filter((item) => item !== subject));
        return current.filter((item) => item !== subject);
      }
      return [...current, subject];
    });
  };

  const toggleCustom = (subject: CurriculumSubject) => {
    setCustomSubjects((current) => current.includes(subject) ? current.filter((item) => item !== subject) : [...current, subject]);
  };

  return (
    <div className="grid gap-5">
      <label className="grid gap-2 text-sm font-bold">
        <span>{nameLabel}</span>
        <input name="groupName" required maxLength={120} defaultValue={baseName} />
      </label>

      <fieldset className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <legend className="text-sm font-black">{subjectLabel}</legend>
          <button type="button" onClick={() => setSelected(subjects.map((subject) => subject.value))} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-black text-brand transition hover:bg-brand/10">
            <Layers3 className="size-3.5" />{selectAllLabel}
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {subjects.map((subject) => {
            const checked = selected.includes(subject.value);
            const isLocked = locked.has(subject.value);
            return (
              <button
                key={subject.value}
                type="button"
                aria-pressed={checked}
                disabled={isLocked}
                onClick={() => toggle(subject.value)}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-sm font-black transition ${checked ? "border-brand bg-brand text-white" : "border-border bg-background text-foreground hover:border-brand/35 hover:bg-brand/[0.03]"} ${isLocked ? "cursor-not-allowed opacity-75" : ""}`}
              >
                <span>{subject.label}</span>
                <span className={`grid size-5 place-items-center rounded-md border ${checked ? "border-white/60 bg-white/15" : "border-border"}`}>{checked && <Check className="size-3.5" />}</span>
              </button>
            );
          })}
        </div>
        {selected.map((subject) => <input key={subject} type="hidden" name="subjects" value={subject} />)}
      </fieldset>

      <div className="grid gap-3">
        {subjects.filter((subject) => selected.includes(subject.value)).map((subject) => {
          const custom = customSubjects.includes(subject.value);
          return (
            <div key={subject.value} className="rounded-2xl border border-border bg-muted/15 p-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-black text-foreground">{subject.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-muted-foreground">{customNameLabel}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={custom}
                    onClick={() => toggleCustom(subject.value)}
                    className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${custom ? "justify-end bg-brand" : "justify-start bg-muted"}`}
                  >
                    <span className="grid size-5 place-items-center rounded-full bg-white shadow-sm"><span className={`size-2 rounded-full ${custom ? "bg-brand" : "bg-border"}`} /></span>
                  </button>
                  <input type="hidden" name={`custom_${subject.value}`} value={custom ? "true" : "false"} />
                </div>
              </div>
              {custom && (
                <input
                  className="mt-3"
                  name={`name_${subject.value}`}
                  required
                  maxLength={120}
                  defaultValue={defaultNames?.[subject.value] ?? baseName}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
