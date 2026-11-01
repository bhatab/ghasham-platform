"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ClipboardCheck, Clock3, Eye, FileText, Hash, History, Laptop, PencilLine, Shuffle } from "lucide-react";

import { BuilderShell } from "@/features/test-prep/components/builder/BuilderShell";
import { LessonPicker, StepHeader, SubjectIcon } from "@/features/test-prep/components/builder/LessonPicker";
import type {
  ExternalTestSource,
  PreviousTrainingTest,
  ReviewBoxTestSource,
  TestBuilderProps,
  TestDeliveryMode,
} from "@/features/test-prep/types";
import type { TestPrepContentGroup, TestPrepContentSubject, TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import { setClientCookie } from "@/lib/browser/cookies";
import { cn } from "@/lib/utils";
import { formatList, getDateLocale } from "@/i18n/format";
import StableButtonContent from "@/components/ui/StableButtonContent";
import MockTestBuilder from "@/components/tests/MockTestBuilder";
import { useToast } from "@/components/ui/Toast";
import { closePreparedPaperDownloadTab, preparePaperDownloadTab, usePaperPdfDownload } from "@/components/tests/usePaperPdfDownload";

export type {
  ExternalTestSource,
  PreviousTrainingTest,
  ReviewBoxTestSource,
  TestBuilderMode,
  TestBuilderProps,
} from "@/features/test-prep/types";

type DeliveryMode = TestDeliveryMode;

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

const ExcludePreviousTestsModal = dynamic(() => import("@/components/tests/ExcludePreviousTestsModal"), {
  ssr: false,
  loading: () => null,
});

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
  const copyT = useTranslations("TestPrep.ui.builder");
  const router = useRouter();
  const toast = useToast();
  const downloadPaperPdf = usePaperPdfDownload();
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
  const [availabilityResult, setAvailabilityResult] = useState<{ key: string; count: number } | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const raw = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith("training_reveal_mode="))
      ?.split("=")[1];
    if (raw !== "immediate" && raw !== "after_completion") return;
    const timer = window.setTimeout(() => setRevealMode(raw), 0);
    return () => window.clearTimeout(timer);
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

  const availabilityKey = useMemo(
    () => JSON.stringify([selectedLessonIds, excludedTestIds]),
    [excludedTestIds, selectedLessonIds],
  );
  const needsAvailabilityFetch = selectedLessonIds.length > 0 && excludedTestIds.length > 0;
  const availabilityLoading = needsAvailabilityFetch && availabilityResult?.key !== availabilityKey;
  const effectiveAvailableQuestionCount = selectedLessonIds.length === 0
    ? 0
    : !needsAvailabilityFetch
      ? baseAvailableQuestionCount
      : availabilityResult?.key === availabilityKey
        ? availabilityResult.count
        : baseAvailableQuestionCount;

  useEffect(() => {
    if (!needsAvailabilityFetch) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/tests/training/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lessonIds: selectedLessonIds, excludeTestIds: excludedTestIds }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("availability failed");
        const payload = (await response.json()) as { count?: number };
        if (!controller.signal.aborted) {
          setAvailabilityResult({ key: availabilityKey, count: Math.max(0, Number(payload.count) || 0) });
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError" && !controller.signal.aborted) {
          setAvailabilityResult({ key: availabilityKey, count: baseAvailableQuestionCount });
        }
      }
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [availabilityKey, baseAvailableQuestionCount, excludedTestIds, needsAvailabilityFetch, selectedLessonIds]);

  const automaticTitle = useMemo(() => {
    const date = new Intl.DateTimeFormat(getDateLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());

    if (reviewBoxesSource) {
      const selected = new Set(selectedLessonIds);
      const boxNames = reviewBoxesSource.boxes.filter((box) => selected.has(box.id)).map((box) => box.name);
      const visibleNames = boxNames.slice(0, 2);
      if (boxNames.length > 2) visibleNames.push(copyT("moreReviewBoxes", { count: boxNames.length - 2 }));
      const source = visibleNames.length ? formatList(visibleNames, locale) : copyT("reviewBoxesFallback");
      return copyT("automaticReviewTitle", { source, date });
    }

    const names = selectedSubjects.map((subject) => t(`subjects.${subject}`));
    const source = names.length ? formatList(names, locale) : copyT("selectedContentFallback");
    return copyT("automaticTitle", { source, date });
  }, [copyT, locale, reviewBoxesSource, selectedLessonIds, selectedSubjects, t]);

  const adaptiveQuestionPreset = useMemo(() => {
    if (effectiveAvailableQuestionCount <= 1) return null;
    if (effectiveAvailableQuestionCount >= 20) return 20;
    if (effectiveAvailableQuestionCount >= 10) return 10;
    return Math.max(1, Math.floor(effectiveAvailableQuestionCount / 2));
  }, [effectiveAvailableQuestionCount]);


  const activeQuestionCountChoice =
    typeof questionCountChoice === "number" &&
    effectiveAvailableQuestionCount > 0 &&
    questionCountChoice > effectiveAvailableQuestionCount
      ? "all"
      : questionCountChoice;
  const visibleCustomQuestionCount = effectiveAvailableQuestionCount > 0
    ? Math.max(1, Math.min(customQuestionCount, effectiveAvailableQuestionCount))
    : 1;
  const resolvedQuestionCount = effectiveAvailableQuestionCount <= 0
    ? 0
    : activeQuestionCountChoice === "all"
      ? effectiveAvailableQuestionCount
      : activeQuestionCountChoice === "custom"
        ? visibleCustomQuestionCount
        : Math.max(1, Math.min(activeQuestionCountChoice, effectiveAvailableQuestionCount));

  const questionShuffleRequired = activeQuestionCountChoice !== "all";
  const effectiveShuffleQuestions = questionShuffleRequired || shuffleQuestions;
  const effectiveShuffleChoices = questionShuffleRequired || shuffleChoices;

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
    setClientCookie("training_reveal_mode", value);
  };


  const createTest = async () => {
    if (!canCreate || creating || (mode !== "review_boxes" && !selectedContent)) return;
    const paperDownloadTab = delivery === "paper" ? preparePaperDownloadTab() : null;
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
          questionCount: activeQuestionCountChoice === "all" ? undefined : resolvedQuestionCount,
          shuffleQuestions: effectiveShuffleQuestions,
          shuffleChoices: effectiveShuffleChoices,
          revealMode,
          durationMinutes: resolvedDurationMinutes,
        } : {
          deliveryMode: delivery,
          contentGroupId: selectedContent!.id,
          subjectKeys: selectedSubjects,
          lessonIds: selectedLessonIds,
          title: testTitle,
          questionCount: activeQuestionCountChoice === "all" ? undefined : resolvedQuestionCount,
          shuffleQuestions: effectiveShuffleQuestions,
          shuffleChoices: effectiveShuffleChoices,
          revealMode,
          excludeTestIds: excludedTestIds,
          durationMinutes: delivery === "paper" ? null : resolvedDurationMinutes,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { id?: string; href?: string; error?: string };
      if (!response.ok || !payload.href) {
        closePreparedPaperDownloadTab(paperDownloadTab);
        if (payload.error === "NO_QUESTIONS_AVAILABLE") toast.warning(t("noQuestionsAvailable"));
        else toast.error(t("createError"));
        return;
      }
      if (delivery === "paper" && payload.id) {
        downloadPaperPdf(payload.id, paperDownloadTab);
        router.push("/tests/training/history");
        return;
      }
      closePreparedPaperDownloadTab(paperDownloadTab);
      router.push(payload.href);
    } catch {
      closePreparedPaperDownloadTab(paperDownloadTab);
      toast.error(t("createError"));
    } finally {
      setCreating(false);
    }
  };

  return (
    <BuilderShell
      title={mode === "review_boxes" ? copyT("reviewBuilderTitle") : mode === "mock" ? t("builder.mockTitle") : t("builder.title")}
      backHref={mode === "review_boxes" ? (reviewBoxesSource?.backHref ?? "/tests/training/review-boxes") : "/tests/training"}
      backLabel={mode === "review_boxes" ? copyT("reviewBack") : t("builder.back")}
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
                        <span className="block text-sm font-black">{`${copyT("reviewBox")}: ${box.name}`}</span>
                        <span className="mt-1 block text-[11px] font-bold text-muted-foreground">{box.questionCount} {copyT("questions")}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-5 text-sm font-bold text-muted-foreground">{copyT("noReviewBoxes")}</div>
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
            {!selectedContent ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">{t("chooseContentFirst")}</div>
            ) : (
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
                {activeQuestionCountChoice === "custom" ? (
                  <div className="relative">
                    <input
                      autoFocus
                      type="number"
                      min={1}
                      max={Math.max(effectiveAvailableQuestionCount, 1)}
                      value={visibleCustomQuestionCount}
                      onChange={(event) => setCustomQuestionCount(Math.max(1, Math.min(effectiveAvailableQuestionCount || 1, Number(event.target.value) || 1)))}
                      className="h-10 w-full rounded-xl border border-brand bg-background pe-20 ps-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button type="button" onClick={() => setQuestionCountChoice("all")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground transition hover:bg-muted">{copyT("back")}</button>
                  </div>
                ) : (
                  <div className="grid min-w-0 grid-cols-3 gap-2">
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("all")} className={cn("h-9 w-full rounded-xl border px-3 text-xs font-black transition", activeQuestionCountChoice === "all" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", !effectiveAvailableQuestionCount && "opacity-50")}>{copyT("allQuestions")} ({effectiveAvailableQuestionCount})</button>
                    {adaptiveQuestionPreset && (
                      <button type="button" onClick={() => setQuestionCountChoice(adaptiveQuestionPreset)} className={cn("h-9 w-full rounded-xl border px-3 text-xs font-black transition", activeQuestionCountChoice === adaptiveQuestionPreset ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{adaptiveQuestionPreset} {copyT("questions")}</button>
                    )}
                    <button type="button" disabled={!effectiveAvailableQuestionCount} onClick={() => setQuestionCountChoice("custom")} className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs font-black transition hover:border-brand/30 hover:bg-muted disabled:opacity-50">{copyT("custom")}</button>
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
                  <span className="flex items-center gap-2 text-sm font-black text-foreground"><Clock3 className="size-4 text-brand" />{copyT("duration")}</span>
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
                      <span className="absolute end-14 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">{copyT("minute")}</span>
                      <button type="button" onClick={() => setDurationChoice("none")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground transition hover:bg-muted">{copyT("back")}</button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">
                      {(["none", "per_question", "custom"] as const).map((value) => (
                        <button key={String(value)} type="button" onClick={() => setDurationChoice(value)} className={cn("h-9 min-w-0 w-full whitespace-nowrap rounded-xl border px-1.5 text-[10px] font-black leading-none transition sm:px-2 sm:text-[11px]", durationChoice === value ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{value === "none" ? copyT("noTime") : value === "per_question" ? copyT("perQuestion") : copyT("custom")}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black text-foreground"><Shuffle className="size-4 text-brand" />{copyT("shuffle")}</span>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={cn(
                      "flex h-9 w-full items-center justify-center rounded-xl border px-3 text-xs font-bold transition",
                      effectiveShuffleQuestions ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30",
                      questionShuffleRequired ? "cursor-not-allowed" : "cursor-pointer",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={effectiveShuffleQuestions}
                      disabled={questionShuffleRequired}
                      onChange={(event) => setShuffleQuestions(event.target.checked)}
                      className="sr-only"
                    />
                    {t("settings.shuffleQuestions")}
                  </label>
                  <label className={cn("flex h-9 w-full items-center justify-center rounded-xl border px-3 text-xs font-bold transition", effectiveShuffleChoices ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:border-brand/25 hover:bg-muted/30", questionShuffleRequired ? "cursor-not-allowed" : "cursor-pointer")}>
                    <input type="checkbox" checked={effectiveShuffleChoices} disabled={questionShuffleRequired} onChange={(event) => setShuffleChoices(event.target.checked)} className="sr-only" />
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
                  <span className="flex items-center gap-2 text-sm font-black text-foreground"><History className="size-4 text-brand" />{copyT("exclude")}</span>
                  <span className={cn("rounded-lg px-2.5 py-1 text-[11px] font-black", excludedTestIds.length ? "bg-brand/10 text-brand" : "bg-muted text-muted-foreground")}>{excludedTestIds.length ? `${excludedTestIds.length} ${copyT("selected")}` : copyT("choose")}</span>
                </button>
              )}

              {selectedLessonIds.length > 0 && effectiveAvailableQuestionCount === 0 && !availabilityLoading && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm font-bold text-amber-700 dark:text-amber-300 lg:col-span-2">
                  {excludedTestIds.length > 0 && baseAvailableQuestionCount > 0
                    ? copyT("exclusionNoQuestions", {
                        source: excludedTestIds.length === 1 ? copyT("exclusionEmptyOne") : copyT("exclusionEmptyMany"),
                        help: copyT("exclusionHelp"),
                      })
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
                  <p className="text-xs font-bold text-muted-foreground">{copyT("source")}</p>
                  <p className="mt-1 text-sm font-black text-foreground">{copyT("reviewBoxes")}</p>
                </div>
                <div className="rounded-xl bg-muted/30 p-4">
                  <p className="text-xs font-bold text-muted-foreground">{copyT("selectedBoxes")}</p>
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
                <p className="text-[10px] font-bold text-muted-foreground">{reviewBoxesSource ? copyT("boxes") : copyT("lessons")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{selectedLessonIds.length}</p>
              </div>
              <div className="rounded-xl bg-muted/30 p-3">
                <p className="text-[10px] font-bold text-muted-foreground">{copyT("questions")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedQuestionCount}</p>
              </div>
            </div>
            {resolvedDurationMinutes && (
              <div className="rounded-xl bg-muted/30 p-4">
                <p className="text-xs font-bold text-muted-foreground">{copyT("time")}</p>
                <p className="mt-1 text-sm font-black text-foreground">{resolvedDurationMinutes} {copyT("minute")}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canCreate || creating || availabilityLoading}
            onClick={() => void createTest()}
            className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <StableButtonContent loading={creating}>{mode === "review_boxes" ? copyT("startReview") : delivery === "paper" ? copyT("createPaper") : t("startTestButton")}</StableButtonContent>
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
  if (props.mode === "mock") {
    return (
      <MockTestBuilder
        previousTests={props.previousTests}
        defaultTitles={props.defaultTitles}
        sourceConfigured={props.sourceConfigured}
      />
    );
  }
  if (props.mode === "external") {
    return <ExternalTestBuilder source={props.externalSource} />;
  }
  if (props.mode === "review_boxes") {
    return <CourseTestBuilder mode="review_boxes" contents={[]} reviewBoxesSource={props.reviewBoxesSource} />;
  }

  return <CourseTestBuilder mode={props.mode} contents={props.contents} previousTests={props.mode === "training" ? props.previousTests ?? [] : []} />;
}
