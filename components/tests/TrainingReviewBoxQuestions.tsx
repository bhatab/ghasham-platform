"use client";

import Image from "next/image";
import Link from "next/link";
import { BookMarked, ChevronRight, Eye, EyeOff, Search, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import LatexText from "@/components/math/LatexText";
import SelectMenu from "@/components/ui/SelectMenu";
import { useToast } from "@/components/ui/Toast";

type ReviewQuestion = {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctOption: number;
  lessonTitle: string;
  sectionTitle: string;
  subject: "math" | "physics" | "chemistry" | "biology";
  imageUrl: string | null;
};

type SubjectFilter = "all" | ReviewQuestion["subject"];

export default function TrainingReviewBoxQuestions({ boxId, boxName, questions: initialQuestions }: { boxId: string; boxName: string; questions: ReviewQuestion[] }) {
  const toast = useToast();
  const locale = useLocale();
  const t = useTranslations("TestPrep");
  const commonT = useTranslations("TestPrep.ui.common");
  const copyT = useTranslations("TestPrep.ui.reviewBoxQuestions");
  const optionLetters = commonT.raw("answerLabels") as string[];
  const subjectName = useCallback((subject: ReviewQuestion["subject"]) => t(`subjects.${subject}`), [t]);
  const [questions, setQuestions] = useState(initialQuestions);
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());

  const availableSubjects = useMemo(() => Array.from(new Set(questions.map((question) => question.subject))), [questions]);
  const availableSections = useMemo(() => {
    const source = subjectFilter === "all" ? questions : questions.filter((question) => question.subject === subjectFilter);
    return Array.from(new Set(source.map((question) => question.sectionTitle))).sort((a, b) => a.localeCompare(b, locale));
  }, [locale, questions, subjectFilter]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase(locale);
    return questions.filter((question) => {
      if (subjectFilter !== "all" && question.subject !== subjectFilter) return false;
      if (sectionFilter !== "all" && question.sectionTitle !== sectionFilter) return false;
      if (!needle) return true;
      return `${question.prompt} ${question.options.join(" ")} ${question.lessonTitle} ${question.sectionTitle} ${subjectName(question.subject)}`.toLocaleLowerCase(locale).includes(needle);
    });
  }, [locale, questions, search, sectionFilter, subjectFilter, subjectName]);

  const removeQuestion = async (questionId: string) => {
    if (removingId) return;
    setRemovingId(questionId);
    try {
      const response = await fetch(`/api/tests/review-boxes/${boxId}/questions?questionId=${encodeURIComponent(questionId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("REMOVE_FAILED");
      setQuestions((current) => current.filter((question) => question.id !== questionId));
      toast.success(copyT("removed"));
    } catch {
      toast.error(copyT("removeError"));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="mb-6">
          <Link href="/tests/training/review-boxes" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
            <ChevronRight className="size-4" />
            {copyT("back")}
          </Link>
          <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{boxName}</h1>
        </div>

        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
            <label className="relative min-w-[240px] flex-1">
              <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copyT("search")} className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
            </label>
            <SelectMenu<SubjectFilter>
              value={subjectFilter}
              onValueChange={(value) => { setSubjectFilter(value); setSectionFilter("all"); }}
              ariaLabel={copyT("subjectFilter")}
              triggerClassName="w-40"
              options={[
                { value: "all", label: copyT("allSubjects") },
                ...availableSubjects.map((subject) => ({ value: subject, label: subjectName(subject) })),
              ]}
            />
            <SelectMenu
              value={sectionFilter}
              onValueChange={setSectionFilter}
              ariaLabel={copyT("sectionFilter")}
              triggerClassName="w-44"
              options={[{ value: "all", label: copyT("allSections") }, ...availableSections.map((section) => ({ value: section, label: section }))]}
            />
            <span className="text-xs font-black text-muted-foreground">{filtered.length} {copyT("question")}</span>
          </div>

          {filtered.length ? (
            <div className="grid gap-3 p-4">
              {filtered.map((question) => (
                <article key={question.id} className="rounded-2xl border border-border bg-background p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
                      <span>{subjectName(question.subject)}</span><span>•</span><span>{question.sectionTitle}</span><span>•</span><span>{question.lessonTitle}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setRevealed((current) => { const next = new Set(current); if (next.has(question.id)) next.delete(question.id); else next.add(question.id); return next; })} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[11px] font-black text-foreground transition hover:bg-muted">
                        {revealed.has(question.id) ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        {revealed.has(question.id) ? copyT("hideSolution") : copyT("showSolution")}
                      </button>
                      <button type="button" onClick={() => void removeQuestion(question.id)} disabled={removingId === question.id} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-500/20 px-2.5 text-[11px] font-black text-red-600 transition hover:bg-red-500/5 disabled:opacity-50">
                        <Trash2 className="size-3.5" />{removingId === question.id ? copyT("removing") : copyT("remove")}
                      </button>
                    </div>
                  </div>
                  <div className={question.imageUrl ? "grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_180px]" : ""}>
                    <LatexText text={question.prompt} className="text-sm font-black leading-8 sm:text-base" />
                    {question.imageUrl && <Image src={question.imageUrl} alt={copyT("imageAlt")} width={360} height={260} unoptimized className="max-h-36 w-full rounded-xl border border-border bg-muted/20 object-contain p-2" />}
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, index) => {
                      const isCorrect = revealed.has(question.id) && index === question.correctOption;
                      return (
                        <div key={`${question.id}-${index}`} className={isCorrect ? "flex min-h-11 items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-sm font-bold text-emerald-800 dark:text-emerald-200" : "flex min-h-11 items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-bold text-foreground"}>
                          <span className={isCorrect ? "grid size-6 shrink-0 place-items-center rounded-md bg-emerald-500/15 text-[11px] font-black text-emerald-700 dark:text-emerald-200" : "grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[11px] font-black text-muted-foreground"}>{optionLetters[index]}</span>
                          <LatexText text={option} className="min-w-0 flex-1 leading-6" />
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="grid min-h-56 place-items-center p-6 text-center"><div><BookMarked className="mx-auto size-8 text-muted-foreground/60" /><p className="mt-3 text-sm font-black text-muted-foreground">{copyT("empty")}</p></div></div>
          )}
        </section>
      </section>
    </main>
  );
}
