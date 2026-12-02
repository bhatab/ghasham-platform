"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Box, ChevronDown, Video, Flag, Maximize2, Minimize2, Pencil, Save, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import QuestionExplanationModal from "@/components/tests/QuestionExplanationModal";
import ReviewBoxCreateModal from "@/components/tests/ReviewBoxCreateModal";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { useToast } from "@/components/ui/Toast";
import type { FreeTestRevealMode, PublicFreeQuestion } from "@/features/free-content/types";
import { QuestionNavigator } from "@/features/test-prep/components/runner/QuestionNavigator";
import { TrainingFinishReview } from "@/features/test-prep/components/runner/TrainingFinishReview";
import { TrainingQuestionCard } from "@/features/test-prep/components/runner/TrainingQuestionCard";
import { TrainingTestResult, type ResultDetails } from "@/features/test-prep/components/runner/TrainingTestResult";
import { TrainingToolsPanel } from "@/features/test-prep/components/runner/TrainingToolsPanel";
import { formatElapsedTime } from "@/features/test-prep/components/runner/runner-format";
import type { FinishResult, LocalAnswer } from "@/features/test-prep/components/runner/types";
import type { TrainingQuestionPayload } from "@/features/test-prep/model/training-test-contract";
import {
  MOCK_TEST_SECTION_COUNT,
  MOCK_TEST_SECTION_QUESTIONS,
  MOCK_TEST_SECTION_SECONDS,
} from "@/features/test-prep/model/mock-test-contract";
import { isArabicLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";

type GradePayload = {
  ok: true;
  result: FinishResult;
  details: ResultDetails;
};

type ReviewBoxSummary = {
  id: string;
  name: string;
  questionCount: number;
  containsQuestion: boolean;
};

export default function FreeTestRunner({
  sourceId,
  title,
  mode,
  questions,
  authenticated,
  aiAssistantNames,
  revealMode,
  durationSeconds,
  onRestart,
  onExit,
}: {
  sourceId: string;
  title: string;
  mode: "training" | "mock";
  questions: PublicFreeQuestion[];
  authenticated: boolean;
  aiAssistantNames: { ar: string; en: string };
  revealMode: FreeTestRevealMode;
  durationSeconds: number | null;
  onRestart: () => void;
  onExit: () => void;
}) {
  const toast = useToast();
  const locale = useLocale();
  const commonT = useTranslations("TestPrep.ui.common");
  const copyT = useTranslations("TestPrep.ui.runner");
  const freeT = useTranslations("FreeContent.tests");
  const answerLabels = commonT.raw("answerLabels") as string[];
  const isMock = mode === "mock";
  const assistantName = isArabicLocale(locale) ? aiAssistantNames.ar : aiAssistantNames.en;
  const [displayTitle, setDisplayTitle] = useState(title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const payloads = useMemo<TrainingQuestionPayload[]>(() => questions.map((question, position) => ({
    id: question.ref,
    position,
    prompt: question.prompt,
    options: question.options,
    imageUrl: question.imageUrl,
    hasExplanation: question.hasExplanation,
    isFlagged: false,
    selectedDisplayIndex: null,
  })), [questions]);
  const questionMap = useMemo(() => new Map(payloads.map((question) => [question.id, question])), [payloads]);
  const metadataMap = useMemo(() => new Map(questions.map((question) => [question.ref, question])), [questions]);
  const questionIds = useMemo(() => payloads.map((question) => question.id), [payloads]);

  const [sectionIndex, setSectionIndex] = useState(0);
  const sectionStart = isMock ? sectionIndex * MOCK_TEST_SECTION_QUESTIONS : 0;
  const sectionEnd = isMock ? Math.min(questionIds.length - 1, sectionStart + MOCK_TEST_SECTION_QUESTIONS - 1) : questionIds.length - 1;
  const activeQuestionIds = isMock ? questionIds.slice(sectionStart, sectionEnd + 1) : questionIds;
  const [currentPosition, setCurrentPosition] = useState(0);
  const [answers, setAnswers] = useState<Record<string, LocalAnswer>>({});
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(isMock ? MOCK_TEST_SECTION_SECONDS : durationSeconds);
  const [reviewingBeforeFinish, setReviewingBeforeFinish] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [result, setResult] = useState<FinishResult | null>(null);
  const [resultDetails, setResultDetails] = useState<ResultDetails | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [explanationOpen, setExplanationOpen] = useState(false);
  const [reviewBoxes, setReviewBoxes] = useState<ReviewBoxSummary[]>([]);
  const [reviewBoxesLoading, setReviewBoxesLoading] = useState(false);
  const [reviewBoxCreateOpen, setReviewBoxCreateOpen] = useState(false);
  const questionListRef = useRef<HTMLDivElement | null>(null);
  const [questionListCanScroll, setQuestionListCanScroll] = useState(false);
  const [questionListAtStart, setQuestionListAtStart] = useState(true);
  const [questionListAtEnd, setQuestionListAtEnd] = useState(false);
  const autoSectionAdvance = useRef(false);

  const currentQuestionId = questionIds[currentPosition] ?? null;
  const currentQuestion = currentQuestionId ? questionMap.get(currentQuestionId) ?? null : null;
  const currentAnswer = currentQuestionId ? answers[currentQuestionId] : undefined;
  const currentMetadata = currentQuestionId ? metadataMap.get(currentQuestionId) ?? null : null;

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast.warning(copyT("fullscreenError"), copyT("fullscreenErrorBody"));
    }
  }, [copyT, toast]);

  useEffect(() => {
    if (result) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((value) => value + 1);
      setRemainingSeconds((value) => value === null ? null : Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result]);

  const updateQuestionListScrollState = useCallback(() => {
    const element = questionListRef.current;
    if (!element) return;
    const canScroll = element.scrollHeight > element.clientHeight + 4;
    setQuestionListCanScroll(canScroll);
    setQuestionListAtStart(!canScroll || element.scrollTop <= 8);
    setQuestionListAtEnd(!canScroll || element.scrollTop + element.clientHeight >= element.scrollHeight - 8);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(updateQuestionListScrollState, 0);
    window.addEventListener("resize", updateQuestionListScrollState);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", updateQuestionListScrollState);
    };
  }, [updateQuestionListScrollState]);

  useEffect(() => {
    const container = questionListRef.current;
    if (!container) return;
    const timer = window.setTimeout(() => {
      const active = container.querySelector<HTMLElement>(`[data-question-index="${currentPosition}"]`);
      if (active) {
        const top = active.offsetTop - container.clientHeight / 2 + active.clientHeight / 2;
        container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      }
      updateQuestionListScrollState();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [currentPosition, updateQuestionListScrollState]);

  const scrollQuestionList = (direction: "up" | "down") => {
    const element = questionListRef.current;
    if (!element) return;
    element.scrollBy({
      top: (direction === "down" ? 1 : -1) * Math.max(120, element.clientHeight * 0.62),
      behavior: "smooth",
    });
    window.setTimeout(updateQuestionListScrollState, 260);
  };

  const selectAnswer = async (displayIndex: number) => {
    if (!currentQuestionId || result) return;
    const answeredAt = new Date().toISOString();
    setAnswers((current) => ({
      ...current,
      [currentQuestionId]: { selectedDisplayIndex: displayIndex, clientAnsweredAt: answeredAt },
    }));
    if (isMock || revealMode !== "immediate" || !currentMetadata) return;
    const selectedChoiceToken = currentMetadata.choiceTokens[displayIndex];
    if (!selectedChoiceToken) return;
    try {
      const response = await fetch("/api/free-content/tests/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId,
          ref: currentMetadata.ref,
          choiceTokens: currentMetadata.choiceTokens,
          selectedChoiceToken,
        }),
      });
      if (!response.ok) throw new Error("check failed");
      const payload = await response.json() as { isCorrect: boolean; correctDisplayIndex: number };
      setAnswers((current) => ({
        ...current,
        [currentQuestionId]: {
          selectedDisplayIndex: displayIndex,
          clientAnsweredAt: current[currentQuestionId]?.clientAnsweredAt ?? answeredAt,
          feedback: { isCorrect: payload.isCorrect, correctDisplayIndex: payload.correctDisplayIndex },
        },
      }));
    } catch {
      toast.error(freeT("checkError"));
    }
  };

  const toggleFlag = () => {
    if (!currentQuestionId || result) return;
    setFlags((current) => ({ ...current, [currentQuestionId]: !current[currentQuestionId] }));
  };

  const loadReviewBoxes = useCallback(async (questionId: string) => {
    if (!authenticated) return;
    setReviewBoxesLoading(true);
    try {
      const response = await fetch(`/api/tests/review-boxes?questionId=${encodeURIComponent(questionId)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("load failed");
      const payload = await response.json() as { boxes?: ReviewBoxSummary[] };
      setReviewBoxes(payload.boxes ?? []);
    } catch {
      toast.error(copyT("boxesLoadError"));
    } finally {
      setReviewBoxesLoading(false);
    }
  }, [authenticated, copyT, toast]);

  const toggleReviewBox = async (boxId: string) => {
    const questionId = currentMetadata?.questionId;
    if (!authenticated || !questionId) return;
    const previous = reviewBoxes;
    setReviewBoxes((current) => current.map((box) => box.id === boxId
      ? { ...box, containsQuestion: !box.containsQuestion, questionCount: Math.max(0, box.questionCount + (box.containsQuestion ? -1 : 1)) }
      : box));
    try {
      const response = await fetch(`/api/free-content/tests/${encodeURIComponent(sourceId)}/review-boxes/${encodeURIComponent(boxId)}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      if (!response.ok) throw new Error("toggle failed");
      const payload = await response.json() as { added?: boolean; questionCount?: number };
      setReviewBoxes((current) => current.map((box) => box.id === boxId
        ? { ...box, containsQuestion: payload.added === true, questionCount: Number.isFinite(payload.questionCount) ? Number(payload.questionCount) : box.questionCount }
        : box));
    } catch {
      setReviewBoxes(previous);
      toast.error(copyT("boxUpdateError"));
    }
  };

  const saveTitle = () => {
    const clean = titleDraft.trim().replace(/\s+/g, " ").slice(0, 180);
    if (!clean) return;
    setDisplayTitle(clean);
    setTitleDraft(clean);
    setEditingTitle(false);
  };

  const activeEntries = activeQuestionIds.map((id, index) => ({ id, position: sectionStart + index }));
  const answeredCount = activeEntries.filter(({ id }) => Boolean(answers[id])).length;
  const flaggedCount = activeEntries.filter(({ id }) => Boolean(flags[id])).length;
  const unansweredCount = Math.max(0, activeEntries.length - answeredCount);
  const unansweredPositions = activeEntries.flatMap(({ id, position }) => answers[id] ? [] : [position]);
  const flaggedPositions = activeEntries.flatMap(({ id, position }) => flags[id] ? [position] : []);

  const moveTo = (position: number) => {
    const next = Math.max(sectionStart, Math.min(sectionEnd, position));
    setImageOpen(false);
    setReviewBoxes([]);
    setCurrentPosition(next);
  };

  const finishTest = useCallback(async () => {
    if (finishing || result) return;
    setFinishing(true);
    try {
      const response = await fetch("/api/free-content/tests/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId,
          answers: questionIds.map((ref) => {
            const metadata = metadataMap.get(ref);
            const selectedDisplayIndex = answers[ref]?.selectedDisplayIndex ?? null;
            return {
              ref,
              choiceTokens: metadata?.choiceTokens ?? [],
              selectedChoiceToken: selectedDisplayIndex === null ? null : metadata?.choiceTokens[selectedDisplayIndex] ?? null,
            };
          }),
          flaggedRefs: questionIds.filter((ref) => flags[ref]),
          elapsedSeconds,
        }),
      });
      if (!response.ok) throw new Error("grade failed");
      const payload = await response.json() as GradePayload;
      setResult({ ...payload.result, title: displayTitle });
      setResultDetails({ ...payload.details, test: { ...payload.details.test, title: displayTitle } });
      setReviewingBeforeFinish(false);
    } catch {
      toast.error(freeT("gradeError"), freeT("gradeError"));
    } finally {
      setFinishing(false);
    }
  }, [answers, displayTitle, elapsedSeconds, finishing, flags, freeT, metadataMap, questionIds, result, sourceId, toast]);

  const submitMockSection = useCallback(async () => {
    if (!isMock || finishing || result) return;
    if (sectionIndex >= MOCK_TEST_SECTION_COUNT - 1) {
      await finishTest();
      return;
    }
    const nextIndex = sectionIndex + 1;
    setSectionIndex(nextIndex);
    setCurrentPosition(nextIndex * MOCK_TEST_SECTION_QUESTIONS);
    setRemainingSeconds(MOCK_TEST_SECTION_SECONDS);
    setReviewingBeforeFinish(false);
    autoSectionAdvance.current = false;
  }, [finishTest, finishing, isMock, result, sectionIndex]);

  useEffect(() => {
    if (!isMock || remainingSeconds !== 0 || result || finishing || autoSectionAdvance.current) return;
    autoSectionAdvance.current = true;
    const timer = window.setTimeout(() => void submitMockSection(), 0);
    return () => window.clearTimeout(timer);
  }, [finishing, isMock, remainingSeconds, result, submitMockSection]);

  useEffect(() => {
    if (isMock || remainingSeconds !== 0 || result || finishing) return;
    const timer = window.setTimeout(() => void finishTest(), 0);
    return () => window.clearTimeout(timer);
  }, [finishTest, finishing, isMock, remainingSeconds, result]);

  if (result && resultDetails) {
    return (
      <div>
        <TrainingTestResult
          testId={`free-${sourceId}`}
          title={displayTitle}
          result={result}
          initialDetails={resultDetails}
          backHref="/free-content"
        />
        <div className="mx-auto -mt-2 mb-8 flex max-w-6xl justify-center px-4">
          <button type="button" onClick={onRestart} className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-black hover:bg-muted">{freeT("tryAgain")}</button>
        </div>
      </div>
    );
  }

  if (reviewingBeforeFinish) {
    return (
      <TrainingFinishReview
        questionCount={activeQuestionIds.length}
        title={isMock ? copyT("reviewSectionBeforeSubmit") : undefined}
        subtitle={isMock ? copyT("mockSection", { current: sectionIndex + 1, total: MOCK_TEST_SECTION_COUNT }) : undefined}
        submitLabel={isMock ? copyT(sectionIndex === MOCK_TEST_SECTION_COUNT - 1 ? "submitFinalSection" : "submitSection") : undefined}
        unansweredCount={unansweredCount}
        flaggedCount={flaggedCount}
        remainingSeconds={remainingSeconds}
        elapsedSeconds={elapsedSeconds}
        unansweredPositions={unansweredPositions}
        flaggedPositions={flaggedPositions}
        finishing={finishing}
        onReturnToQuestion={(position) => { setReviewingBeforeFinish(false); moveTo(position); }}
        onBack={() => setReviewingBeforeFinish(false)}
        onSubmit={() => { if (isMock) void submitMockSection(); else void finishTest(); }}
      />
    );
  }

  return (
    <main className="min-h-dvh bg-muted/20 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-4 px-4 sm:px-6 xl:px-8">
          <Link href="/free-content" className="shrink-0" aria-label={copyT("backAria")}>
            <Image src="/brand/logo.svg" alt={copyT("logoAlt")} width={82} height={38} className="h-9 w-auto object-contain dark:hidden" priority /><Image src="/brand/logo-white.svg" alt="" width={82} height={38} className="hidden h-9 w-auto object-contain dark:block" priority />
          </Link>
          <div className="min-w-0 flex-1 border-s border-border ps-4">
            {editingTitle ? (
              <div className="flex max-w-2xl items-center gap-2">
                <input value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} maxLength={180} className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm font-black outline-none focus:border-brand" autoFocus />
                <button type="button" onClick={saveTitle} className="grid size-9 place-items-center rounded-xl bg-brand text-white"><Save className="size-4" /></button>
                <button type="button" onClick={() => { setEditingTitle(false); setTitleDraft(displayTitle); }} className="grid size-9 place-items-center rounded-xl border border-border"><X className="size-4" /></button>
              </div>
            ) : (
              <button type="button" onClick={() => setEditingTitle(true)} className="group flex max-w-full items-center gap-2 text-start">
                <span className="truncate text-sm font-black sm:text-base">{displayTitle}</span><Pencil className="size-3.5 shrink-0 text-muted-foreground group-hover:text-brand" />
              </button>
            )}
            {isMock ? <p className="mt-0.5 text-[11px] font-black text-brand">{copyT("mockSection", { current: sectionIndex + 1, total: MOCK_TEST_SECTION_COUNT })}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden min-w-24 text-center sm:block">
              <p className="text-xs font-bold text-muted-foreground">{remainingSeconds !== null ? copyT(isMock ? "sectionRemaining" : "remaining") : copyT("elapsed")}</p>
              <p className={cn("text-sm font-black tabular-nums", remainingSeconds !== null && remainingSeconds <= 60 && "text-destructive")}>{formatElapsedTime(remainingSeconds ?? elapsedSeconds)}</p>
            </div>
            <button type="button" onClick={() => void toggleFullscreen()} className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={fullscreen ? copyT("exitFullscreen") : copyT("fullscreen")}>
              {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="grid w-full gap-5 p-4 sm:p-6 xl:p-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="h-max min-w-0 self-start overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="flex w-full items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6" style={{ direction: "ltr" }}>
            <div dir={isArabicLocale(locale) ? "rtl" : "ltr"} className="flex min-w-0 flex-wrap items-center justify-end gap-2">
              {!isMock ? (
                <>
                  <TrainingToolsPanel
                    testId={`free-${sourceId}`}
                    question={currentQuestion}
                    questionIdOverride={currentMetadata?.questionId ?? null}
                    questionNumber={currentPosition + 1}
                    answerLabels={answerLabels}
                    assistantName={assistantName}
                    disabled={Boolean(result)}
                    showCoach={false}
                    notesPersistence="memory"
                  />
                  {authenticated ? (
                    <DropdownMenu onOpenChange={(open) => { if (open && currentMetadata?.questionId) void loadReviewBoxes(currentMetadata.questionId); }}>
                      <DropdownMenuTrigger asChild>
                        <button type="button" disabled={!currentMetadata?.questionId} className={cn("inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border px-2 text-xs font-black transition sm:px-3", reviewBoxes.some((box) => box.containsQuestion) ? "border-brand/35 bg-brand/5 text-brand" : "border-border hover:bg-muted")}>
                          <Box className="size-4 shrink-0" /><span className="sr-only sm:not-sr-only">{copyT("reviewBox")}</span>
                          {reviewBoxes.some((box) => box.containsQuestion) && <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[9px]">{reviewBoxes.filter((box) => box.containsQuestion).length}</span>}
                          <ChevronDown className="hidden size-3.5 opacity-60 sm:block" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent dir={isArabicLocale(locale) ? "rtl" : "ltr"} align="start" className="w-72">
                        <DropdownMenuLabel className="font-black">{copyT("reviewBoxes")}</DropdownMenuLabel>
                        {reviewBoxesLoading ? (
                          <div className="px-3 py-4 text-center text-xs font-bold text-muted-foreground">{copyT("loading")}</div>
                        ) : reviewBoxes.length ? (
                          reviewBoxes.map((box) => (
                            <DropdownMenuCheckboxItem key={box.id} checked={box.containsQuestion} onCheckedChange={() => void toggleReviewBox(box.id)} onSelect={(event) => event.preventDefault()} className="cursor-pointer">
                              <span className="min-w-0 flex-1 truncate text-start">{box.name}</span>
                              <span className="text-[10px] font-bold text-muted-foreground">{box.questionCount}</span>
                            </DropdownMenuCheckboxItem>
                          ))
                        ) : (
                          <div className="px-3 py-3 text-center text-xs font-bold text-muted-foreground">{copyT("noBoxes")}</div>
                        )}
                        <DropdownMenuItem onSelect={() => setReviewBoxCreateOpen(true)} className="mt-1 justify-center border-t border-border pt-2 font-black text-brand">{copyT("createBox")}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                  <button type="button" disabled={!currentQuestion?.hasExplanation} onClick={() => setExplanationOpen(true)} className={cn("inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border border-border px-2 text-xs font-black transition sm:px-3", currentQuestion?.hasExplanation ? "text-foreground hover:bg-muted" : "cursor-not-allowed text-muted-foreground opacity-45")}>
                    <Video className="size-4 shrink-0" /><span className="sr-only sm:not-sr-only">{copyT("explanation")}</span>
                  </button>
                </>
              ) : null}
              <button type="button" onClick={toggleFlag} className={cn("inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border px-2 text-xs font-black transition sm:px-3", currentQuestionId && flags[currentQuestionId] ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border hover:bg-muted")}>
                <Flag className="size-4 shrink-0" /><span className="sr-only sm:not-sr-only">{copyT("flag")}</span>
              </button>
            </div>
            <p dir={isArabicLocale(locale) ? "rtl" : "ltr"} className="shrink-0 text-xs font-black text-muted-foreground sm:text-sm">{copyT("questionNumber")} {currentPosition + 1} {copyT("of")} {questionIds.length}</p>
          </div>

          <TrainingQuestionCard
            question={currentQuestion}
            answer={currentAnswer}
            answerLabels={answerLabels}
            revealMode={isMock ? "after_completion" : revealMode}
            currentPosition={currentPosition}
            questionCount={questionIds.length}
            minPosition={sectionStart}
            maxPosition={sectionEnd}
            finishLabel={isMock ? copyT("reviewSection") : undefined}
            finishing={finishing}
            onSelectAnswer={(displayIndex) => void selectAnswer(displayIndex)}
            onOpenImage={() => setImageOpen(true)}
            onMove={moveTo}
            onFinish={() => setReviewingBeforeFinish(true)}
          />
        </section>

        <QuestionNavigator
          questionIds={activeQuestionIds}
          positionOffset={sectionStart}
          finishLabel={isMock ? copyT("reviewSection") : undefined}
          currentPosition={currentPosition}
          answers={answers}
          flags={flags}
          answerLabels={answerLabels}
          answeredCount={answeredCount}
          unansweredCount={unansweredCount}
          flaggedCount={flaggedCount}
          listRef={questionListRef}
          canScroll={questionListCanScroll}
          atStart={questionListAtStart}
          atEnd={questionListAtEnd}
          savingExit={false}
          finishing={finishing}
          onListScroll={updateQuestionListScrollState}
          onMove={moveTo}
          onScrollList={scrollQuestionList}
          onSaveExit={onExit}
          saveExitLabel={freeT("exit")}
          showSaveExitIcon={false}
          onFinish={() => setReviewingBeforeFinish(true)}
        />
      </div>

      {!isMock ? (
        <>
          <QuestionExplanationModal
            open={explanationOpen}
            onOpenChange={setExplanationOpen}
            freeSourceId={sourceId}
            questionId={currentMetadata?.questionId ?? null}
          />
          {authenticated ? (
            <ReviewBoxCreateModal
              open={reviewBoxCreateOpen}
              onOpenChange={setReviewBoxCreateOpen}
              questionId={currentMetadata?.questionId ?? null}
              createEndpoint={`/api/free-content/tests/${encodeURIComponent(sourceId)}/review-boxes`}
              onCreated={(box) => setReviewBoxes((current) => [{ ...box, containsQuestion: true }, ...current.filter((item) => item.id !== box.id)])}
            />
          ) : null}
        </>
      ) : null}

      {imageOpen && currentQuestion?.imageUrl && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-4" role="dialog" aria-modal="true" onClick={() => setImageOpen(false)}>
          <button type="button" onClick={() => setImageOpen(false)} className="absolute end-5 top-5 grid size-11 place-items-center rounded-full bg-white/10 text-white"><X className="size-5" /></button>
          <Image src={currentQuestion.imageUrl} alt={copyT("enlargedImageAlt")} width={1600} height={1000} unoptimized className="max-h-[90vh] w-auto max-w-[95vw] object-contain" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </main>
  );
}
