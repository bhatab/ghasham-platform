"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { OfflineTestRunner } from "@/components/offline/OfflineTestRunner";
import { getModePreference, getOrCreateDeviceId, listRecords, readAttempts, readQuestionBank, readSettings, saveAttempt, type OfflineAttempt } from "@/features/test-prep/client/offline-store";
import { MOCK_TEST_DURATION_SECONDS, MOCK_TEST_QUESTION_COUNT, MOCK_TEST_SECTION_SECONDS, MOCK_TEST_SECTION_COUNT, MOCK_TEST_SUBJECTS, MOCK_TEST_SUBJECT_PER_SECTION, MOCK_TEST_SUBJECT_TOTALS } from "@/features/test-prep/model/mock-test-contract";

type Section = { key: string; title: string; subject: string; groupId: string; questionCount: number };
type Mode = "training" | "mock";

function shuffle<T>(items: T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

export function OfflineExamAccess({ userId, mode = "training", mockGroupId = null }: { userId: string; mode?: Mode; mockGroupId?: string | null }) {
  const t = useTranslations("Offline");
  const [online, setOnline] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [sections, setSections] = useState<Section[]>([]);
  const [attempts, setAttempts] = useState<OfflineAttempt[]>([]);
  const [attempt, setAttempt] = useState<OfflineAttempt | null>(null);
  const [mockReady, setMockReady] = useState(false);

  const refresh = useCallback(async () => {
    const preference = await getModePreference();
    if (!preference || preference.ownerUserId !== userId) {
      setSections([]);
      setAttempts([]);
      setEnabled(false);
      setMockReady(false);
      return;
    }
    const [storedSections, storedAttempts] = await Promise.all([
      readSettings<Section>("offline-section:"),
      readAttempts(),
    ]);
    setEnabled(preference?.enabled ?? false);
    const visibleSections = mode === "mock" ? storedSections.filter((section) => section.groupId === mockGroupId) : storedSections;
    setSections(visibleSections);
    setAttempts(storedAttempts.filter((item) => item.status === "active" && (item.mode ?? "training") === mode));
    if (mode === "mock" && mockGroupId) {
      const banks = await Promise.all(visibleSections.map(async (section) => ({ section, questions: await readQuestionBank(section.key) })));
      const counts = new Map<string, number>();
      for (const { questions } of banks) for (const question of questions) counts.set(question.subject, (counts.get(question.subject) ?? 0) + 1);
      setMockReady(MOCK_TEST_SUBJECTS.every((subject) => (counts.get(subject) ?? 0) >= MOCK_TEST_SUBJECT_TOTALS[subject]));
    } else setMockReady(false);
  }, [mode, mockGroupId, userId]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    void Promise.resolve().then(() => { update(); return refresh(); });
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [refresh]);

  const start = async (section: Section) => {
    if (mode === "mock") return;
    const bank = await readQuestionBank(section.key);
    if (!bank.length) return;
    const questions = shuffle(bank).slice(0, Math.min(20, bank.length));
    const startedAt = new Date().toISOString();
    const deviceId = await getOrCreateDeviceId();
    const records = await listRecords();
    const attempt: OfflineAttempt = {
      id: crypto.randomUUID(),
      deviceId,
      courseId: records.find((record) => record.kind === "question" && record.groupId === section.key)?.courseId ?? "",
      title: section.title,
      subject: section.subject,
      sectionKey: section.key,
      groupId: section.groupId,
      groupName: section.title,
      mode,
      questions: questions.map((question) => ({ questionId: question.id, questionVersion: question.version, choiceOrder: shuffle([0, 1, 2, 3]) as [number, number, number, number] })),
      answers: {},
      currentPosition: 0,
      startedAt,
      completedAt: null,
      durationSeconds: 30 * 60,
      elapsedSeconds: 0,
      remainingSeconds: 30 * 60,
      timerCheckpointAt: startedAt,
      status: "active",
      nextEvent: 1,
    };
    await saveAttempt(attempt, { type: "start", startedAt, questionIds: attempt.questions.map((item) => item.questionId) });
    setAttempt(attempt);
    await refresh();
  };

  const startMock = async () => {
    if (mode !== "mock" || !enabled || !mockGroupId || !mockReady) return;
    const pools = new Map<string, Array<{ question: Awaited<ReturnType<typeof readQuestionBank>>[number]; sectionKey: string }>>();
    for (const section of sections) {
      const bank = await readQuestionBank(section.key);
      for (const question of bank) {
        if (!MOCK_TEST_SUBJECTS.includes(question.subject as typeof MOCK_TEST_SUBJECTS[number])) continue;
        const pool = pools.get(question.subject) ?? [];
        pool.push({ question, sectionKey: section.key });
        pools.set(question.subject, pool);
      }
    }
    if (!MOCK_TEST_SUBJECTS.every((subject) => (pools.get(subject)?.length ?? 0) >= MOCK_TEST_SUBJECT_TOTALS[subject])) {
      setMockReady(false);
      return;
    }
    const selectedBySubject = new Map(MOCK_TEST_SUBJECTS.map((subject) => [subject, shuffle(pools.get(subject) ?? []).slice(0, MOCK_TEST_SUBJECT_TOTALS[subject])] as const));
    const pointers = new Map<string, number>(MOCK_TEST_SUBJECTS.map((subject) => [subject, 0]));
    const selected: Array<{ question: Awaited<ReturnType<typeof readQuestionBank>>[number]; sectionKey: string }> = [];
    for (let sectionIndex = 0; sectionIndex < MOCK_TEST_SECTION_COUNT; sectionIndex += 1) {
      const sectionQuestions: typeof selected = [];
      for (const subject of MOCK_TEST_SUBJECTS) {
        const startIndex = pointers.get(subject) ?? 0;
        const count = MOCK_TEST_SUBJECT_PER_SECTION[subject];
        sectionQuestions.push(...(selectedBySubject.get(subject) ?? []).slice(startIndex, startIndex + count));
        pointers.set(subject, startIndex + count);
      }
      selected.push(...shuffle(sectionQuestions));
    }
    if (selected.length !== MOCK_TEST_QUESTION_COUNT) return;

    const startedAt = new Date().toISOString();
    const deviceId = await getOrCreateDeviceId();
    const records = await listRecords();
    const attempt: OfflineAttempt = {
      id: crypto.randomUUID(),
      deviceId,
      courseId: records.find((record) => record.kind === "question" && record.groupId === sections[0]?.key)?.courseId ?? "",
      title: t("offlineMockAttemptTitle"),
      subject: "mixed",
      sectionKey: `offline-mock:${mockGroupId}`,
      groupId: mockGroupId,
      groupName: t("offlineMockAttemptTitle"),
      mode: "mock",
      questions: selected.map(({ question, sectionKey }) => ({
        questionId: question.id,
        questionVersion: question.version,
        sectionKey,
        choiceOrder: shuffle([0, 1, 2, 3]) as [number, number, number, number],
      })),
      answers: {},
      currentPosition: 0,
      startedAt,
      completedAt: null,
      durationSeconds: MOCK_TEST_DURATION_SECONDS,
      elapsedSeconds: 0,
      remainingSeconds: MOCK_TEST_SECTION_SECONDS,
      timerCheckpointAt: startedAt,
      status: "active",
      nextEvent: 1,
    };
    await saveAttempt(attempt, { type: "start", startedAt, mode: "mock", questionIds: attempt.questions.map((item) => item.questionId) });
    setAttempt(attempt);
    await refresh();
  };

  if (attempt) return <OfflineTestRunner initialAttempt={attempt} onExit={() => { setAttempt(null); void refresh(); }} onChanged={() => { void refresh(); }} />;

  const visible = attempts.length > 0 || !online;
  if (!visible) return null;

  return <section className="mb-5 rounded-2xl border border-border bg-card p-5 shadow-sm" aria-label={t(mode === "mock" ? "offlineMockTitle" : "offlineTestsTitle")}>
    <h2 className="text-lg font-black">{t(mode === "mock" ? "offlineMockTitle" : "offlineTestsTitle")}</h2>
    {!online && <p role="status" className="mt-2 text-sm font-semibold text-muted-foreground">{t("noInternet")}</p>}
    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {attempts.map((saved) => <article key={saved.id} className="rounded-xl border border-border p-4">
        <h3 className="font-bold">{saved.title}</h3>
        <button type="button" onClick={() => setAttempt(saved)} className="mt-3 min-h-10 w-full rounded-xl border border-border px-3 text-sm font-bold">{t("resume")}</button>
      </article>)}
      {mode === "training" && enabled && sections.map((section) => <article key={section.key} className="rounded-xl border border-border p-4">
        <h3 className="font-bold">{section.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{section.questionCount} {t("questionsCount")}</p>
        <button type="button" onClick={() => void start(section)} className="mt-3 min-h-10 w-full rounded-xl bg-brand px-3 text-sm font-bold text-white">{t("startLocalPractice")}</button>
      </article>)}
      {mode === "mock" && enabled && mockReady && <article className="rounded-xl border border-border p-4">
        <h3 className="font-bold">{t("offlineMockAttemptTitle")}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{MOCK_TEST_QUESTION_COUNT} {t("questionsCount")}</p>
        <button type="button" onClick={() => void startMock()} className="mt-3 min-h-10 w-full rounded-xl bg-brand px-3 text-sm font-bold text-white">{t("startLocalMock")}</button>
      </article>}
      {!online && !attempts.length && mode === "training" && sections.length === 0 && <p className="text-sm">{t("offlineNoQuestions")}</p>}
      {!online && !attempts.length && mode === "mock" && (!enabled || !mockReady) && <p className="text-sm">{t("offlineMockNoQuestions")}</p>}
    </div>
  </section>;
}
