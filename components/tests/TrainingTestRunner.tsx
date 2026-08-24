"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Expand,
  Flag,
  Pencil,
  Save,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import LatexText from "@/components/math/LatexText";
import { useToast } from "@/components/ui/Toast";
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
  const answerLabels = locale.toLowerCase().startsWith("ar") ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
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

  const questionId = initialSession.questionIds[currentPosition] ?? null;
  const currentQuestion = questionId ? questions.get(questionId) ?? null : null;
  const currentAnswer = questionId ? answers[questionId] : undefined;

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
      toast.warning("تعذر إنشاء نسخة أمان محلية للإجابة", "سيتم إرسال الإجابة مباشرة، لكن لا تغلق الصفحة إذا كان الاتصال غير مستقر.");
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
      toast.error("تعذر حفظ اسم الاختبار");
    }
  };

  const finishTest = async (automatic = false) => {
    if (finishing || finishResult) return;
    setFinishing(true);
    await flushPending();
    if (readPending().some((item) => item.test_id === initialSession.id)) {
      if (!automatic) {
        toast.warning("توجد إجابات لم تتم مزامنتها بعد", "تأكد من الاتصال بالإنترنت ثم حاول إنهاء الاختبار مرة أخرى.");
      }
      setFinishing(false);
      return;
    }
    try {
      const response = await fetch(`/api/tests/training/${initialSession.id}/finish`, { method: "POST" });
      if (!response.ok) throw new Error("finish failed");
      const payload = (await response.json()) as { test: FinishResult };
      setFinishResult(payload.test);
      setElapsedSeconds(payload.test.elapsedSeconds);
      setRemainingSeconds(0);
      await fetchWindow(currentPosition);
    } catch {
      if (!automatic) toast.error("تعذر إنهاء الاختبار", "حاول مرة أخرى بعد التحقق من الاتصال.");
    } finally {
      setFinishing(false);
    }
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
      toast.warning("تم حفظ التقدم على هذا الجهاز", "بعض الإجابات ما زالت بانتظار المزامنة وستُرسل عند عودة الاتصال.");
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

  const answeredCount = Object.keys(answers).length;
  const flaggedCount = Object.values(flags).filter(Boolean).length;
  const unansweredCount = Math.max(0, initialSession.questionCount - answeredCount);
  const answeredPercent = initialSession.questionCount > 0 ? Math.round((answeredCount / initialSession.questionCount) * 100) : 0;
  const feedbackStats = Object.values(answers).reduce((stats, answer) => {
    if (!answer.feedback) return stats;
    if (answer.feedback.isCorrect) stats.correct += 1;
    else stats.wrong += 1;
    return stats;
  }, { correct: 0, wrong: 0 });

  if (finishResult) {
    return (
      <main className="min-h-dvh bg-muted/20 px-5 py-8 text-foreground lg:px-8">
        <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="grid gap-6 border-b border-border p-6 sm:p-8 md:grid-cols-[220px_minmax(0,1fr)] md:items-center">
            <div className="mx-auto grid size-44 place-items-center rounded-full border-[14px] border-brand/15 bg-brand/[0.03] text-center">
              <div>
                <p className="text-4xl font-black text-brand tabular-nums">{Math.round(finishResult.scorePercent ?? 0)}%</p>
                <p className="mt-1 text-xs font-black text-muted-foreground">الدرجة النهائية</p>
              </div>
            </div>
            <div className="text-center md:text-start">
              <div className="mx-auto grid size-12 place-items-center rounded-xl bg-success/10 text-success md:mx-0"><Check className="size-6" /></div>
              <h1 className="mt-4 text-2xl font-black">تم إنهاء الاختبار</h1>
              <p className="mt-2 text-sm font-bold text-muted-foreground">{title}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-black text-muted-foreground md:justify-start">
                <span className="rounded-lg bg-muted px-2.5 py-1.5">{finishResult.questionCount} سؤال</span>
                <span className="rounded-lg bg-muted px-2.5 py-1.5">الوقت {formatElapsed(finishResult.elapsedSeconds)}</span>
                {finishResult.flaggedCount > 0 && <span className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">{finishResult.flaggedCount} للمراجعة</span>}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 sm:p-6">
            <ResultStat label="صحيح" value={String(finishResult.correctCount)} />
            <ResultStat label="خطأ" value={String(finishResult.wrongCount)} />
            <ResultStat label="بدون إجابة" value={String(finishResult.unansweredCount)} />
            <ResultStat label="نسبة الإجابة" value={`${Math.round(((finishResult.questionCount - finishResult.unansweredCount) / Math.max(finishResult.questionCount, 1)) * 100)}%`} />
          </div>
          <div className="flex flex-wrap justify-center gap-2 border-t border-border p-5 sm:justify-end">
            <Link href="/tests/training" className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">العودة للاختبارات التدريبية</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-muted/20 text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6">
          <Link href="/tests/training" className="shrink-0" aria-label="العودة للاختبارات">
            <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt="غشام" width={82} height={38} className="h-9 w-auto object-contain" priority />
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
          <div className="hidden shrink-0 text-end sm:block">
            <p className="text-xs font-bold text-muted-foreground">{remainingSeconds !== null ? "الوقت المتبقي" : "الوقت"}</p>
            <p className={cn("text-sm font-black tabular-nums", remainingSeconds !== null && remainingSeconds <= 60 && "text-destructive")}>{formatElapsed(remainingSeconds ?? elapsedSeconds)}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
            <div><p className="text-xs font-bold text-muted-foreground">السؤال {currentPosition + 1} من {initialSession.questionCount}</p></div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggleFlag} className={cn("inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-black transition", questionId && flags[questionId] ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border hover:bg-muted")}><Flag className="size-4" />تحديد للمراجعة</button>
              <button type="button" disabled className="inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-xl border border-border px-3 text-xs font-black text-muted-foreground opacity-60" title="سيتم تفعيل شرح السؤال لاحقًا"><CircleHelp className="size-4" />شرح السؤال</button>
            </div>
          </div>

          <div className="min-h-[520px] p-5 sm:p-7">
            {currentQuestion ? (
              <div className="mx-auto max-w-4xl">
                <div className="text-lg font-black leading-9 sm:text-xl"><LatexText text={currentQuestion.prompt} /></div>
                {currentQuestion.imageUrl && (
                  <button type="button" onClick={() => setImageOpen(true)} className="group relative mt-5 block w-full overflow-hidden rounded-2xl border border-border bg-muted/20 p-2">
                    <Image src={currentQuestion.imageUrl} alt="صورة السؤال" width={900} height={460} unoptimized className="mx-auto h-[260px] w-full max-w-3xl object-contain sm:h-[340px]" />
                    <span className="absolute bottom-4 end-4 grid size-9 place-items-center rounded-xl bg-background/90 text-foreground shadow"><Expand className="size-4" /></span>
                  </button>
                )}

                <div className="mt-7 grid gap-3">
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
              <div className="grid min-h-[430px] place-items-center"><p className="text-sm font-bold text-muted-foreground">جاري تجهيز السؤال...</p></div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
            <button type="button" disabled={currentPosition === 0} onClick={() => moveTo(currentPosition - 1)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="size-4" />السابق</button>
            {currentPosition === initialSession.questionCount - 1 ? (
              <button type="button" disabled={finishing} onClick={() => void finishTest()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover disabled:opacity-60">إنهاء الاختبار</button>
            ) : (
              <button type="button" onClick={() => moveTo(currentPosition + 1)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">التالي<ChevronLeft className="size-4" /></button>
            )}
          </div>
        </section>

        <aside className="h-max rounded-3xl border border-border bg-card p-5 shadow-sm lg:sticky lg:top-[84px]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black">لوحة الاختبار</h2>
              <p className="mt-1 text-[11px] font-bold text-muted-foreground">السؤال {currentPosition + 1} من {initialSession.questionCount}</p>
            </div>
            <span className="rounded-xl bg-brand/10 px-2.5 py-1.5 text-xs font-black text-brand">{answeredPercent}%</span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <RunnerStat label="تمت الإجابة" value={`${answeredCount}/${initialSession.questionCount}`} />
            <RunnerStat label="متبقي" value={String(unansweredCount)} />
            <RunnerStat label="للمراجعة" value={String(flaggedCount)} />
            {initialSession.revealMode === "immediate"
              ? <RunnerStat label="صحيح / خطأ" value={`${feedbackStats.correct} / ${feedbackStats.wrong}`} />
              : <RunnerStat label={remainingSeconds !== null ? "الوقت المتبقي" : "الوقت"} value={formatElapsed(remainingSeconds ?? elapsedSeconds)} />}
          </div>

          <div className="my-4 h-px bg-border" />
          <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-black">الأسئلة</h3><span className="text-[11px] font-bold text-muted-foreground">اضغط للانتقال</span></div>
          <div className="mt-3 flex max-h-[360px] flex-wrap gap-2 overflow-y-auto pe-1">
            {initialSession.questionIds.map((id, index) => {
              const answer = answers[id];
              const answered = Boolean(answer);
              const flagged = Boolean(flags[id]);
              const active = index === currentPosition;
              const answerLetter = answer ? answerLabels[answer.selectedDisplayIndex] : null;
              return <button key={id} type="button" onClick={() => moveTo(index)} title={answerLetter ? `السؤال ${index + 1} · إجابتك ${answerLetter}` : `السؤال ${index + 1} · بدون إجابة`} className={cn("relative grid size-8 shrink-0 place-items-center rounded-lg border text-[11px] font-black tabular-nums transition", active ? "border-brand bg-brand text-white ring-2 ring-brand/15" : answered ? "border-brand/25 bg-brand/10 text-brand hover:bg-brand/15" : "border-border bg-background text-muted-foreground hover:bg-muted", flagged && !active && "ring-1 ring-amber-500/50")}><span>{index + 1}</span>{answerLetter && <span className={cn("absolute bottom-0.5 start-1 text-[8px] font-black", active ? "text-white/80" : "text-brand/70")}>{answerLetter}</span>}{flagged && <span className={cn("absolute end-1 top-1 size-1.5 rounded-full", active ? "bg-white" : "bg-amber-500")} />}</button>;
            })}
          </div>
          <div className="mt-5 grid gap-2 text-xs font-bold text-muted-foreground"><Legend dot="bg-brand" label="تمت الإجابة" /><Legend dot="bg-muted-foreground/30" label="لم تتم الإجابة" /><Legend dot="bg-amber-500" label="محدد للمراجعة" /></div>
          <div className="mt-5 grid gap-2 border-t border-border pt-4">
            <button type="button" disabled={savingExit || finishing} onClick={() => void saveAndExit()} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-black text-foreground transition hover:bg-muted disabled:opacity-60"><Save className="size-4" />حفظ والخروج</button>
            <button type="button" disabled={finishing || savingExit} onClick={() => void finishTest()} className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-destructive/30 text-sm font-black text-destructive transition hover:bg-destructive/10 disabled:opacity-60">إنهاء الاختبار</button>
          </div>
        </aside>
      </div>

      {imageOpen && currentQuestion?.imageUrl && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/85 p-4" role="dialog" aria-modal="true" onClick={() => setImageOpen(false)}>
          <button type="button" onClick={() => setImageOpen(false)} className="absolute end-5 top-5 grid size-11 place-items-center rounded-full bg-white/10 text-white"><X className="size-5" /></button>
          <Image src={currentQuestion.imageUrl} alt="صورة السؤال مكبرة" width={1600} height={1000} unoptimized className="max-h-[90vh] w-auto max-w-[95vw] object-contain" onClick={(event) => event.stopPropagation()} />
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
