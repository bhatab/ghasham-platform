"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Download, Pencil, RotateCcw, Search, Trash2, X } from "lucide-react";

import ModalPortal from "@/components/ui/ModalPortal";
import SelectMenu from "@/components/ui/SelectMenu";
import { useToast } from "@/components/ui/Toast";
import type { TestPrepSubjectKey } from "@/lib/test-prep";
import { cn } from "@/lib/utils";

type SubjectKey = TestPrepSubjectKey;
type TestStatus = "active" | "completed";
type DeliveryMode = "electronic" | "paper";

export type TrainingHistoryTest = {
  id: string;
  title: string;
  status: TestStatus;
  deliveryMode: DeliveryMode;
  subjects: SubjectKey[];
  questionCount: number;
  currentPosition: number;
  answeredCount: number;
  correctCount: number;
  scorePercent: number | null;
  retryRootTestId: string | null;
  retrySourceTestId: string | null;
  retryAttemptNumber: number | null;
  lastActivityAt: string;
  createdAt: string;
};



type RetryHistoryItem = {
  id: string;
  title: string;
  status: TestStatus;
  questionCount: number;
  correctCount: number;
  wrongCount: number;
  scorePercent: number | null;
  retryAttemptNumber: number | null;
  retrySourceTestId: string | null;
  createdAt: string;
  completedAt: string | null;
};

type RetryHistoryPayload = {
  source: {
    id: string;
    title: string;
    status: TestStatus;
    deliveryMode: DeliveryMode;
    retryAttemptNumber: number | null;
    wrongCount: number;
  };
  root: { id: string; title: string };
  activeRetry: { id: string; retryAttemptNumber: number | null } | null;
  canRetry: boolean;
  retries: RetryHistoryItem[];
};

const SUBJECT_KEYS: SubjectKey[] = ["math", "physics", "chemistry", "biology"];
export default function TrainingTestsHistory() {
  const router = useRouter();
  const toast = useToast();
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const numberFormatter = new Intl.NumberFormat(isArabic ? "ar-SA-u-nu-arab" : "en-US", { maximumFractionDigits: 0 });
  const dateFormatter = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory-nu-arab" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const n = (value: number) => numberFormatter.format(Math.max(0, Math.round(value)));
  const copy = isArabic ? {
    loadError: "تعذر تحميل سجل الاختبارات", moreError: "تعذر تحميل المزيد", deleted: "تم حذف الاختبار", deleteError: "تعذر حذف الاختبار", renamed: "تم تغيير اسم الاختبار", renameError: "تعذر تغيير الاسم",
    readyPrint: "جاهز للتنزيل", question: "سؤال", of: "من", questions: "سؤال", noSubject: "بدون مادة", back: "العودة للاختبارات التدريبية", title: "سجل الاختبارات", search: "ابحث باسم الاختبار أو المادة",
    allStatuses: "كل الحالات", incomplete: "غير مكتمل", completed: "مكتمل", allTypes: "كل الأنواع", electronic: "إلكتروني", paper: "ورقي", allSubjects: "كل المواد", newest: "الأحدث", oldest: "الأقدم", topScore: "أعلى درجة",
    result: "النتيجة", continue: "إكمال", correction: "تصحيح", rename: "إعادة تسمية", print: "تحميل PDF", delete: "حذف", loadingMore: "جاري التحميل...", viewMore: "عرض المزيد", empty: "لا توجد اختبارات تطابق الفلاتر.",
    renameTitle: "إعادة تسمية الاختبار", cancel: "إلغاء", saving: "جاري الحفظ...", save: "حفظ", deleteTitle: "حذف الاختبار", close: "إغلاق", deleteConfirm: "هل تريد حذف", deleteSuffix: "نهائيًا؟", holdHint: "لمنع الحذف بالخطأ، اضغط مطولًا على زر الحذف حتى يكتمل.", deleting: "جاري الحذف...", keepHolding: "استمر بالضغط...", holdDelete: "اضغط مطولًا للحذف",
    retries: "محاولات إعادة الاختبار", retryBadge: "إعادة", retryLoadError: "تعذر تحميل محاولات الإعادة", retryCreateError: "تعذر إنشاء محاولة الإعادة", retryOriginal: "الاختبار الأصلي", retryMistakes: "إعادة أخطاء هذا الاختبار", retryCurrent: "إكمال الإعادة الحالية", retryNoMistakes: "لا توجد أخطاء لإعادتها في هذا الاختبار.", retryHistory: "سجل الإعادات", retryEmpty: "لا توجد محاولات إعادة بعد.", retryAttempt: "المحاولة", retryRemaining: "أخطاء متبقية", retryNone: "لا أخطاء", retryCreating: "جاري إنشاء الإعادة...", retryQuestions: "أسئلة",
  } : {
    loadError: "Could not load test history", moreError: "Could not load more tests", deleted: "Test deleted", deleteError: "Could not delete the test", renamed: "Test renamed", renameError: "Could not rename the test",
    readyPrint: "Ready to download", question: "Question", of: "of", questions: "questions", noSubject: "No subject", back: "Back to training tests", title: "Test history", search: "Search by test name or subject",
    allStatuses: "All statuses", incomplete: "Incomplete", completed: "Completed", allTypes: "All types", electronic: "Electronic", paper: "Paper", allSubjects: "All subjects", newest: "Newest", oldest: "Oldest", topScore: "Highest score",
    result: "Result", continue: "Continue", correction: "Correction", rename: "Rename", print: "Download PDF", delete: "Delete", loadingMore: "Loading...", viewMore: "View more", empty: "No tests match these filters.",
    renameTitle: "Rename test", cancel: "Cancel", saving: "Saving...", save: "Save", deleteTitle: "Delete test", close: "Close", deleteConfirm: "Delete", deleteSuffix: "permanently?", holdHint: "To prevent accidental deletion, press and hold the delete button until it completes.", deleting: "Deleting...", keepHolding: "Keep holding...", holdDelete: "Press and hold to delete",
    retries: "Test retry attempts", retryBadge: "Retry", retryLoadError: "Could not load retry attempts", retryCreateError: "Could not create a retry attempt", retryOriginal: "Original test", retryMistakes: "Retry mistakes from this test", retryCurrent: "Continue current retry", retryNoMistakes: "There are no wrong answers to retry in this test.", retryHistory: "Retry history", retryEmpty: "No retry attempts yet.", retryAttempt: "Attempt", retryRemaining: "mistakes remaining", retryNone: "No mistakes", retryCreating: "Creating retry...", retryQuestions: "questions",
  };
  const [tests, setTests] = useState<TrainingHistoryTest[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | TestStatus>("all");
  const [delivery, setDelivery] = useState<"all" | DeliveryMode>("all");
  const [subject, setSubject] = useState<"all" | SubjectKey>("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "score">("newest");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [renameTest, setRenameTest] = useState<TrainingHistoryTest | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [deleteTest, setDeleteTest] = useState<TrainingHistoryTest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [retryTest, setRetryTest] = useState<TrainingHistoryTest | null>(null);
  const [retryData, setRetryData] = useState<RetryHistoryPayload | null>(null);
  const [retryLoading, setRetryLoading] = useState(false);
  const [retryCreating, setRetryCreating] = useState(false);

  const makeQuery = (offset: number) => {
    const params = new URLSearchParams({ offset: String(offset), limit: "20", status, delivery, subject, sort });
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  };

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/tests/training/history?${makeQuery(0)}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("history failed");
        const payload = (await response.json()) as { tests?: TrainingHistoryTest[]; total?: number; hasMore?: boolean };
        setTests(payload.tests ?? []);
        setTotal(Number(payload.total) || 0);
        setHasMore(payload.hasMore === true);
      } catch (error) {
        if ((error as Error).name !== "AbortError") toast.error(copy.loadError);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search.trim() ? 250 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delivery, search, sort, status, subject]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const response = await fetch(`/api/tests/training/history?${makeQuery(tests.length)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("history failed");
      const payload = (await response.json()) as { tests?: TrainingHistoryTest[]; total?: number; hasMore?: boolean };
      setTests((current) => [...current, ...(payload.tests ?? [])]);
      setTotal(Number(payload.total) || total);
      setHasMore(payload.hasMore === true);
    } catch {
      toast.error(copy.moreError);
    } finally {
      setLoadingMore(false);
    }
  };

  const hardDelete = async () => {
    if (!deleteTest || deleting) return;
    const target = deleteTest;
    setDeleting(true);
    try {
      const response = await fetch(`/api/tests/training/${target.id}?mode=delete`, { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      setTests((current) => current.filter((item) => item.id !== target.id));
      setTotal((current) => Math.max(0, current - 1));
      setDeleteTest(null);
      toast.success(copy.deleted);
    } catch {
      toast.error(copy.deleteError);
    } finally {
      setDeleting(false);
    }
  };

  const openRename = (test: TrainingHistoryTest) => {
    setRenameTest(test);
    setRenameDraft(test.title);
  };

  const saveRename = async () => {
    if (!renameTest || renameTest.deliveryMode !== "electronic" || renaming) return;
    const title = renameDraft.trim().replace(/\s+/g, " ").slice(0, 180);
    if (!title) return;
    setRenaming(true);
    try {
      const response = await fetch(`/api/tests/training/${renameTest.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error("rename failed");
      setTests((current) => current.map((test) => test.id === renameTest.id ? { ...test, title } : test));
      setRenameTest(null);
      toast.success(copy.renamed);
    } catch {
      toast.error(copy.renameError);
    } finally {
      setRenaming(false);
    }
  };

  const openRetries = async (test: TrainingHistoryTest) => {
    setRetryTest(test);
    setRetryData(null);
    setRetryLoading(true);
    try {
      const response = await fetch(`/api/tests/training/${test.id}/retries`, { cache: "no-store" });
      if (!response.ok) throw new Error("retry history failed");
      setRetryData((await response.json()) as RetryHistoryPayload);
    } catch {
      toast.error(copy.retryLoadError);
      setRetryTest(null);
    } finally {
      setRetryLoading(false);
    }
  };

  const createRetry = async () => {
    if (!retryTest || retryCreating) return;
    if (retryData?.activeRetry) {
      router.push(`/tests/run/${retryData.activeRetry.id}`);
      return;
    }
    setRetryCreating(true);
    try {
      const response = await fetch(`/api/tests/training/${retryTest.id}/retries`, { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as { error?: string; href?: string; id?: string };
      if (response.status === 409 && payload.href) {
        router.push(payload.href);
        return;
      }
      if (!response.ok || !payload.href) throw new Error(payload.error ?? "retry failed");
      router.push(payload.href);
    } catch {
      toast.error(copy.retryCreateError);
    } finally {
      setRetryCreating(false);
    }
  };

  const progressOrResult = (test: TrainingHistoryTest) => {
    if (test.status === "completed") return `${n(test.scorePercent ?? 0)}%`;
    if (test.deliveryMode === "paper") return copy.readyPrint;
    const position = Math.min(test.questionCount, Math.max(1, test.currentPosition + 1));
    return `${copy.question} ${n(position)} ${copy.of} ${n(test.questionCount)}`;
  };

  const meta = (test: TrainingHistoryTest) => {
    const parts = [
      `${n(test.questionCount)} ${copy.questions}`,
      progressOrResult(test),
      test.subjects.length ? test.subjects.map((key) => t(`subjects.${key}`)).join(" - ") : copy.noSubject,
      dateFormatter.format(new Date(test.createdAt)),
    ];
    return parts.join(" • ");
  };

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background">
      <section className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="mb-6">
          <Link href="/tests/training" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
            <ChevronRight className="size-4" />
            {copy.back}
          </Link>
          <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{copy.title}</h1>
        </div>

        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="grid gap-2 border-b border-border p-4 md:grid-cols-[minmax(220px,1fr)_145px_145px_145px_145px]">
            <label className="relative block">
              <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
            </label>
            <SelectMenu value={status} onValueChange={setStatus} options={[{ value: "all", label: copy.allStatuses }, { value: "active", label: copy.incomplete }, { value: "completed", label: copy.completed }]} ariaLabel={copy.allStatuses} className="text-xs font-black" />
            <SelectMenu value={delivery} onValueChange={setDelivery} options={[{ value: "all", label: copy.allTypes }, { value: "electronic", label: copy.electronic }, { value: "paper", label: copy.paper }]} ariaLabel={copy.allTypes} className="text-xs font-black" />
            <SelectMenu value={subject} onValueChange={setSubject} options={[{ value: "all", label: copy.allSubjects }, ...SUBJECT_KEYS.map((key) => ({ value: key, label: t(`subjects.${key}`) }))]} ariaLabel={copy.allSubjects} className="text-xs font-black" />
            <SelectMenu value={sort} onValueChange={setSort} options={[{ value: "newest", label: copy.newest }, { value: "oldest", label: copy.oldest }, { value: "score", label: copy.topScore }]} ariaLabel={copy.newest} className="text-xs font-black" />
          </div>

          <div className="p-3 sm:p-4">
            {loading ? (
              <div className="grid gap-2">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-[78px] animate-pulse rounded-xl bg-muted/60" />)}</div>
            ) : tests.length ? (
              <div className="grid gap-2">
                {tests.map((test) => (
                  <article key={test.id} className="grid gap-3 rounded-xl border border-border p-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-black text-foreground">{test.title}</p>
                        <StatusBadge status={test.status} completedLabel={copy.completed} activeLabel={copy.incomplete} />
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-black", test.deliveryMode === "paper" ? "bg-violet-500/10 text-violet-700 dark:text-violet-300" : "bg-sky-500/10 text-sky-700 dark:text-sky-300")}>{test.deliveryMode === "paper" ? copy.paper : copy.electronic}</span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-bold text-muted-foreground">{meta(test)}</p>
                    </div>

                    <div className="flex min-w-[190px] flex-wrap items-center justify-end gap-2 lg:min-w-[250px]">
                      {test.status === "completed" ? (
                        <button type="button" onClick={() => router.push(`/tests/run/${test.id}`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copy.result}</button>
                      ) : test.deliveryMode === "electronic" ? (
                        <button type="button" onClick={() => router.push(`/tests/run/${test.id}`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copy.continue}</button>
                      ) : (
                        <button type="button" onClick={() => router.push(`/tests/paper/${test.id}/grade`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copy.correction}</button>
                      )}

                      {test.deliveryMode === "electronic" && test.status === "completed" && (
                        <button type="button" onClick={() => void openRetries(test)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand" aria-label={copy.retries} title={copy.retries}><RotateCcw className="size-4" /></button>
                      )}
                      {test.deliveryMode === "electronic" && (
                        <button type="button" onClick={() => openRename(test)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={copy.rename} title={copy.rename}><Pencil className="size-4" /></button>
                      )}
                      {test.deliveryMode === "paper" && (
                        <button type="button" onClick={() => router.push(`/tests/print/${test.id}?download=1`)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={copy.print} title={copy.print}><Download className="size-4" /></button>
                      )}
                      <button type="button" onClick={() => setDeleteTest(test)} className="grid size-9 place-items-center rounded-xl border border-destructive/25 text-destructive transition hover:bg-destructive/10" aria-label={copy.delete} title={copy.delete}><Trash2 className="size-4" /></button>
                    </div>
                  </article>
                ))}
                {hasMore && <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="mt-2 h-10 rounded-xl border border-border text-sm font-black text-brand transition hover:bg-muted disabled:opacity-60">{loadingMore ? copy.loadingMore : `${copy.viewMore} (${n(Math.max(0, total - tests.length))})`}</button>}
              </div>
            ) : <div className="grid min-h-48 place-items-center text-sm font-bold text-muted-foreground">{copy.empty}</div>}
          </div>
        </section>
      </section>

      {retryTest && (
        <ModalPortal>
          <div className="fixed inset-0 z-[128] grid place-items-center bg-black/45 p-4" onMouseDown={() => !retryCreating && setRetryTest(null)}>
            <div className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()} dir={isArabic ? "rtl" : "ltr"}>
              <div className="flex items-center justify-between border-b border-border p-4">
                <div className="min-w-0">
                  <h2 className="text-base font-black text-foreground">{copy.retries}</h2>
                  {retryData && <p className="mt-1 truncate text-xs font-bold text-muted-foreground">{copy.retryOriginal}: {retryData.root.title}</p>}
                </div>
                <button type="button" disabled={retryCreating} onClick={() => setRetryTest(null)} className="grid size-9 shrink-0 place-items-center rounded-xl border border-border disabled:opacity-50" aria-label={copy.close}><X className="size-4" /></button>
              </div>

              <div className="min-h-0 overflow-y-auto p-5">
                {retryLoading || !retryData ? (
                  <div className="grid min-h-48 place-items-center"><div className="size-7 animate-spin rounded-full border-2 border-brand/25 border-t-brand" /></div>
                ) : (
                  <div className="grid gap-5">
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-black text-foreground">{retryData.source.wrongCount === 0 ? copy.retryNone : `${n(retryData.source.wrongCount)} ${copy.retryRemaining}`}</p>
                        </div>
                        {retryData.activeRetry ? (
                          <button type="button" onClick={() => router.push(`/tests/run/${retryData.activeRetry!.id}`)} className="h-10 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copy.retryCurrent}</button>
                        ) : retryData.canRetry ? (
                          <button type="button" disabled={retryCreating} onClick={() => void createRetry()} className="h-10 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover disabled:opacity-60">{retryCreating ? copy.retryCreating : copy.retryMistakes}</button>
                        ) : (
                          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{copy.retryNoMistakes}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-2 text-sm font-black text-foreground">{copy.retryHistory}</h3>
                      {retryData.retries.length ? (
                        <div className="grid gap-2">
                          {retryData.retries.map((retry) => (
                            <div key={retry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-sm font-black text-foreground">{copy.retryAttempt} {n(retry.retryAttemptNumber ?? 0)}</p>
                                  <StatusBadge status={retry.status} completedLabel={copy.completed} activeLabel={copy.incomplete} />
                                </div>
                                <p className="mt-1 text-[11px] font-bold text-muted-foreground">
                                  {n(retry.questionCount)} {copy.retryQuestions} • {retry.status === "completed" ? `${n(retry.scorePercent ?? 0)}% • ${retry.wrongCount === 0 ? copy.retryNone : `${n(retry.wrongCount)} ${copy.retryRemaining}`}` : dateFormatter.format(new Date(retry.createdAt))}
                                </p>
                              </div>
                              <button type="button" onClick={() => router.push(`/tests/run/${retry.id}`)} className="h-9 rounded-xl border border-brand/25 bg-brand/5 px-3 text-xs font-black text-brand transition hover:bg-brand/10">{retry.status === "completed" ? copy.result : copy.continue}</button>
                            </div>
                          ))}
                        </div>
                      ) : <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-border text-xs font-bold text-muted-foreground">{copy.retryEmpty}</div>}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {renameTest && (
        <ModalPortal>
          <div className="fixed inset-0 z-[130] grid place-items-center bg-black/45 p-4" onMouseDown={() => setRenameTest(null)}>
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()} dir={isArabic ? "rtl" : "ltr"}>
              <div className="flex items-center justify-between border-b border-border p-4">
                <h2 className="text-base font-black">{copy.renameTitle}</h2>
                <button type="button" onClick={() => setRenameTest(null)} className="grid size-9 place-items-center rounded-xl border border-border"><X className="size-4" /></button>
              </div>
              <div className="p-5"><input autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void saveRename(); }} maxLength={180} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm font-bold outline-none focus:border-brand" /></div>
              <div className="flex justify-end gap-2 border-t border-border p-4"><button type="button" onClick={() => setRenameTest(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-black">{copy.cancel}</button><button type="button" disabled={!renameDraft.trim() || renaming} onClick={() => void saveRename()} className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-50">{renaming ? copy.saving : copy.save}</button></div>
            </div>
          </div>
        </ModalPortal>
      )}

      {deleteTest && (
        <ModalPortal>
          <div className="fixed inset-0 z-[135] grid place-items-center bg-black/45 p-4" onMouseDown={() => !deleting && setDeleteTest(null)}>
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onMouseDown={(event) => event.stopPropagation()} dir={isArabic ? "rtl" : "ltr"}>
              <div className="flex items-center justify-between border-b border-border p-4">
                <h2 className="text-base font-black text-foreground">{copy.deleteTitle}</h2>
                <button type="button" disabled={deleting} onClick={() => setDeleteTest(null)} className="grid size-9 place-items-center rounded-xl border border-border disabled:opacity-50" aria-label={copy.close}><X className="size-4" /></button>
              </div>
              <div className="p-5">
                <p className="text-sm font-bold leading-7 text-foreground">{copy.deleteConfirm} «{deleteTest.title}» {copy.deleteSuffix}</p>
                <p className="mt-2 text-xs font-semibold text-muted-foreground">{copy.holdHint}</p>
              </div>
              <div className="flex justify-end gap-2 border-t border-border p-4">
                <button type="button" disabled={deleting} onClick={() => setDeleteTest(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-black disabled:opacity-50">{copy.cancel}</button>
                <HoldDeleteButton loading={deleting} onConfirm={() => void hardDelete()} labels={{ deleting: copy.deleting, holding: copy.keepHolding, idle: copy.holdDelete }} />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </main>
  );
}

function HoldDeleteButton({ loading, onConfirm, labels }: { loading: boolean; onConfirm: () => void; labels: { deleting: string; holding: string; idle: string } }) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const timeoutRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);

  const clear = () => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    timeoutRef.current = null;
    intervalRef.current = null;
    setHolding(false);
    setProgress(0);
  };

  useEffect(() => clear, []);

  const start = () => {
    if (loading || holding) return;
    startedAtRef.current = performance.now();
    setHolding(true);
    setProgress(2);
    intervalRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAtRef.current;
      setProgress(Math.min(100, (elapsed / 1000) * 100));
    }, 24);
    timeoutRef.current = window.setTimeout(() => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
      timeoutRef.current = null;
      intervalRef.current = null;
      setProgress(100);
      setHolding(false);
      onConfirm();
    }, 1000);
  };

  return (
    <button
      type="button"
      disabled={loading}
      onPointerDown={start}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={() => { if (holding) clear(); }}
      onContextMenu={(event) => event.preventDefault()}
      className="relative h-10 min-w-40 select-none overflow-hidden rounded-xl bg-destructive px-4 text-sm font-black text-white disabled:opacity-60"
    >
      <span className="absolute inset-y-0 start-0 bg-black/15 transition-[width] duration-75" style={{ width: `${progress}%` }} />
      <span className="relative">{loading ? labels.deleting : holding ? labels.holding : labels.idle}</span>
    </button>
  );
}

function StatusBadge({ status, completedLabel, activeLabel }: { status: TestStatus; completedLabel: string; activeLabel: string }) {
  const completed = status === "completed";
  return <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-black", completed ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-700 dark:text-amber-300")}>{completed ? completedLabel : activeLabel}</span>;
}
