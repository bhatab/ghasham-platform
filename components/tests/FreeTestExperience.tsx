"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ClipboardCheck, Clock3, Eye, FileText, Hash, Laptop, PencilLine, Shuffle } from "lucide-react";

import StableButtonContent from "@/components/ui/StableButtonContent";
import { BuilderShell } from "@/features/test-prep/components/builder/BuilderShell";
import { LessonPicker, StepHeader, SubjectIcon } from "@/features/test-prep/components/builder/LessonPicker";
import type { FreeTestRevealMode, FreeTestSession, FreeTestSourceContent, PublicFreeQuestion } from "@/features/free-content/types";
import { freeTestSessionKey } from "@/features/free-content/session";
import type { TestPrepContentSubject, TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
import {
  MOCK_TEST_DURATION_MINUTES,
  MOCK_TEST_QUESTION_COUNT,
  MOCK_TEST_SECTION_COUNT,
  MOCK_TEST_SECTION_MINUTES,
} from "@/features/test-prep/model/mock-test-contract";
import { formatList, getDateLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";

const ALL_SUBJECTS: TestPrepSubjectKey[] = ["math", "physics", "chemistry", "biology"];

type QuestionCountChoice = "all" | "custom" | number;
type DurationChoice = "none" | "per_question" | "custom";

export default function FreeTestExperience({
  source,
  mode,
}: {
  source: FreeTestSourceContent;
  mode: "training" | "mock";
}) {
  const t = useTranslations("TestPrep");
  const copyT = useTranslations("TestPrep.ui.builder");
  const freeT = useTranslations("FreeContent.tests");
  const locale = useLocale();
  const router = useRouter();

  const [selectedSubjects, setSelectedSubjects] = useState<TestPrepSubjectKey[]>([]);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [testTitle, setTestTitle] = useState("");
  const [titleFocused, setTitleFocused] = useState(false);
  const [questionCountChoice, setQuestionCountChoice] = useState<QuestionCountChoice>("all");
  const [customQuestionCount, setCustomQuestionCount] = useState(20);
  const [revealMode, setRevealMode] = useState<FreeTestRevealMode>("after_completion");
  const [durationChoice, setDurationChoice] = useState<DurationChoice>("none");
  const [customDurationMinutes, setCustomDurationMinutes] = useState(60);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleChoices, setShuffleChoices] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subjectsByKey = useMemo(
    () => new Map(source.subjects.map((subject) => [subject.key, subject] as const)),
    [source.subjects],
  );
  const selectedSubjectData = useMemo(
    () => selectedSubjects
      .map((key) => subjectsByKey.get(key))
      .filter((value): value is TestPrepContentSubject => Boolean(value)),
    [selectedSubjects, subjectsByKey],
  );
  const availableQuestionCount = useMemo(() => {
    const selected = new Set(selectedLessonIds);
    return selectedSubjectData.reduce(
      (total, subject) => total + subject.lessons.reduce(
        (sum, lesson) => sum + (selected.has(lesson.id) ? lesson.questionCount : 0),
        0,
      ),
      0,
    );
  }, [selectedLessonIds, selectedSubjectData]);

  const adaptiveQuestionPreset = useMemo(() => {
    if (availableQuestionCount <= 1) return null;
    if (availableQuestionCount >= 20) return 20;
    if (availableQuestionCount >= 10) return 10;
    return Math.max(1, Math.floor(availableQuestionCount / 2));
  }, [availableQuestionCount]);

  const activeQuestionCountChoice = typeof questionCountChoice === "number" && questionCountChoice > availableQuestionCount
    ? "all"
    : questionCountChoice;
  const visibleCustomQuestionCount = availableQuestionCount > 0
    ? Math.max(1, Math.min(customQuestionCount, availableQuestionCount, 100))
    : 1;
  const resolvedQuestionCount = availableQuestionCount <= 0
    ? 0
    : activeQuestionCountChoice === "all"
      ? Math.min(100, availableQuestionCount)
      : activeQuestionCountChoice === "custom"
        ? visibleCustomQuestionCount
        : Math.max(1, Math.min(activeQuestionCountChoice, availableQuestionCount, 100));
  const questionShuffleRequired = activeQuestionCountChoice !== "all";
  const effectiveShuffleQuestions = questionShuffleRequired || shuffleQuestions;
  const effectiveShuffleChoices = questionShuffleRequired || shuffleChoices;
  const resolvedDurationMinutes = durationChoice === "none"
    ? null
    : durationChoice === "per_question"
      ? Math.min(600, Math.max(1, resolvedQuestionCount * 1.5))
      : Math.max(1, Math.min(600, customDurationMinutes));

  const automaticTitle = useMemo(() => {
    const date = new Intl.DateTimeFormat(getDateLocale(locale), { day: "numeric", month: "long", year: "numeric" }).format(new Date());
    const names = selectedSubjects.map((subject) => t(`subjects.${subject}`));
    const selected = names.length ? formatList(names, locale) : source.title;
    return copyT("automaticTitle", { source: selected, date });
  }, [copyT, locale, selectedSubjects, source.title, t]);

  const toggleSubject = (subjectKey: TestPrepSubjectKey) => {
    const subject = subjectsByKey.get(subjectKey);
    if (!subject) return;
    setSelectedSubjects((current) => {
      const active = current.includes(subjectKey);
      const subjectLessonIds = new Set(subject.lessons.map((lesson) => lesson.id));
      setSelectedLessonIds((lessons) => active
        ? lessons.filter((id) => !subjectLessonIds.has(id))
        : Array.from(new Set([...lessons, ...subject.lessons.filter((lesson) => lesson.questionCount > 0).map((lesson) => lesson.id)])));
      return active ? current.filter((item) => item !== subjectKey) : [...current, subjectKey];
    });
  };

  const toggleLesson = (lessonId: string) => {
    setSelectedLessonIds((current) => current.includes(lessonId)
      ? current.filter((item) => item !== lessonId)
      : [...current, lessonId]);
  };

  const setLessonSelection = (lessonIds: string[], selected: boolean) => {
    const ids = new Set(lessonIds);
    setSelectedLessonIds((current) => selected
      ? Array.from(new Set([...current, ...lessonIds]))
      : current.filter((id) => !ids.has(id)));
  };

  const saveAndOpen = (payload: { questions: PublicFreeQuestion[]; durationSeconds: number | null }) => {
    const title = (testTitle.trim() || (mode === "mock" ? source.title : automaticTitle)).slice(0, 180);
    const session: FreeTestSession = {
      version: 1,
      sourceId: source.id,
      mode,
      title,
      revealMode: mode === "mock" ? "after_completion" : revealMode,
      durationSeconds: mode === "mock" ? MOCK_TEST_DURATION_MINUTES * 60 : payload.durationSeconds,
      questions: payload.questions,
      createdAt: Date.now(),
    };
    sessionStorage.setItem(freeTestSessionKey(source.id, mode), JSON.stringify(session));
    router.push(`/free-tests/run/${encodeURIComponent(source.id)}/${mode}`);
  };

  const createTest = async () => {
    if (creating) return;
    if (mode === "training" && (!selectedSubjects.length || !selectedLessonIds.length || resolvedQuestionCount <= 0)) return;
    setCreating(true);
    setError(null);
    try {
      const response = await fetch("/api/free-content/tests/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId: source.id,
          mode,
          subjectKeys: mode === "training" ? selectedSubjects : undefined,
          lessonIds: mode === "training" ? selectedLessonIds : undefined,
          questionCount: mode === "training" && activeQuestionCountChoice !== "all" ? resolvedQuestionCount : undefined,
          durationMinutes: mode === "training" ? resolvedDurationMinutes : undefined,
          shuffleQuestions: mode === "training" ? effectiveShuffleQuestions : true,
          shuffleChoices: effectiveShuffleChoices,
        }),
      });
      const payload = await response.json().catch(() => ({})) as {
        error?: string;
        questions?: PublicFreeQuestion[];
        durationSeconds?: number | null;
        subject?: string;
        required?: number;
        available?: number;
      };
      if (!response.ok || !payload.questions?.length) {
        if (payload.error === "INSUFFICIENT_MOCK_QUESTIONS") {
          setError(freeT("insufficientMock", {
            subject: t(`subjects.${payload.subject ?? "math"}`),
            required: payload.required ?? 0,
            available: payload.available ?? 0,
          }));
        } else if (payload.error === "NO_QUESTIONS") setError(freeT("noQuestions"));
        else setError(freeT("startError"));
        return;
      }
      saveAndOpen({ questions: payload.questions, durationSeconds: payload.durationSeconds ?? null });
    } catch {
      setError(freeT("startError"));
    } finally {
      setCreating(false);
    }
  };

  if (mode === "mock") {
    return (
      <BuilderShell title={t("builder.mockTitle")} backHref="/free-content" backLabel={freeT("backToFreeContent")}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="grid gap-5">
            <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <StepHeader number={1} title={t("steps.delivery")} />
              <div className="grid gap-3 sm:grid-cols-2">
                <DeliveryCard active icon={Laptop} label={t("electronic")} />
                <DeliveryCard disabled icon={FileText} label={t("paper")} note={freeT("electronicOnly")} />
              </div>
            </section>
            <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <StepHeader number={2} title={t("steps.settings")} />
              <div className="grid gap-4 lg:grid-cols-2">
                <label className="grid gap-2 text-sm font-black text-foreground lg:col-span-2">
                  <span className="flex items-center gap-2"><PencilLine className="size-4 text-brand" />{t("settings.testName")}</span>
                  <input value={testTitle} onChange={(event) => setTestTitle(event.target.value)} placeholder={source.title} maxLength={180} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none transition placeholder:text-muted-foreground focus:border-brand" />
                </label>
                <InfoStat icon={Hash} label={copyT("questions")} value={`${MOCK_TEST_QUESTION_COUNT}`} />
                <InfoStat icon={Clock3} label={copyT("duration")} value={`${MOCK_TEST_DURATION_MINUTES} ${copyT("minute")}`} detail={`${MOCK_TEST_SECTION_COUNT} × ${MOCK_TEST_SECTION_MINUTES} ${copyT("minute")}`} />
                <button type="button" aria-pressed={shuffleChoices} onClick={() => setShuffleChoices((value) => !value)} className={cn("flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 text-center text-sm font-black transition lg:col-span-2", shuffleChoices ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30")}>
                  <Shuffle className="size-4 text-brand" />{t("settings.shuffleChoices")}
                </button>
              </div>
            </section>
            {error && <p className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm font-bold text-destructive">{error}</p>}
          </div>
          <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm xl:sticky xl:top-24">
            <SummaryHeading label={t("selectionSummary")} />
            <div className="mt-4 grid gap-3">
              <SummaryRow label={t("summary.delivery")} value={t("electronic")} />
              <SummaryRow label={t("summary.content")} value={source.title} />
              <div className="grid grid-cols-2 gap-2"><SummaryMini label={copyT("questions")} value={`${MOCK_TEST_QUESTION_COUNT}`} /><SummaryMini label={copyT("time")} value={`${MOCK_TEST_DURATION_MINUTES} ${copyT("minute")}`} /></div>
            </div>
            <button type="button" disabled={creating} onClick={() => void createTest()} className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:opacity-50"><StableButtonContent loading={creating}>{t("startTestButton")}</StableButtonContent></button>
          </aside>
        </div>
      </BuilderShell>
    );
  }

  return (
    <BuilderShell title={t("builder.title")} backHref="/free-content" backLabel={freeT("backToFreeContent")}>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-5">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={1} title={t("steps.delivery")} />
            <div className="grid gap-3 sm:grid-cols-2">
              <DeliveryCard active icon={Laptop} label={t("electronic")} />
              <DeliveryCard disabled icon={FileText} label={t("paper")} note={freeT("electronicOnly")} />
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={2} title={t("steps.content")} />
            <div className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-brand bg-brand/5 px-4 py-3 text-start text-brand ring-1 ring-brand/15">
              <span className="text-sm font-black">{source.title}</span>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={3} title={t("steps.subjects")} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ALL_SUBJECTS.map((subjectKey) => {
                const available = subjectsByKey.has(subjectKey);
                const active = selectedSubjects.includes(subjectKey);
                return (
                  <button key={subjectKey} type="button" disabled={!available} onClick={() => toggleSubject(subjectKey)} className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-start transition", available && active && "border-brand bg-brand/5 ring-1 ring-brand/15", available && !active && "border-border bg-background hover:border-brand/25 hover:bg-muted/30", !available && "cursor-not-allowed border-border bg-muted/25 opacity-50")}>
                    <SubjectIcon subject={subjectKey} />
                    <span className="min-w-0 flex-1 text-sm font-black text-foreground">{t(`subjects.${subjectKey}`)}</span>
                    {!available && <span className="text-[10px] font-bold text-muted-foreground">{t("notIncluded")}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={4} title={t("steps.lessons")} />
            <LessonPicker subjects={selectedSubjectData} selectedLessonIds={selectedLessonIds} onToggleLesson={toggleLesson} onSetLessonSelection={setLessonSelection} emptyLabel={selectedSubjects.length ? t("noLessons") : t("selectSubjectFirst")} />
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <StepHeader number={5} title={t("steps.settings")} />
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="grid gap-2 text-sm font-black text-foreground lg:col-span-2">
                <span className="flex items-center gap-2"><PencilLine className="size-4 text-brand" />{t("settings.testName")}</span>
                <input value={testTitle} onChange={(event) => setTestTitle(event.target.value)} onFocus={() => setTitleFocused(true)} onBlur={() => setTitleFocused(false)} maxLength={180} placeholder={titleFocused ? "" : automaticTitle} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none transition focus:border-brand" />
              </label>

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black"><Hash className="size-4 text-brand" />{t("settings.questionCount")}</span>
                {activeQuestionCountChoice === "custom" ? (
                  <div className="relative">
                    <input autoFocus type="number" min={1} max={Math.max(1, Math.min(100, availableQuestionCount))} value={visibleCustomQuestionCount} onChange={(event) => setCustomQuestionCount(Math.max(1, Math.min(100, availableQuestionCount || 1, Number(event.target.value) || 1)))} className="h-10 w-full rounded-xl border border-brand bg-background pe-20 ps-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                    <button type="button" onClick={() => setQuestionCountChoice("all")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground hover:bg-muted">{copyT("back")}</button>
                  </div>
                ) : (
                  <div className="grid min-w-0 grid-cols-3 gap-2">
                    <button type="button" disabled={!availableQuestionCount} onClick={() => setQuestionCountChoice("all")} className={cn("h-9 w-full rounded-xl border px-2 text-xs font-black", activeQuestionCountChoice === "all" ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", !availableQuestionCount && "opacity-50")}>{copyT("allQuestions")} ({Math.min(100, availableQuestionCount)})</button>
                    {adaptiveQuestionPreset ? <button type="button" onClick={() => setQuestionCountChoice(adaptiveQuestionPreset)} className={cn("h-9 w-full rounded-xl border px-2 text-xs font-black", activeQuestionCountChoice === adaptiveQuestionPreset ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{adaptiveQuestionPreset} {copyT("questions")}</button> : <span />}
                    <button type="button" disabled={!availableQuestionCount} onClick={() => setQuestionCountChoice("custom")} className="h-9 w-full rounded-xl border border-border bg-background px-2 text-xs font-black hover:border-brand/30 hover:bg-muted disabled:opacity-50">{copyT("custom")}</button>
                  </div>
                )}
              </div>

              <div className="grid gap-2">
                <span className="flex items-center gap-2 text-sm font-black"><Eye className="size-4 text-brand" />{t("settings.revealTitle")}</span>
                <div className="grid grid-cols-2 gap-2">
                  {(["after_completion", "immediate"] as const).map((value) => <label key={value} className={cn("flex h-9 cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-bold", revealMode === value ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}><input type="radio" name="freeRevealMode" className="sr-only" checked={revealMode === value} onChange={() => setRevealMode(value)} />{value === "after_completion" ? t("settings.revealEnd") : t("settings.revealImmediate")}</label>)}
                </div>
              </div>

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black"><Clock3 className="size-4 text-brand" />{copyT("duration")}</span>
                {durationChoice === "custom" ? (
                  <div className="relative">
                    <input autoFocus type="number" min={1} max={600} value={customDurationMinutes} onChange={(event) => setCustomDurationMinutes(Math.max(1, Math.min(600, Number(event.target.value) || 1)))} className="h-10 w-full rounded-xl border border-brand bg-background pe-28 ps-3 text-sm font-black outline-none [appearance:textfield] focus:ring-2 focus:ring-brand/10 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                    <span className="absolute end-14 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">{copyT("minute")}</span>
                    <button type="button" onClick={() => setDurationChoice("none")} className="absolute end-1.5 top-1/2 h-7 -translate-y-1/2 rounded-lg px-2 text-[11px] font-black text-muted-foreground hover:bg-muted">{copyT("back")}</button>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {(["none", "per_question", "custom"] as const).map((value) => <button key={value} type="button" onClick={() => setDurationChoice(value)} className={cn("h-9 min-w-0 rounded-xl border px-1.5 text-[10px] font-black leading-none sm:text-[11px]", durationChoice === value ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted")}>{value === "none" ? copyT("noTime") : value === "per_question" ? copyT("perQuestion") : copyT("custom")}</button>)}
                  </div>
                )}
              </div>

              <div className="grid content-start gap-2">
                <span className="flex items-center gap-2 text-sm font-black"><Shuffle className="size-4 text-brand" />{copyT("shuffle")}</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className={cn("flex h-9 items-center justify-center rounded-xl border px-3 text-xs font-bold", effectiveShuffleQuestions ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", questionShuffleRequired ? "cursor-not-allowed" : "cursor-pointer")}><input type="checkbox" className="sr-only" checked={effectiveShuffleQuestions} disabled={questionShuffleRequired} onChange={(event) => setShuffleQuestions(event.target.checked)} />{t("settings.shuffleQuestions")}</label>
                  <label className={cn("flex h-9 items-center justify-center rounded-xl border px-3 text-xs font-bold", effectiveShuffleChoices ? "border-brand bg-brand/5 text-brand" : "border-border bg-background hover:bg-muted", questionShuffleRequired ? "cursor-not-allowed" : "cursor-pointer")}><input type="checkbox" className="sr-only" checked={effectiveShuffleChoices} disabled={questionShuffleRequired} onChange={(event) => setShuffleChoices(event.target.checked)} />{t("settings.shuffleChoices")}</label>
                </div>
              </div>
            </div>
          </section>
          {error && <p className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm font-bold text-destructive">{error}</p>}
        </div>

        <aside className="h-max rounded-2xl border border-border bg-card p-5 shadow-sm xl:sticky xl:top-24">
          <SummaryHeading label={t("selectionSummary")} />
          <div className="mt-4 grid gap-3">
            <SummaryRow label={t("summary.delivery")} value={t("electronic")} />
            <SummaryRow label={t("summary.content")} value={source.title} />
            <SummaryRow label={t("summary.subjects")} value={selectedSubjects.length ? selectedSubjects.map((item) => t(`subjects.${item}`)).join(" • ") : t("noneSelected")} />
            <div className="grid grid-cols-2 gap-2"><SummaryMini label={copyT("lessons")} value={`${selectedLessonIds.length}`} /><SummaryMini label={copyT("questions")} value={`${resolvedQuestionCount}`} /></div>
            {resolvedDurationMinutes ? <SummaryRow label={copyT("time")} value={`${resolvedDurationMinutes} ${copyT("minute")}`} /> : null}
          </div>
          <button type="button" disabled={creating || !selectedSubjects.length || !selectedLessonIds.length || resolvedQuestionCount <= 0} onClick={() => void createTest()} className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"><StableButtonContent loading={creating}>{t("startTestButton")}</StableButtonContent></button>
        </aside>
      </div>
    </BuilderShell>
  );
}

function DeliveryCard({ active = false, disabled = false, icon: Icon, label, note }: { active?: boolean; disabled?: boolean; icon: typeof Laptop; label: string; note?: string }) {
  return <div className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-black", active ? "border-brand bg-brand/5 text-brand ring-1 ring-brand/15" : "border-border bg-muted/25 text-muted-foreground", disabled && "opacity-55")}><span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", active ? "bg-brand text-white" : "bg-muted text-muted-foreground")}><Icon className="size-4" /></span><span className="min-w-0"><span className="block">{label}</span>{note ? <span className="mt-0.5 block text-[10px] font-bold">{note}</span> : null}</span></div>;
}

function InfoStat({ icon: Icon, label, value, detail }: { icon: typeof Hash; label: string; value: string; detail?: string }) {
  return <div className="rounded-xl border border-border bg-background p-4"><span className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><Icon className="size-4 text-brand" />{label}</span><p className="mt-1 text-lg font-black">{value}</p>{detail ? <p className="mt-1 text-[11px] font-semibold text-muted-foreground">{detail}</p> : null}</div>;
}
function SummaryHeading({ label }: { label: string }) { return <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-lg bg-brand/10 text-brand"><ClipboardCheck className="size-4" /></span><h2 className="text-base font-black">{label}</h2></div>; }
function SummaryRow({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-muted/30 p-4"><p className="text-xs font-bold text-muted-foreground">{label}</p><p className="mt-1 text-sm font-black">{value}</p></div>; }
function SummaryMini({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-muted/30 p-3"><p className="text-[10px] font-bold text-muted-foreground">{label}</p><p className="mt-1 text-sm font-black">{value}</p></div>; }
