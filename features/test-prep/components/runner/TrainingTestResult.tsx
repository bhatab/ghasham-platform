"use client";

import Link from "next/link";
import {
  CheckCircle2,
  CircleMinus,
  Clock3,
  Flag,
  MessageSquareWarning,
  Hash,
  TimerReset,
  Trophy,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";

import LatexText from "@/components/math/LatexText";
import CornerConfetti from "@/components/ui/CornerConfetti";
import { formatElapsedTime } from "@/features/test-prep/components/runner/runner-format";
import type { FinishResult } from "@/features/test-prep/components/runner/types";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/Toast";

type SubjectKey = "math" | "physics" | "chemistry" | "biology";

export type ResultDetails = {
  test: FinishResult & { id: string; completedAt: string | null };
  questions: Array<{
    id: string;
    position: number;
    prompt: string;
    options: string[];
    selectedDisplayIndex: number | null;
    correctDisplayIndex: number;
    status: "correct" | "wrong" | "unanswered";
    responseTimeMs: number | null;
    isFlagged: boolean;
    lesson: { id: string; title: string; subject: SubjectKey };
  }>;
  lessons: Array<{
    id: string;
    title: string;
    subject: SubjectKey;
    correct: number;
    total: number;
    accuracy: number;
  }>;
};

type Tab = "summary" | "questions" | "lessons";
type Filter = "all" | "correct" | "wrong" | "unanswered";
type SubjectFilter = "all" | SubjectKey;

function gradeKey(score: number) {
  if (score >= 90) return "excellent";
  if (score >= 80) return "veryGood";
  if (score >= 70) return "good";
  if (score >= 60) return "acceptable";
  return "needsImprovement";
}

function chooseStrongest(lessons: ResultDetails["lessons"]) {
  const candidates = lessons.filter((lesson) => lesson.correct > 0);
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) =>
    b.correct - a.correct
    || b.accuracy - a.accuracy
    || b.total - a.total
    || a.title.localeCompare(b.title, "ar"),
  )[0] ?? null;
}

function chooseWeakest(lessons: ResultDetails["lessons"]) {
  const candidates = lessons.filter((lesson) => lesson.total > 0 && lesson.accuracy < 70);
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) =>
    a.accuracy - b.accuracy
    || a.correct - b.correct
    || b.total - a.total
    || a.title.localeCompare(b.title, "ar"),
  )[0] ?? null;
}

export function TrainingTestResult({
  testId,
  title,
  result,
  backHref = "/tests/training",
  initialDetails = null,
}: {
  testId: string;
  title: string;
  result: FinishResult;
  backHref?: string;
  initialDetails?: ResultDetails | null;
}) {
  const t = useTranslations("TestPrep.ui.result");
  const subjectT = useTranslations("TestPrep.subjects");
  const toast = useToast();
  const locale = useLocale();
  const [detailsState, setDetailsState] = useState<{ testId: string | null; details: ResultDetails | null }>(() => initialDetails ? { testId, details: initialDetails } : { testId: null, details: null });
  const details = detailsState.testId === testId ? detailsState.details : null;
  const loading = detailsState.testId !== testId;
  const [tab, setTab] = useState<Tab>("summary");
  const [reportQuestionId, setReportQuestionId] = useState<string | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>("all");
  const score = Math.round(result.scorePercent ?? 0);
  const celebrate = score >= 80;
  const grade = gradeKey(score);
  const averageQuestionSeconds = result.questionCount > 0 ? Math.round(result.elapsedSeconds / result.questionCount) : 0;

  useEffect(() => {
    if (initialDetails) return;
    let cancelled = false;
    void fetch(`/api/tests/training/${encodeURIComponent(testId)}/result`, { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<ResultDetails> : null)
      .catch(() => null)
      .then((payload) => {
        if (!cancelled) setDetailsState({ testId, details: payload });
      });
    return () => { cancelled = true; };
  }, [initialDetails, testId]);

  const subjects = useMemo(() => {
    if (!details) return [] as SubjectKey[];
    return Array.from(new Set(details.questions.map((question) => question.lesson.subject)));
  }, [details]);

  const filteredQuestions = useMemo(() => {
    if (!details) return [];
    return details.questions.filter((question) => {
      const statusMatches = filter === "all" || question.status === filter;
      const subjectMatches = subjectFilter === "all" || question.lesson.subject === subjectFilter;
      return statusMatches && subjectMatches;
    });
  }, [details, filter, subjectFilter]);

  const submitQuestionReport = async () => {
    if (!reportQuestionId || !reportNote.trim() || reportBusy) return;
    setReportBusy(true);
    try {
      const response = await fetch("/api/tests/questions/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: reportQuestionId, note: reportNote.trim() }),
      });
      if (!response.ok) throw new Error("QUESTION_REPORT_FAILED");
      setReportQuestionId(null);
      setReportNote("");
      toast.success(t("reportSuccess"));
    } catch {
      toast.error(t("reportFailed"));
    } finally {
      setReportBusy(false);
    }
  };

  const strongest = details ? chooseStrongest(details.lessons) : null;
  const weakest = details ? chooseWeakest(details.lessons) : null;

  const lessonGroups = useMemo(() => {
    if (!details) return [] as Array<{ subject: SubjectKey; lessons: ResultDetails["lessons"] }>;
    const relevant = subjectFilter === "all"
      ? details.lessons
      : details.lessons.filter((lesson) => lesson.subject === subjectFilter);
    const map = new Map<SubjectKey, ResultDetails["lessons"]>();
    for (const lesson of relevant) {
      const current = map.get(lesson.subject) ?? [];
      current.push(lesson);
      map.set(lesson.subject, current);
    }
    return Array.from(map.entries()).map(([subject, lessons]) => ({ subject, lessons }));
  }, [details, subjectFilter]);

  return (
    <main className="relative min-h-dvh bg-muted/20 px-4 py-7 text-foreground sm:px-6 lg:px-8">
      {celebrate && <CornerConfetti />}
      <div className="mx-auto max-w-6xl space-y-5">
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="grid gap-5 border-b border-border p-5 sm:p-6 md:grid-cols-[180px_minmax(0,1fr)] md:items-center">
            <div className="mx-auto grid size-36 place-items-center rounded-full border-[12px] border-brand/15 bg-brand/[0.03] text-center">
              <div>
                <p className="text-4xl font-black text-brand tabular-nums">{score}%</p>
                <p className={cn("mx-auto mt-1 max-w-[96px] text-center font-black leading-4 text-foreground", grade === "needsImprovement" ? "text-[11px]" : "text-sm")}>{t(`grades.${grade}`)}</p>
              </div>
            </div>
            <div className="text-center md:text-start">
              <h1 className="text-xl font-black sm:text-2xl">{title}</h1>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5">
            <ResultStat label={t("totalQuestions")} value={String(result.questionCount)} icon={Hash} />
            <ResultStat label={t("correctQuestions")} value={String(result.correctCount)} icon={CheckCircle2} tone="success" />
            <ResultStat label={t("wrongQuestions")} value={String(result.wrongCount)} icon={XCircle} tone="danger" />
            <ResultStat label={t("unansweredQuestions")} value={String(result.unansweredCount)} icon={CircleMinus} />
          </div>

          <div className="grid grid-cols-3 border-t border-border p-2 sm:px-4">
            {(["summary", "questions", "lessons"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={cn(
                  "h-10 min-w-0 rounded-xl px-2 text-xs font-black transition sm:text-sm",
                  tab === value ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t(`tabs.${value}`)}
              </button>
            ))}
          </div>
        </section>

        {tab === "summary" && (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <InsightCard icon={Clock3} title={t("elapsedTime")} value={formatElapsedTime(result.elapsedSeconds)} />
            <InsightCard icon={TimerReset} title={t("averageQuestionTime")} value={formatElapsedTime(averageQuestionSeconds)} />
            <InsightCard icon={Trophy} title={t("bestLesson")} value={strongest?.title ?? "—"} />
            <InsightCard icon={XCircle} title={t("weakestLesson")} value={weakest?.title ?? "—"} />
          </section>
        )}

        {tab === "questions" && (
          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-black">{t("questionDetails")}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {subjects.length > 1 && (
                  <SubjectTabs subjects={subjects} value={subjectFilter} onChange={setSubjectFilter} subjectT={subjectT} allLabel={t("allSubjects")} />
                )}
                <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
                  {(["all", "correct", "wrong", "unanswered"] as const).map((value) => (
                    <button key={value} type="button" onClick={() => setFilter(value)} className={cn("rounded-lg px-3 py-1.5 text-xs font-black", filter === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>{t(`filters.${value}`)}</button>
                  ))}
                </div>
              </div>
            </div>
            {loading ? <ResultSkeleton /> : (
              <div className="mt-5 grid gap-3">
                {filteredQuestions.map((question) => (
                  <article key={question.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-black text-muted-foreground">
                          <span>{t("questionNumber", { number: question.position + 1 })}</span>
                          <span>•</span><span>{subjectT(question.lesson.subject)}</span>
                          <span>•</span><span>{question.lesson.title}</span>
                          {question.isFlagged && <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300"><Flag className="size-3" />{t("flagged")}</span>}
                        </div>
                        <LatexText text={question.prompt} className="text-sm font-black leading-7" />
                      </div>
                      <StatusPill status={question.status} label={t(`status.${question.status}`)} />
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, index) => {
                        const isCorrect = index === question.correctDisplayIndex;
                        const isSelected = index === question.selectedDisplayIndex;
                        return (
                          <div key={index} className={cn("flex min-h-12 items-start gap-2 rounded-xl border px-3 py-2 text-xs font-bold leading-6", isCorrect ? "border-emerald-500/35 bg-emerald-500/8" : isSelected ? "border-destructive/35 bg-destructive/5" : "border-border")}>
                            <span className="shrink-0 font-black">{choiceLabel(index, locale)}</span>
                            <LatexText text={option} className="min-w-0 flex-1" />
                            {(isSelected || isCorrect) && (
                              <span className="ms-auto flex shrink-0 flex-col items-end gap-1 text-[10px] font-black">
                                {isSelected && <span className="rounded-full bg-brand px-2.5 py-1 text-white shadow-sm">{t("yourChoice")}</span>}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3">
                      {reportQuestionId === question.id ? (
                        <div className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row">
                          <textarea value={reportNote} onChange={(event) => setReportNote(event.target.value.slice(0, 1000))} maxLength={1000} rows={2} placeholder={t("reportNotePlaceholder")} className="min-h-16 min-w-0 flex-1 resize-y rounded-lg border border-border bg-card px-3 py-2 text-xs outline-none focus:border-brand" />
                          <div className="flex shrink-0 gap-2 sm:flex-col"><button type="button" disabled={reportBusy || !reportNote.trim()} onClick={() => void submitQuestionReport()} className="rounded-lg bg-brand px-3 py-2 text-xs font-black text-white disabled:opacity-50">{reportBusy ? t("reportSending") : t("reportSend")}</button><button type="button" onClick={() => { setReportQuestionId(null); setReportNote(""); }} className="rounded-lg border border-border px-3 py-2 text-xs font-black">{t("reportCancel")}</button></div>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setReportQuestionId(question.id)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-bold text-muted-foreground transition hover:bg-muted hover:text-foreground"><MessageSquareWarning className="size-4" />{t("reportQuestion")}</button>
                      )}
                    </div>
                  </article>
                ))}
                {!filteredQuestions.length && <div className="grid min-h-32 place-items-center rounded-2xl border border-dashed border-border text-sm font-bold text-muted-foreground">{t("emptyFilter")}</div>}
              </div>
            )}
          </section>
        )}

        {tab === "lessons" && (
          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-black">{t("lessonEvaluation")}</h2>
              {subjects.length > 1 && (
                <SubjectTabs subjects={subjects} value={subjectFilter} onChange={setSubjectFilter} subjectT={subjectT} allLabel={t("allSubjects")} />
              )}
            </div>
            {loading ? <ResultSkeleton /> : (
              <div className="mt-5 space-y-6">
                {lessonGroups.map((group) => (
                  <section key={group.subject}>
                    {subjects.length > 1 && <h3 className="mb-3 text-sm font-black text-muted-foreground">{subjectT(group.subject)}</h3>}
                    <div className="grid gap-3 md:grid-cols-2">
                      {group.lessons.map((lesson) => (
                        <div key={lesson.id} className="rounded-2xl border border-border bg-background p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div><p className="text-sm font-black">{lesson.title}</p><p className="mt-1 text-[11px] font-bold text-muted-foreground">{lesson.correct}/{lesson.total}</p></div>
                            <span className={cn("rounded-lg px-2.5 py-1 text-xs font-black", lesson.accuracy >= 80 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : lesson.accuracy >= 70 ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-destructive/10 text-destructive")}>{Math.round(lesson.accuracy)}%</span>
                          </div>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${lesson.accuracy}%` }} /></div>
                          <p className="mt-2 text-[11px] font-bold text-muted-foreground">{lesson.accuracy >= 80 ? t("lessonStrong") : lesson.accuracy >= 70 ? t("lessonSteady") : t("lessonWeak")}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
                {!lessonGroups.length && <div className="grid min-h-32 place-items-center rounded-2xl border border-dashed border-border text-sm font-bold text-muted-foreground">—</div>}
              </div>
            )}
          </section>
        )}

        <Link href={backHref} className="flex h-11 w-full items-center justify-center rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand/90">
          {t("back")}
        </Link>
      </div>
    </main>
  );
}


function choiceLabel(index: number, locale: string) {
  if (locale.startsWith("ar")) {
    return ["أ", "ب", "ج", "د"][index] ?? String(index + 1);
  }
  return String.fromCharCode(65 + index);
}

function SubjectTabs({
  subjects,
  value,
  onChange,
  subjectT,
  allLabel,
}: {
  subjects: SubjectKey[];
  value: SubjectFilter;
  onChange: (value: SubjectFilter) => void;
  subjectT: (key: SubjectKey) => string;
  allLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
      <button type="button" onClick={() => onChange("all")} className={cn("rounded-lg px-3 py-1.5 text-xs font-black", value === "all" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>{allLabel}</button>
      {subjects.map((subject) => (
        <button key={subject} type="button" onClick={() => onChange(subject)} className={cn("rounded-lg px-3 py-1.5 text-xs font-black", value === subject ? "bg-background text-foreground shadow-sm" : "text-muted-foreground")}>{subjectT(subject)}</button>
      ))}
    </div>
  );
}

function ResultStat({ label, value, icon: Icon, tone }: { label: string; value: string; icon: LucideIcon; tone?: "success" | "danger" }) {
  return <div className="rounded-2xl border border-border bg-background p-4 text-center"><Icon className={cn("mx-auto size-4", tone === "success" ? "text-emerald-600" : tone === "danger" ? "text-destructive" : "text-muted-foreground")} /><p className="mt-2 text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 text-xl font-black">{value}</p></div>;
}

function InsightCard({ icon: Icon, title, value }: { icon: LucideIcon; title: string; value: string }) {
  return <div className="rounded-2xl border border-border bg-card p-4 shadow-sm"><div className="flex items-center gap-2 text-xs font-black text-muted-foreground"><Icon className="size-4 text-brand" />{title}</div><p className="mt-2 text-sm font-black leading-6">{value}</p></div>;
}

function StatusPill({ status, label }: { status: "correct" | "wrong" | "unanswered"; label: string }) {
  return <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black", status === "correct" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : status === "wrong" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>{label}</span>;
}

function ResultSkeleton() {
  return <div className="mt-5 grid gap-3">{[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>;
}
