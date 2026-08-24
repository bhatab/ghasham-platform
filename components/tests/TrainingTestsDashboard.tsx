"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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
  Trash2,
  TrendingUp,
} from "lucide-react";

import { useToast } from "@/components/ui/Toast";

type QuickMode = "root" | "quick" | "subject" | "errors";
type SubjectKey = "math" | "physics" | "chemistry" | "biology";

type DashboardEntry = {
  title: string;
  meta: string;
  href?: string;
};

type TrainingDashboardTest = {
  id: string;
  title: string;
  status: "active" | "completed";
  questionCount: number;
  currentPosition: number;
  correctCount: number;
  scorePercent: number | null;
  lastActivityAt: string;
  completedAt: string | null;
  expiresAt: string | null;
};

type DashboardCard = {
  key: "history" | "reviewBoxes" | "analytics";
  icon: LucideIcon;
  entries: DashboardEntry[];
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

export default function TrainingTestsDashboard({ initialTests }: { initialTests: TrainingDashboardTest[] }) {
  const t = useTranslations("TestPrep");
  const router = useRouter();
  const toast = useToast();
  const [quickMode, setQuickMode] = useState<QuickMode>("root");
  const [quickSelection, setQuickSelection] = useState<string | null>(null);
  const [tests, setTests] = useState(initialTests);
  const activeTest = tests.find((test) => test.status === "active");
  const completedTests = tests.filter((test) => test.status === "completed");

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

  const dashboardCards: DashboardCard[] = [
    {
      key: "history",
      icon: History,
      entries: completedTests.length
        ? completedTests.slice(0, 3).map((test) => ({
            title: test.title,
            meta: t("dashboard.completedTestMeta", {
              correct: test.correctCount,
              count: test.questionCount,
              score: Math.round(test.scorePercent ?? 0),
            }),
            href: `/tests/run/${test.id}`,
          }))
        : [{ title: t("dashboard.noHistory"), meta: t("dashboard.noHistoryMeta") }],
    },
    {
      key: "reviewBoxes",
      icon: BookMarked,
      entries: [
        { title: t("demo.review1Title"), meta: t("demo.review1Meta") },
        { title: t("demo.review2Title"), meta: t("demo.review2Meta") },
        { title: t("demo.review3Title"), meta: t("demo.review3Meta") },
      ],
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

  const abandonActiveTest = async () => {
    if (!activeTest) return;
    try {
      const response = await fetch(`/api/tests/training/${activeTest.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("ABANDON_FAILED");
      setTests((current) => current.filter((test) => test.id !== activeTest.id));
      toast.success(t("dashboard.testAbandoned"));
    } catch {
      toast.error(t("dashboard.testAbandonError"));
    }
  };

  const chooseQuick = (value: string) => {
    setQuickSelection(value);
    toast.info(t("dashboard.quickDemo"));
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
                    <h2 className="text-base font-black text-foreground sm:text-lg">
                      {t("dashboard.continueTitle")}
                    </h2>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      {t("dashboard.continueRealMeta", { current: Math.min(activeTest.currentPosition + 1, activeTest.questionCount), count: activeTest.questionCount })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => router.push(`/tests/run/${activeTest.id}`)}
                    className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover"
                  >
                    <RotateCcw className="size-4" />
                    {t("dashboard.continueButton")}
                  </button>
                  <button
                    type="button"
                    onClick={abandonActiveTest}
                    className="grid size-9 place-items-center rounded-xl border border-destructive/25 text-destructive transition hover:bg-destructive/10"
                    aria-label={t("dashboard.deleteButton")}
                    title={t("dashboard.deleteButton")}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.max(2, Math.min(100, ((activeTest.currentPosition + 1) / Math.max(activeTest.questionCount, 1)) * 100))}%` }} />
              </div>
            </section>
          )}

          <button
            type="button"
            onClick={() => router.push("/tests/training/new")}
            className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <Plus className="size-5" />
              </span>
              <span className="text-base font-black text-foreground sm:text-lg">
                {t("dashboard.newTest")}
              </span>
            </span>
            <ChevronLeft className="size-5 shrink-0 text-muted-foreground transition group-hover:-translate-x-0.5 group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
          </button>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                  <Sparkles className="size-5" />
                </span>
                <h2 className="text-base font-black text-foreground sm:text-lg">
                  {t("dashboard.quickOptions")}
                </h2>
              </div>

              {quickMode !== "root" && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickMode("root");
                    setQuickSelection(null);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
                  {t("dashboard.back")}
                </button>
              )}
            </div>

            {quickMode === "root" && (
              <div className="grid gap-3 md:grid-cols-3">
                <QuickRootButton
                  icon={ListChecks}
                  label={t("dashboard.quickTest")}
                  onClick={() => setQuickMode("quick")}
                />
                <QuickRootButton
                  icon={Calculator}
                  label={t("dashboard.trainSubject")}
                  onClick={() => setQuickMode("subject")}
                />
                <QuickRootButton
                  icon={TrendingUp}
                  label={t("dashboard.reviewErrors")}
                  onClick={() => setQuickMode("errors")}
                />
              </div>
            )}

            {quickMode === "quick" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[10, 20, 30, 40].map((count) => (
                  <SubOptionButton
                    key={count}
                    active={quickSelection === `questions-${count}`}
                    label={t("dashboard.questionCount", { count })}
                    onClick={() => chooseQuick(`questions-${count}`)}
                  />
                ))}
              </div>
            )}

            {quickMode === "subject" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {SUBJECTS.map(({ key, icon: Icon, soft }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => chooseQuick(`subject-${key}`)}
                    className={`flex min-h-20 items-center justify-center gap-2.5 rounded-xl border px-3 text-sm font-black transition ${
                      quickSelection === `subject-${key}`
                        ? "border-brand bg-brand/5 text-foreground ring-1 ring-brand/10"
                        : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30"
                    }`}
                  >
                    <span className={`grid size-9 place-items-center rounded-lg ${soft}`}>
                      <Icon className="size-4" />
                    </span>
                    {t(`subjects.${key}`)}
                  </button>
                ))}
              </div>
            )}

            {quickMode === "errors" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ["today", t("dashboard.errorsToday")],
                  ["yesterday", t("dashboard.errorsYesterday")],
                  ["3days", t("dashboard.errorsThreeDays")],
                  ["7days", t("dashboard.errorsSevenDays")],
                ].map(([key, label]) => (
                  <SubOptionButton
                    key={key}
                    active={quickSelection === `errors-${key}`}
                    label={label}
                    onClick={() => chooseQuick(`errors-${key}`)}
                  />
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-5 xl:grid-cols-3">
            {dashboardCards.map(({ key, icon: Icon, entries }) => (
              <section key={key} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <div className="flex items-center justify-between gap-3 border-b border-border p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="size-4" />
                    </span>
                    <h2 className="truncate text-sm font-black text-foreground sm:text-base">
                      {t(`dashboard.${key}`)}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={showDemoToast}
                    className="shrink-0 text-xs font-black text-brand transition hover:text-brand-hover"
                  >
                    {t("dashboard.viewMore")}
                  </button>
                </div>

                <div className="divide-y divide-border">
                  {entries.slice(0, 3).map((entry, index) => (
                    <button
                      key={`${key}-${index}`}
                      type="button"
                      onClick={() => entry.href ? router.push(entry.href) : showDemoToast()}
                      className="flex w-full items-center justify-between gap-3 p-4 text-start transition hover:bg-muted/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-black text-foreground">{entry.title}</p>
                        <p className="mt-1 truncate text-xs font-semibold text-muted-foreground">{entry.meta}</p>
                      </div>
                      <ChevronLeft className="size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" />
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function QuickRootButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-24 items-center justify-between gap-3 rounded-xl border border-border bg-background p-4 text-start transition hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-sm"
    >
      <span className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
          <Icon className="size-5" />
        </span>
        <span className="text-sm font-black text-foreground sm:text-base">{label}</span>
      </span>
      <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
    </button>
  );
}

function SubOptionButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-16 rounded-xl border px-3 text-sm font-black transition ${
        active
          ? "border-brand bg-brand text-white"
          : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30"
      }`}
    >
      {label}
    </button>
  );
}

