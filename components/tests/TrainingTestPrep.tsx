"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  BookOpenText,
  ChevronLeft,
  ClipboardCheck,
  FileCode,
  FileText,
  Laptop,
  LayoutGrid,
  Layers3,
  ListChecks,
} from "lucide-react";

import type { TestPrepSubjectGroup, TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type PrepMode = "training" | "mock";
type DeliveryMode = "electronic" | "paper";

type TrainingTestPrepProps = {
  courseName: string | null;
  mode: PrepMode;
  subjects: TestPrepSubjectGroup[];
};

const subjectColorMap: Record<TestPrepSubjectKey, "math" | "physics" | "chemistry" | "biology"> = {
  math: "math",
  physics: "physics",
  chemistry: "chemistry",
  biology: "biology",
};

function subjectPillClasses(color: "math" | "physics" | "chemistry" | "biology", active: boolean) {
  const palette = {
    math: active ? "border-math bg-math-light text-math" : "border-border bg-background text-foreground hover:border-math/40 hover:bg-math-light/60",
    physics: active ? "border-physics bg-physics-light text-physics" : "border-border bg-background text-foreground hover:border-physics/40 hover:bg-physics-light/60",
    chemistry: active ? "border-chemistry bg-chemistry-light text-chemistry" : "border-border bg-background text-foreground hover:border-chemistry/40 hover:bg-chemistry-light/60",
    biology: active ? "border-biology bg-biology-light text-biology" : "border-border bg-background text-foreground hover:border-biology/40 hover:bg-biology-light/60",
  } as const;
  return palette[color];
}

export default function TrainingTestPrep({
  courseName,
  mode,
  subjects,
}: TrainingTestPrepProps) {
  const t = useTranslations("TestPrep");
  const [delivery, setDelivery] = useState<DeliveryMode>("electronic");
  const [selectedVersion, setSelectedVersion] = useState<string>(mode === "training" ? "collections" : "full-simulation");
  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>(subjects[0] ? [subjects[0].key] : []);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);

  const versionOptions = mode === "training"
    ? [
        { id: "collections", label: t("versions.collections") },
        { id: "mastery", label: t("versions.mastery") },
        { id: "question-bank", label: t("versions.questionBank") },
      ]
    : [
        { id: "full-simulation", label: t("versions.fullSimulation") },
        { id: "timed-simulation", label: t("versions.timedSimulation") },
      ];

  const selectedSubjectGroups = useMemo(
    () => subjects.filter((subject) => selectedSubjects.includes(subject.key)),
    [subjects, selectedSubjects],
  );

  const selectedLessonsCount = selectedLessonIds.length;

  const toggleSubject = (subjectKey: TestPrepSubjectKey) => {
    setSelectedSubjects((current) =>
      current.includes(subjectKey)
        ? current.filter((item) => item !== subjectKey)
        : [...current, subjectKey],
    );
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
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-5">
            <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                  {mode === "training" ? t("trainingBadge") : t("mockBadge")}
                </span>
                {courseName && (
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                    {courseName}
                  </span>
                )}
              </div>
              <h1 className="mt-4 text-3xl font-black text-foreground">
                {mode === "training" ? t("trainingTitle") : t("mockTitle")}
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
                {mode === "training" ? t("trainingDescription") : t("mockDescription")}
              </p>
            </div>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <Laptop className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-brand">1</p>
                  <h2 className="text-xl font-black text-foreground">{t("steps.delivery")}</h2>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["electronic", t("electronic"), FileCode],
                  ["paper", t("paper"), FileText],
                ] as const).map(([value, label, Icon]) => {
                  const active = delivery === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDelivery(value)}
                      className={cn(
                        "flex items-center justify-between rounded-2xl border px-4 py-4 text-start transition-all",
                        active
                          ? "border-brand bg-brand/5 shadow-sm"
                          : "border-border hover:border-brand/30 hover:bg-muted/30",
                      )}
                    >
                      <div>
                        <p className="text-base font-black text-foreground">{label}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{value === "electronic" ? t("electronicHint") : t("paperHint")}</p>
                      </div>
                      <span className={cn("grid h-11 w-11 place-items-center rounded-2xl", active ? "bg-brand text-white" : "bg-muted text-muted-foreground")}>
                        <Icon className="h-5 w-5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <Layers3 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-brand">2</p>
                  <h2 className="text-xl font-black text-foreground">{t("steps.version")}</h2>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {versionOptions.map((option) => {
                  const active = selectedVersion === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSelectedVersion(option.id)}
                      className={cn(
                        "rounded-2xl border px-4 py-3 text-sm font-bold transition-all",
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
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <LayoutGrid className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-brand">3</p>
                  <h2 className="text-xl font-black text-foreground">{t("steps.subjects")}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{t("subjectsHint")}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {subjects.map((subject) => {
                  const active = selectedSubjects.includes(subject.key);
                  const color = subjectColorMap[subject.key];
                  return (
                    <button
                      key={subject.key}
                      type="button"
                      onClick={() => toggleSubject(subject.key)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-all",
                        subjectPillClasses(color, active),
                      )}
                    >
                      <span>{t(`subjects.${subject.key}`)}</span>
                      <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-extrabold text-muted-foreground">
                        {subject.lessonCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <BookOpenText className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-brand">4</p>
                  <h2 className="text-xl font-black text-foreground">{t("steps.lessons")}</h2>
                </div>
              </div>

              {!selectedSubjectGroups.length ? (
                <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
                  {t("selectSubjectFirst")}
                </div>
              ) : (
                <div className="grid gap-4">
                  {selectedSubjectGroups.map((subject) => (
                    <div key={subject.key} className="rounded-2xl border border-border/70 bg-background p-4">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-black text-foreground">{t(`subjects.${subject.key}`)}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t("curriculaCount", { count: subject.curricula.length })}
                          </p>
                        </div>
                        <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">
                          {t("lessonsCount", { count: subject.lessonCount })}
                        </span>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        {subject.curricula.map((curriculum) => (
                          <div key={curriculum.id} className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
                            <div className="mb-3 flex items-center gap-2">
                              <span className="grid h-8 w-8 place-items-center rounded-xl bg-muted text-muted-foreground">
                                <ListChecks className="h-4 w-4" />
                              </span>
                              <h4 className="font-bold text-foreground">{curriculum.name}</h4>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {curriculum.lessons.map((lesson) => {
                                const active = selectedLessonIds.includes(lesson.id);
                                return (
                                  <button
                                    key={lesson.id}
                                    type="button"
                                    onClick={() => toggleLesson(lesson.id)}
                                    className={cn(
                                      "rounded-2xl border px-3 py-2 text-xs font-semibold transition-all",
                                      active
                                        ? "border-brand bg-brand text-white"
                                        : "border-border bg-background text-foreground hover:border-brand/30 hover:bg-muted/30",
                                    )}
                                    title={lesson.sectionTitle}
                                  >
                                    {lesson.title}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-3xl border border-border/70 bg-card p-6 shadow-sm md:p-8">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <ClipboardCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold text-brand">5</p>
                  <h2 className="text-xl font-black text-foreground">{t("steps.settings")}</h2>
                </div>
              </div>
              <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center">
                <p className="text-lg font-black text-foreground">{t("comingSoon")}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("settingsDescription")}</p>
              </div>
            </section>
          </div>

          <aside className="h-max rounded-3xl border border-border/70 bg-card p-6 shadow-sm xl:sticky xl:top-24">
            <div className="flex items-center gap-2">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-brand/10 text-brand">
                {mode === "training" ? <ClipboardCheck className="h-5 w-5" /> : <FileCode className="h-5 w-5" />}
              </span>
              <div>
                <h2 className="text-lg font-black text-foreground">{t("summaryTitle")}</h2>
                <p className="text-xs text-muted-foreground">{t("summaryHint")}</p>
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("steps.delivery")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{delivery === "electronic" ? t("electronic") : t("paper")}</p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("steps.version")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {versionOptions.find((item) => item.id === selectedVersion)?.label}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("steps.subjects")}</p>
                <p className="mt-1 text-sm font-black text-foreground">
                  {selectedSubjects.length ? selectedSubjects.map((item) => t(`subjects.${item}`)).join(" • ") : t("noneSelected")}
                </p>
              </div>
              <div className="rounded-2xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{t("selectedLessons")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{selectedLessonsCount}</p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-brand/20 bg-brand/5 p-4 text-sm leading-6 text-muted-foreground">
              {t("nextStepNote")}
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
