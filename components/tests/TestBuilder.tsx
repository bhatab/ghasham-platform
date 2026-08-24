"use client";

import dynamic from "next/dynamic";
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
} from "lucide-react";

import type {
  TestPrepContentGroup,
  TestPrepContentSubject,
  TestPrepSubjectKey,
} from "@/lib/test-prep";
import { cn } from "@/lib/utils";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { useToast } from "@/components/ui/Toast";

export type TestBuilderMode = "training" | "mock" | "external" | "review_boxes";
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


export type ReviewBoxTestSource = {
  title?: string;
  backHref?: string;
  boxes: Array<{
    id: string;
    name: string;
    questionCount: number;
    questionIds: string[];
  }>;
};

export type PreviousTrainingTest = {
  id: string;
  title: string;
  questionCount: number;
  status: "completed" | "active";
  date: string;
  subjects: TestPrepSubjectKey[];
};

export type TestBuilderProps =
  | {
      mode: "training";
      contents: TestPrepContentGroup[];
      previousTests?: PreviousTrainingTest[];
      externalSource?: never;
      reviewBoxesSource?: never;
    }
  | {
      mode: "mock";
      contents: TestPrepContentGroup[];
      previousTests?: never;
      externalSource?: never;
      reviewBoxesSource?: never;
    }
  | {
      mode: "external";
      contents?: never;
      previousTests?: never;
      externalSource: ExternalTestSource;
      reviewBoxesSource?: never;
    }
  | {
      mode: "review_boxes";
      contents?: never;
      previousTests?: never;
      externalSource?: never;
      reviewBoxesSource: ReviewBoxTestSource;
    };

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

const ExcludePreviousTestsModal = dynamic(() => import("@/components/tests/ExcludePreviousTestsModal"), {
  ssr: false,
  loading: () => null,
});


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
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const selected = new Set(selectedLessonIds);

  if (!subjects.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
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
                {onSetLessonSelection && subjectLessonIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetLessonSelection(subjectLessonIds, !subjectSelected)}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-black text-brand transition hover:bg-brand/5"
                  >
                    {subjectSelected ? (isArabic ? "إلغاء تحديد كامل المادة" : "Deselect entire subject") : (isArabic ? "تحديد كامل المادة" : "Select entire subject")}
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
                            {sectionSelected ? (isArabic ? "إلغاء تحديد كامل القسم" : "Deselect entire section") : (isArabic ? "تحديد كامل القسم" : "Select entire section")}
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
  reviewBoxesSource,
}: {
  mode: "training" | "mock" | "review_boxes";
  contents: TestPrepContentGroup[];
  previousTests?: PreviousTrainingTest[];
  reviewBoxesSource?: ReviewBoxTestSource;
}) {
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const copy = isArabic ? {
    reviewBuilderTitle: "إنشاء اختبار من صناديق المراجعة", reviewBack: "العودة لصناديق المراجعة", reviewBox: "صندوق مراجعة", questions: "سؤال", noReviewBoxes: "لا توجد صناديق مراجعة تحتوي على أسئلة.",
    back: "رجوع", allQuestions: "كل الأسئلة", custom: "مخصص", duration: "مدة الاختبار", minute: "دقيقة", noTime: "بدون وقت", perQuestion: "دقيقة ونصف لكل سؤال", shuffle: "خيارات الخلط",
    exclude: "استبعاد أسئلة من اختبارات سابقة", selected: "محدد", choose: "اختيار", exclusionEmptyOne: "الاختبار المحدد", exclusionEmptyMany: "الاختبارات المحددة", exclusionHelp: "ألغِ بعض الاستبعادات أو اختر دروسًا إضافية.",
    source: "المصدر", reviewBoxes: "صناديق المراجعة", selectedBoxes: "الصناديق المحددة", boxes: "الصناديق", lessons: "الدروس", time: "الوقت", startReview: "بدء اختبار المراجعة", createPaper: "إنشاء الاختبار الورقي",
  } : {
    reviewBuilderTitle: "Create a test from review boxes", reviewBack: "Back to review boxes", reviewBox: "Review box", questions: "questions", noReviewBoxes: "No review boxes with questions are available.",
    back: "Back", allQuestions: "All questions", custom: "Custom", duration: "Test duration", minute: "minutes", noTime: "No time limit", perQuestion: "1.5 min/question", shuffle: "Shuffle options",
    exclude: "Exclude questions from previous tests", selected: "selected", choose: "Choose", exclusionEmptyOne: "the selected test", exclusionEmptyMany: "the selected tests", exclusionHelp: "Remove some exclusions or select additional lessons.",
    source: "Source", reviewBoxes: "Review boxes", selectedBoxes: "Selected boxes", boxes: "Boxes", lessons: "Lessons", time: "Time", startReview: "Start review test", createPaper: "Create paper test",
  };
  const router = useRouter();
  const toast = useToast();
  const [delivery, setDelivery] = useState<DeliveryMode>("electronic");
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>([]);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [testTitle, setTestTitle] = useState("");
  const [titleFocused, setTitleFocused] = useState(false);
  const [questionCountChoice, setQuestionCountChoice] = useState<"all" | "custom" | number>("all");
  const [customQuestionCount, setCustomQuestionCount] = useState(20);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleChoices, setShuffleChoices] = useState(false);
  const [revealMode, setRevealMode] = useState<"immediate" | "after_completion">("after_completion");
  const [excludedTestIds, setExcludedTestIds] = useState<string[]>([]);
  const [excludeModalOpen, setExcludeModalOpen] = useState(false);
  const [durationChoice, setDurationChoice] = useState<"none" | "per_question" | "custom" | number>("none");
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
    if (reviewBoxesSource) {
      const questionIds = new Set<string>();
      for (const box of reviewBoxesSource.boxes) {
        if (!selected.has(box.id)) continue;
        for (const questionId of box.questionIds) questionIds.add(questionId);
      }
      return questionIds.size;
    }
    return selectedSubjectData.reduce(
      (total, subject) => total + subject.lessons.reduce(
        (subjectTotal, lesson) => subjectTotal + (selected.has(lesson.id) ? lesson.questionCount : 0),
        0,
      ),
      0,
    );
  }, [reviewBoxesSource, selectedLessonIds, selectedSubjectData]);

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

  useEffect(() => {
    if (questionCountChoice !== "all") setShuffleQuestions(true);
  }, [questionCountChoice]);

  const automaticTitle = useMemo(() => {
    const isArabic = locale.toLowerCase().startsWith("ar");
    const date = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
    if (reviewBoxesSource) {
      const selected = new Set(selectedLessonIds);
      const boxNames = reviewBoxesSource.boxes.filter((box) => selected.has(box.id)).map((box) => box.name);
      const boxText = boxNames.length <= 1
        ? boxNames[0] ?? (isArabic ? "صناديق المراجعة" : "review boxes")
        : isArabic
          ? `${boxNames.slice(0, 2).join("، ")}${boxNames.length > 2 ? ` و${boxNames.length - 2} أخرى` : ""}`
          : `${boxNames.slice(0, 2).join(", ")}${boxNames.length > 2 ? ` +${boxNames.length - 2}` : ""}`;
      return isArabic
        ? `اختبار صناديق المراجعة: ${boxText} بتاريخ ${date}`
        : `Review boxes test: ${boxText} — ${date}`;
    }
    const names = selectedSubjects.map((subject) => t(`subjects.${subject}`));
    const subjectText = names.length <= 1
      ? names[0] ?? (isArabic ? "المحتوى المحدد" : "selected content")
      : isArabic
        ? `${names.slice(0, -1).join("، ")} و${names.at(-1)}`
        : new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(names);
    return isArabic ? `اختبار في ${subjectText} بتاريخ ${date}` : `Test in ${subjectText} — ${date}`;
  }, [locale, reviewBoxesSource, selectedLessonIds, selectedSubjects, t]);

  const adaptiveQuestionPreset = useMemo(() => {
    if (effectiveAvailableQuestionCount <= 1) return null;
    if (effectiveAvailableQuestionCount >= 20) return 20;
    if (effectiveAvailableQuestionCount >= 10) return 10;
    return Math.max(1, Math.floor(effectiveAvailableQuestionCount / 2));
  }, [effectiveAvailableQuestionCount]);


  const resolvedQuestionCount = effectiveAvailableQuestionCount <= 0
    ? 0
    : questionCountChoice === "all"
      ? effectiveAvailableQuestionCount
      : questionCountChoice === "custom"
        ? Math.max(1, Math.min(customQuestionCount, effectiveAvailableQuestionCount))
        : Math.max(1, Math.min(questionCountChoice, effectiveAvailableQuestionCount));

  const questionShuffleRequired = questionCountChoice !== "all";

  const resolvedDurationMinutes = durationChoice === "none"
    ? null
    : durationChoice === "per_question"
      ? Math.min(600, Math.max(1, resolvedQuestionCount * 1.5))
      : durationChoice === "custom"
        ? Math.max(1, Math.min(customDurationMinutes, 600))
        : durationChoice;

  const canCreate = mode === "review_boxes"
    ? selectedLessonIds.length > 0 && effectiveAvailableQuestionCount > 0 && resolvedQuestionCount > 0
    : mode === "training"
      && Boolean(selectedContent)
      && selectedSubjects.length > 0
      && selectedLessonIds.length > 0
      && effectiveAvailableQuestionCount > 0
      && resolvedQuestionCount > 0;

  const selectContent = (contentId: string) => {
    setSelectedContentId(contentId);
    setSelectedSubjects([]);
    setSelectedLessonIds([]);
    setQuestionCountChoice("all");
    setShuffleQuestions(false);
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

  const updateRevealMode = (value: "immediate" | "after_completion") => {
    setRevealMode(value);
    document.cookie = `training_reveal_mode=${value}; Max-Age=31536000; Path=/; SameSite=Lax`;
  };


  const createTest = async () => {
    if (!canCreate || creating || (mode !== "review_boxes" && !selectedContent)) return;
    setCreating(true);
    try {
      const response = await fetch("/api/tests/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "review_boxes" ? {
          generationMode: "review_boxes",
          reviewBoxIds: selectedLessonIds,
          deliveryMode: "electronic",
          title: testTitle || automaticTitle,
          questionCount: resolvedQuestionCount,
          shuffleQuestions,
          shuffleChoices,
          revealMode,
          durationMinutes: resolvedDurationMinutes,
        } : {
          deliveryMode: delivery,
          contentGroupId: selectedContent!.id,
          subjectKeys: selectedSubjects,
          lessonIds: selectedLessonIds,
          title: testTitle,
          questionCount: resolvedQuestionCount,
          shuffleQuestions,
          shuffleChoices,
          revealMode,
          excludeTestIds: excludedTestIds,
          durationMinutes: delivery === "paper" ? null : resolvedDurationMinutes,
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
      title={mode === "review_boxes" ? copy.reviewBuilderTitle : mode === "mock" ? t("builder.mockTitle") : t("builder.title")}
      backHref={mode === "review_boxes" ? (reviewBoxesSource?.backHref ?? "/tests/training/review-boxes") : "/tests/training"}
      backLabel={mode === "review_boxes" ? copy.reviewBack : t("builder.back")}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-5">
          {reviewBoxesSource ? (
            <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <StepHeader number={4} title={t("steps.lessons")} />
              {reviewBoxesSource.boxes.length ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {reviewBoxesSource.boxes.map((box) => {
                    const active = selectedLessonIds.includes(box.id);
                    return (
                      <button
                        key={box.id}
                        type="button"
                        disabled={box.questionCount === 0}
                        onClick={() => toggleLesson(box.id)}
                        className={cn(
                          "min-h-16 w-full rounded-xl border px-4 py-3 text-start transition",
                          active ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30",
                          box.questionCount === 0 && "cursor-not-allowed opacity-45",
                        )}
                      >
                        <span className="block text-sm font-black">{`${copy.reviewBox}: ${box.name}`}</span>
                        <span className="mt-1 block text-[11px] font-bold text-muted-foreground">{box.questionCount} {copy.questions}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-5 text-sm font-bold text-muted-foreground">{copy.noReviewBoxes}</div>
              )}
            </section>
          ) : (
            <>
          <div className="grid gap-5">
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
                    onClick={() => setDelivery(value)}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-black transition",
                      active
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
            <StepHeader number={3} title={t("steps.subjects")} />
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

            </>
          )}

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
                  <div className="relative">
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      max={Math.max(effectiveAvailableQuestionCount, 1)}
                      value={customQuestionCount}
                      onChange={(event) => setCustomQuestionCount(Math.max(1, Math.min(effectiveAvailableQuestionCount || 1, Number(event.target.value) || 1)))}
                      className="h-10 w-full rounded-xl border border-brand bg-background pe-20 ps-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button type="button" onClick={() => setQuestionCountChoice("all")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground transition hover:bg-muted">{copy.back}</button>
                  </div>
                ) : (
                  <div className="grid min-w-0 grid-cols-3 gap-2">
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("all")} className={cn("h-9 w-full rounded-xl border px-3 text-xs font-black transition", questionCountChoice === "all" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", !effectiveAvailableQuestionCount && "opacity-50")}>{copy.allQuestions} ({effectiveAvailableQuestionCount})</button>
                    {adaptiveQuestionPreset && (
                      <button type="button" onClick={() => setQuestionCountChoice(adaptiveQuestionPreset)} className={cn("h-9 w-full rounded-xl border px-3 text-xs font-black transition", questionCountChoice === adaptiveQuestionPreset ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{adaptiveQuestionPreset} {copy.questions}</button>
                    )}
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("custom")} className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-black transition hover:border-brand/30 hover:bg-muted disabled:opacity-50">{copy.custom}</button>
                  </div>
                )}
              </div>

              <div className="grid gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Eye className="size-4 text-brand" />{t("settings.revealTitle")}</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className={cn("flex h-9 w-full cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-bold transition", revealMode === "after_completion" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30")}>
                    <input type="radio" name="revealMode" checked={revealMode === "after_completion"} onChange={() => updateRevealMode("after_completion")} className="sr-only" />
                    {t("settings.revealEnd")}
                  </label>
                  <label className={cn("flex h-9 w-full cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-bold transition", revealMode === "immediate" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30")}>
                    <input type="radio" name="revealMode" checked={revealMode === "immediate"} onChange={() => updateRevealMode("immediate")} className="sr-only" />
                    {t("settings.revealImmediate")}
                  </label>
                </div>
              </div>

              {delivery !== "paper" && (
                <div className="grid content-start gap-2">
                  <span className="flex items-center gap-2 text-sm font-black text-foreground"><Clock3 className="size-4 text-brand" />{copy.duration}</span>
                  {durationChoice === "custom" ? (
                    <div className="relative">
                      <input
                        autoFocus
                        type="number"
                        min={1}
                        max={600}
                        value={customDurationMinutes}
                        onChange={(event) => setCustomDurationMinutes(Math.max(1, Math.min(600, Number(event.target.value) || 1)))}
                        className="h-10 w-full rounded-xl border border-brand bg-background pe-28 ps-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <span className="absolute end-14 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">{copy.minute}</span>
                      <button type="button" onClick={() => setDurationChoice("none")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground transition hover:bg-muted">{copy.back}</button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">
                      {(["none", "per_question", "custom"] as const).map((value) => (
                        <button key={String(value)} type="button" onClick={() => setDurationChoice(value)} className={cn("h-9 min-w-0 w-full whitespace-nowrap rounded-xl border px-1.5 text-[10px] font-black leading-none transition sm:px-2 sm:text-[11px]", durationChoice === value ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{value === "none" ? copy.noTime : value === "per_question" ? copy.perQuestion : copy.custom}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Shuffle className="size-4 text-brand" />{copy.shuffle}</span>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={cn(
                      "flex h-9 w-full items-center justify-center rounded-xl border px-3 text-xs font-bold transition",
                      shuffleQuestions ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30",
                      questionShuffleRequired ? "cursor-not-allowed" : "cursor-pointer",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={shuffleQuestions}
                      disabled={questionShuffleRequired}
                      onChange={(event) => setShuffleQuestions(event.target.checked)}
                      className="sr-only"
                    />
                    {t("settings.shuffleQuestions")}
                  </label>
                  <label className={cn("flex h-9 w-full cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-bold transition", shuffleChoices ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30")}>
                    <input type="checkbox" checked={shuffleChoices} onChange={(event) => setShuffleChoices(event.target.checked)} className="sr-only" />
                    {t("settings.shuffleChoices")}
                  </label>
                </div>
              </div>

              {previousTests.length > 0 && mode === "training" && (
                <button
                  type="button"
                  onClick={() => setExcludeModalOpen(true)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-brand/30 bg-background px-4 text-start transition hover:border-brand/50 hover:bg-brand/[0.04] lg:col-span-2"
                >
                  <span className="flex items-center gap-2 text-sm font-black text-foreground"><History className="size-4 text-brand" />{copy.exclude}</span>
                  <span className={cn("rounded-lg px-2.5 py-1 text-[11px] font-black", excludedTestIds.length ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground")}>{excludedTestIds.length ? `${excludedTestIds.length} ${copy.selected}` : copy.choose}</span>
                </button>
              )}

              {selectedLessonIds.length > 0 && effectiveAvailableQuestionCount === 0 && !availabilityLoading && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm font-bold text-amber-700 dark:text-amber-300 lg:col-span-2">
                  {excludedTestIds.length > 0 && baseAvailableQuestionCount > 0
                    ? (isArabic
                      ? `لا توجد أسئلة متاحة بعد استبعاد أسئلة ${excludedTestIds.length === 1 ? copy.exclusionEmptyOne : copy.exclusionEmptyMany}. ${copy.exclusionHelp}`
                      : `No questions remain after excluding questions from ${excludedTestIds.length === 1 ? copy.exclusionEmptyOne : copy.exclusionEmptyMany}. ${copy.exclusionHelp}`)
                    : t("noQuestionsAvailable")}
                </p>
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
            {reviewBoxesSource ? (
              <>
                <div className="rounded-xl bg-muted/30 p-4">
                  <p className="text-xs font-bold text-muted-foreground">{copy.source}</p>
                  <p className="mt-1 text-sm font-black text-foreground">{copy.reviewBoxes}</p>
                </div>
                <div className="rounded-xl bg-muted/30 p-4">
                  <p className="text-xs font-bold text-muted-foreground">{copy.selectedBoxes}</p>
                  <p className="mt-1 text-sm font-black text-foreground">{selectedLessonIds.length}</p>
                </div>
              </>
            ) : (
              <>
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
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted/30 p-3">
                <p className="text-[10px] font-bold text-muted-foreground">{reviewBoxesSource ? copy.boxes : copy.lessons}</p>
                <p className="mt-1 text-sm font-black text-foreground">{selectedLessonIds.length}</p>
              </div>
              <div className="rounded-xl bg-muted/30 p-3">
                <p className="text-[10px] font-bold text-muted-foreground">{copy.questions}</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedQuestionCount}</p>
              </div>
            </div>
            {resolvedDurationMinutes && (
              <div className="rounded-xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{copy.time}</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedDurationMinutes} {copy.minute}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canCreate || creating || availabilityLoading}
            onClick={() => void createTest()}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <StableButtonContent loading={creating}>{mode === "review_boxes" ? copy.startReview : delivery === "paper" ? copy.createPaper : t("startTestButton")}</StableButtonContent>
          </button>
        </aside>
      </div>

      <ExcludePreviousTestsModal
        open={excludeModalOpen}
        tests={previousTests}
        selectedIds={excludedTestIds}
        onChange={setExcludedTestIds}
        onClose={() => setExcludeModalOpen(false)}
      />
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
  if (props.mode === "review_boxes") {
    return <CourseTestBuilder mode="review_boxes" contents={[]} reviewBoxesSource={props.reviewBoxesSource} />;
  }

  return <CourseTestBuilder mode={props.mode} contents={props.contents} previousTests={props.mode === "training" ? props.previousTests ?? [] : []} />;
}
