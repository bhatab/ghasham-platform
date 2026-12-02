"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  BookMarked,
  ChevronDown,
  CircleHelp,
  Flag,
  Maximize2,
  Minimize2,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { useToast } from "@/components/ui/Toast";
import ReviewBoxCreateModal from "@/components/tests/ReviewBoxCreateModal";
import QuestionExplanationModal from "@/components/tests/QuestionExplanationModal";
import { isArabicLocale } from "@/i18n/format";
import { TRAINING_TEST_WINDOW_RADIUS, type TrainingQuestionPayload, type TrainingSessionSnapshot } from "@/features/test-prep/model/training-test-contract";
import { cn } from "@/lib/utils";
import {
  createPendingAnswerRequestId,
  readAllPendingAnswers,
  readPendingAnswers,
  persistPendingAnswer,
  removeAcknowledgedAnswers,
  writePendingAnswers,
  type PendingAnswerRequest,
} from "@/features/test-prep/client/pending-answer-queue";
import { QuestionNavigator } from "@/features/test-prep/components/runner/QuestionNavigator";
import { TrainingFinishReview } from "@/features/test-prep/components/runner/TrainingFinishReview";
import { TrainingQuestionCard } from "@/features/test-prep/components/runner/TrainingQuestionCard";
import { TrainingTestResult } from "@/features/test-prep/components/runner/TrainingTestResult";
import { TrainingToolsPanel } from "@/features/test-prep/components/runner/TrainingToolsPanel";
import { formatElapsedTime } from "@/features/test-prep/components/runner/runner-format";
import type { FinishResult, LocalAnswer } from "@/features/test-prep/components/runner/types";

type ReviewBoxSummary = {
  id: string;
  name: string;
  questionCount: number;
  containsQuestion: boolean;
};


export default function TrainingTestRunner({
  initialSession,
  initialQuestions,
  aiAssistantNames,
}: {
  initialSession: TrainingSessionSnapshot;
  initialQuestions: TrainingQuestionPayload[];
  aiAssistantNames: { ar: string; en: string };
}) {
  const toast = useToast();
  const router = useRouter();
  const locale = useLocale();
  const commonT = useTranslations("TestPrep.ui.common");
  const copyT = useTranslations("TestPrep.ui.runner");
  const answerLabels = commonT.raw("answerLabels") as string[];
  const homeHref = initialSession.generationMode === "mock" ? "/tests/mock" : "/tests/training";
  const isElectronicMock = initialSession.generationMode === "mock" && initialSession.deliveryMode === "electronic" && Boolean(initialSession.mockSection);
  const mockSection = isElectronicMock ? initialSession.mockSection : null;
  const sectionStart = mockSection?.startPosition ?? 0;
  const sectionEnd = mockSection?.endPosition ?? (initialSession.questionCount - 1);
  const sectionQuestionIds = isElectronicMock
    ? initialSession.questionIds.slice(sectionStart, sectionEnd + 1)
    : initialSession.questionIds;
  const isLastMockSection = Boolean(mockSection && mockSection.index === mockSection.count - 1);
  const [title, setTitle] = useState(initialSession.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialSession.title);
  const [currentPosition, setCurrentPosition] = useState(initialSession.currentPosition);
  const currentPositionRef = useRef(initialSession.currentPosition);
  const [questions, setQuestions] = useState<Map<string, TrainingQuestionPayload>>(
    () => new Map(initialQuestions.map((question) => [question.id, question])),
  );
  const [answers, setAnswers] = useState<Record<string, LocalAnswer>>(() => {
    const base: Record<string, LocalAnswer> = {};
    const initialQuestionMap = new Map(initialQuestions.map((question) => [question.id, question] as const));
    for (const [questionId, answer] of Object.entries(initialSession.answers)) {
      const windowFeedback = initialQuestionMap.get(questionId)?.feedback;
      const feedback = windowFeedback ?? (
        typeof answer.isCorrect === "boolean" && typeof answer.correctDisplayIndex === "number"
          ? { isCorrect: answer.isCorrect, correctDisplayIndex: answer.correctDisplayIndex }
          : undefined
      );
      base[questionId] = {
        selectedDisplayIndex: answer.selectedDisplayIndex,
        clientAnsweredAt: answer.clientAnsweredAt,
        ...(feedback ? { feedback } : {}),
      };
    }
    return base;
  });
  const [flags, setFlags] = useState<Record<string, boolean>>(initialSession.flags);
  const activeSync = useRef<Promise<void> | null>(null);
  const answerWrites = useRef(new Set<Promise<void>>());
  const unsavedAnswers = useRef(new Map<string, PendingAnswerRequest>());
  const [imageOpen, setImageOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [reviewingBeforeFinish, setReviewingBeforeFinish] = useState(false);
  const [savingExit, setSavingExit] = useState(false);
  const autoFinishTriggered = useRef(false);
  const [finishResult, setFinishResult] = useState<FinishResult | null>(
    initialSession.status === "completed"
      ? {
          title: initialSession.title,
          questionCount: initialSession.questionCount,
          correctCount: initialSession.correctCount,
          wrongCount: initialSession.wrongCount,
          unansweredCount: initialSession.unansweredCount,
          flaggedCount: initialSession.flaggedCount,
          scorePercent: initialSession.scorePercent,
          elapsedSeconds: initialSession.elapsedSeconds,
        }
      : null,
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    if (initialSession.status === "completed") return initialSession.elapsedSeconds;
    const liveElapsed = Math.floor((Date.now() - new Date(initialSession.startedAt).getTime()) / 1000);
    return initialSession.durationSeconds
      ? Math.min(initialSession.durationSeconds, Math.max(initialSession.elapsedSeconds, liveElapsed))
      : Math.max(initialSession.elapsedSeconds, liveElapsed);
  });
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    initialSession.expiresAt
      ? Math.max(0, Math.ceil((new Date(initialSession.expiresAt).getTime() - Date.now()) / 1000))
      : null,
  );
  const questionShownAt = useRef(0);
  const [fullscreen, setFullscreen] = useState(false);
  const questionListRef = useRef<HTMLDivElement | null>(null);
  const [questionListCanScroll, setQuestionListCanScroll] = useState(false);
  const [questionListAtStart, setQuestionListAtStart] = useState(true);
  const [questionListAtEnd, setQuestionListAtEnd] = useState(false);
  const [reviewBoxes, setReviewBoxes] = useState<ReviewBoxSummary[]>([]);
  const [reviewBoxesLoading, setReviewBoxesLoading] = useState(false);
  const [reviewBoxCreateOpen, setReviewBoxCreateOpen] = useState(false);
  const [explanationOpen, setExplanationOpen] = useState(false);

  const questionId = initialSession.questionIds[currentPosition] ?? null;
  const currentQuestion = questionId ? questions.get(questionId) ?? null : null;
  const currentAnswer = questionId ? answers[questionId] : undefined;


  const mergePendingIntoAnswers = useCallback(async () => {
    const pending = (await readAllPendingAnswers()).filter((item) => item.test_id === initialSession.id);
    if (!pending.length) return;
    setAnswers((current) => {
      const next = { ...current };
      for (const item of pending) {
        const existing = next[item.question_id];
        if (!existing || new Date(item.client_answered_at).getTime() >= new Date(existing.clientAnsweredAt).getTime()) {
          next[item.question_id] = {
            selectedDisplayIndex: item.selected_display_index,
            clientAnsweredAt: item.client_answered_at,
          };
        }
      }
      return next;
    });
  }, [initialSession.id]);

  const applyAckResults = useCallback((results: Array<Record<string, unknown>>) => {
    setAnswers((current) => {
      const next = { ...current };
      for (const result of results) {
        if (result.ack !== true || typeof result.question_id !== "string") continue;
        const existing = next[result.question_id];
        const ackTime = typeof result.client_answered_at === "string" ? result.client_answered_at : "";
        if (existing && ackTime && new Date(ackTime).getTime() < new Date(existing.clientAnsweredAt).getTime()) continue;
        const selected = Number(result.selected_display_index);
        if (!Number.isInteger(selected) || selected < 0 || selected > 3) continue;
        next[result.question_id] = {
          selectedDisplayIndex: selected,
          clientAnsweredAt: ackTime || existing?.clientAnsweredAt || new Date().toISOString(),
          ...(typeof result.is_correct === "boolean" && Number.isInteger(Number(result.correct_display_index))
            ? {
                feedback: {
                  isCorrect: result.is_correct,
                  correctDisplayIndex: Number(result.correct_display_index),
                },
              }
            : existing?.feedback
              ? { feedback: existing.feedback }
              : {}),
        };
      }
      return next;
    });
  }, []);

  const hasPendingAnswers = useCallback(async () => {
    await Promise.all(answerWrites.current);
    return unsavedAnswers.current.size > 0 ||
      (await readAllPendingAnswers()).some((item) => item.test_id === initialSession.id);
  }, [initialSession.id]);

  const flushPending = useCallback(async () => {
    if (activeSync.current) return activeSync.current;
    if (!navigator.onLine) return;

    const sync = async () => {
      await Promise.all(answerWrites.current);
      const all = new Map((await readAllPendingAnswers()).map((item) => [item.req_id, item]));
      for (const [id, item] of unsavedAnswers.current) all.set(id, item);
      const groups = new Map<string, PendingAnswerRequest[]>();
      for (const item of all.values()) {
        const group = groups.get(item.test_id);
        if (group) group.push(item);
        else groups.set(item.test_id, [item]);
      }

      for (const [testId, requests] of groups) {
        // An active mock test can contain more answers than one request allows.
        for (let offset = 0; offset < requests.length; offset += 100) {
          try {
            const response = await fetch(`/api/tests/training/${encodeURIComponent(testId)}/answers`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                requests: requests.slice(offset, offset + 100).map((item) => ({
                  req_id: item.req_id,
                  question_id: item.question_id,
                  selected_display_index: item.selected_display_index,
                  client_answered_at: item.client_answered_at,
                  response_time_ms: item.response_time_ms,
                })),
                ...(testId === initialSession.id ? { current_position: currentPositionRef.current } : {}),
              }),
            });
            if (!response.ok) break;
            const payload = (await response.json()) as { results?: Array<Record<string, unknown>> };
            const acknowledged = new Set<string>();
            for (const result of payload.results ?? []) {
              if (result.ack === true && typeof result.req_id === "string") {
                acknowledged.add(result.req_id);
                unsavedAnswers.current.delete(result.req_id);
              }
            }
            if (testId === initialSession.id) applyAckResults(payload.results ?? []);
            await removeAcknowledgedAnswers(acknowledged);
            if (!acknowledged.size) break;
          } catch {
            // Keep unacknowledged answers available for the next sync.
            break;
          }
        }
      }
    };
    const pending = sync();
    activeSync.current = pending;
    try {
      await pending;
    } finally {
      activeSync.current = null;
    }
  }, [applyAckResults, initialSession.id]);

  const fetchWindow = useCallback(async (position: number) => {
    const start = Math.max(sectionStart, position - TRAINING_TEST_WINDOW_RADIUS);
    const end = Math.min(sectionEnd, position + TRAINING_TEST_WINDOW_RADIUS);
    try {
      const response = await fetch(`/api/tests/training/${initialSession.id}/questions?start=${start}&end=${end}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const payload = (await response.json()) as { questions?: TrainingQuestionPayload[] };
      const incoming = payload.questions ?? [];
      setQuestions((current) => {
        const next = new Map(current);
        for (const question of incoming) next.set(question.id, question);
        const activePosition = currentPositionRef.current;
        const keepStart = Math.max(sectionStart, activePosition - TRAINING_TEST_WINDOW_RADIUS);
        const keepEnd = Math.min(sectionEnd, activePosition + TRAINING_TEST_WINDOW_RADIUS);
        for (const [id, question] of next) {
          if (question.position < keepStart || question.position > keepEnd) next.delete(id);
        }
        return next;
      });
      setFlags((current) => ({
        ...current,
        ...Object.fromEntries(incoming.map((question) => [question.id, question.isFlagged])),
      }));
      setAnswers((current) => {
        const next = { ...current };
        for (const question of incoming) {
          if (question.selectedDisplayIndex === null) continue;
          const existing = next[question.id];
          if (!existing) {
            next[question.id] = {
              selectedDisplayIndex: question.selectedDisplayIndex,
              clientAnsweredAt: new Date(0).toISOString(),
              ...(question.feedback ? { feedback: question.feedback } : {}),
            };
          } else if (question.feedback) {
            next[question.id] = { ...existing, feedback: question.feedback };
          }
        }
        return next;
      });
    } catch {
      // Already buffered questions keep navigation usable while offline.
    }
  }, [initialSession.id, sectionEnd, sectionStart]);

  useEffect(() => {
    const initialSync = window.setTimeout(() => {
      mergePendingIntoAnswers();
      void flushPending();
    }, 0);
    const onOnline = () => void flushPending();
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => void flushPending(), 12_000);
    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [flushPending, mergePendingIntoAnswers]);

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
    if (initialSession.status !== "active" || finishResult || (reviewingBeforeFinish && !isElectronicMock)) return;
    const timer = window.setInterval(() => {
      if (initialSession.expiresAt) {
        const remaining = Math.max(0, Math.ceil((new Date(initialSession.expiresAt).getTime() - Date.now()) / 1000));
        setRemainingSeconds(remaining);
        if (initialSession.durationSeconds) setElapsedSeconds(Math.max(0, initialSession.durationSeconds - remaining));
      } else {
        setElapsedSeconds((value) => value + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishResult, initialSession.durationSeconds, initialSession.expiresAt, initialSession.status, isElectronicMock, reviewingBeforeFinish]);

  useEffect(() => {
    currentPositionRef.current = currentPosition;
    questionShownAt.current = Date.now();
    void fetchWindow(currentPosition);
    void fetch(`/api/tests/training/${initialSession.id}/state`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_position: currentPosition }),
    }).catch(() => undefined);
  }, [currentPosition, fetchWindow, initialSession.id]);

  const selectAnswer = (displayIndex: number) => {
    if (!questionId || finishing || savingExit || finishResult) return;
    if (initialSession.revealMode === "immediate" && currentAnswer?.feedback) return;
    const clientAnsweredAt = new Date().toISOString();
    const request: PendingAnswerRequest = {
      req_id: createPendingAnswerRequestId(),
      test_id: initialSession.id,
      question_id: questionId,
      selected_display_index: displayIndex,
      client_answered_at: clientAnsweredAt,
      response_time_ms: questionShownAt.current > 0 ? Math.max(0, Date.now() - questionShownAt.current) : 0,
    };

    setAnswers((current) => ({
      ...current,
      [questionId]: { selectedDisplayIndex: displayIndex, clientAnsweredAt },
    }));
    const queue = readPendingAnswers();
    queue.push(request);
    const localSaved = writePendingAnswers(queue);
    const write = persistPendingAnswer(request).then((indexedDbSaved) => {
      if (!localSaved && !indexedDbSaved) {
        unsavedAnswers.current.set(request.req_id, request);
        toast.warning(copyT("localBackupError"), copyT("localBackupBody"));
      }
    });
    answerWrites.current.add(write);
    void write.then(() => {
      answerWrites.current.delete(write);
      void flushPending();
    });
  };

  const moveTo = (position: number) => {
    const safe = Math.max(sectionStart, Math.min(position, sectionEnd));
    setImageOpen(false);
    setReviewBoxes([]);
    setCurrentPosition(safe);
  };

  const toggleFlag = () => {
    if (!questionId || finishResult) return;
    const flagged = !flags[questionId];
    setFlags((current) => ({ ...current, [questionId]: flagged }));
    void fetch(`/api/tests/training/${initialSession.id}/state`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: questionId, flagged }),
    }).catch(() => undefined);
  };

  const loadReviewBoxes = useCallback(async (targetQuestionId: string) => {
    setReviewBoxesLoading(true);
    try {
      const response = await fetch(`/api/tests/review-boxes?questionId=${encodeURIComponent(targetQuestionId)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("load failed");
      const payload = (await response.json()) as { boxes?: ReviewBoxSummary[] };
      setReviewBoxes(payload.boxes ?? []);
    } catch {
      toast.error(copyT("boxesLoadError"));
    } finally {
      setReviewBoxesLoading(false);
    }
  }, [copyT, toast]);

  const toggleReviewBox = async (boxId: string) => {
    if (!questionId) return;
    const previous = reviewBoxes;
    setReviewBoxes((current) => current.map((box) => box.id === boxId
      ? { ...box, containsQuestion: !box.containsQuestion, questionCount: Math.max(0, box.questionCount + (box.containsQuestion ? -1 : 1)) }
      : box));
    try {
      const response = await fetch(`/api/tests/review-boxes/${encodeURIComponent(boxId)}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      if (!response.ok) throw new Error("toggle failed");
      const payload = (await response.json()) as { added?: boolean; questionCount?: number };
      setReviewBoxes((current) => current.map((box) => box.id === boxId
        ? { ...box, containsQuestion: payload.added === true, questionCount: Number.isFinite(payload.questionCount) ? Number(payload.questionCount) : box.questionCount }
        : box));
    } catch {
      setReviewBoxes(previous);
      toast.error(copyT("boxUpdateError"));
    }
  };


  const saveTitle = async () => {
    const clean = titleDraft.trim().replace(/\s+/g, " ").slice(0, 180);
    if (!clean) return;
    try {
      const response = await fetch(`/api/tests/training/${initialSession.id}/state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: clean }),
      });
      if (!response.ok) throw new Error("save failed");
      setTitle(clean);
      setTitleDraft(clean);
      setEditingTitle(false);
    } catch {
      toast.error(copyT("titleSaveError"));
    }
  };

  const finishTest = useCallback(async (automatic = false) => {
    if (finishing || finishResult) return;
    setFinishing(true);
    await flushPending();
    if (await hasPendingAnswers()) {
      if (!automatic) {
        toast.warning(copyT("pendingTitle"), copyT("pendingBody"));
      }
      setFinishing(false);
      return;
    }
    try {
      const response = await fetch(`/api/tests/training/${initialSession.id}/finish`, { method: "POST" });
      if (!response.ok) throw new Error("finish failed");
      const payload = (await response.json()) as { test: FinishResult };
      setFinishResult(payload.test);
      setReviewingBeforeFinish(false);
      setElapsedSeconds(payload.test.elapsedSeconds);
      setRemainingSeconds(0);
      await fetchWindow(currentPosition);
    } catch {
      if (!automatic) toast.error(copyT("finishError"), copyT("finishErrorBody"));
    } finally {
      setFinishing(false);
    }
  }, [copyT, currentPosition, fetchWindow, finishResult, finishing, flushPending, hasPendingAnswers, initialSession.id, toast]);

  const submitMockSection = useCallback(async (automatic = false) => {
    if (!isElectronicMock || !mockSection || finishing || finishResult) return;
    setFinishing(true);

    // Give queued answers a chance to reach the server before the section is locked.
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await flushPending();
      if (!(await hasPendingAnswers())) break;
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }

    if (await hasPendingAnswers()) {
      toast.warning(copyT("pendingTitle"), copyT("pendingBody"));
      setFinishing(false);
      return;
    }

    try {
      const response = await fetch(`/api/tests/training/${initialSession.id}/section`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectionIndex: mockSection.index }),
      });
      if (!response.ok) throw new Error("section submit failed");
      const payload = (await response.json()) as { completed?: boolean; test?: FinishResult | null };
      if (payload.completed && payload.test) {
        setFinishResult(payload.test);
        setReviewingBeforeFinish(false);
        setElapsedSeconds(payload.test.elapsedSeconds);
        setRemainingSeconds(0);
        return;
      }
      window.location.reload();
    } catch {
      if (!automatic) {
        toast.error(copyT("sectionSubmitError"));
        setFinishing(false);
      } else {
        window.setTimeout(() => window.location.reload(), 900);
      }
    }
  }, [copyT, finishResult, finishing, flushPending, hasPendingAnswers, initialSession.id, isElectronicMock, mockSection, toast]);

  const openFinishReview = () => {
    if (finishing || finishResult) return;
    void flushPending();
    setReviewingBeforeFinish(true);
  };

  const returnToQuestionFromReview = (position: number) => {
    setReviewingBeforeFinish(false);
    moveTo(position);
  };

  const saveAndExit = async () => {
    if (savingExit || finishing || finishResult) return;
    if (remainingSeconds === 0 && initialSession.expiresAt) {
      if (isElectronicMock) await submitMockSection(true);
      else await finishTest(true);
      return;
    }
    setSavingExit(true);
    await flushPending();
    const hasPending = await hasPendingAnswers();
    if (unsavedAnswers.current.size > 0) {
      toast.warning(copyT("localBackupError"), copyT("localBackupBody"));
      setSavingExit(false);
      return;
    }
    try {
      await fetch(`/api/tests/training/${initialSession.id}/state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_position: currentPositionRef.current }),
      });
    } catch {
      // Pending answers remain locally and will sync when the student returns on this device.
    }
    if (hasPending) {
      toast.warning(copyT("savedLocal"), copyT("savedLocalBody"));
    }
    router.push(homeHref);
  };

  useEffect(() => {
    if (
      initialSession.status !== "active" ||
      !initialSession.expiresAt ||
      remainingSeconds !== 0 ||
      autoFinishTriggered.current
    ) return;
    autoFinishTriggered.current = true;
    const timer = window.setTimeout(() => {
      if (isElectronicMock) void submitMockSection(true);
      else void finishTest(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [finishTest, initialSession.expiresAt, initialSession.status, isElectronicMock, remainingSeconds, submitMockSection]);

  const updateQuestionListScrollState = useCallback(() => {
    const element = questionListRef.current;
    if (!element) return;
    const canScroll = element.scrollHeight > element.clientHeight + 4;
    setQuestionListCanScroll(canScroll);
    setQuestionListAtStart(!canScroll || element.scrollTop <= 8);
    setQuestionListAtEnd(!canScroll || element.scrollTop + element.clientHeight >= element.scrollHeight - 8);
  }, []);

  useEffect(() => {
    updateQuestionListScrollState();
    window.addEventListener("resize", updateQuestionListScrollState);
    return () => window.removeEventListener("resize", updateQuestionListScrollState);
  }, [updateQuestionListScrollState]);

  const scrollQuestionList = (direction: "up" | "down") => {
    const element = questionListRef.current;
    if (!element) return;
    element.scrollBy({ top: (direction === "down" ? 1 : -1) * Math.max(120, element.clientHeight * 0.62), behavior: "smooth" });
    window.setTimeout(updateQuestionListScrollState, 260);
  };

  useEffect(() => {
    const container = questionListRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>(`[data-question-index="${currentPosition}"]`);
    if (active) {
      const top = active.offsetTop - container.clientHeight / 2 + active.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
    const timer = window.setTimeout(updateQuestionListScrollState, 120);
    return () => window.clearTimeout(timer);
  }, [currentPosition, initialSession.questionCount, updateQuestionListScrollState]);

  const activeQuestionEntries = sectionQuestionIds.map((id, index) => ({ id, position: sectionStart + index }));
  const answeredCount = activeQuestionEntries.filter(({ id }) => Boolean(answers[id])).length;
  const flaggedCount = activeQuestionEntries.filter(({ id }) => Boolean(flags[id])).length;
  const unansweredCount = Math.max(0, activeQuestionEntries.length - answeredCount);
  const unansweredPositions = activeQuestionEntries.flatMap(({ id, position }) => answers[id] ? [] : [position]);
  const flaggedPositions = activeQuestionEntries.flatMap(({ id, position }) => flags[id] ? [position] : []);

  if (finishResult) {
    return <TrainingTestResult testId={initialSession.id} title={title} result={finishResult} backHref={homeHref} />;
  }

  if (reviewingBeforeFinish) {
    return (
      <TrainingFinishReview
        questionCount={sectionQuestionIds.length}
        title={isElectronicMock ? copyT("reviewSectionBeforeSubmit") : undefined}
        subtitle={mockSection ? copyT("mockSection", { current: mockSection.index + 1, total: mockSection.count }) : undefined}
        submitLabel={isElectronicMock ? copyT(isLastMockSection ? "submitFinalSection" : "submitSection") : undefined}
        unansweredCount={unansweredCount}
        flaggedCount={flaggedCount}
        remainingSeconds={remainingSeconds}
        elapsedSeconds={elapsedSeconds}
        unansweredPositions={unansweredPositions}
        flaggedPositions={flaggedPositions}
        finishing={finishing}
        onReturnToQuestion={returnToQuestionFromReview}
        onBack={() => setReviewingBeforeFinish(false)}
        onSubmit={() => { if (isElectronicMock) void submitMockSection(); else void finishTest(); }}
      />
    );
  }

  return (
    <main className="min-h-dvh bg-muted/20 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-4 px-4 sm:px-6 xl:px-8">
          <Link href={homeHref} className="shrink-0" aria-label={copyT("backAria")}>
            <Image src="/brand/logo.svg" alt={copyT("logoAlt")} width={82} height={38} className="h-9 w-auto object-contain" priority />
          </Link>
          <div className="min-w-0 flex-1 border-s border-border ps-4">
            {editingTitle ? (
              <div className="flex max-w-2xl items-center gap-2">
                <input value={titleDraft} onChange={(event) => setTitleDraft(event.target.value)} maxLength={180} className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-sm font-black outline-none focus:border-brand" autoFocus />
                <button type="button" onClick={() => void saveTitle()} className="grid size-9 place-items-center rounded-xl bg-brand text-white"><Save className="size-4" /></button>
                <button type="button" onClick={() => { setEditingTitle(false); setTitleDraft(title); }} className="grid size-9 place-items-center rounded-xl border border-border"><X className="size-4" /></button>
              </div>
            ) : (
              <button type="button" onClick={() => setEditingTitle(true)} className="group flex max-w-full items-center gap-2 text-start">
                <span className="truncate text-sm font-black sm:text-base">{title}</span><Pencil className="size-3.5 shrink-0 text-muted-foreground group-hover:text-brand" />
              </button>
            )}
            {mockSection ? <p className="mt-0.5 text-[11px] font-black text-brand">{copyT("mockSection", { current: mockSection.index + 1, total: mockSection.count })}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden min-w-24 text-center sm:block">
              <p className="text-xs font-bold text-muted-foreground">{remainingSeconds !== null ? copyT(isElectronicMock ? "sectionRemaining" : "remaining") : copyT("elapsed")}</p>
              <p className={cn("text-sm font-black tabular-nums", remainingSeconds !== null && remainingSeconds <= 60 && "text-destructive")}>{formatElapsedTime(remainingSeconds ?? elapsedSeconds)}</p>
            </div>
            <button type="button" onClick={() => void toggleFullscreen()} className="hidden size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground sm:grid" aria-label={fullscreen ? copyT("exitFullscreen") : copyT("fullscreen")} title={fullscreen ? copyT("exitFullscreen") : copyT("fullscreen")}>
              {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="grid w-full gap-5 p-4 sm:p-6 xl:p-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="relative order-last h-max min-w-0 self-start overflow-hidden rounded-3xl border border-border bg-card shadow-sm lg:order-first">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 grid place-items-center opacity-[0.055] dark:opacity-[0.075]"><Image src="/brand/logo.svg" alt="" width={220} height={120} className="h-auto w-40 object-contain dark:hidden sm:w-52"/><Image src="/brand/logo-white.svg" alt="" width={220} height={120} className="hidden h-auto w-40 object-contain dark:block sm:w-52"/></div>
          <div className="relative z-10">
          <div className="flex w-full items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6" style={{ direction: "ltr" }}>
            <div dir={isArabicLocale(locale) ? "rtl" : "ltr"} className="flex min-w-0 flex-wrap items-center justify-end gap-2">
              <TrainingToolsPanel
                testId={initialSession.id}
                question={currentQuestion}
                questionNumber={currentPosition + 1}
                answerLabels={answerLabels}
                selectedDisplayIndex={currentAnswer?.selectedDisplayIndex ?? null}
                disabled={finishing || savingExit || Boolean(finishResult)}
                assistantName={isArabicLocale(locale) ? aiAssistantNames.ar : aiAssistantNames.en}
                showCoach={!isElectronicMock}
              />
              {!isElectronicMock ? (
                <>
                  <DropdownMenu onOpenChange={(open) => { if (open && questionId) void loadReviewBoxes(questionId); }}>
                    <DropdownMenuTrigger asChild>
                      <button type="button" disabled={!questionId} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition", reviewBoxes.some((box) => box.containsQuestion) ? "border-brand/35 bg-brand/5 text-brand" : "border-border hover:bg-muted")}>
                        <BookMarked className="size-4" />{copyT("reviewBox")}
                        {reviewBoxes.some((box) => box.containsQuestion) && <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[9px]">{reviewBoxes.filter((box) => box.containsQuestion).length}</span>}
                        <ChevronDown className="size-3.5 opacity-60" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent dir={isArabicLocale(locale) ? "rtl" : "ltr"} align="start" className="w-72">
                      <DropdownMenuLabel className="font-black">{copyT("reviewBoxes")}</DropdownMenuLabel>
                      {reviewBoxesLoading ? (
                        <div className="px-3 py-4 text-center text-xs font-bold text-muted-foreground">{copyT("loading")}</div>
                      ) : reviewBoxes.length ? (
                        reviewBoxes.map((box) => (
                          <DropdownMenuCheckboxItem
                            key={box.id}
                            checked={box.containsQuestion}
                            onCheckedChange={() => void toggleReviewBox(box.id)}
                            onSelect={(event) => event.preventDefault()}
                            className="cursor-pointer"
                          >
                            <span className="min-w-0 flex-1 truncate text-start">{box.name}</span>
                            <span className="text-[10px] font-bold text-muted-foreground">{box.questionCount}</span>
                          </DropdownMenuCheckboxItem>
                        ))
                      ) : (
                        <div className="px-3 py-3 text-center text-xs font-bold text-muted-foreground">{copyT("noBoxes")}</div>
                      )}
                      <DropdownMenuItem onSelect={() => setReviewBoxCreateOpen(true)} className="mt-1 justify-center border-t border-border pt-2 font-black text-brand">
                        {copyT("createBox")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <button type="button" disabled={!currentQuestion?.hasExplanation} onClick={() => setExplanationOpen(true)} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-black transition", currentQuestion?.hasExplanation ? "text-foreground hover:bg-muted" : "cursor-not-allowed text-muted-foreground opacity-45")}><CircleHelp className="size-4" />{copyT("explanation")}</button>
                </>
              ) : null}
              <button type="button" onClick={toggleFlag} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition", questionId && flags[questionId] ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border hover:bg-muted")}><Flag className="size-4" />{copyT("flag")}</button>
            </div>
            <p dir={isArabicLocale(locale) ? "rtl" : "ltr"} className="shrink-0 text-xs font-black text-muted-foreground sm:text-sm">{copyT("questionNumber")} {currentPosition + 1} {copyT("of")} {initialSession.questionCount}</p>
          </div>

          <TrainingQuestionCard
            question={currentQuestion}
            answer={currentAnswer}
            answerLabels={answerLabels}
            revealMode={initialSession.revealMode}
            currentPosition={currentPosition}
            questionCount={initialSession.questionCount}
            minPosition={sectionStart}
            maxPosition={sectionEnd}
            finishLabel={isElectronicMock ? copyT("reviewSection") : undefined}
            finishing={finishing}
            onSelectAnswer={selectAnswer}
            onOpenImage={() => setImageOpen(true)}
            onMove={moveTo}
            onFinish={openFinishReview}
          />
          </div>
        </section>

        <QuestionNavigator
          questionIds={sectionQuestionIds}
          positionOffset={sectionStart}
          finishLabel={isElectronicMock ? copyT("reviewSection") : undefined}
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
          savingExit={savingExit}
          finishing={finishing}
          onListScroll={updateQuestionListScrollState}
          onMove={moveTo}
          onScrollList={scrollQuestionList}
          onSaveExit={() => void saveAndExit()}
          onFinish={openFinishReview}
          timeLabel={remainingSeconds !== null ? copyT(isElectronicMock ? "sectionRemaining" : "remaining") : copyT("elapsed")}
          timeValue={formatElapsedTime(remainingSeconds ?? elapsedSeconds)}
        />
      </div>

      {!isElectronicMock ? (
        <>
          <QuestionExplanationModal
            open={explanationOpen}
            onOpenChange={setExplanationOpen}
            testId={initialSession.id}
            questionId={questionId}
          />

          <ReviewBoxCreateModal
            open={reviewBoxCreateOpen}
            onOpenChange={setReviewBoxCreateOpen}
            questionId={questionId}
            onCreated={(box) => setReviewBoxes((current) => [{ ...box, containsQuestion: true }, ...current.filter((item) => item.id !== box.id)])}
          />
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
