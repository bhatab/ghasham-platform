"use client";

import { useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Archive,
  BarChart3,
  BookMarked,
  ChevronLeft,
  CircleAlert,
  ClipboardCheck,
  History,
  Plus,
} from "lucide-react";

import type { TestPrepSubjectGroup, TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type DeliveryMode = "electronic" | "paper";

type TrainingTestPrepProps = {
  courseName: string | null;
  subjects: TestPrepSubjectGroup[];
};

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

const subjectClasses: Record<TestPrepSubjectKey, { active: string; idle: string }> = {
  math: {
    active: "border-math bg-math-light text-math",
    idle: "border-border bg-background text-foreground hover:border-math/40 hover:bg-math-light/60",
  },
  physics: {
    active: "border-physics bg-physics-light text-physics",
    idle: "border-border bg-background text-foreground hover:border-physics/40 hover:bg-physics-light/60",
  },
  chemistry: {
    active: "border-chemistry bg-chemistry-light text-chemistry",
    idle: "border-border bg-background text-foreground hover:border-chemistry/40 hover:bg-chemistry-light/60",
  },
  biology: {
    active: "border-biology bg-biology-light text-biology",
    idle: "border-border bg-background text-foreground hover:border-biology/40 hover:bg-biology-light/60",
  },
};

function StepHeader({ number, title }: { number: number; title: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand text-base font-black text-white">
        {number}
      </span>
      <h2 className="text-xl font-black text-foreground">{title}</h2>
    </div>
  );
}

export default function TrainingTestPrep({
  courseName,
  subjects,
}: TrainingTestPrepProps) {
  const t = useTranslations("TestPrep");
  const builderRef = useRef<HTMLDivElement>(null);
  const [delivery, setDelivery] = useState<DeliveryMode>("electronic");
  const [selectedContent, setSelectedContent] = useState("collections");
  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>([]);
  const [selectedCurricula, setSelectedCurricula] = useState<Partial<Record<TestPrepSubjectKey, string>>>({});
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);

  const contentOptions = [
    { id: "collections", label: t("versions.collections") },
    { id: "mastery", label: t("versions.mastery") },
    { id: "question-bank", label: t("versions.questionBank") },
  ];

  const subjectsByKey = useMemo(
    () => new Map(subjects.map((subject) => [subject.key, subject])),
    [subjects],
  );

  const selectedSubjectGroups = useMemo(
    () => subjects.filter((subject) => selectedSubjects.includes(subject.key)),
    [subjects, selectedSubjects],
  );

  const selectedLessonsCount = selectedLessonIds.length;

  const toggleSubject = (subjectKey: TestPrepSubjectKey) => {
    const available = subjectsByKey.get(subjectKey);
    if (!available) return;

    setSelectedSubjects((current) => {
      if (!current.includes(subjectKey)) return [...current, subjectKey];

      const lessonIds = new Set(
        available.curricula.flatMap((curriculum) => curriculum.lessons.map((lesson) => lesson.id)),
      );
      setSelectedLessonIds((ids) => ids.filter((id) => !lessonIds.has(id)));
      setSelectedCurricula((currentCurricula) => {
        const next = { ...currentCurricula };
        delete next[subjectKey];
        return next;
      });
      return current.filter((item) => item !== subjectKey);
    });
  };

  const selectCurriculum = (subject: TestPrepSubjectGroup, curriculumId: string) => {
    const subjectLessonIds = new Set(
      subject.curricula.flatMap((curriculum) => curriculum.lessons.map((lesson) => lesson.id)),
    );
    setSelectedLessonIds((ids) => ids.filter((id) => !subjectLessonIds.has(id)));
    setSelectedCurricula((current) => ({ ...current, [subject.key]: curriculumId }));
  };

  const toggleLesson = (lessonId: string) => {
    setSelectedLessonIds((current) =>
      current.includes(lessonId)
        ? current.filter((item) => item !== lessonId)
        : [...current, lessonId],
    );
  };

  const scrollToBuilder = () => {
    builderRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const dashboardCards = [
    { key: "history", icon: History, title: t("dashboard.history") },
    { key: "analytics", icon: BarChart3, title: t("dashboard.analytics") },
    { key: "reviewBoxes", icon: BookMarked, title: t("dashboard.reviewBoxes") },
    { key: "errors", icon: CircleAlert, title: t("dashboard.errors") },
  ];

  return (
    <main className="min-h-screen bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 md:px-8">
        <div className="mb-8 grid gap-4">
          <button
            type="button"
            onClick={scrollToBuilder}
            className="group flex w-full items-center justify-between gap-5 rounded-3xl border border-brand/25 bg-card p-6 text-start shadow-sm transition-all hover:border-brand/50 hover:bg-brand/[0.03] md:p-8"
          >
            <div className="min-w-0">
              <p className="text-2xl font-black text-foreground sm:text-3xl">{t("dashboard.newTest")}</p>
              {courseName && (
                <p className="mt-2 truncate text-sm font-semibold text-muted-foreground">{courseName}</p>
              )}
            </div>
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand text-white transition-transform group-hover:scale-105">
              <Plus className="h-6 w-6" />
            </span>
          </button>

          <div className="grid gap-4 sm:grid-cols-2">
            {dashboardCards.map(({ key, icon: Icon, title }) => (
              <div
                key={key}
                className="flex min-h-28 items-center gap-4 rounded-3xl border border-border/70 bg-card p-5 shadow-sm"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-black text-foreground">{title}</h2>
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">{t("dashboard.comingSoon")}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div ref={builderRef} className="scroll-mt-24 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-5">
            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={1} title={t("steps.delivery")} />
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["electronic", t("electronic")],
                  ["paper", t("paper")],
                ] as const).map(([value, label]) => {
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
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={2} title={t("steps.content")} />
              <div className="grid gap-3 sm:grid-cols-3">
                {contentOptions.map((option) => {
                  const active = selectedContent === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSelectedContent(option.id)}
                      className={cn(
                        "min-h-14 w-full rounded-2xl border px-4 py-3 text-sm font-black transition-all",
                        active
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-background text-foreground hover:border-brand/30 hover:bg-muted/30",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={3} title={t("steps.subjects")} />
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {ALL_SUBJECTS.map((subjectKey) => {
                  const subject = subjectsByKey.get(subjectKey);
                  const available = Boolean(subject);
                  const active = selectedSubjects.includes(subjectKey);
                  return (
                    <button
                      key={subjectKey}
                      type="button"
                      disabled={!available}
                      onClick={() => toggleSubject(subjectKey)}
                      className={cn(
                        "flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-2xl border px-3 py-4 text-center transition-all",
                        available && (active ? subjectClasses[subjectKey].active : subjectClasses[subjectKey].idle),
                        !available && "cursor-not-allowed border-border/50 bg-muted/40 text-muted-foreground/55",
                      )}
                    >
                      <span className="text-sm font-black sm:text-base">{t(`subjects.${subjectKey}`)}</span>
                      {!available && <span className="text-[11px] font-semibold">{t("notIncluded")}</span>}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <StepHeader number={4} title={t("steps.curriculumLessons")} />

              {!selectedSubjectGroups.length ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
                  {t("selectSubjectFirst")}
                </div>
              ) : (
                <div className="grid gap-5">
                  {selectedSubjectGroups.map((subject) => {
                    const selectedCurriculumId = selectedCurricula[subject.key];
                    const selectedCurriculum = subject.curricula.find((item) => item.id === selectedCurriculumId);

                    return (
                      <div key={subject.key} className="rounded-2xl border border-border/70 bg-background p-4 sm:p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-lg font-black text-foreground">{t(`subjects.${subject.key}`)}</h3>
                          <span className="text-xs font-bold text-muted-foreground">{t("chooseCurriculum")}</span>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {subject.curricula.map((curriculum) => {
                            const active = selectedCurriculumId === curriculum.id;
                            return (
                              <button
                                key={curriculum.id}
                                type="button"
                                onClick={() => selectCurriculum(subject, curriculum.id)}
                                className={cn(
                                  "min-h-12 w-full rounded-2xl border px-3 py-3 text-sm font-bold transition-all",
                                  active
                                    ? "border-brand bg-brand text-white"
                                    : "border-border bg-card text-foreground hover:border-brand/30 hover:bg-muted/30",
                                )}
                              >
                                {curriculum.name}
                              </button>
                            );
                          })}
                        </div>

                        {selectedCurriculum ? (
                          <div className="mt-5 border-t border-border/60 pt-5">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <h4 className="text-sm font-black text-foreground">{t("chooseLessons")}</h4>
                              <span className="text-xs font-bold text-muted-foreground">
                                {t("lessonsCount", { count: selectedCurriculum.lessons.length })}
                              </span>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {selectedCurriculum.lessons.map((lesson) => {
                                const active = selectedLessonIds.includes(lesson.id);
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    onClick={() => toggleLesson(lesson.id)}
                                    className={cn(
                                      "min-h-11 w-full rounded-2xl border px-3 py-2 text-xs font-bold transition-all",
                                      active
                                        ? "border-brand bg-brand text-white"
                                        : "border-border bg-card text-foreground hover:border-brand/30 hover:bg-muted/30",
                                    )}
                                    title={lesson.sectionTitle}
                                  >
                                    {lesson.title}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-2xl border border-dashed border-border bg-muted/20 p-4 text-xs font-semibold text-muted-foreground">
                            {t("chooseCurriculumFirst")}
                          </div>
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
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("settingsDescription")}</p>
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
                <p className="mt-1 text-sm font-black text-foreground">{delivery === "electronic" ? t("electronic") : t("paper")}</p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.content")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {contentOptions.find((item) => item.id === selectedContent)?.label}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.subjects")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {selectedSubjects.length ? selectedSubjects.map((item) => t(`subjects.${item}`)).join(" • ") : t("noneSelected")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("summary.lessonCount")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{selectedLessonsCount}</p>
              </div>
            </div>

            <button
              type="button"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-brand px-4 py-3 text-sm font-black text-white transition-colors hover:bg-brand-hover"
            >
              <span>{t("continueButton")}</span>
              <ChevronLeft className="h-4 w-4" />
            </button>
          </aside>
        </div>
      </section>
    </main>
  );
}
