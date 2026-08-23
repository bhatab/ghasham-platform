"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, ClipboardCheck } from "lucide-react";

import type {
  TestPrepContentGroup,
  TestPrepSubjectKey,
} from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type DeliveryMode = "electronic" | "paper";

type TrainingTestPrepProps = {
  contents: TestPrepContentGroup[];
};

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

const subjectStyles: Record<
  TestPrepSubjectKey,
  { selected: string; available: string; dot: string }
> = {
  math: {
    selected: "border-math bg-math text-white",
    available: "border-math/35 bg-math-light text-math hover:border-math hover:bg-math-light",
    dot: "bg-math",
  },
  physics: {
    selected: "border-physics bg-physics text-white",
    available: "border-physics/35 bg-physics-light text-physics hover:border-physics hover:bg-physics-light",
    dot: "bg-physics",
  },
  chemistry: {
    selected: "border-chemistry bg-chemistry text-white",
    available: "border-chemistry/35 bg-chemistry-light text-chemistry hover:border-chemistry hover:bg-chemistry-light",
    dot: "bg-chemistry",
  },
  biology: {
    selected: "border-biology bg-biology text-white",
    available: "border-biology/35 bg-biology-light text-biology hover:border-biology hover:bg-biology-light",
    dot: "bg-biology",
  },
};

function StepHeader({ number, title }: { number: number; title: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-base font-black leading-none text-white tabular-nums">
        {number}
      </span>
      <h2 className="text-xl font-black text-foreground">{title}</h2>
    </div>
  );
}

export default function TrainingTestPrep({ contents }: TrainingTestPrepProps) {
  const t = useTranslations("TestPrep");
  const [delivery, setDelivery] = useState<DeliveryMode>("electronic");
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>([]);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);

  const selectedContent = useMemo(
    () => contents.find((content) => content.id === selectedContentId) ?? null,
    [contents, selectedContentId],
  );

  const contentSubjectsByKey = useMemo(
    () => new Map(selectedContent?.subjects.map((subject) => [subject.key, subject] as const) ?? []),
    [selectedContent],
  );

  const selectedSubjectData = useMemo(
    () => selectedSubjects
      .map((key) => contentSubjectsByKey.get(key))
      .filter((value) => Boolean(value)),
    [selectedSubjects, contentSubjectsByKey],
  );

  const selectContent = (contentId: string) => {
    setSelectedContentId(contentId);
    setSelectedSubjects([]);
    setSelectedLessonIds([]);
  };

  const toggleSubject = (subjectKey: TestPrepSubjectKey) => {
    const subject = contentSubjectsByKey.get(subjectKey);
    if (!subject) return;

    setSelectedSubjects((current) => {
      if (!current.includes(subjectKey)) return [...current, subjectKey];

      const subjectLessonIds = new Set(subject.lessons.map((lesson) => lesson.id));
      setSelectedLessonIds((ids) => ids.filter((id) => !subjectLessonIds.has(id)));
      return current.filter((item) => item !== subjectKey);
    });
  };

  const toggleLesson = (lessonId: string) => {
    setSelectedLessonIds((current) =>
      current.includes(lessonId)
        ? current.filter((item) => item !== lessonId)
        : [...current, lessonId],
    );
  };

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 md:px-8">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/tests/training"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand"
            >
              <ChevronRight className="h-4 w-4" />
              {t("builder.back")}
            </Link>
            <h1 className="mt-3 text-3xl font-black text-foreground">
              {t("builder.title")}
            </h1>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-5">
            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={1} title={t("steps.delivery")} />
              <div className="grid gap-3 sm:grid-cols-2">
                {(["electronic", "paper"] as const).map((value) => {
                  const active = delivery === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDelivery(value)}
                      className={cn(
                        "flex min-h-16 w-full items-center justify-center rounded-2xl border px-4 py-4 text-center text-base font-black transition-all",
                        active
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-background text-foreground hover:border-brand/30 hover:bg-muted/30",
                      )}
                    >
                      {t(value)}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={2} title={t("steps.content")} />
              {contents.length ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {contents.map((content) => {
                    const active = selectedContentId === content.id;
                    return (
                      <button
                        key={content.id}
                        type="button"
                        onClick={() => selectContent(content.id)}
                        className={cn(
                          "flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-start transition-all",
                          active
                            ? "border-brand bg-brand text-white"
                            : "border-border bg-background text-foreground hover:border-brand/35 hover:bg-muted/30",
                        )}
                      >
                        <span className="font-black">{content.name}</span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-1 text-[11px] font-extrabold",
                            active ? "bg-white/15 text-white" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {t("contentSubjectsCount", { count: content.subjects.length })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
                  {t("noTestContent")}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={3} title={t("steps.subjects")} />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {ALL_SUBJECTS.map((subjectKey) => {
                  const available = contentSubjectsByKey.has(subjectKey);
                  const active = selectedSubjects.includes(subjectKey);
                  const styles = subjectStyles[subjectKey];

                  return (
                    <button
                      key={subjectKey}
                      type="button"
                      disabled={!available}
                      onClick={() => toggleSubject(subjectKey)}
                      className={cn(
                        "relative flex min-h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border px-3 py-4 text-center transition-all",
                        available && (active ? styles.selected : styles.available),
                        !available && "cursor-not-allowed border-border/60 bg-muted/35 text-muted-foreground/50",
                      )}
                    >
                      <span className={cn("h-2.5 w-2.5 rounded-full", available ? styles.dot : "bg-muted-foreground/25")} />
                      <span className="text-sm font-black sm:text-base">
                        {t(`subjects.${subjectKey}`)}
                      </span>
                      {!available && (
                        <span className="text-[11px] font-semibold">{t("notIncluded")}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {!selectedContent && (
                <p className="mt-3 text-xs font-semibold text-muted-foreground">
                  {t("chooseContentFirst")}
                </p>
              )}
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={4} title={t("steps.lessons")} />

              {!selectedContent ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
                  {t("chooseContentFirst")}
                </div>
              ) : !selectedSubjectData.length ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
                  {t("selectSubjectFirst")}
                </div>
              ) : (
                <div className="grid gap-4">
                  {selectedSubjectData.map((subject) => {
                    if (!subject) return null;
                    const styles = subjectStyles[subject.key];
                    return (
                      <div
                        key={subject.key}
                        className="rounded-2xl border border-border/70 bg-background p-4 sm:p-5"
                      >
                        <div className="mb-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className={cn("h-2.5 w-2.5 rounded-full", styles.dot)} />
                            <h3 className="font-black text-foreground">
                              {t(`subjects.${subject.key}`)}
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-muted-foreground">
                            {t("lessonsCount", { count: subject.lessons.length })}
                          </span>
                        </div>

                        {subject.lessons.length ? (
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {subject.lessons.map((lesson) => {
                              const active = selectedLessonIds.includes(lesson.id);
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => toggleLesson(lesson.id)}
                                  className={cn(
                                    "min-h-11 w-full rounded-2xl border px-3 py-2 text-xs font-bold transition-all",
                                    active
                                      ? styles.selected
                                      : "border-border bg-card text-foreground hover:bg-muted/30",
                                  )}
                                  title={lesson.sectionTitle}
                                >
                                  {lesson.title}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">{t("noLessons")}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={5} title={t("steps.settings")} />
              <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center">
                <p className="text-lg font-black text-foreground">{t("comingSoon")}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {t("settingsDescription")}
                </p>
              </div>
            </section>
          </div>

          <aside className="h-max rounded-3xl border border-border/70 bg-card p-6 shadow-sm xl:sticky xl:top-24">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand/10 text-brand">
                <ClipboardCheck className="h-5 w-5" />
              </span>
              <h2 className="text-lg font-black text-foreground">{t("selectionSummary")}</h2>
            </div>

            <div className="mt-5 grid gap-3">
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.delivery")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {t(delivery)}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.content")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {selectedContent?.name ?? t("noneSelected")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.subjects")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {selectedSubjects.length
                    ? selectedSubjects.map((item) => t(`subjects.${item}`)).join(" • ")
                    : t("noneSelected")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.lessonCount")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {selectedLessonIds.length}
                </p>
              </div>
            </div>

            <button
              type="button"
              className="mt-5 inline-flex w-full items-center justify-center rounded-2xl bg-brand px-4 py-3 text-sm font-black text-white transition-colors hover:bg-brand-hover"
            >
              {t("continueButton")}
            </button>
          </aside>
        </div>
      </section>
    </main>
  );
}
