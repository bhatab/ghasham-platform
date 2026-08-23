"use client";

import { useMemo, useState } from "react";
import { Check, Layers3 } from "lucide-react";

type Subject = "math" | "physics" | "chemistry" | "biology";

type Props = {
  label: string;
  selectAllLabel: string;
  subjects: Array<{ value: Subject; label: string }>;
  defaultSelected?: Subject[];
  lockDefault?: boolean;
};

export function CurriculumScopeFields({ label, selectAllLabel, subjects, defaultSelected, lockDefault = false }: Props) {
  const initialSelected = defaultSelected?.length ? defaultSelected : subjects.map((subject) => subject.value);
  const [selected, setSelected] = useState<Subject[]>(initialSelected);
  const locked = useMemo(() => new Set(lockDefault ? initialSelected : []), [initialSelected, lockDefault]);
  const allSelected = selected.length === subjects.length;

  const toggleSubject = (subject: Subject) => {
    setSelected((current) => {
      if (locked.has(subject)) return current;
      if (current.includes(subject)) return current.length === 1 ? current : current.filter((item) => item !== subject);
      return [...current, subject];
    });
  };

  const toggleAll = () => setSelected(subjects.map((subject) => subject.value));

  return (
    <fieldset className="grid gap-3 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-black">{label}</legend>
        <button type="button" onClick={toggleAll} disabled={allSelected} className="inline-flex min-h-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-black text-brand transition hover:bg-brand/10 disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent">
          <Layers3 className="size-3.5" />
          {selectAllLabel}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {subjects.map((subject) => {
          const checked = selected.includes(subject.value);
          const isLocked = locked.has(subject.value);
          return (
            <label key={subject.value} className={`admin-choice-card ${checked ? "is-selected" : ""} ${isLocked ? "cursor-default" : ""}`}>
              <input
                type="checkbox"
                name="subjects"
                value={subject.value}
                checked={checked}
                onChange={() => toggleSubject(subject.value)}
                aria-readonly={isLocked}
                className="sr-only"
              />
              <span className="flex items-center gap-2">
                <span className={`grid size-5 place-items-center rounded-md border ${checked ? "border-brand bg-brand text-white" : "border-border"}`}>
                  {checked && <Check className="size-3.5" />}
                </span>
                {subject.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
