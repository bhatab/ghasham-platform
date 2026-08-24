"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  Atom,
  BarChart3,
  Beaker,
  BookMarked,
  Calculator,
  ChevronLeft,
  Clock3,
  FlaskConical,
  History,
  ListChecks,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import ReviewBoxCreateModal from "@/components/tests/ReviewBoxCreateModal";
import { useToast } from "@/components/ui/Toast";
import type { TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type QuickMode = "root" | "quick" | "subject" | "errors";
type SubjectKey = TestPrepSubjectKey;
type TestStatus = "active" | "completed";

type DashboardEntry = {
  title: string;
  meta: string;
  href?: string;
};

type TrainingDashboardTest = {
  id: string;
  title: string;
  status: TestStatus;
  generationMode: string;
  deliveryMode: "electronic" | "paper";
  subjects: SubjectKey[];
  questionCount: number;
  currentPosition: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  flaggedCount: number;
  scorePercent: number | null;
  lastActivityAt: string;
  completedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

type DashboardCard = {
  key: "history" | "reviewBoxes" | "analytics";
  icon: LucideIcon;
  entries: DashboardEntry[];
};

type ReviewBoxDashboardItem = {
  id: string;
  name: string;
  questionCount: number;
};

const SUBJECTS: Array<{
  key: SubjectKey;
  icon: LucideIcon;
  soft: string;
}> = [
  { key: "math", icon: Calculator, soft: "bg-math/10 text-math" },
  { key: "physics", icon: Atom, soft: "bg-physics/10 text-physics" },
  { key: "chemistry", icon: Beaker, soft: "bg-chemistry/10 text-chemistry" },
  { key: "biology", icon: FlaskConical, soft: "bg-biology/10 text-biology" },
];

function revealModeFromCookie() {
  if (typeof document === "undefined") return "after_completion" as const;
  const value = document.cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("training_reveal_mode="))
    ?.split("=")[1];
  return value === "immediate" ? "immediate" as const : "after_completion" as const;
}

export default function TrainingTestsDashboard({ initialTests, initialReviewBoxes = [] }: { initialTests: TrainingDashboardTest[]; initialReviewBoxes?: ReviewBoxDashboardItem[] }) {
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const copy = isArabic ? {
    incomplete: "غير مكتمل", answered: "مجاب", correct: "صحيح", printTest: "تحميل PDF",
    noBoxes: "لا توجد صناديق مراجعة بعد", createBox: "إنشاء صندوق", boxQuestions: "سؤال",
    noErrorsTitle: "ما عندك أخطاء في الفترة المحددة", noErrorsBody: "جرّب فترة أطول أو أنشئ اختبارًا سريعًا عاديًا.",
    noQuestions: "لا توجد أسئلة متاحة لهذا الاختيار حاليًا", quickCreateError: "تعذر إنشاء الاختبار السريع", creating: "جاري الإنشاء...",
    quickDesc: "اختبار في كل المواد", subjectDesc: "اختبار في مادة محددة", errorsDesc: "اختبار في أخطائك السابقة",
    readyPrint: "جاهز للتنزيل", question: "سؤال", of: "من", questions: "سؤال", quickSourceMissing: "لم يحدد المشرف منهج الاختبارات السريعة بعد",
  } : {
    incomplete: "Incomplete", answered: "answered", correct: "correct", printTest: "Download PDF",
    noBoxes: "No review boxes yet", createBox: "Create box", boxQuestions: "questions",
    noErrorsTitle: "No mistakes found for this period", noErrorsBody: "Try a longer period or create a regular quick test.",
    noQuestions: "No questions are available for this option right now", quickCreateError: "Could not create the quick test", creating: "Creating...",
    quickDesc: "Test across all subjects", subjectDesc: "Test in one subject", errorsDesc: "Test your previous mistakes",
    readyPrint: "Ready to download", question: "Question", of: "of", questions: "questions", quickSourceMissing: "An admin has not selected the quick-test curriculum yet",
  };
  const router = useRouter();
  const toast = useToast();
  const [quickMode, setQuickMode] = useState<QuickMode>("root");
  const [quickSelection, setQuickSelection] = useState<string | null>(null);
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [tests, setTests] = useState(initialTests);
  const [reviewBoxes, setReviewBoxes] = useState(initialReviewBoxes);
  const [reviewBoxCreateOpen, setReviewBoxCreateOpen] = useState(false);

  const activeTest = tests.find((test) => test.status === "active" && test.deliveryMode === "electronic");

  useEffect(() => {
    setTests(initialTests);
  }, [initialTests]);

  useEffect(() => {
    if (!activeTest?.expiresAt) return;
    const delay = new Date(activeTest.expiresAt).getTime() - Date.now();
    if (delay <= 0) {
      router.refresh();
      return;
    }
    const timer = window.setTimeout(() => router.refresh(), delay + 750);
    return () => window.clearTimeout(timer);
  }, [activeTest?.expiresAt, activeTest?.id, router]);

  const numberFormatter = new Intl.NumberFormat(isArabic ? "ar-SA" : "en-US");
  const n = (value: number) => numberFormatter.format(value);

  const testMeta = (test: TrainingDashboardTest) => {
    const count = `${n(test.questionCount)} ${copy.questions}`;
    if (test.status === "completed") return `${count} • ${n(Math.round(test.scorePercent ?? 0))}%`;
    if (test.deliveryMode === "paper") return `${count} • ${copy.readyPrint}`;
    const position = Math.min(test.questionCount, Math.max(1, test.currentPosition + 1));
    return `${count} • ${copy.question} ${n(position)} ${copy.of} ${n(test.questionCount)}`;
  };

  const dashboardCards: DashboardCard[] = [
    {
      key: "history",
      icon: History,
      entries: tests.length
        ? tests.slice(0, 3).map((test) => ({
            title: test.title,
            meta: testMeta(test),
            href: test.deliveryMode === "paper" && test.status !== "completed" ? `/tests/print/${test.id}?download=1` : `/tests/run/${test.id}`,
          }))
        : [{ title: t("dashboard.noHistory"), meta: t("dashboard.noHistoryMeta") }],
    },
    {
      key: "reviewBoxes",
      icon: BookMarked,
      entries: reviewBoxes.length
        ? reviewBoxes.slice(0, 3).map((box) => ({ title: box.name, meta: `${box.questionCount} ${copy.boxQuestions}`, href: `/tests/training/review-boxes/${box.id}` }))
        : [{ title: copy.noBoxes, meta: "" }],
    },
    {
      key: "analytics",
      icon: BarChart3,
      entries: [
        { title: t("demo.analytics1Title"), meta: t("demo.analytics1Meta") },
        { title: t("demo.analytics2Title"), meta: t("demo.analytics2Meta") },
        { title: t("demo.analytics3Title"), meta: t("demo.analytics3Meta") },
      ],
    },
  ];


  const showDemoToast = () => {
    toast.info(t("dashboard.demoOnly"));
  };

  const createQuickTest = async (key: string, body: Record<string, unknown>) => {
    if (quickLoading) return;
    setQuickSelection(key);
    setQuickLoading(key);
    try {
      const response = await fetch("/api/tests/training/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, revealMode: revealModeFromCookie() }),
      });
      const payload = (await response.json().catch(() => ({}))) as { href?: string; error?: string };
      if (!response.ok || !payload.href) {
        if (payload.error === "NO_ERROR_QUESTIONS") toast.warning(copy.noErrorsTitle, copy.noErrorsBody);
        else if (payload.error === "NO_QUESTIONS_AVAILABLE") toast.warning(copy.noQuestions);
        else if (payload.error === "QUICK_TEST_SOURCE_NOT_CONFIGURED") toast.warning(copy.quickSourceMissing);
        else toast.error(copy.quickCreateError);
        return;
      }
      router.push(payload.href);
    } catch {
      toast.error(copy.quickCreateError);
    } finally {
      setQuickLoading(null);
    }
  };


  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <h1 className="mb-6 text-3xl font-black leading-tight text-foreground">
          {t("dashboard.title")}
        </h1>

        <div className="grid gap-5">
          {activeTest && (
            <section className="rounded-2xl border border-amber-500/25 bg-card p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300">
                    <Clock3 className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-black text-foreground sm:text-lg">{activeTest.title}</h2>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      {copy.incomplete} · {activeTest.answeredCount} {isArabic ? "من" : "of"} {activeTest.questionCount} {copy.answered}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0">
                  <button type="button" onClick={() => router.push(activeTest.deliveryMode === "paper" ? `/tests/print/${activeTest.id}?download=1` : `/tests/run/${activeTest.id}`)} className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover">
                    <RotateCcw className="size-4" />
                    {activeTest.deliveryMode === "paper" ? copy.printTest : t("dashboard.continueButton")}
                  </button>
                </div>
              </div>
            </section>
          )}

          <button type="button" onClick={() => router.push("/tests/training/new")} className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md">
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Plus className="size-5" /></span>
              <span className="text-base font-black text-foreground sm:text-lg">{t("dashboard.newTest")}</span>
            </span>
            <ChevronLeft className="size-5 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
          </button>
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Sparkles className="size-5" /></span>
                <div>
                  <h2 className="text-base font-black text-foreground sm:text-lg">{t("dashboard.quickOptions")}</h2>
                </div>
              </div>

              {quickMode !== "root" && (
                <button type="button" onClick={() => { setQuickMode("root"); setQuickSelection(null); }} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black text-muted-foreground transition hover:bg-muted hover:text-foreground">
                  <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
                  {t("dashboard.back")}
                </button>
              )}
            </div>

            {quickMode === "root" && (
              <div className="grid gap-3 md:grid-cols-3">
                <QuickRootButton icon={ListChecks} label={t("dashboard.quickTest")} description={copy.quickDesc} onClick={() => setQuickMode("quick")} />
                <QuickRootButton icon={Calculator} label={t("dashboard.trainSubject")} description={copy.subjectDesc} onClick={() => setQuickMode("subject")} />
                <QuickRootButton icon={TrendingUp} label={t("dashboard.reviewErrors")} description={copy.errorsDesc} onClick={() => setQuickMode("errors")} />
              </div>
            )}

            {quickMode === "quick" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[10, 20, 30, 40].map((count) => {
                  const key = `questions-${count}`;
                  return <SubOptionButton key={count} active={quickSelection === key} loading={quickLoading === key} loadingLabel={copy.creating} label={isArabic ? `${n(count)} سؤالًا` : t("dashboard.questionCount", { count })} onClick={() => void createQuickTest(key, { mode: "count", count })} />;
                })}
              </div>
            )}

            {quickMode === "subject" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {SUBJECTS.map(({ key, icon: Icon, soft }) => {
                  const selectionKey = `subject-${key}`;
                  return (
                    <button key={key} type="button" disabled={Boolean(quickLoading)} onClick={() => void createQuickTest(selectionKey, { mode: "subject", subject: key, count: 20 })} className={cn("flex min-h-20 items-center justify-center gap-2.5 rounded-xl border px-3 text-sm font-black transition disabled:opacity-60", quickSelection === selectionKey ? "border-brand bg-brand/5 text-foreground ring-1 ring-brand/10" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30")}>
                      <span className={`grid size-9 place-items-center rounded-lg ${soft}`}><Icon className="size-4" /></span>
                      {quickLoading === selectionKey ? copy.creating : t(`subjects.${key}`)}
                    </button>
                  );
                })}
              </div>
            )}

            {quickMode === "errors" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ["today", t("dashboard.errorsToday")],
                  ["yesterday", t("dashboard.errorsYesterday")],
                  ["3days", t("dashboard.errorsThreeDays")],
                  ["7days", t("dashboard.errorsSevenDays")],
                ].map(([range, label]) => {
                  const key = `errors-${range}`;
                  return <SubOptionButton key={range} active={quickSelection === key} loading={quickLoading === key} loadingLabel={copy.creating} label={label} onClick={() => void createQuickTest(key, { mode: "errors", range, count: 40 })} />;
                })}
              </div>
            )}
          </section>

          <div className="grid gap-5 xl:grid-cols-3">
            {dashboardCards.map(({ key, icon: Icon, entries }) => (
              <section key={key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-border p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>
                    <h2 className="truncate text-sm font-black text-foreground sm:text-base">{t(`dashboard.${key}`)}</h2>
                  </div>
                  <button type="button" onClick={() => key === "history" ? router.push("/tests/training/history") : key === "reviewBoxes" ? router.push("/tests/training/review-boxes") : showDemoToast()} className="shrink-0 text-xs font-black text-brand transition hover:text-brand-hover">{t("dashboard.viewMore")}</button>
                </div>

                {key === "reviewBoxes" && reviewBoxes.length === 0 ? (
                  <div className="grid min-h-[188px] place-items-center p-5 text-center">
                    <div>
                      <p className="text-sm font-black text-muted-foreground">{copy.noBoxes}</p>
                      <button type="button" onClick={() => setReviewBoxCreateOpen(true)} className="mt-4 inline-flex h-9 items-center justify-center rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copy.createBox}</button>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {entries.slice(0, 3).map((entry, index) => (
                      <button key={`${key}-${index}`} type="button" onClick={() => entry.href ? router.push(entry.href) : key === "history" ? router.push("/tests/training/history") : key === "reviewBoxes" ? router.push("/tests/training/review-boxes") : showDemoToast()} className="flex w-full items-center justify-between gap-3 p-4 text-start transition hover:bg-muted/30">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-foreground">{entry.title}</p>
                          <p className="mt-1 truncate text-xs font-semibold text-muted-foreground">{entry.meta}</p>
                        </div>
                        <ChevronLeft className="size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" />
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      </section>

      <ReviewBoxCreateModal
        open={reviewBoxCreateOpen}
        onOpenChange={setReviewBoxCreateOpen}
        onCreated={(box) => setReviewBoxes((current) => [{ id: box.id, name: box.name, questionCount: box.questionCount }, ...current.filter((item) => item.id !== box.id)])}
      />

    </main>
  );
}

function QuickRootButton({ icon: Icon, label, description, onClick }: { icon: LucideIcon; label: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-h-20 items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5 text-start transition hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-sm">
      <span className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-black text-foreground sm:text-base">{label}</span>
          <span className="mt-0.5 block text-[11px] font-semibold leading-5 text-muted-foreground">{description}</span>
        </span>
      </span>
      <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
    </button>
  );
}

function SubOptionButton({ label, active, loading, loadingLabel, onClick }: { label: string; active: boolean; loading: boolean; loadingLabel: string; onClick: () => void }) {
  return (
    <button type="button" disabled={loading} onClick={onClick} className={cn("min-h-20 rounded-xl border px-3 text-sm font-black transition disabled:opacity-65", active ? "border-brand bg-brand text-white" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30")}>
      {loading ? loadingLabel : label}
    </button>
  );
}
