"use client";

import { useEffect, useMemo, useState } from "react";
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
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";

import ModalPortal from "@/components/ui/ModalPortal";
import { useToast } from "@/components/ui/Toast";
import type { TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type QuickMode = "root" | "quick" | "subject" | "errors";
type SubjectKey = TestPrepSubjectKey;
type TestStatus = "active" | "completed" | "abandoned";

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

export default function TrainingTestsDashboard({ initialTests }: { initialTests: TrainingDashboardTest[] }) {
  const t = useTranslations("TestPrep");
  const router = useRouter();
  const toast = useToast();
  const [quickMode, setQuickMode] = useState<QuickMode>("root");
  const [quickSelection, setQuickSelection] = useState<string | null>(null);
  const [quickLoading, setQuickLoading] = useState<string | null>(null);
  const [tests, setTests] = useState(initialTests);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatus, setHistoryStatus] = useState<"all" | TestStatus>("all");
  const [historySubject, setHistorySubject] = useState<"all" | SubjectKey>("all");
  const [historySort, setHistorySort] = useState<"newest" | "oldest" | "score">("newest");
  const [historyVisible, setHistoryVisible] = useState(12);

  const activeTest = tests.find((test) => test.status === "active");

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

  const testMeta = (test: TrainingDashboardTest) => {
    if (test.status === "completed") {
      return `${Math.round(test.scorePercent ?? 0)}% · ${test.correctCount}/${test.questionCount} صحيح`;
    }
    if (test.status === "active") {
      return `غير مكتمل · ${test.answeredCount}/${test.questionCount} مجاب`;
    }
    return `متروك · ${test.answeredCount}/${test.questionCount} مجاب`;
  };

  const dashboardCards: DashboardCard[] = [
    {
      key: "history",
      icon: History,
      entries: tests.length
        ? tests.slice(0, 3).map((test) => ({
            title: test.title,
            meta: testMeta(test),
            href: test.status === "abandoned" ? undefined : `/tests/run/${test.id}`,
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

  const filteredHistory = useMemo(() => {
    const needle = historySearch.trim().toLocaleLowerCase("ar");
    const filtered = tests.filter((test) => {
      if (historyStatus !== "all" && test.status !== historyStatus) return false;
      if (historySubject !== "all" && !test.subjects.includes(historySubject)) return false;
      if (needle) {
        const subjectText = test.subjects.map((subject) => t(`subjects.${subject}`)).join(" ");
        if (!`${test.title} ${subjectText}`.toLocaleLowerCase("ar").includes(needle)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (historySort === "score") return (b.scorePercent ?? -1) - (a.scorePercent ?? -1);
      const delta = new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
      return historySort === "oldest" ? -delta : delta;
    });
  }, [historySearch, historySort, historyStatus, historySubject, t, tests]);

  const showDemoToast = () => {
    toast.info(t("dashboard.demoOnly"));
  };

  const abandonActiveTest = async () => {
    if (!activeTest) return;
    try {
      const response = await fetch(`/api/tests/training/${activeTest.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("ABANDON_FAILED");
      setTests((current) => current.map((test) => test.id === activeTest.id ? { ...test, status: "abandoned" } : test));
      toast.success(t("dashboard.testAbandoned"));
    } catch {
      toast.error(t("dashboard.testAbandonError"));
    }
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
        if (payload.error === "NO_ERROR_QUESTIONS") toast.warning("ما عندك أخطاء في الفترة المحددة", "جرّب فترة أطول أو أنشئ اختبارًا سريعًا عاديًا.");
        else if (payload.error === "NO_QUESTIONS_AVAILABLE") toast.warning("لا توجد أسئلة متاحة لهذا الاختيار حاليًا");
        else toast.error("تعذر إنشاء الاختبار السريع");
        return;
      }
      router.push(payload.href);
    } catch {
      toast.error("تعذر إنشاء الاختبار السريع");
    } finally {
      setQuickLoading(null);
    }
  };

  const openHistory = () => {
    setHistoryVisible(12);
    setHistoryOpen(true);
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
                      اختبار غير مكتمل · {activeTest.answeredCount} من {activeTest.questionCount} مجاب
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0">
                  <button type="button" onClick={() => router.push(`/tests/run/${activeTest.id}`)} className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover">
                    <RotateCcw className="size-4" />
                    {t("dashboard.continueButton")}
                  </button>
                  <button type="button" onClick={abandonActiveTest} className="grid size-9 place-items-center rounded-xl border border-destructive/25 text-destructive transition hover:bg-destructive/10" aria-label={t("dashboard.deleteButton")} title={t("dashboard.deleteButton")}>
                    <Trash2 className="size-4" />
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
                  <p className="mt-0.5 text-xs font-semibold text-muted-foreground">أنشئ اختبارًا مباشرة بدون المرور بكل الإعدادات.</p>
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
                <QuickRootButton icon={ListChecks} label={t("dashboard.quickTest")} onClick={() => setQuickMode("quick")} />
                <QuickRootButton icon={Calculator} label={t("dashboard.trainSubject")} onClick={() => setQuickMode("subject")} />
                <QuickRootButton icon={TrendingUp} label={t("dashboard.reviewErrors")} onClick={() => setQuickMode("errors")} />
              </div>
            )}

            {quickMode === "quick" && (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[10, 20, 30, 40].map((count) => {
                  const key = `questions-${count}`;
                  return <SubOptionButton key={count} active={quickSelection === key} loading={quickLoading === key} label={t("dashboard.questionCount", { count })} onClick={() => void createQuickTest(key, { mode: "count", count })} />;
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
                      {quickLoading === selectionKey ? "جاري الإنشاء..." : t(`subjects.${key}`)}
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
                  return <SubOptionButton key={range} active={quickSelection === key} loading={quickLoading === key} label={label} onClick={() => void createQuickTest(key, { mode: "errors", range, count: 40 })} />;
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
                  <button type="button" onClick={key === "history" ? openHistory : showDemoToast} className="shrink-0 text-xs font-black text-brand transition hover:text-brand-hover">{t("dashboard.viewMore")}</button>
                </div>

                <div className="divide-y divide-border">
                  {entries.slice(0, 3).map((entry, index) => (
                    <button key={`${key}-${index}`} type="button" onClick={() => entry.href ? router.push(entry.href) : key === "history" ? openHistory() : showDemoToast()} className="flex w-full items-center justify-between gap-3 p-4 text-start transition hover:bg-muted/30">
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

      {historyOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] grid place-items-center bg-black/45 p-4" onMouseDown={() => setHistoryOpen(false)}>
            <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
              <div className="flex items-center justify-between gap-4 border-b border-border p-4 sm:p-5">
                <div>
                  <h2 className="text-lg font-black text-foreground">سجل الاختبارات</h2>
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">المكتملة وغير المكتملة والمتروكة في مكان واحد.</p>
                </div>
                <button type="button" onClick={() => setHistoryOpen(false)} className="grid size-9 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted" aria-label="إغلاق"><X className="size-4" /></button>
              </div>

              <div className="grid gap-2 border-b border-border p-4 md:grid-cols-[minmax(220px,1fr)_150px_150px_150px]">
                <label className="relative block">
                  <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input value={historySearch} onChange={(event) => { setHistorySearch(event.target.value); setHistoryVisible(12); }} placeholder="ابحث باسم الاختبار أو المادة" className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
                </label>
                <select value={historyStatus} onChange={(event) => { setHistoryStatus(event.target.value as "all" | TestStatus); setHistoryVisible(12); }} className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-black outline-none focus:border-brand">
                  <option value="all">كل الحالات</option>
                  <option value="active">غير مكتمل</option>
                  <option value="completed">مكتمل</option>
                  <option value="abandoned">متروك</option>
                </select>
                <select value={historySubject} onChange={(event) => { setHistorySubject(event.target.value as "all" | SubjectKey); setHistoryVisible(12); }} className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-black outline-none focus:border-brand">
                  <option value="all">كل المواد</option>
                  {SUBJECTS.map(({ key }) => <option key={key} value={key}>{t(`subjects.${key}`)}</option>)}
                </select>
                <select value={historySort} onChange={(event) => setHistorySort(event.target.value as "newest" | "oldest" | "score")} className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-black outline-none focus:border-brand">
                  <option value="newest">الأحدث</option>
                  <option value="oldest">الأقدم</option>
                  <option value="score">أعلى درجة</option>
                </select>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                {filteredHistory.length ? (
                  <div className="grid gap-2">
                    {filteredHistory.slice(0, historyVisible).map((test) => (
                      <button key={test.id} type="button" disabled={test.status === "abandoned"} onClick={() => router.push(`/tests/run/${test.id}`)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border p-3 text-start transition hover:bg-muted/30 disabled:cursor-default disabled:opacity-75">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-black text-foreground">{test.title}</p>
                            <StatusBadge status={test.status} />
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-bold text-muted-foreground">
                            <span>{testMeta(test)}</span>
                            {test.subjects.length > 0 && <><span>•</span><span>{test.subjects.map((subject) => t(`subjects.${subject}`)).join("، ")}</span></>}
                            <span>•</span>
                            <span>{new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { day: "numeric", month: "short", year: "numeric" }).format(new Date(test.lastActivityAt))}</span>
                          </div>
                        </div>
                        {test.status !== "abandoned" && <ChevronLeft className="size-4 shrink-0 text-muted-foreground" />}
                      </button>
                    ))}
                    {historyVisible < filteredHistory.length && (
                      <button type="button" onClick={() => setHistoryVisible((value) => value + 12)} className="mt-2 h-10 rounded-xl border border-border text-sm font-black text-brand hover:bg-muted">عرض المزيد ({filteredHistory.length - historyVisible})</button>
                    )}
                  </div>
                ) : (
                  <div className="grid min-h-44 place-items-center text-sm font-bold text-muted-foreground">لا توجد اختبارات تطابق الفلاتر.</div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </main>
  );
}

function StatusBadge({ status }: { status: TestStatus }) {
  const value = status === "completed" ? "مكتمل" : status === "active" ? "غير مكتمل" : "متروك";
  return <span className={cn("rounded-lg px-2 py-1 text-[10px] font-black", status === "completed" ? "bg-success/10 text-success" : status === "active" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>{value}</span>;
}

function QuickRootButton({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-h-24 items-center justify-between gap-3 rounded-xl border border-border bg-background p-4 text-start transition hover:-translate-y-0.5 hover:border-brand/25 hover:shadow-sm">
      <span className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5" /></span>
        <span className="text-sm font-black text-foreground sm:text-base">{label}</span>
      </span>
      <ChevronLeft className="size-4 shrink-0 text-muted-foreground transition group-hover:text-brand rtl:rotate-0 ltr:rotate-180" />
    </button>
  );
}

function SubOptionButton({ label, active, loading, onClick }: { label: string; active: boolean; loading: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={loading} onClick={onClick} className={cn("min-h-16 rounded-xl border px-3 text-sm font-black transition disabled:opacity-65", active ? "border-brand bg-brand text-white" : "border-border bg-background text-foreground hover:border-brand/25 hover:bg-muted/30")}>
      {loading ? "جاري الإنشاء..." : label}
    </button>
  );
}
