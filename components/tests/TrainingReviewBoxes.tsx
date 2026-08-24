"use client";

import Link from "next/link";
import { BookMarked, ChevronLeft, ChevronRight, FilePlus2, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";

import ReviewBoxCreateModal from "@/components/tests/ReviewBoxCreateModal";
import SelectMenu from "@/components/ui/SelectMenu";

type ReviewBoxItem = {
  id: string;
  name: string;
  questionCount: number;
  updatedAt: string;
};

type SortMode = "updated" | "questions_desc" | "questions_asc";

export default function TrainingReviewBoxes({ initialBoxes }: { initialBoxes: ReviewBoxItem[] }) {
  const router = useRouter();
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const copy = isArabic ? {
    back: "العودة للاختبارات التدريبية", title: "صناديق المراجعة", search: "ابحث باسم الصندوق", sortAria: "ترتيب صناديق المراجعة",
    newest: "الأحدث تعديلًا", most: "الأكثر أسئلة", least: "الأقل أسئلة", createTest: "إنشاء اختبار", createBox: "إنشاء صندوق",
    question: "سؤال", noMatch: "لا توجد صناديق تطابق البحث.", empty: "لا توجد صناديق مراجعة بعد",
  } : {
    back: "Back to training tests", title: "Review boxes", search: "Search review boxes", sortAria: "Sort review boxes",
    newest: "Recently updated", most: "Most questions", least: "Fewest questions", createTest: "Create test", createBox: "Create box",
    question: "questions", noMatch: "No review boxes match your search.", empty: "No review boxes yet",
  };
  const [boxes, setBoxes] = useState(initialBoxes);
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("updated");
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase(locale);
    const items = needle ? boxes.filter((box) => box.name.toLocaleLowerCase(locale).includes(needle)) : [...boxes];
    return items.sort((a, b) => {
      if (sortMode === "questions_desc") return b.questionCount - a.questionCount || a.name.localeCompare(b.name, locale);
      if (sortMode === "questions_asc") return a.questionCount - b.questionCount || a.name.localeCompare(b.name, locale);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [boxes, locale, search, sortMode]);

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="mb-6">
          <Link href="/tests/training" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
            <ChevronRight className="size-4" />
            {copy.back}
          </Link>
          <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{copy.title}</h1>
        </div>

        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
            <label className="relative min-w-[240px] flex-1">
              <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
            </label>
            <SelectMenu<SortMode>
              value={sortMode}
              onValueChange={setSortMode}
              ariaLabel={copy.sortAria}
              triggerClassName="w-44"
              options={[
                { value: "updated", label: copy.newest },
                { value: "questions_desc", label: copy.most },
                { value: "questions_asc", label: copy.least },
              ]}
            />
            <button type="button" onClick={() => router.push("/tests/training/new?source=review-boxes")} disabled={!boxes.length} className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand/25 bg-brand/5 px-4 text-sm font-black text-brand transition hover:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-45">
              <FilePlus2 className="size-4" />{copy.createTest}
            </button>
            <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover">
              <Plus className="size-4" />{copy.createBox}
            </button>
          </div>

          {filtered.length ? (
            <div className="divide-y divide-border">
              {filtered.map((box) => (
                <button key={box.id} type="button" onClick={() => router.push(`/tests/training/review-boxes/${box.id}`)} className="group flex w-full items-center justify-between gap-3 p-4 text-start transition hover:bg-muted/30">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><BookMarked className="size-5" /></span>
                    <div className="min-w-0"><p className="truncate text-sm font-black text-foreground">{box.name}</p><p className="mt-1 text-xs font-bold text-muted-foreground">{box.questionCount} {copy.question}</p></div>
                  </div>
                  <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
                </button>
              ))}
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center p-6 text-center">
              <div><BookMarked className="mx-auto size-9 text-muted-foreground/60" /><p className="mt-3 text-sm font-black text-muted-foreground">{boxes.length ? copy.noMatch : copy.empty}</p>{!boxes.length && <button type="button" onClick={() => setCreateOpen(true)} className="mt-4 h-10 rounded-xl bg-brand px-4 text-sm font-black text-white">{copy.createBox}</button>}</div>
            </div>
          )}
        </section>
      </section>

      <ReviewBoxCreateModal open={createOpen} onOpenChange={setCreateOpen} onCreated={(box) => setBoxes((current) => [{ id: box.id, name: box.name, questionCount: box.questionCount, updatedAt: box.updatedAt ?? new Date().toISOString() }, ...current])} />
    </main>
  );
}
