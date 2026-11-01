"use client";

import Image from "next/image";
import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import LatexText from "@/components/math/LatexText";
import AnalyticsRepeatedTestButton from "@/components/tests/AnalyticsRepeatedTestButton";
import SelectMenu from "@/components/ui/SelectMenu";
import { cn } from "@/lib/utils";

type RepeatedQuestion = {
  questionId: string;
  prompt: string;
  options: [string, string, string, string];
  correctOption: number;
  lessonTitle: string;
  sectionTitle: string;
  subject: "math" | "physics" | "chemistry" | "biology";
  wrongCount: number;
  imageUrl: string | null;
};

type SubjectFilter = "all" | RepeatedQuestion["subject"];

export default function AnalyticsRepeatedMistakes({ rangeDays, questions }: { rangeDays: 7 | 14 | 30 | 60; questions: RepeatedQuestion[] }) {
  const locale = useLocale();
  const testT = useTranslations("TestPrep");
  const commonT = useTranslations("TestPrep.ui.common");
  const reviewT = useTranslations("TestPrep.ui.reviewBoxQuestions");
  const analyticsT = useTranslations("Analytics");
  const optionLetters = commonT.raw("answerLabels") as string[];
  const subjectName = useCallback((subject: RepeatedQuestion["subject"]) => testT(`subjects.${subject}`), [testT]);
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>("all");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());

  const availableSubjects = useMemo(() => Array.from(new Set(questions.map((question) => question.subject))), [questions]);
  const availableSections = useMemo(() => {
    const source = subjectFilter === "all" ? questions : questions.filter((question) => question.subject === subjectFilter);
    return Array.from(new Set(source.map((question) => question.sectionTitle))).sort((a, b) => a.localeCompare(b, locale));
  }, [locale, questions, subjectFilter]);

  const filtered = useMemo(() => questions.filter((question) => {
    if (subjectFilter !== "all" && question.subject !== subjectFilter) return false;
    if (sectionFilter !== "all" && question.sectionTitle !== sectionFilter) return false;
    return true;
  }), [questions, sectionFilter, subjectFilter]);

  const toggleSolution = (questionId: string) => {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(questionId)) next.delete(questionId); else next.add(questionId);
      return next;
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-border p-4 sm:p-5">
        <SelectMenu<SubjectFilter>
          value={subjectFilter}
          onValueChange={(value) => {
            setSubjectFilter(value);
            setSectionFilter("all");
          }}
          ariaLabel={reviewT("subjectFilter")}
          triggerClassName="w-40"
          options={[
            { value: "all", label: reviewT("allSubjects") },
            ...availableSubjects.map((subject) => ({ value: subject, label: subjectName(subject) })),
          ]}
        />
        <SelectMenu
          value={sectionFilter}
          onValueChange={setSectionFilter}
          ariaLabel={reviewT("sectionFilter")}
          triggerClassName="w-44"
          options={[{ value: "all", label: reviewT("allSections") }, ...availableSections.map((section) => ({ value: section, label: section }))]}
        />
        <span className="text-xs font-black text-muted-foreground">{filtered.length} {reviewT("question")}</span>
        <div className="ms-auto">
          <AnalyticsRepeatedTestButton rangeDays={rangeDays} count={filtered.length} />
        </div>
      </div>

      {filtered.length ? (
        <div className="grid gap-3 p-4">
          {filtered.map((question) => {
            const showSolution = revealed.has(question.questionId);
            return (
              <article key={question.questionId} className="rounded-2xl border border-border bg-background p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
                    <span>{subjectName(question.subject)}</span><span>•</span><span>{question.sectionTitle}</span><span>•</span><span>{question.lessonTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => toggleSolution(question.questionId)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[11px] font-black text-foreground transition hover:bg-muted">
                      {showSolution ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      {showSolution ? reviewT("hideSolution") : reviewT("showSolution")}
                    </button>
                    <span className="inline-flex h-8 items-center rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 text-[11px] font-black text-red-600 dark:text-red-300">
                      {analyticsT("wrongTimes", { count: question.wrongCount })}
                    </span>
                  </div>
                </div>
                <div className={question.imageUrl ? "grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_180px]" : ""}>
                  <LatexText text={question.prompt} className="text-sm font-black leading-8 sm:text-base" />
                  {question.imageUrl && (
                    <Image src={question.imageUrl} alt={reviewT("imageAlt")} width={360} height={260} unoptimized className="max-h-36 w-full rounded-xl border border-border bg-muted/20 object-contain p-2" />
                  )}
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {question.options.map((option, index) => {
                    const isCorrect = showSolution && index === question.correctOption;
                    return (
                      <div key={`${question.questionId}-${index}`} className={cn("flex min-h-11 items-start gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold", isCorrect ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200" : "border-border bg-card text-foreground")}>
                        <span className={cn("grid size-6 shrink-0 place-items-center rounded-md text-[11px] font-black", isCorrect ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-200" : "bg-muted text-muted-foreground")}>{optionLetters[index]}</span>
                        <LatexText text={option} className="min-w-0 flex-1 leading-6" />
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid min-h-56 place-items-center p-6 text-center">
          <div><TriangleAlert className="mx-auto size-8 text-muted-foreground/60" /><p className="mt-3 text-sm font-black text-muted-foreground">{analyticsT("noRepeatedErrors")}</p></div>
        </div>
      )}
    </>
  );
}
