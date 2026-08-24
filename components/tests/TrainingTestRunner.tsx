"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Expand,
  Flag,
  Maximize2,
  Minimize2,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import LatexText from "@/components/math/LatexText";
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
import type { TrainingQuestionPayload, TrainingSessionSnapshot } from "@/lib/training-tests";
import { cn } from "@/lib/utils";

type LocalAnswer = {
  selectedDisplayIndex: number;
  clientAnsweredAt: string;
  feedback?: { isCorrect: boolean; correctDisplayIndex: number };
};

type PendingRequest = {
  req_id: string;
  test_id: string;
  question_id: string;
  selected_display_index: number;
  client_answered_at: string;
  response_time_ms: number;
};

type FinishResult = {
  title: string;
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  flaggedCount: number;
  scorePercent: number | null;
  elapsedSeconds: number;
};

type ReviewBoxSummary = {
  id: string;
  name: string;
  questionCount: number;
  containsQuestion: boolean;
};

const PENDING_KEY = "pending_requests";
const WINDOW_RADIUS = 5;

function readPending(): PendingRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      const selected = Number(value.selected_display_index);
      const responseTime = Number(value.response_time_ms);
      if (
        typeof value.req_id !== "string" ||
        typeof value.test_id !== "string" ||
        typeof value.question_id !== "string" ||
        typeof value.client_answered_at !== "string" ||
        !Number.isInteger(selected) || selected < 0 || selected > 3 ||
        !Number.isFinite(responseTime)
      ) return [];
      return [{
        req_id: value.req_id,
        test_id: value.test_id,
        question_id: value.question_id,
        selected_display_index: selected,
        client_answered_at: value.client_answered_at,
        response_time_ms: Math.max(0, Math.floor(responseTime)),
      } satisfies PendingRequest];
    });
  } catch {
    return [];
  }
}

function writePending(items: PendingRequest[]) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items.slice(-5000)));
    return true;
  } catch {
    return false;
  }
}

function createRequestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

function formatElapsed(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export default function TrainingTestRunner({
  initialSession,
  initialQuestions,
}: {
  initialSession: TrainingSessionSnapshot;
  initialQuestions: TrainingQuestionPayload[];
}) {
  const toast = useToast();
  const router = useRouter();
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const answerLabels = isArabic ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
  const copy = isArabic ? {
    fullscreenError: "تعذر تفعيل ملء الشاشة", fullscreenErrorBody: "قد يمنع المتصفح هذا الخيار في بعض الحالات.", localBackupError: "تعذر إنشاء نسخة أمان محلية للإجابة", localBackupBody: "سيتم إرسال الإجابة مباشرة، لكن لا تغلق الصفحة إذا كان الاتصال غير مستقر.",
    boxesLoadError: "تعذر تحميل صناديق المراجعة", boxUpdateError: "تعذر تحديث صندوق المراجعة", titleSaveError: "تعذر حفظ اسم الاختبار", pendingTitle: "توجد إجابات لم تتم مزامنتها بعد", pendingBody: "تأكد من الاتصال بالإنترنت ثم حاول إنهاء الاختبار مرة أخرى.", finishError: "تعذر إنهاء الاختبار", finishErrorBody: "حاول مرة أخرى بعد التحقق من الاتصال.", savedLocal: "تم حفظ التقدم على هذا الجهاز", savedLocalBody: "بعض الإجابات ما زالت بانتظار المزامنة وستُرسل عند عودة الاتصال.",
    finalScore: "الدرجة النهائية", finished: "تم إنهاء الاختبار", questions: "سؤال", time: "الوقت", review: "للمراجعة", correct: "صحيح", wrong: "خطأ", unanswered: "بدون إجابة", answerRate: "نسبة الإجابة", back: "العودة للاختبارات التدريبية", backAria: "العودة للاختبارات", logoAlt: "غشام", remaining: "الوقت المتبقي", elapsed: "الوقت المنقضي", exitFullscreen: "الخروج من ملء الشاشة", fullscreen: "ملء الشاشة", flag: "تحديد للمراجعة", reviewBox: "صندوق المراجعة", reviewBoxes: "صناديق المراجعة", loading: "جاري التحميل...", noBoxes: "لا توجد صناديق مراجعة بعد.", createBox: "إنشاء صندوق جديد", explanation: "شرح السؤال", explanationSoon: "سيتم تفعيل شرح السؤال لاحقًا", imageAlt: "صورة السؤال", preparing: "جاري تجهيز السؤال...", previous: "السابق", finish: "إنهاء الاختبار", next: "التالي", panel: "لوحة الاختبار", total: "عدد الأسئلة", answered: "الأسئلة المجابة", left: "الأسئلة المتبقية", flagged: "المحددة للمراجعة", questionList: "الأسئلة", moreAbove: "المزيد في الأعلى", moreBelow: "المزيد بالأسفل", yourAnswer: "إجابتك", noAnswer: "بدون إجابة", answeredLegend: "تمت الإجابة", unansweredLegend: "لم تتم الإجابة", flaggedLegend: "محدد للمراجعة", saveExit: "الحفظ والإكمال لاحقًا", questionNumber: "سؤال", of: "من", reviewBeforeSubmit: "مراجعة الاختبار", reviewBeforeSubmitBody: "راجع الأسئلة غير المجابة والمحددة للمراجعة قبل التسليم.", backToTest: "العودة للاختبار", submitTest: "تسليم الاختبار", unansweredQuestions: "الأسئلة غير المجابة", flaggedQuestions: "الأسئلة المحددة للمراجعة", noUnanswered: "أجبت عن جميع الأسئلة.", noFlagged: "لا توجد أسئلة محددة للمراجعة.", goToQuestion: "الانتقال للسؤال",
  } : {
    fullscreenError: "Could not enter fullscreen", fullscreenErrorBody: "Your browser may block fullscreen in some cases.", localBackupError: "Could not create a local safety copy of this answer", localBackupBody: "The answer will still be sent, but avoid closing the page if your connection is unstable.",
    boxesLoadError: "Could not load review boxes", boxUpdateError: "Could not update the review box", titleSaveError: "Could not save the test title", pendingTitle: "Some answers have not synced yet", pendingBody: "Check your internet connection and try finishing the test again.", finishError: "Could not finish the test", finishErrorBody: "Try again after checking your connection.", savedLocal: "Progress saved on this device", savedLocalBody: "Some answers are still waiting to sync and will be sent when the connection returns.",
    finalScore: "Final score", finished: "Test completed", questions: "questions", time: "Time", review: "for review", correct: "Correct", wrong: "Wrong", unanswered: "Unanswered", answerRate: "Answer rate", back: "Back to training tests", backAria: "Back to tests", logoAlt: "Ghasham", remaining: "Time remaining", elapsed: "Elapsed time", exitFullscreen: "Exit fullscreen", fullscreen: "Fullscreen", flag: "Mark for review", reviewBox: "Review box", reviewBoxes: "Review boxes", loading: "Loading...", noBoxes: "No review boxes yet.", createBox: "Create new box", explanation: "Explanation", explanationSoon: "Question explanations will be available later", imageAlt: "Question image", preparing: "Preparing question...", previous: "Previous", finish: "Finish test", next: "Next", panel: "Test panel", total: "Total questions", answered: "Answered", left: "Remaining", flagged: "Marked for review", questionList: "Questions", moreAbove: "More above", moreBelow: "More below", yourAnswer: "Your answer", noAnswer: "No answer", answeredLegend: "Answered", unansweredLegend: "Not answered", flaggedLegend: "Marked for review", saveExit: "Save and continue later", questionNumber: "Question", of: "of", reviewBeforeSubmit: "Review test", reviewBeforeSubmitBody: "Review unanswered and marked questions before submitting.", backToTest: "Back to test", submitTest: "Submit test", unansweredQuestions: "Unanswered questions", flaggedQuestions: "Marked for review", noUnanswered: "You answered every question.", noFlagged: "No questions are marked for review.", goToQuestion: "Go to question",
  };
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
  const [syncing, setSyncing] = useState(false);
  const syncLock = useRef(false);
  const [pendingCount, setPendingCount] = useState(0);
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
  const questionShownAt = useRef(Date.now());
  const [fullscreen, setFullscreen] = useState(false);
  const questionListRef = useRef<HTMLDivElement | null>(null);
  const [questionListCanScroll, setQuestionListCanScroll] = useState(false);
  const [questionListAtStart, setQuestionListAtStart] = useState(true);
  const [questionListAtEnd, setQuestionListAtEnd] = useState(false);
  const [reviewBoxes, setReviewBoxes] = useState<ReviewBoxSummary[]>([]);
  const [reviewBoxesLoading, setReviewBoxesLoading] = useState(false);
  const [reviewBoxCreateOpen, setReviewBoxCreateOpen] = useState(false);

  const questionId = initialSession.questionIds[currentPosition] ?? null;
  const currentQuestion = questionId ? questions.get(questionId) ?? null : null;
  const currentAnswer = questionId ? answers[questionId] : undefined;

  useEffect(() => {
    setReviewBoxes([]);
  }, [questionId]);

  const mergePendingIntoAnswers = useCallback(() => {
    const pending = readPending().filter((item) => item.test_id === initialSession.id);
    setPendingCount(pending.length);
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

  const flushPending = useCallback(async () => {
    if (syncLock.current || typeof window === "undefined" || !navigator.onLine) return;
    const all = readPending();
    if (!all.length) {
      setPendingCount(0);
      return;
    }
    syncLock.current = true;
    setSyncing(true);
    try {
      const groups = new Map<string, PendingRequest[]>();
      for (const item of all) groups.set(item.test_id, [...(groups.get(item.test_id) ?? []), item]);
      const acknowledged = new Set<string>();

      for (const [testId, requests] of groups) {
        try {
          const response = await fetch(`/api/tests/training/${encodeURIComponent(testId)}/answers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              requests: requests.slice(0, 100).map(({ test_id: _testId, ...item }) => item),
              ...(testId === initialSession.id ? { current_position: currentPositionRef.current } : {}),
            }),
          });
          if (!response.ok) continue;
          const payload = (await response.json()) as { results?: Array<Record<string, unknown>> };
          for (const result of payload.results ?? []) {
            if (result.ack === true && typeof result.req_id === "string") acknowledged.add(result.req_id);
          }
          if (testId === initialSession.id) applyAckResults(payload.results ?? []);
        } catch {
          // Keep the queue intact. The next online/periodic flush will retry it.
        }
      }

      if (acknowledged.size) {
        const remaining = readPending().filter((item) => !acknowledged.has(item.req_id));
        writePending(remaining);
      }
      setPendingCount(readPending().filter((item) => item.test_id === initialSession.id).length);
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }, [applyAckResults, initialSession.id]);

  const fetchWindow = useCallback(async (position: number) => {
    const start = Math.max(0, position - WINDOW_RADIUS);
    const end = Math.min(initialSession.questionCount - 1, position + WINDOW_RADIUS);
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
        const keepStart = Math.max(0, activePosition - WINDOW_RADIUS);
        const keepEnd = Math.min(initialSession.questionCount - 1, activePosition + WINDOW_RADIUS);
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
  }, [initialSession.id, initialSession.questionCount]);

  useEffect(() => {
    mergePendingIntoAnswers();
    void flushPending();
    const onOnline = () => void flushPending();
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(() => void flushPending(), 12_000);
    return () => {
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
      toast.warning(copy.fullscreenError, copy.fullscreenErrorBody);
    }
  }, [toast]);

  useEffect(() => {
    if (initialSession.status !== "active") return;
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
  }, [initialSession.durationSeconds, initialSession.expiresAt, initialSession.status]);

  useEffect(() => {
    currentPositionRef.current = currentPosition;
    questionShownAt.current = Date.now();
    setImageOpen(false);
    void fetchWindow(currentPosition);
    void fetch(`/api/tests/training/${initialSession.id}/state`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_position: currentPosition }),
    }).catch(() => undefined);
  }, [currentPosition, fetchWindow, initialSession.id]);

  const selectAnswer = (displayIndex: number) => {
    if (!questionId || finishResult) return;
    if (initialSession.revealMode === "immediate" && currentAnswer?.feedback) return;
    const clientAnsweredAt = new Date().toISOString();
    const request: PendingRequest = {
      req_id: createRequestId(),
      test_id: initialSession.id,
      question_id: questionId,
      selected_display_index: displayIndex,
      client_answered_at: clientAnsweredAt,
      response_time_ms: Math.max(0, Date.now() - questionShownAt.current),
    };

    setAnswers((current) => ({
      ...current,
      [questionId]: { selectedDisplayIndex: displayIndex, clientAnsweredAt },
    }));
    const queue = readPending();
    queue.push(request);
    if (writePending(queue)) {
      setPendingCount((value) => value + 1);
      void flushPending();
    } else {
      toast.warning(copy.localBackupError, copy.localBackupBody);
      void fetch(`/api/tests/training/${initialSession.id}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requests: [{ ...request, test_id: undefined }], current_position: currentPositionRef.current }),
      }).then(async (response) => {
        if (!response.ok) return;
        const payload = (await response.json()) as { results?: Array<Record<string, unknown>> };
        applyAckResults(payload.results ?? []);
      }).catch(() => undefined);
    }
  };

  const moveTo = (position: number) => {
    const safe = Math.max(0, Math.min(position, initialSession.questionCount - 1));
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
      toast.error(copy.boxesLoadError);
    } finally {
      setReviewBoxesLoading(false);
    }
  }, [toast]);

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
      toast.error(copy.boxUpdateError);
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
      toast.error(copy.titleSaveError);
    }
  };

  const finishTest = async (automatic = false) => {
    if (finishing || finishResult) return;
    setFinishing(true);
    await flushPending();
    if (readPending().some((item) => item.test_id === initialSession.id)) {
      if (!automatic) {
        toast.warning(copy.pendingTitle, copy.pendingBody);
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
      if (!automatic) toast.error(copy.finishError, copy.finishErrorBody);
    } finally {
      setFinishing(false);
    }
  };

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
      await finishTest(true);
      return;
    }
    setSavingExit(true);
    await flushPending();
    try {
      await fetch(`/api/tests/training/${initialSession.id}/state`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_position: currentPositionRef.current }),
      });
    } catch {
      // Pending answers remain locally and will sync when the student returns on this device.
    }
    if (readPending().some((item) => item.test_id === initialSession.id)) {
      toast.warning(copy.savedLocal, copy.savedLocalBody);
    }
    router.push("/tests/training");
  };

  useEffect(() => {
    if (
      initialSession.status !== "active" ||
      !initialSession.expiresAt ||
      remainingSeconds !== 0 ||
      autoFinishTriggered.current
    ) return;
    autoFinishTriggered.current = true;
    void finishTest(true);
  }, [initialSession.expiresAt, initialSession.status, remainingSeconds]);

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

  const answeredCount = Object.keys(answers).length;
  const flaggedCount = Object.values(flags).filter(Boolean).length;
  const unansweredCount = Math.max(0, initialSession.questionCount - answeredCount);
  const unansweredPositions = initialSession.questionIds.flatMap((id, index) => answers[id] ? [] : [index]);
  const flaggedPositions = initialSession.questionIds.flatMap((id, index) => flags[id] ? [index] : []);

  if (finishResult) {
    return (
      <main className="min-h-dvh bg-muted/20 px-5 py-8 text-foreground lg:px-8">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="grid gap-6 border-b border-border p-6 sm:p-8 md:grid-cols-[220px_minmax(0,1fr)] md:items-center">
            <div className="mx-auto grid size-44 place-items-center rounded-full border-[14px] border-brand/15 bg-brand/[0.03] text-center">
              <div>
                <p className="text-4xl font-black text-brand tabular-nums">{Math.round(finishResult.scorePercent ?? 0)}%</p>
                <p className="mt-1 text-xs font-black text-muted-foreground">{copy.finalScore}</p>
              </div>
            </div>
            <div className="text-center md:text-start">
              <div className="mx-auto grid size-12 place-items-center rounded-xl bg-success/10 text-success md:mx-0"><Check className="size-6" /></div>
              <h1 className="mt-4 text-2xl font-black">{copy.finished}</h1>
              <p className="mt-2 text-sm font-bold text-muted-foreground">{title}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-black text-muted-foreground md:justify-start">
                <span className="rounded-lg bg-muted px-2.5 py-1.5">{finishResult.questionCount} {copy.questions}</span>
                <span className="rounded-lg bg-muted px-2.5 py-1.5">{copy.time} {formatElapsed(finishResult.elapsedSeconds)}</span>
                {finishResult.flaggedCount > 0 && <span className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">{finishResult.flaggedCount} {copy.review}</span>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 sm:p-6">
            <ResultStat label={copy.correct} value={String(finishResult.correctCount)} />
            <ResultStat label={copy.wrong} value={String(finishResult.wrongCount)} />
            <ResultStat label={copy.unanswered} value={String(finishResult.unansweredCount)} />
            <ResultStat label={copy.answerRate} value={`${Math.round(((finishResult.questionCount - finishResult.unansweredCount) / Math.max(finishResult.questionCount, 1)) * 100)}%`} />
          </div>
          <div className="flex flex-wrap justify-center gap-2 border-t border-border p-5 sm:justify-end">
            <Link href="/tests/training" className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">{copy.back}</Link>
          </div>
        </div>
      </main>
    );
  }

  if (reviewingBeforeFinish) {
    const reviewQuestionButton = (position: number, tone: "unanswered" | "flagged") => (
      <button
        key={`${tone}-${position}`}
        type="button"
        onClick={() => returnToQuestionFromReview(position)}
        title={`${copy.goToQuestion} ${position + 1}`}
        className={cn(
          "grid size-11 place-items-center rounded-xl border text-sm font-black tabular-nums transition",
          tone === "flagged"
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
            : "border-border bg-background text-foreground hover:border-brand/30 hover:bg-brand/5",
        )}
      >
        {position + 1}
      </button>
    );

    return (
      <main className="min-h-dvh bg-muted/20 px-5 py-8 text-foreground lg:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-black sm:text-3xl">{copy.reviewBeforeSubmit}</h1>
              <p className="mt-1 text-sm font-bold text-muted-foreground">{copy.reviewBeforeSubmitBody}</p>
            </div>
            <button type="button" onClick={() => setReviewingBeforeFinish(false)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-black transition hover:bg-muted">
              <ChevronRight className="size-4 rtl:rotate-0 ltr:rotate-180" />{copy.backToTest}
            </button>
          </div>

          <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
            <div className="grid grid-cols-2 gap-3 border-b border-border p-5 sm:grid-cols-4">
              <RunnerStat label={copy.total} value={String(initialSession.questionCount)} />
              <RunnerStat label={copy.left} value={String(unansweredCount)} />
              <RunnerStat label={copy.flagged} value={String(flaggedCount)} />
              <RunnerStat
                label={remainingSeconds !== null ? copy.remaining : copy.elapsed}
                value={formatElapsed(remainingSeconds ?? elapsedSeconds)}
              />
            </div>

            <div className="grid gap-6 p-5 sm:p-6">
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-base font-black">{copy.unansweredQuestions}</h2>
                  <span className="rounded-lg bg-muted px-2 py-1 text-xs font-black text-muted-foreground">{unansweredCount}</span>
                </div>
                {unansweredPositions.length ? (
                  <div className="flex flex-wrap gap-2">{unansweredPositions.map((position) => reviewQuestionButton(position, "unanswered"))}</div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-background p-4 text-sm font-bold text-emerald-700 dark:text-emerald-300">{copy.noUnanswered}</div>
                )}
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-base font-black">{copy.flaggedQuestions}</h2>
                  <span className="rounded-lg bg-amber-500/10 px-2 py-1 text-xs font-black text-amber-700 dark:text-amber-300">{flaggedCount}</span>
                </div>
                {flaggedPositions.length ? (
                  <div className="flex flex-wrap gap-2">{flaggedPositions.map((position) => reviewQuestionButton(position, "flagged"))}</div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-background p-4 text-sm font-bold text-muted-foreground">{copy.noFlagged}</div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-5 sm:p-6">
              <button type="button" onClick={() => setReviewingBeforeFinish(false)} className="h-11 rounded-xl border border-border px-5 text-sm font-black transition hover:bg-muted">{copy.backToTest}</button>
              <button type="button" disabled={finishing} onClick={() => void finishTest()} className="h-11 rounded-xl bg-brand px-6 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-60">{finishing ? copy.loading : copy.submitTest}</button>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-muted/20 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6">
          <Link href="/tests/training" className="shrink-0" aria-label={copy.backAria}>
            <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt={copy.logoAlt} width={82} height={38} className="h-9 w-auto object-contain" priority />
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
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden min-w-24 text-center sm:block">
              <p className="text-xs font-bold text-muted-foreground">{remainingSeconds !== null ? copy.remaining : copy.elapsed}</p>
              <p className={cn("text-sm font-black tabular-nums", remainingSeconds !== null && remainingSeconds <= 60 && "text-destructive")}>{formatElapsed(remainingSeconds ?? elapsedSeconds)}</p>
            </div>
            <button type="button" onClick={() => void toggleFullscreen()} className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={fullscreen ? copy.exitFullscreen : copy.fullscreen} title={fullscreen ? copy.exitFullscreen : copy.fullscreen}>
              {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="h-max min-w-0 self-start overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
            <p className="text-xs font-black text-muted-foreground sm:text-sm">{copy.questionNumber} {currentPosition + 1} {copy.of} {initialSession.questionCount}</p>
            <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" onClick={toggleFlag} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition", questionId && flags[questionId] ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border hover:bg-muted")}><Flag className="size-4" />{copy.flag}</button>
            <DropdownMenu onOpenChange={(open) => { if (open && questionId) void loadReviewBoxes(questionId); }}>
              <DropdownMenuTrigger asChild>
                <button type="button" disabled={!questionId} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition", reviewBoxes.some((box) => box.containsQuestion) ? "border-brand/35 bg-brand/5 text-brand" : "border-border hover:bg-muted")}>
                  <BookMarked className="size-4" />{copy.reviewBox}
                  {reviewBoxes.some((box) => box.containsQuestion) && <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[9px]">{reviewBoxes.filter((box) => box.containsQuestion).length}</span>}
                  <ChevronDown className="size-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent dir={locale.toLowerCase().startsWith("ar") ? "rtl" : "ltr"} align="start" className="w-72">
                <DropdownMenuLabel className="font-black">{copy.reviewBoxes}</DropdownMenuLabel>
                {reviewBoxesLoading ? (
                  <div className="px-3 py-4 text-center text-xs font-bold text-muted-foreground">{copy.loading}</div>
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
                  <div className="px-3 py-3 text-center text-xs font-bold text-muted-foreground">{copy.noBoxes}</div>
                )}
                <DropdownMenuItem onSelect={() => setReviewBoxCreateOpen(true)} className="mt-1 justify-center border-t border-border pt-2 font-black text-brand">
                  {copy.createBox}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button type="button" disabled className="inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-xl border border-border px-3 text-xs font-black text-muted-foreground opacity-60" title={copy.explanationSoon}><CircleHelp className="size-4" />{copy.explanation}</button>
            </div>
          </div>

          <div className="p-5 sm:p-7">
            {currentQuestion ? (
              <div className="mx-auto max-w-4xl">
                <div className={cn("grid items-start gap-5", currentQuestion.imageUrl && "sm:grid-cols-[minmax(0,1fr)_220px]")}>
                  <div className="text-lg font-black leading-9 sm:text-xl"><LatexText text={currentQuestion.prompt} /></div>
                  {currentQuestion.imageUrl && (
                    <button type="button" onClick={() => setImageOpen(true)} className="group relative w-full overflow-hidden rounded-2xl border border-border bg-muted/20 p-2 sm:w-[220px]">
                      <Image src={currentQuestion.imageUrl} alt={copy.imageAlt} width={440} height={320} unoptimized className="mx-auto h-36 w-full object-contain sm:h-40" />
                      <span className="absolute bottom-3 end-3 grid size-8 place-items-center rounded-lg bg-background/90 text-foreground shadow"><Expand className="size-3.5" /></span>
                    </button>
                  )}
                </div>

                <div className="mt-6 grid gap-3">
                  {currentQuestion.options.map((option, index) => {
                    const selected = currentAnswer?.selectedDisplayIndex === index;
                    const feedback = currentAnswer?.feedback;
                    const isCorrectOption = feedback?.correctDisplayIndex === index;
                    const wrongSelected = selected && feedback && !feedback.isCorrect;
                    return (
                      <button key={index} type="button" disabled={Boolean(feedback && initialSession.revealMode === "immediate")} onClick={() => selectAnswer(index)} className={cn(
                        "flex min-h-16 w-full items-start gap-3 rounded-2xl border p-4 text-start transition disabled:cursor-default",
                        !feedback && selected && "border-brand bg-brand/5 ring-1 ring-brand/10",
                        !feedback && !selected && "border-border bg-background hover:border-brand/30 hover:bg-muted/20",
                        feedback && isCorrectOption && "border-success/50 bg-success/10",
                        feedback && wrongSelected && "border-destructive/50 bg-destructive/10",
                        feedback && !isCorrectOption && !wrongSelected && "border-border bg-background opacity-75",
                      )}>
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg border text-xs font-black", selected ? "border-brand bg-brand text-white" : "border-border bg-card text-muted-foreground", feedback && isCorrectOption && "border-success bg-success text-white", feedback && wrongSelected && "border-destructive bg-destructive text-white")}>{answerLabels[index]}</span>
                        <LatexText text={option} className="pt-1 text-sm font-bold leading-7 sm:text-base" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid min-h-56 place-items-center"><p className="text-sm font-bold text-muted-foreground">{copy.preparing}</p></div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
            <button type="button" disabled={currentPosition === 0} onClick={() => moveTo(currentPosition - 1)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="size-4" />{copy.previous}</button>
            {currentPosition === initialSession.questionCount - 1 ? (
              <button type="button" disabled={finishing} onClick={openFinishReview} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover disabled:opacity-60">{copy.finish}</button>
            ) : (
              <button type="button" onClick={() => moveTo(currentPosition + 1)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">{copy.next}<ChevronLeft className="size-4" /></button>
            )}
          </div>
        </section>

        <aside className="h-max rounded-3xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-[84px]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-black">{copy.panel}</h2>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <RunnerStat label={copy.total} value={String(initialSession.questionCount)} />
            <RunnerStat label={copy.answered} value={String(answeredCount)} />
            <RunnerStat label={copy.left} value={String(unansweredCount)} />
            <RunnerStat label={copy.flagged} value={String(flaggedCount)} />
          </div>

          <div className="my-4 h-px bg-border" />
          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-black">{copy.questionList}</h3></div>
          <div className="relative mt-3">
            {questionListCanScroll && !questionListAtStart && (
              <button type="button" onClick={() => scrollQuestionList("up")} className="absolute inset-x-0 top-0 z-10 flex h-11 items-start justify-center bg-gradient-to-b from-card via-card/95 to-transparent pt-1">
                <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] font-black text-muted-foreground"><ChevronDown className="size-3 rotate-180" />{copy.moreAbove}</span>
              </button>
            )}
            <div ref={questionListRef} onScroll={updateQuestionListScrollState} className="flex max-h-[320px] flex-wrap content-start gap-2 overflow-y-auto py-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {initialSession.questionIds.map((id, index) => {
                const answer = answers[id];
                const answered = Boolean(answer);
                const flagged = Boolean(flags[id]);
                const active = index === currentPosition;
                const answerLetter = answer ? answerLabels[answer.selectedDisplayIndex] : null;
                return <button data-question-index={index} key={id} type="button" onClick={() => moveTo(index)} title={answerLetter ? `${copy.questionList} ${index + 1} · ${copy.yourAnswer} ${answerLetter}` : `${copy.questionList} ${index + 1} · ${copy.noAnswer}`} className={cn("relative grid size-8 shrink-0 place-items-center rounded-lg border text-[11px] font-black tabular-nums transition", flagged ? cn("border-amber-500 bg-amber-500 text-white hover:bg-amber-600", active ? "ring-2 ring-brand ring-offset-2 ring-offset-card" : "ring-2 ring-amber-500/15") : active ? "border-brand bg-brand text-white ring-2 ring-brand/15" : answered ? "border-brand/25 bg-brand/10 text-brand hover:bg-brand/15" : "border-border bg-background text-muted-foreground hover:bg-muted")}><span>{index + 1}</span>{answerLetter && <span className={cn("absolute bottom-0.5 start-1 text-[8px] font-black", flagged || active ? "text-white/85" : "text-brand/70")}>{answerLetter}</span>}</button>;
              })}
            </div>
            {questionListCanScroll && !questionListAtEnd && (
              <button type="button" onClick={() => scrollQuestionList("down")} className="absolute inset-x-0 bottom-0 z-10 flex h-11 items-end justify-center bg-gradient-to-t from-card via-card/95 to-transparent pb-1">
                <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] font-black text-muted-foreground">{copy.moreBelow} <ChevronDown className="size-3" /></span>
              </button>
            )}
          </div>
          <div className="mt-5 grid gap-2 text-xs font-bold text-muted-foreground"><Legend dot="bg-brand" label={copy.answeredLegend} /><Legend dot="bg-muted-foreground/30" label={copy.unansweredLegend} /><Legend dot="bg-amber-500" label={copy.flaggedLegend} /></div>
          <div className="mt-5 grid gap-2 border-t border-border pt-4">
            <button type="button" disabled={savingExit || finishing} onClick={() => void saveAndExit()} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-black text-foreground transition hover:bg-muted disabled:opacity-60"><Save className="size-4" />{copy.saveExit}</button>
            <button type="button" disabled={finishing || savingExit} onClick={openFinishReview} className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-destructive/30 text-sm font-black text-destructive transition hover:bg-destructive/10 disabled:opacity-60">{copy.finish}</button>
          </div>
        </aside>
      </div>

      <ReviewBoxCreateModal
        open={reviewBoxCreateOpen}
        onOpenChange={setReviewBoxCreateOpen}
        questionId={questionId}
        onCreated={(box) => setReviewBoxes((current) => [{ ...box, containsQuestion: true }, ...current.filter((item) => item.id !== box.id)])}
      />

      {imageOpen && currentQuestion?.imageUrl && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-4" role="dialog" aria-modal="true" onClick={() => setImageOpen(false)}>
          <button type="button" onClick={() => setImageOpen(false)} className="absolute end-5 top-5 grid size-11 place-items-center rounded-full bg-white/10 text-white"><X className="size-5" /></button>
          <Image src={currentQuestion.imageUrl} alt={isArabic ? "صورة السؤال مكبرة" : "Enlarged question image"} width={1600} height={1000} unoptimized className="max-h-[90vh] w-auto max-w-[95vw] object-contain" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </main>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return <span className="flex items-center gap-2"><span className={cn("size-2 rounded-full", dot)} />{label}</span>;
}

function RunnerStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-black text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-black text-foreground tabular-nums">{value}</p>
    </div>
  );
}

function ResultStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-border bg-background p-4 text-center"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 text-xl font-black">{value}</p></div>;
}
