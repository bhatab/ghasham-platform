"use client";

import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import ModalPortal from "@/components/ui/ModalPortal";
import SelectMenu from "@/components/ui/SelectMenu";
import type { PreviousTrainingTest } from "@/components/tests/TestBuilder";
import type { TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

export default function ExcludePreviousTestsModal({
  open,
  tests,
  selectedIds,
  onChange,
  onClose,
}: {
  open: boolean;
  tests: PreviousTrainingTest[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const copy = isArabic ? { title: "استبعاد اختبارات سابقة", close: "إغلاق", search: "ابحث باسم الاختبار أو المادة", allSubjects: "كل المواد", filter: "فلترة الاختبارات حسب المادة", questions: "سؤال", multiple: "مواد متعددة", empty: "لا توجد اختبارات تطابق البحث.", clear: "مسح التحديد", done: "تم" } : { title: "Exclude previous tests", close: "Close", search: "Search by test name or subject", allSubjects: "All subjects", filter: "Filter tests by subject", questions: "questions", multiple: "Multiple subjects", empty: "No tests match your search.", clear: "Clear selection", done: "Done" };
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState<"all" | TestPrepSubjectKey>("all");

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase(locale);
    return tests.filter((test) => {
      if (subject !== "all" && !test.subjects.includes(subject)) return false;
      if (!needle) return true;
      const subjectText = test.subjects.map((key) => t(`subjects.${key}`)).join(" ");
      return `${test.title} ${subjectText}`.toLocaleLowerCase(locale).includes(needle);
    });
  }, [locale, search, subject, t, tests]);

  if (!open) return null;

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[130] grid place-items-center bg-black/45 p-4" onMouseDown={onClose}>
        <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()} dir={locale.toLowerCase().startsWith("ar") ? "rtl" : "ltr"}>
          <div className="flex items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
            <h2 className="text-base font-black text-foreground">{copy.title}</h2>
            <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted" aria-label={copy.close}><X className="size-4" /></button>
          </div>

          <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_190px]">
            <label className="relative block">
              <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
            </label>
            <SelectMenu<"all" | TestPrepSubjectKey>
              value={subject}
              onValueChange={setSubject}
              options={[{ value: "all" as const, label: copy.allSubjects }, ...ALL_SUBJECTS.map((key) => ({ value: key, label: t(`subjects.${key}`) }))]}
              ariaLabel={copy.filter}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {filtered.length ? (
              <div className="grid gap-2">
                {filtered.map((test) => {
                  const checked = selectedIds.includes(test.id);
                  return (
                    <label key={test.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition", checked ? "border-brand/35 bg-brand/5" : "border-border hover:bg-muted/35")}>
                      <input type="checkbox" checked={checked} onChange={() => toggle(test.id)} className="size-4 shrink-0 accent-brand" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-black text-foreground">{test.title}</span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold text-muted-foreground">
                          <span>{test.questionCount} {copy.questions}</span><span>•</span>
                          <span>{test.subjects.length ? test.subjects.map((key) => t(`subjects.${key}`)).join(isArabic ? "، " : ", ") : copy.multiple}</span><span>•</span>
                          <span>{new Intl.DateTimeFormat(locale.startsWith("ar") ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(test.date))}</span>
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : <div className="grid min-h-40 place-items-center text-sm font-bold text-muted-foreground">{copy.empty}</div>}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border p-4">
            <button type="button" onClick={() => onChange([])} className="text-xs font-black text-muted-foreground hover:text-foreground">{copy.clear}</button>
            <button type="button" onClick={onClose} className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">{copy.done}</button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
