"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";
import {
  Atom,
  Beaker,
  Calculator,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  FlaskConical,
  Laptop,
  Shuffle,
  Eye,
  Hash,
  History,
  PencilLine,
  Search,
  X,
} from "lucide-react";

import type {
  TestPrepContentGroup,
  TestPrepContentSubject,
  TestPrepSubjectKey,
} from "@/lib/test-prep";
import { cn } from "@/lib/utils";
import StableButtonContent from "@/components/ui/StableButtonContent";
import ModalPortal from "@/components/ui/ModalPortal";
import { useToast } from "@/components/ui/Toast";

export type TestBuilderMode = "training" | "mock" | "external";
type DeliveryMode = "electronic" | "paper";

export type ExternalTestSource = {
  /** Display name such as "التسريبات". */
  title: string;
  /** Optional future return target, e.g. /free-content. */
  backHref?: string;
  /**
   * Lesson data supplied by the future free-content/external-test source.
   * No DB persistence is assumed here yet; this is deliberately structural.
   */
  subjects: TestPrepContentSubject[];
};

export type PreviousTrainingTest = {
  id: string;
  title: string;
  questionCount: number;
  status: "completed" | "abandoned" | "active";
  date: string;
  subjects: TestPrepSubjectKey[];
};

export type TestBuilderProps =
  | {
      mode: "training";
      contents: TestPrepContentGroup[];
      previousTests?: PreviousTrainingTest[];
      externalSource?: never;
    }
  | {
      mode: "mock";
      contents: TestPrepContentGroup[];
      previousTests?: never;
      externalSource?: never;
    }
  | {
      mode: "external";
      contents?: never;
      previousTests?: never;
      externalSource: ExternalTestSource;
    };

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

type SubjectVisual = {
  icon: LucideIcon;
  iconClass: string;
  selectedLessonClass: string;
};

const subjectVisuals: Record<TestPrepSubjectKey, SubjectVisual> = {
  math: {
    icon: Calculator,
    iconClass: "bg-math/10 text-math",
    selectedLessonClass: "border-math bg-math/10 text-math",
  },
  physics: {
    icon: Atom,
    iconClass: "bg-physics/10 text-physics",
    selectedLessonClass: "border-physics bg-physics/10 text-physics",
  },
  chemistry: {
    icon: Beaker,
    iconClass: "bg-chemistry/10 text-chemistry",
    selectedLessonClass: "border-chemistry bg-chemistry/10 text-chemistry",
  },
  biology: {
    icon: FlaskConical,
    iconClass: "bg-biology/10 text-biology",
    selectedLessonClass: "border-biology bg-biology/10 text-biology",
  },
};

function StepHeader({ number, title }: { number: number; title: string }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-sm font-black leading-none text-white tabular-nums">
        <span className="block leading-none">{number}</span>
      </span>
      <h2 className="text-lg font-black leading-tight text-foreground">{title}</h2>
    </div>
  );
}

function SubjectIcon({ subject, className }: { subject: TestPrepSubjectKey; className?: string }) {
  const visual = subjectVisuals[subject];
  const Icon = visual.icon;
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", visual.iconClass, className)}>
      <Icon className="size-4" />
    </span>
  );
}

function LessonPicker({
  subjects,
  selectedLessonIds,
  onToggleLesson,
  onSetLessonSelection,
  emptyLabel,
}: {
  subjects: TestPrepContentSubject[];
  selectedLessonIds: string[];
  onToggleLesson: (lessonId: string) => void;
  onSetLessonSelection?: (lessonIds: string[], selected: boolean) => void;
  emptyLabel: string;
}) {
  const t = useTranslations("TestPrep");
  const selected = new Set(selectedLessonIds);
  const allLessonIds = subjects.flatMap((subject) => subject.lessons.map((lesson) => lesson.id));
  const allSelected = allLessonIds.length > 0 && allLessonIds.every((id) => selected.has(id));

  if (!subjects.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {onSetLessonSelection && allLessonIds.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onSetLessonSelection(allLessonIds, !allSelected)}
            className="inline-flex h-9 items-center rounded-xl border border-brand/25 bg-brand/5 px-3 text-xs font-black text-brand transition hover:bg-brand/10"
          >
            {allSelected ? "إلغاء تحديد جميع الدروس" : "تحديد جميع الدروس"}
          </button>
        </div>
      )}

      {subjects.map((subject) => {
        const visual = subjectVisuals[subject.key];
        const sectionGroups = Array.from(
          subject.lessons.reduce((groups, lesson) => {
            const list = groups.get(lesson.sectionTitle) ?? [];
            list.push(lesson);
            groups.set(lesson.sectionTitle, list);
            return groups;
          }, new Map<string, TestPrepContentSubject["lessons"]>()),
        );
        const subjectLessonIds = subject.lessons.map((lesson) => lesson.id);
        const subjectSelected = subjectLessonIds.length > 0 && subjectLessonIds.every((id) => selected.has(id));

        return (
          <div key={`${subject.key}-${subject.curriculumId}`} className="rounded-xl border border-border bg-background p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SubjectIcon subject={subject.key} />
                <h3 className="text-sm font-black text-foreground sm:text-base">
                  {t(`subjects.${subject.key}`)}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-muted-foreground">
                  {t("lessonsCount", { count: subject.lessons.length })}
                </span>
                {onSetLessonSelection && subjectLessonIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetLessonSelection(subjectLessonIds, !subjectSelected)}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-brand transition hover:bg-brand/5"
                  >
                    {subjectSelected ? "إلغاء المادة" : "تحديد المادة"}
                  </button>
                )}
              </div>
            </div>

            {sectionGroups.length ? (
              <div className="grid gap-3">
                {sectionGroups.map(([sectionTitle, lessons]) => {
                  const sectionIds = lessons.map((lesson) => lesson.id);
                  const sectionSelected = sectionIds.length > 0 && sectionIds.every((id) => selected.has(id));
                  return (
                    <div key={sectionTitle} className="rounded-xl border border-border/70 bg-muted/15 p-3">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h4 className="text-xs font-black text-foreground sm:text-sm">{sectionTitle}</h4>
                        {onSetLessonSelection && (
                          <button
                            type="button"
                            onClick={() => onSetLessonSelection(sectionIds, !sectionSelected)}
                            className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-black text-brand transition hover:bg-brand/5"
                          >
                            {sectionSelected ? "إلغاء القسم" : "تحديد القسم"}
                          </button>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {lessons.map((lesson) => {
                          const active = selected.has(lesson.id);
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => onToggleLesson(lesson.id)}
                              className={cn(
                                "min-h-11 w-full rounded-xl border px-3 py-2 text-xs font-bold transition",
                                active
                                  ? visual.selectedLessonClass
                                  : "border-border bg-card text-foreground hover:border-brand/25 hover:bg-muted/30",
                              )}
                            >
                              <span className="block">{lesson.title}</span>
                              <span className="mt-1 block text-[10px] font-black opacity-65">
                                {t("questionsCount", { count: lesson.questionCount })}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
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
  );
}

function BuilderShell({
  title,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  backHref: string;
  backLabel: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="mb-6">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand"
          >
            <ChevronRight className="size-4" />
            {backLabel}
          </Link>
          <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{title}</h1>
        </div>
        {children}
      </section>
    </main>
  );
}

function CourseTestBuilder({
  mode,
  contents,
  previousTests = [],
}: {
  mode: "training" | "mock";
  contents: TestPrepContentGroup[];
  previousTests?: PreviousTrainingTest[];
}) {
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const [delivery, setDelivery] = useState<DeliveryMode>("electronic");
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>([]);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [testTitle, setTestTitle] = useState("");
  const [titleFocused, setTitleFocused] = useState(false);
  const [questionCountChoice, setQuestionCountChoice] = useState<"all" | "custom" | number>(20);
  const [customQuestionCount, setCustomQuestionCount] = useState(20);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleChoices, setShuffleChoices] = useState(true);
  const [revealMode, setRevealMode] = useState<"immediate" | "after_completion">("after_completion");
  const [excludedTestIds, setExcludedTestIds] = useState<string[]>([]);
  const [excludeModalOpen, setExcludeModalOpen] = useState(false);
  const [excludeSearch, setExcludeSearch] = useState("");
  const [excludeSubject, setExcludeSubject] = useState<"all" | TestPrepSubjectKey>("all");
  const [durationChoice, setDurationChoice] = useState<"none" | "custom" | number>("none");
  const [customDurationMinutes, setCustomDurationMinutes] = useState(60);
  const [effectiveAvailableQuestionCount, setEffectiveAvailableQuestionCount] = useState(0);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const raw = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith("training_reveal_mode="))
      ?.split("=")[1];
    if (raw === "immediate" || raw === "after_completion") setRevealMode(raw);
  }, []);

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
      .filter((value): value is TestPrepContentSubject => Boolean(value)),
    [selectedSubjects, contentSubjectsByKey],
  );

  const baseAvailableQuestionCount = useMemo(() => {
    const selected = new Set(selectedLessonIds);
    return selectedSubjectData.reduce(
      (total, subject) => total + subject.lessons.reduce(
        (subjectTotal, lesson) => subjectTotal + (selected.has(lesson.id) ? lesson.questionCount : 0),
        0,
      ),
      0,
    );
  }, [selectedLessonIds, selectedSubjectData]);

  useEffect(() => {
    if (!selectedLessonIds.length) {
      setAvailabilityLoading(false);
      setEffectiveAvailableQuestionCount(0);
      return;
    }
    if (!excludedTestIds.length) {
      setAvailabilityLoading(false);
      setEffectiveAvailableQuestionCount(baseAvailableQuestionCount);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAvailabilityLoading(true);
      try {
        const response = await fetch("/api/tests/training/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lessonIds: selectedLessonIds, excludeTestIds: excludedTestIds }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("availability failed");
        const payload = (await response.json()) as { count?: number };
        setEffectiveAvailableQuestionCount(Math.max(0, Number(payload.count) || 0));
      } catch (error) {
        if ((error as Error).name !== "AbortError") setEffectiveAvailableQuestionCount(baseAvailableQuestionCount);
      } finally {
        if (!controller.signal.aborted) setAvailabilityLoading(false);
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [baseAvailableQuestionCount, excludedTestIds, selectedLessonIds]);

  useEffect(() => {
    if (effectiveAvailableQuestionCount <= 0) return;
    if (typeof questionCountChoice === "number" && questionCountChoice > effectiveAvailableQuestionCount) {
      setQuestionCountChoice("all");
    }
    setCustomQuestionCount((current) => Math.max(1, Math.min(current, effectiveAvailableQuestionCount)));
  }, [effectiveAvailableQuestionCount, questionCountChoice]);

  const automaticTitle = useMemo(() => {
    const names = selectedSubjects.map((subject) => t(`subjects.${subject}`));
    const isArabic = locale.toLowerCase().startsWith("ar");
    const subjectText = names.length <= 1
      ? names[0] ?? (isArabic ? "المحتوى المحدد" : "selected content")
      : isArabic
        ? `${names.slice(0, -1).join("، ")} و${names.at(-1)}`
        : new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(names);
    const date = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
    return isArabic ? `اختبار في ${subjectText} بتاريخ ${date}` : `Test in ${subjectText} — ${date}`;
  }, [locale, selectedSubjects, t]);

  const presetQuestionCounts = useMemo(
    () => [10, 20, 40].filter((count) => count < effectiveAvailableQuestionCount),
    [effectiveAvailableQuestionCount],
  );

  const filteredPreviousTests = useMemo(() => {
    const needle = excludeSearch.trim().toLocaleLowerCase(locale);
    return previousTests.filter((test) => {
      if (excludeSubject !== "all" && !test.subjects.includes(excludeSubject)) return false;
      if (!needle) return true;
      const subjectText = test.subjects.map((subject) => t(`subjects.${subject}`)).join(" ");
      return `${test.title} ${subjectText}`.toLocaleLowerCase(locale).includes(needle);
    });
  }, [excludeSearch, excludeSubject, locale, previousTests, t]);

  const resolvedQuestionCount = effectiveAvailableQuestionCount <= 0
    ? 0
    : questionCountChoice === "all"
      ? effectiveAvailableQuestionCount
      : questionCountChoice === "custom"
        ? Math.max(1, Math.min(customQuestionCount, effectiveAvailableQuestionCount))
        : Math.max(1, Math.min(questionCountChoice, effectiveAvailableQuestionCount));

  const resolvedDurationMinutes = durationChoice === "none"
    ? null
    : durationChoice === "custom"
      ? Math.max(1, Math.min(customDurationMinutes, 600))
      : durationChoice;

  const canCreate = mode === "training"
    && delivery === "electronic"
    && Boolean(selectedContent)
    && selectedSubjects.length > 0
    && selectedLessonIds.length > 0
    && effectiveAvailableQuestionCount > 0
    && resolvedQuestionCount > 0;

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

  const setLessonSelection = (lessonIds: string[], shouldSelect: boolean) => {
    setSelectedLessonIds((current) => {
      const next = new Set(current);
      for (const id of lessonIds) {
        if (shouldSelect) next.add(id);
        else next.delete(id);
      }
      return Array.from(next);
    });
  };

  const toggleLesson = (lessonId: string) => {
    setSelectedLessonIds((current) =>
      current.includes(lessonId)
        ? current.filter((item) => item !== lessonId)
        : [...current, lessonId],
    );
  };

  const availableSubjectKeys = ALL_SUBJECTS.filter((key) => contentSubjectsByKey.has(key));
  const allContentSelected = availableSubjectKeys.length > 0
    && availableSubjectKeys.every((key) => selectedSubjects.includes(key))
    && availableSubjectKeys.flatMap((key) => contentSubjectsByKey.get(key)?.lessons ?? []).every((lesson) => selectedLessonIds.includes(lesson.id));

  const toggleEverything = () => {
    if (allContentSelected) {
      setSelectedSubjects([]);
      setSelectedLessonIds([]);
      return;
    }
    setSelectedSubjects(availableSubjectKeys);
    setSelectedLessonIds(
      availableSubjectKeys.flatMap((key) => contentSubjectsByKey.get(key)?.lessons.map((lesson) => lesson.id) ?? []),
    );
  };

  const updateRevealMode = (value: "immediate" | "after_completion") => {
    setRevealMode(value);
    document.cookie = `training_reveal_mode=${value}; Max-Age=31536000; Path=/; SameSite=Lax`;
  };

  const toggleExcludedTest = (testId: string) => {
    setExcludedTestIds((current) => current.includes(testId)
      ? current.filter((id) => id !== testId)
      : [...current, testId]);
  };

  const createTest = async () => {
    if (!canCreate || !selectedContent || creating) return;
    setCreating(true);
    try {
      const response = await fetch("/api/tests/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryMode: delivery,
          contentGroupId: selectedContent.id,
          subjectKeys: selectedSubjects,
          lessonIds: selectedLessonIds,
          title: testTitle,
          questionCount: resolvedQuestionCount,
          shuffleQuestions,
          shuffleChoices,
          revealMode,
          excludeTestIds: excludedTestIds,
          durationMinutes: resolvedDurationMinutes,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { href?: string; error?: string };
      if (!response.ok || !payload.href) {
        if (payload.error === "NO_QUESTIONS_AVAILABLE") toast.warning(t("noQuestionsAvailable"));
        else toast.error(t("createError"));
        return;
      }
      router.push(payload.href);
    } catch {
      toast.error(t("createError"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <BuilderShell
      title={mode === "mock" ? t("builder.mockTitle") : t("builder.title")}
      backHref="/tests/training"
      backLabel={t("builder.back")}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-5">
          <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={1} title={t("steps.delivery")} />
            <div className="grid gap-3 sm:grid-cols-2">
              {([[
                "electronic",
                Laptop,
              ], [
                "paper",
                FileText,
              ]] as const).map(([value, Icon]) => {
                const active = delivery === value;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={value === "paper"}
                    onClick={() => value === "electronic" && setDelivery(value)}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-black transition",
                      value === "paper"
                        ? "cursor-not-allowed border-border bg-muted/25 text-muted-foreground opacity-55"
                        : active
                          ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15"
                          : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                    )}
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", active ? "bg-brand text-white" : "bg-muted text-muted-foreground")}>
                      <Icon className="size-4" />
                    </span>
                    <span>{t(value)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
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
                        "flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start transition",
                        active
                          ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15"
                          : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                      )}
                    >
                      <span className="text-sm font-black">{content.name}</span>
                      <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-extrabold text-muted-foreground">
                        {t("contentSubjectsCount", { count: content.subjects.length })}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                {t("noTestContent")}
              </div>
            )}
          </section>
          </div>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StepHeader number={3} title={t("steps.subjects")} />
              {selectedContent && availableSubjectKeys.length > 0 && (
                <button
                  type="button"
                  onClick={toggleEverything}
                  className="mb-5 inline-flex h-9 items-center rounded-xl border border-brand/25 bg-brand/5 px-3 text-xs font-black text-brand transition hover:bg-brand/10"
                >
                  {allContentSelected ? "إلغاء تحديد الكل" : "تحديد كل المواد والدروس"}
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ALL_SUBJECTS.map((subjectKey) => {
                const available = contentSubjectsByKey.has(subjectKey);
                const active = selectedSubjects.includes(subjectKey);
                return (
                  <button
                    key={subjectKey}
                    type="button"
                    disabled={!available}
                    onClick={() => toggleSubject(subjectKey)}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-start transition",
                      available && active && "border-brand bg-brand/5 ring-1 ring-brand/15",
                      available && !active && "border-border bg-background hover:border-brand/25 hover:bg-muted/30",
                      !available && "cursor-not-allowed border-border bg-muted/25 opacity-50",
                    )}
                  >
                    <SubjectIcon subject={subjectKey} />
                    <span className="min-w-0 flex-1 text-sm font-black text-foreground">
                      {t(`subjects.${subjectKey}`)}
                    </span>
                    {!available && (
                      <span className="text-[10px] font-bold text-muted-foreground">{t("notIncluded")}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {!selectedContent && (
              <p className="mt-3 text-xs font-semibold text-muted-foreground">{t("chooseContentFirst")}</p>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={4} title={t("steps.lessons")} />
            <LessonPicker
              subjects={selectedSubjectData}
              selectedLessonIds={selectedLessonIds}
              onToggleLesson={toggleLesson}
              onSetLessonSelection={setLessonSelection}
              emptyLabel={selectedContent ? t("selectSubjectFirst") : t("chooseContentFirst")}
            />
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={5} title={t("steps.settings")} />
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="grid gap-2 text-sm font-black text-foreground lg:col-span-2">
                <span className="flex items-center gap-2"><PencilLine className="size-4 text-brand" />{t("settings.testName")}</span>
                <input
                  value={testTitle}
                  onChange={(event) => setTestTitle(event.target.value)}
                  onFocus={() => setTitleFocused(true)}
                  onBlur={() => setTitleFocused(false)}
                  maxLength={180}
                  placeholder={titleFocused ? "" : automaticTitle}
                  className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none transition focus:border-brand"
                />
              </label>

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Hash className="size-4 text-brand" />{t("settings.questionCount")}</span>
                {questionCountChoice === "custom" ? (
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      max={Math.max(effectiveAvailableQuestionCount, 1)}
                      value={customQuestionCount}
                      onChange={(event) => setCustomQuestionCount(Math.max(1, Number(event.target.value) || 1))}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-brand bg-background px-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button type="button" onClick={() => setQuestionCountChoice("all")} className="h-10 shrink-0 rounded-xl border border-border px-3 text-xs font-black text-muted-foreground hover:bg-muted">الخيارات</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("all")} className={cn("h-9 rounded-xl border px-3 text-xs font-black transition", questionCountChoice === "all" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", !effectiveAvailableQuestionCount && "opacity-50")}>كل الأسئلة ({effectiveAvailableQuestionCount})</button>
                    {presetQuestionCounts.map((count) => (
                      <button key={count} type="button" onClick={() => setQuestionCountChoice(count)} className={cn("h-9 rounded-xl border px-3 text-xs font-black transition", questionCountChoice === count ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{count} سؤال</button>
                    ))}
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("custom")} className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-black transition hover:border-brand/30 hover:bg-muted disabled:opacity-50">مخصص</button>
                  </div>
                )}
              </div>

              <div className="grid gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Eye className="size-4 text-brand" />{t("settings.revealTitle")}</span>
                <div className="flex flex-wrap gap-2">
                  <label className={cn("flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-bold", revealMode === "after_completion" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background")}><input type="radio" name="revealMode" checked={revealMode === "after_completion"} onChange={() => updateRevealMode("after_completion")} className="accent-brand" />{t("settings.revealEnd")}</label>
                  <label className={cn("flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-bold", revealMode === "immediate" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background")}><input type="radio" name="revealMode" checked={revealMode === "immediate"} onChange={() => updateRevealMode("immediate")} className="accent-brand" />{t("settings.revealImmediate")}</label>
                </div>
              </div>

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Clock3 className="size-4 text-brand" />مدة الاختبار</span>
                {durationChoice === "custom" ? (
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      max={600}
                      value={customDurationMinutes}
                      onChange={(event) => setCustomDurationMinutes(Math.max(1, Math.min(600, Number(event.target.value) || 1)))}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-brand bg-background px-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <span className="shrink-0 text-xs font-bold text-muted-foreground">دقيقة</span>
                    <button type="button" onClick={() => setDurationChoice("none")} className="h-10 shrink-0 rounded-xl border border-border px-3 text-xs font-black text-muted-foreground hover:bg-muted">الخيارات</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(["none", 30, 60, "custom"] as const).map((value) => (
                      <button key={String(value)} type="button" onClick={() => setDurationChoice(value)} className={cn("h-9 rounded-xl border px-3 text-xs font-black transition", durationChoice === value ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{value === "none" ? "بدون وقت" : value === "custom" ? "مخصص" : `${value} دقيقة`}</button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 lg:col-span-2">
                <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold">
                  <Shuffle className="size-3.5 text-brand" />{t("settings.shuffleQuestions")}
                  <input type="checkbox" checked={shuffleQuestions} onChange={(event) => setShuffleQuestions(event.target.checked)} className="size-4 accent-brand" />
                </label>
                <label className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-bold">
                  <Shuffle className="size-3.5 text-brand" />{t("settings.shuffleChoices")}
                  <input type="checkbox" checked={shuffleChoices} onChange={(event) => setShuffleChoices(event.target.checked)} className="size-4 accent-brand" />
                </label>
              </div>

              {previousTests.length > 0 && mode === "training" && (
                <button
                  type="button"
                  onClick={() => setExcludeModalOpen(true)}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-dashed border-brand/30 bg-brand/[0.03] px-4 text-start transition hover:border-brand/50 hover:bg-brand/[0.06] lg:col-span-2"
                >
                  <span className="flex items-center gap-2 text-sm font-black text-foreground"><History className="size-4 text-brand" />استبعاد أسئلة من اختبارات سابقة</span>
                  <span className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-black text-muted-foreground">{excludedTestIds.length ? `${excludedTestIds.length} محدد` : "اختيار"}</span>
                </button>
              )}

              {selectedLessonIds.length > 0 && effectiveAvailableQuestionCount === 0 && !availabilityLoading && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm font-bold text-amber-700 dark:text-amber-300 lg:col-span-2">{t("noQuestionsAvailable")}</p>
              )}
            </div>
          </section>
        </div>

        <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm xl:sticky xl:top-24">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-brand/10 text-brand">
              <ClipboardCheck className="size-4" />
            </span>
            <h2 className="text-base font-black text-foreground">{t("selectionSummary")}</h2>
          </div>

          <div className="mt-4 grid gap-3">
            <div className="rounded-xl bg-muted/30 p-4">
              <p className="text-xs font-bold text-muted-foreground">{t("summary.delivery")}</p>
              <p className="mt-1 text-sm font-black text-foreground">{t(delivery)}</p>
            </div>
            <div className="rounded-xl bg-muted/30 p-4">
              <p className="text-xs font-bold text-muted-foreground">{t("summary.content")}</p>
              <p className="mt-1 text-sm font-black text-foreground">{selectedContent?.name ?? t("noneSelected")}</p>
            </div>
            <div className="rounded-xl bg-muted/30 p-4">
              <p className="text-xs font-bold text-muted-foreground">{t("summary.subjects")}</p>
              <p className="mt-1 text-sm font-black text-foreground">
                {selectedSubjects.length
                  ? selectedSubjects.map((item) => t(`subjects.${item}`)).join(" • ")
                  : t("noneSelected")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted/30 p-3">
                <p className="text-[10px] font-bold text-muted-foreground">الدروس</p>
                <p className="mt-1 text-sm font-black text-foreground">{selectedLessonIds.length}</p>
              </div>
              <div className="rounded-xl bg-muted/30 p-3">
                <p className="text-[10px] font-bold text-muted-foreground">الأسئلة</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedQuestionCount}</p>
              </div>
            </div>
            {resolvedDurationMinutes && (
              <div className="rounded-xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">الوقت</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedDurationMinutes} دقيقة</p>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canCreate || creating || availabilityLoading}
            onClick={() => void createTest()}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <StableButtonContent loading={creating}>{t("startTestButton")}</StableButtonContent>
          </button>
        </aside>
      </div>

      {excludeModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4" onMouseDown={() => setExcludeModalOpen(false)}>
            <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
                <div>
                  <h2 className="text-base font-black text-foreground">استبعاد اختبارات سابقة</h2>
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">لن تظهر أسئلة الاختبارات المحددة في الاختبار الجديد.</p>
                </div>
                <button type="button" onClick={() => setExcludeModalOpen(false)} className="grid size-9 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted" aria-label="إغلاق"><X className="size-4" /></button>
              </div>

              <div className="grid gap-3 border-b border-border p-4 sm:grid-cols-[minmax(0,1fr)_190px]">
                <label className="relative block">
                  <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input value={excludeSearch} onChange={(event) => setExcludeSearch(event.target.value)} placeholder="ابحث باسم الاختبار أو المادة" className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
                </label>
                <select value={excludeSubject} onChange={(event) => setExcludeSubject(event.target.value as "all" | TestPrepSubjectKey)} className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none focus:border-brand">
                  <option value="all">كل المواد</option>
                  {ALL_SUBJECTS.map((subject) => <option key={subject} value={subject}>{t(`subjects.${subject}`)}</option>)}
                </select>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                {filteredPreviousTests.length ? (
                  <div className="grid gap-2">
                    {filteredPreviousTests.map((test) => {
                      const checked = excludedTestIds.includes(test.id);
                      return (
                        <label key={test.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition", checked ? "border-brand/35 bg-brand/5" : "border-border hover:bg-muted/35")}>
                          <input type="checkbox" checked={checked} onChange={() => toggleExcludedTest(test.id)} className="size-4 shrink-0 accent-brand" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-black text-foreground">{test.title}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold text-muted-foreground">
                              <span>{test.questionCount} سؤال</span>
                              <span>•</span>
                              <span>{test.subjects.length ? test.subjects.map((subject) => t(`subjects.${subject}`)).join("، ") : "مواد متعددة"}</span>
                              <span>•</span>
                              <span>{new Intl.DateTimeFormat(locale.startsWith("ar") ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(test.date))}</span>
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid min-h-40 place-items-center text-sm font-bold text-muted-foreground">لا توجد اختبارات تطابق البحث.</div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border p-4">
                <button type="button" onClick={() => setExcludedTestIds([])} className="text-xs font-black text-muted-foreground hover:text-foreground">مسح التحديد</button>
                <button type="button" onClick={() => setExcludeModalOpen(false)} className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">تم</button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </BuilderShell>
  );
}

function ExternalTestBuilder({ source }: { source: ExternalTestSource }) {
  const t = useTranslations("TestPrep");
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);

  const toggleLesson = (lessonId: string) => {
    setSelectedLessonIds((current) =>
      current.includes(lessonId)
        ? current.filter((item) => item !== lessonId)
        : [...current, lessonId],
    );
  };

  return (
    <BuilderShell
      title={t("builder.externalTitle", { source: source.title })}
      backHref={source.backHref ?? "/"}
      backLabel={t("builder.externalBack")}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <StepHeader number={1} title={t("steps.externalContent")} />
          <LessonPicker
            subjects={source.subjects}
            selectedLessonIds={selectedLessonIds}
            onToggleLesson={toggleLesson}
            emptyLabel={t("noLessons")}
          />
        </section>

        <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm xl:sticky xl:top-24">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-brand/10 text-brand">
              <ClipboardCheck className="size-4" />
            </span>
            <h2 className="text-base font-black text-foreground">{t("selectionSummary")}</h2>
          </div>
          <div className="mt-4 rounded-xl bg-muted/30 p-4">
            <p className="text-xs font-bold text-muted-foreground">{t("summary.lessonCount")}</p>
            <p className="mt-1 text-sm font-black text-foreground">{selectedLessonIds.length}</p>
          </div>
          <button type="button" className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover">
            {t("continueButton")}
          </button>
        </aside>
      </div>
    </BuilderShell>
  );
}

export default function TestBuilder(props: TestBuilderProps) {
  if (props.mode === "external") {
    return <ExternalTestBuilder source={props.externalSource} />;
  }

  return <CourseTestBuilder mode={props.mode} contents={props.contents} previousTests={props.mode === "training" ? props.previousTests ?? [] : []} />;
}
