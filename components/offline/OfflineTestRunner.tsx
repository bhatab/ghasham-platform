"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { useTranslations } from "next-intl";

import { QuestionContent } from "@/components/questions/QuestionContent";
import { readQuestionsForAttempt, saveAttempt, type OfflineAttempt, type OfflineQuestion } from "@/features/test-prep/client/offline-store";
import { syncOfflineAttempt } from "@/features/test-prep/client/offline-sync";
import { MOCK_TEST_SECTION_COUNT, MOCK_TEST_SECTION_QUESTIONS, MOCK_TEST_SECTION_SECONDS } from "@/features/test-prep/model/mock-test-contract";

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remaining = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remaining}`;
}

export function OfflineTestRunner({ initialAttempt, onExit, onChanged }: { initialAttempt: OfflineAttempt; onExit: () => void; onChanged: () => void }) {
  const t = useTranslations("Offline");
  const [attempt, setAttempt] = useState(initialAttempt);
  const [questions, setQuestions] = useState<Map<string, OfflineQuestion> | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => initialAttempt.remainingSeconds === null ? null : Math.max(0, initialAttempt.remainingSeconds - Math.floor(Math.max(0, Date.now() - Date.parse(initialAttempt.timerCheckpointAt)) / 1000)));
  const completionLock = useRef(false);
  const completeExamRef = useRef<() => Promise<void>>(async () => undefined);
  const advanceMockSectionRef = useRef<() => Promise<void>>(async () => undefined);
  const sectionAdvanceLock = useRef(false);
  const selected = attempt.questions[attempt.currentPosition];
  const question = selected ? questions?.get(selected.questionId) : undefined;
  const selectedDisplayIndex = selected ? attempt.answers[selected.questionId]?.selectedDisplayIndex : undefined;
  const answeredCount = Object.keys(attempt.answers).length;
  const letter = useMemo(() => ["A", "B", "C", "D"], []);

  useEffect(() => {
    let active = true;
    void readQuestionsForAttempt(initialAttempt).then((loaded) => {
      if (active) setQuestions(loaded);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [initialAttempt]);

  useEffect(() => {
    if (attempt.status !== "active" || attempt.remainingSeconds === null) return;
    const checkpoint = new Date(attempt.timerCheckpointAt).getTime();
    const getRemaining = () => Math.max(0, attempt.remainingSeconds! - Math.floor(Math.max(0, Date.now() - checkpoint) / 1000));
    let lastCheckpoint = getRemaining();
    const timer = window.setInterval(() => {
      const nextRemaining = getRemaining();
      setRemainingSeconds(nextRemaining);
      if (nextRemaining === 0) {
        if (attempt.mode === "mock" && Math.floor(attempt.currentPosition / MOCK_TEST_SECTION_QUESTIONS) < MOCK_TEST_SECTION_COUNT - 1) void advanceMockSectionRef.current();
        else void completeExamRef.current();
        return;
      }
      if (lastCheckpoint - nextRemaining >= 5) {
        lastCheckpoint = nextRemaining;
        const updated = { ...attempt, remainingSeconds: nextRemaining, timerCheckpointAt: new Date().toISOString() };
        void saveAttempt(updated).then(() => setAttempt(updated)).catch(() => undefined);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt]);

  const advanceMockSection = useCallback(async () => {
    if (sectionAdvanceLock.current || attempt.mode !== "mock" || attempt.status !== "active") return;
    sectionAdvanceLock.current = true;
    const nextStart = Math.min(attempt.questions.length - 1, (Math.floor(attempt.currentPosition / MOCK_TEST_SECTION_QUESTIONS) + 1) * MOCK_TEST_SECTION_QUESTIONS);
    const updated = { ...attempt, currentPosition: nextStart, remainingSeconds: MOCK_TEST_SECTION_SECONDS, timerCheckpointAt: new Date().toISOString(), nextEvent: attempt.nextEvent + 1 };
    try {
      await saveAttempt(updated, { type: "mock-section-advance", from: attempt.currentPosition, to: nextStart, at: updated.timerCheckpointAt });
      setRemainingSeconds(MOCK_TEST_SECTION_SECONDS);
      setAttempt(updated);
      onChanged();
    } catch {
      setLoadError(true);
    } finally {
      sectionAdvanceLock.current = false;
    }
  }, [attempt, onChanged]);
  useEffect(() => { advanceMockSectionRef.current = advanceMockSection; }, [advanceMockSection]);

  const completeExam = useCallback(async () => {
    if (completionLock.current || attempt.status !== "active") return;
    completionLock.current = true;
    setSaving(true);
    const completedAt = new Date().toISOString();
    const updated: OfflineAttempt = {
      ...attempt,
      status: "completed",
      completedAt,
      elapsedSeconds: Math.max(0, Math.floor((Date.parse(completedAt) - Date.parse(attempt.startedAt)) / 1000)),
      remainingSeconds: 0,
      timerCheckpointAt: completedAt,
      nextEvent: attempt.nextEvent + 1,
    };
    try {
      await saveAttempt(updated, { type: "complete", completedAt, unansweredCount: attempt.questions.length - answeredCount });
      setAttempt(updated);
      onChanged();
      try { await syncOfflineAttempt(updated); } catch { /* Server record is created from this same durable attempt ID on retry. */ }
      onChanged();
    } catch {
      completionLock.current = false;
      setLoadError(true);
    } finally {
      setSaving(false);
    }
  }, [answeredCount, attempt, onChanged]);
  useEffect(() => { completeExamRef.current = completeExam; }, [completeExam]);

  const chooseAnswer = async (index: number) => {
    if (!selected || !question || attempt.status !== "active" || saving) return;
    const answeredAt = new Date().toISOString();
    const updated: OfflineAttempt = {
      ...attempt,
      answers: { ...attempt.answers, [selected.questionId]: { selectedDisplayIndex: index, answeredAt, responseTimeMs: 0 } },
      nextEvent: attempt.nextEvent + 1,
    };
    setSaving(true);
    try {
      await saveAttempt(updated, { type: "answer", questionId: selected.questionId, selectedDisplayIndex: index, answeredAt });
      setAttempt(updated);
    } catch {
      setLoadError(true);
    } finally {
      setSaving(false);
    }
  };

  const moveTo = async (position: number) => {
    if (saving || attempt.status !== "active") return;
    const sectionStart = attempt.mode === "mock" ? Math.floor(attempt.currentPosition / MOCK_TEST_SECTION_QUESTIONS) * MOCK_TEST_SECTION_QUESTIONS : 0;
    const sectionEnd = attempt.mode === "mock" ? Math.min(attempt.questions.length - 1, sectionStart + MOCK_TEST_SECTION_QUESTIONS - 1) : attempt.questions.length - 1;
    const updated = { ...attempt, currentPosition: Math.max(sectionStart, Math.min(position, sectionEnd)) };
    try { await saveAttempt(updated); setAttempt(updated); } catch { setLoadError(true); }
  };

  if (attempt.status === "completed") {
    return (
      <section className="mx-auto max-w-3xl rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-10">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-700"><Check className="size-7" /></span>
        <h2 className="mt-4 text-2xl font-black">{t("syncPending")}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("resultAfterSync")}</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("syncRetry")}</p>
        <button type="button" onClick={onExit} className="mt-6 rounded-xl border border-border px-4 py-2.5 text-sm font-bold">{t("close")}</button>
      </section>
    );
  }

  if (loadError || !questions || !question || !selected) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-border bg-card p-6 text-center">
        <p className="text-sm font-bold text-destructive">{loadError ? t("saveError") : t("noQuestionBank")}</p>
        <button type="button" onClick={onExit} className="mt-4 rounded-xl border border-border px-4 py-2 text-sm font-bold">{t("close")}</button>
      </section>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div><h1 className="text-lg font-black">{attempt.title}</h1><p className="text-xs font-semibold text-muted-foreground">{t("questionIndex", { current: attempt.currentPosition + 1, total: attempt.questions.length })}{attempt.mode === "mock" ? ` · ${t("mockSection", { current: Math.floor(attempt.currentPosition / MOCK_TEST_SECTION_QUESTIONS) + 1, total: MOCK_TEST_SECTION_COUNT })}` : ""}</p></div>
        <div className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-sm font-black tabular-nums"><Clock3 className="size-4" />{remainingSeconds === null ? "∞" : formatTime(remainingSeconds)}</div>
      </header>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        {/* Offline question diagrams are device-local data URLs and require no image optimization service. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {question.imageDataUrl && <img src={question.imageDataUrl} alt="" className="mb-4 max-h-72 max-w-full object-contain" />}
        <QuestionContent content={question.promptContent} fallbackText={question.prompt} assetUrls={question.assetUrls} className="text-lg font-bold leading-8" />
        <div className="mt-6 grid gap-3">
          {selected.choiceOrder.map((optionIndex, displayIndex) => (
            <button
              key={`${question.id}-${displayIndex}`}
              type="button"
              disabled={saving}
              onClick={() => void chooseAnswer(displayIndex)}
              aria-pressed={selectedDisplayIndex === displayIndex}
              className="flex items-start gap-3 rounded-xl border border-border p-4 text-start transition hover:border-brand/40 hover:bg-brand/5 aria-pressed:border-brand aria-pressed:bg-brand/10 disabled:opacity-60"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-xs font-black">{letter[displayIndex]}</span>
              <QuestionContent content={question.optionsContent[optionIndex]} fallbackText={question.options[optionIndex]} assetUrls={question.assetUrls} inline className="text-sm font-semibold leading-6" />
            </button>
          ))}
        </div>
      </section>
      <nav className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-3">
        <button type="button" disabled={saving || attempt.currentPosition === 0 || (attempt.mode === "mock" && attempt.currentPosition % MOCK_TEST_SECTION_QUESTIONS === 0)} onClick={() => void moveTo(attempt.currentPosition - 1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-bold disabled:opacity-40"><ChevronLeft className="size-4" />{t("previous")}</button>
        <span className="text-xs font-bold text-muted-foreground">{t("answeredCount", { answered: answeredCount, total: attempt.questions.length })}</span>
        {attempt.mode === "mock" && (attempt.currentPosition + 1) % MOCK_TEST_SECTION_QUESTIONS === 0 && attempt.currentPosition < attempt.questions.length - 1
          ? <button type="button" disabled={saving} onClick={() => void advanceMockSection()} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-bold disabled:opacity-40">{t("nextMockSection")}<ChevronRight className="size-4" /></button>
          : attempt.currentPosition < attempt.questions.length - 1
          ? <button type="button" disabled={saving} onClick={() => void moveTo(attempt.currentPosition + 1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-bold disabled:opacity-40">{t("next")}<ChevronRight className="size-4" /></button>
          : <button type="button" disabled={saving} onClick={() => { if (window.confirm(t("finishConfirm"))) void completeExam(); }} className="rounded-xl bg-brand px-4 py-2 text-sm font-black text-white disabled:opacity-40">{saving ? t("saving") : t("finish")}</button>}
      </nav>
      <p className="text-center text-xs font-semibold text-muted-foreground">{t("offlineAttemptsCannotMove")}</p>
    </main>
  );
}
