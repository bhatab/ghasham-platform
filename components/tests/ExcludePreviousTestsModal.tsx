"use client";

import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import type { PreviousTrainingTest } from "@/features/test-prep/types";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import SelectMenu from "@/components/ui/SelectMenu";
import { formatList, formatShortDate, isArabicLocale } from "@/i18n/format";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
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
  const copyT = useTranslations("TestPrep.ui.excludePreviousTests");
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

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        className="flex max-h-[82vh] max-w-2xl flex-col"
        dir={isArabicLocale(locale) ? "rtl" : "ltr"}
        showClose
        closeLabel={copyT("close")}
      >
        <DialogHeader>
          <DialogTitle>{copyT("title")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_190px]">
          <label className="relative block">
            <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={copyT("search")}
              className="pe-10 font-bold"
            />
          </label>
          <SelectMenu<"all" | TestPrepSubjectKey>
            value={subject}
            onValueChange={setSubject}
            options={[
              { value: "all" as const, label: copyT("allSubjects") },
              ...ALL_SUBJECTS.map((key) => ({ value: key, label: t(`subjects.${key}`) })),
            ]}
            ariaLabel={copyT("filter")}
          />
        </div>

        <DialogBody className="flex-1 p-3 sm:p-4">
          {filtered.length ? (
            <div className="grid gap-2">
              {filtered.map((test) => {
                const checked = selectedIds.includes(test.id);
                return (
                  <label
                    key={test.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition",
                      checked ? "border-brand/35 bg-brand/5" : "border-border hover:bg-muted/35",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(test.id)}
                      className="size-4 shrink-0 accent-brand"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black text-foreground">{test.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold text-muted-foreground">
                        <span>{test.questionCount} {copyT("questions")}</span><span>•</span>
                        <span>{test.subjects.length ? formatList(test.subjects.map((key) => t(`subjects.${key}`)), locale) : copyT("multiple")}</span><span>•</span>
                        <span>{formatShortDate(test.date, locale)}</span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="grid min-h-40 place-items-center text-sm font-bold text-muted-foreground">{copyT("empty")}</div>
          )}
        </DialogBody>

        <DialogFooter className="justify-between">
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-xs font-black text-muted-foreground hover:text-foreground"
          >
            {copyT("clear")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover"
          >
            {copyT("done")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
