"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Download, Pencil, RotateCcw, Search, Trash2 } from "lucide-react";

import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import SelectMenu from "@/components/ui/SelectMenu";
import { useToast } from "@/components/ui/Toast";
import { usePaperPdfDownload } from "@/components/tests/usePaperPdfDownload";
import { isArabicLocale, getDateLocale, getNumberLocale } from "@/i18n/format";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";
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
export default function TrainingTestsHistory({ mode = "training", embedded = false }: { mode?: "training" | "mock"; embedded?: boolean }) {
  const isMock = mode === "mock";
  const router = useRouter();
  const toast = useToast();
  const downloadPaperPdf = usePaperPdfDownload();
  const t = useTranslations("TestPrep");
  const locale = useLocale();
  const isArabic = isArabicLocale(locale);
  const numberFormatter = new Intl.NumberFormat(getNumberLocale(locale), { maximumFractionDigits: 0 });
  const dateFormatter = new Intl.DateTimeFormat(getDateLocale(locale), { day: "numeric", month: "long", year: "numeric" });
  const n = (value: number) => numberFormatter.format(Math.max(0, Math.round(value)));
  const copyT = useTranslations("TestPrep.ui.history");
  const [tests, setTests] = useState<TrainingHistoryTest[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | TestStatus>("all");
  const [delivery, setDelivery] = useState<"all" | DeliveryMode>("all");
  const [subject, setSubject] = useState<"all" | SubjectKey>("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "score">("newest");
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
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

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  const makeQuery = (offset: number) => {
    const params = new URLSearchParams({ offset: String(offset), limit: "20", status, delivery, subject, sort });
    if (isMock) params.set("mode", "mock");
    if (search.trim()) params.set("search", search.trim());
    return params.toString();
  };

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      if (!navigator.onLine) {
        setTests([]); setTotal(0); setHasMore(false); setLoading(false);
        return;
      }
      try {
        const response = await fetch(`/api/tests/training/history?${makeQuery(0)}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("history failed");
        const payload = (await response.json()) as { tests?: TrainingHistoryTest[]; total?: number; hasMore?: boolean };
        setTests(payload.tests ?? []);
        setTotal(Number(payload.total) || 0);
        setHasMore(payload.hasMore === true);
      } catch (error) {
        if ((error as Error).name !== "AbortError") toast.error(copyT("loadError"));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search.trim() ? 250 : 0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delivery, search, sort, status, subject, isOnline]);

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
      toast.error(copyT("moreError"));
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
      toast.success(copyT("deleted"));
    } catch {
      toast.error(copyT("deleteError"));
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
      toast.success(copyT("renamed"));
    } catch {
      toast.error(copyT("renameError"));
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
      toast.error(copyT("retryLoadError"));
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
      toast.error(copyT("retryCreateError"));
    } finally {
      setRetryCreating(false);
    }
  };

  const progressOrResult = (test: TrainingHistoryTest) => {
    if (test.status === "completed") return `${n(test.scorePercent ?? 0)}%`;
    if (test.deliveryMode === "paper") return copyT("readyPrint");
    const position = Math.min(test.questionCount, Math.max(1, test.currentPosition + 1));
    return `${copyT("question")} ${n(position)} ${copyT("of")} ${n(test.questionCount)}`;
  };

  const meta = (test: TrainingHistoryTest) => {
    const parts = isMock
      ? [progressOrResult(test), dateFormatter.format(new Date(test.createdAt))]
      : [
          `${n(test.questionCount)} ${copyT("questions")}`,
          progressOrResult(test),
          test.subjects.length ? test.subjects.map((key) => t(`subjects.${key}`)).join(" - ") : copyT("noSubject"),
          dateFormatter.format(new Date(test.createdAt)),
        ];
    return parts.join(" • ");
  };

  return (
    <div className={embedded ? "mt-5" : "min-h-[calc(100vh-80px)] bg-background"}>
      <section className={embedded ? "" : "container mx-auto max-w-7xl px-5 py-10 lg:px-8"}>
        {!embedded && <div className="mb-6">
          <Link href="/tests/training" className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
            <ChevronRight className="size-4" />
            {copyT("back")}
          </Link>
          <h1 className="mt-3 text-3xl font-black leading-tight text-foreground">{copyT("title")}</h1>
        </div>}

        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="grid gap-2 border-b border-border p-4 md:grid-cols-[minmax(220px,1fr)_145px_145px_145px_145px]">
            <label className="relative block">
              <Search className="absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copyT("search")} className="h-10 w-full rounded-xl border border-border bg-background pe-10 ps-3 text-sm font-bold outline-none focus:border-brand" />
            </label>
            <SelectMenu value={status} onValueChange={setStatus} options={[{ value: "all", label: copyT("allStatuses") }, { value: "active", label: copyT("incomplete") }, { value: "completed", label: copyT("completed") }]} ariaLabel={copyT("allStatuses")} className="text-xs font-black" />
            <SelectMenu value={delivery} onValueChange={setDelivery} options={[{ value: "all", label: copyT("allTypes") }, { value: "electronic", label: copyT("electronic") }, { value: "paper", label: copyT("paper") }]} ariaLabel={copyT("allTypes")} className="text-xs font-black" />
            <SelectMenu value={subject} onValueChange={setSubject} options={[{ value: "all", label: copyT("allSubjects") }, ...SUBJECT_KEYS.map((key) => ({ value: key, label: t(`subjects.${key}`) }))]} ariaLabel={copyT("allSubjects")} className="text-xs font-black" />
            <SelectMenu value={sort} onValueChange={setSort} options={[{ value: "newest", label: copyT("newest") }, { value: "oldest", label: copyT("oldest") }, { value: "score", label: copyT("topScore") }]} ariaLabel={copyT("newest")} className="text-xs font-black" />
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
                        <StatusBadge status={test.status} completedLabel={copyT("completed")} activeLabel={copyT("incomplete")} />
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-black", test.deliveryMode === "paper" ? "bg-violet-500/10 text-violet-700 dark:text-violet-300" : "bg-sky-500/10 text-sky-700 dark:text-sky-300")}>{test.deliveryMode === "paper" ? copyT("paper") : copyT("electronic")}</span>
                      </div>
                      <p className="mt-1 truncate text-[11px] font-bold text-muted-foreground">{meta(test)}</p>
                    </div>

                    <div className="flex min-w-[190px] flex-wrap items-center justify-end gap-2 lg:min-w-[250px]">
                      {test.status === "completed" ? (
                        <button type="button" onClick={() => router.push(`/tests/run/${test.id}`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copyT("result")}</button>
                      ) : test.deliveryMode === "electronic" ? (
                        <button type="button" onClick={() => router.push(`/tests/run/${test.id}`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copyT("continue")}</button>
                      ) : (
                        <button type="button" onClick={() => router.push(`/tests/paper/${test.id}/grade`)} className="h-9 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copyT("correction")}</button>
                      )}

                      {!isMock && test.deliveryMode === "electronic" && test.status === "completed" && (
                        <button type="button" onClick={() => void openRetries(test)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:border-brand/40 hover:bg-brand/5 hover:text-brand" aria-label={copyT("retries")} title={copyT("retries")}><RotateCcw className="size-4" /></button>
                      )}
                      {test.deliveryMode === "electronic" && (
                        <button type="button" onClick={() => openRename(test)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={copyT("rename")} title={copyT("rename")}><Pencil className="size-4" /></button>
                      )}
                      {test.deliveryMode === "paper" && (
                        <button type="button" onClick={() => downloadPaperPdf(test.id)} className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={copyT("print")} title={copyT("print")}><Download className="size-4" /></button>
                      )}
                      <button type="button" onClick={() => setDeleteTest(test)} className="grid size-9 place-items-center rounded-xl border border-destructive/25 text-destructive transition hover:bg-destructive/10" aria-label={copyT("delete")} title={copyT("delete")}><Trash2 className="size-4" /></button>
                    </div>
                  </article>
                ))}
                {hasMore && <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="mt-2 h-10 rounded-xl border border-border text-sm font-black text-brand transition hover:bg-muted disabled:opacity-60">{loadingMore ? copyT("loadingMore") : `${copyT("viewMore")} (${n(Math.max(0, total - tests.length))})`}</button>}
              </div>
            ) : <div className="grid min-h-48 place-items-center text-center text-sm font-bold text-muted-foreground">{isOnline === false ? copyT("offlineEmpty") : copyT("empty")}</div>}
          </div>
        </section>
      </section>

      <Dialog open={Boolean(retryTest)} onOpenChange={(open) => !open && !retryCreating && setRetryTest(null)}>
        <DialogContent
          className="flex max-h-[82vh] max-w-xl flex-col"
          dir={isArabic ? "rtl" : "ltr"}
          showClose
          closeLabel={copyT("close")}
        >
          <DialogHeader>
            <DialogTitle>{copyT("retries")}</DialogTitle>
            {retryData && <p className="mt-1 truncate text-xs font-bold text-muted-foreground">{copyT("retryOriginal")}: {retryData.root.title}</p>}
          </DialogHeader>

          <DialogBody className="flex-1 p-5">
            {retryLoading || !retryData ? (
              <div className="grid min-h-48 place-items-center"><div className="size-7 animate-spin rounded-full border-2 border-brand/25 border-t-brand" /></div>
            ) : (
              <div className="grid gap-5">
                <div className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-black text-foreground">{retryData.source.wrongCount === 0 ? copyT("retryNone") : `${n(retryData.source.wrongCount)} ${copyT("retryRemaining")}`}</p>
                    {retryData.activeRetry ? (
                      <button type="button" onClick={() => router.push(`/tests/run/${retryData.activeRetry!.id}`)} className="h-10 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover">{copyT("retryCurrent")}</button>
                    ) : retryData.canRetry ? (
                      <button type="button" disabled={retryCreating} onClick={() => void createRetry()} className="h-10 rounded-xl bg-brand px-4 text-xs font-black text-white transition hover:bg-brand-hover disabled:opacity-60">{retryCreating ? copyT("retryCreating") : copyT("retryMistakes")}</button>
                    ) : (
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{copyT("retryNoMistakes")}</p>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-black text-foreground">{copyT("retryHistory")}</h3>
                  {retryData.retries.length ? (
                    <div className="grid gap-2">
                      {retryData.retries.map((retry) => (
                        <div key={retry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background p-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-black text-foreground">{copyT("retryAttempt")} {n(retry.retryAttemptNumber ?? 0)}</p>
                              <StatusBadge status={retry.status} completedLabel={copyT("completed")} activeLabel={copyT("incomplete")} />
                            </div>
                            <p className="mt-1 text-[11px] font-bold text-muted-foreground">
                              {n(retry.questionCount)} {copyT("retryQuestions")} • {retry.status === "completed" ? `${n(retry.scorePercent ?? 0)}% • ${retry.wrongCount === 0 ? copyT("retryNone") : `${n(retry.wrongCount)} ${copyT("retryRemaining")}`}` : dateFormatter.format(new Date(retry.createdAt))}
                            </p>
                          </div>
                          <button type="button" onClick={() => router.push(`/tests/run/${retry.id}`)} className="h-9 rounded-xl border border-brand/25 bg-brand/5 px-3 text-xs font-black text-brand transition hover:bg-brand/10">{retry.status === "completed" ? copyT("result") : copyT("continue")}</button>
                        </div>
                      ))}
                    </div>
                  ) : <div className="grid min-h-28 place-items-center rounded-xl border border-dashed border-border text-xs font-bold text-muted-foreground">{copyT("retryEmpty")}</div>}
                </div>
              </div>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(renameTest)} onOpenChange={(open) => !open && !renaming && setRenameTest(null)}>
        <DialogContent className="max-w-md" dir={isArabic ? "rtl" : "ltr"} showClose closeLabel={copyT("close")}>
          <DialogHeader><DialogTitle>{copyT("renameTitle")}</DialogTitle></DialogHeader>
          <DialogBody>
            <Input autoFocus value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void saveRename(); }} maxLength={180} className="h-11 font-bold" />
          </DialogBody>
          <DialogFooter>
            <button type="button" onClick={() => setRenameTest(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-black">{copyT("cancel")}</button>
            <button type="button" disabled={!renameDraft.trim() || renaming} onClick={() => void saveRename()} className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-50">{renaming ? copyT("saving") : copyT("save")}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTest)} onOpenChange={(open) => !open && !deleting && setDeleteTest(null)}>
        <DialogContent className="max-w-md" dir={isArabic ? "rtl" : "ltr"} showClose closeLabel={copyT("close")}>
          <DialogHeader><DialogTitle>{copyT("deleteTitle")}</DialogTitle></DialogHeader>
          <DialogBody>
            <p className="text-sm font-bold leading-7 text-foreground">{copyT("deleteConfirm")} «{deleteTest?.title}» {copyT("deleteSuffix")}</p>
          </DialogBody>
          <DialogFooter>
            <button type="button" disabled={deleting} onClick={() => setDeleteTest(null)} className="h-10 rounded-xl border border-border px-4 text-sm font-black disabled:opacity-50">{copyT("cancel")}</button>
            <HoldDeleteButton loading={deleting} onConfirm={() => void hardDelete()} labels={{ deleting: copyT("deleting"), holding: copyT("keepHolding"), idle: copyT("holdDelete") }} />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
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
