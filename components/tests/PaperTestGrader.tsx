"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, ChevronRight, KeyRound, Loader2, ScanLine, Upload, X } from "lucide-react";

import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { isArabicLocale, getNumberLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";
import {
  OMR_QUESTIONS_PER_SHEET,
  type OmrDetection,
  type OmrPageResult,
  type OmrPointRatio,
  processOmrImage,
} from "@/components/tests/paper/omr-client";
import { useTranslations } from "next-intl";

type TestData = { id: string; title: string; status: "active" | "completed"; questionCount: number; paperGradingMethod: string | null; paperCode: number; generationMode: string };
type KeyAnswer = { position: number; correctDisplayIndex: number };
type PageState = { fileName: string; previewUrl: string; detections: OmrDetection[]; markerConfidence: number; codeVerified: boolean } | null;
type CalibrationState = { index: number; file: File; previewUrl: string; points: OmrPointRatio[] } | null;
type Mode = "choose" | "omr" | "manual";

export default function PaperTestGrader({
  test,
  locale,
  omrEnabled = true,
  backHref = "/tests/training/history",
}: {
  test: TestData;
  locale: string;
  omrEnabled?: boolean;
  backHref?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isArabic = isArabicLocale(locale);
  const commonT = useTranslations("TestPrep.ui.common");
  const copyT = useTranslations("TestPrep.ui.paperGrader");
  const labels = commonT.raw("answerLabels") as string[];
  const photoTips = copyT.raw("photoTips") as string[];
  const omrUsageSteps = copyT.raw("omrUsageSteps") as string[];
  const manualUsageSteps = copyT.raw("manualUsageSteps") as string[];
  const n = (value: number) => new Intl.NumberFormat(getNumberLocale(locale)).format(value);

  const [mode, setMode] = useState<Mode>("choose");
  const isMock = test.generationMode === "mock";
  const sheetCount = isMock ? 1 : Math.max(1, Math.ceil(test.questionCount / OMR_QUESTIONS_PER_SHEET));
  const omrTemplate = isMock ? "mock_w6" as const : "standard" as const;
  const [pages, setPages] = useState<PageState[]>(() => Array.from({ length: sheetCount }, () => null));
  const [processingPage, setProcessingPage] = useState<number | null>(null);
  const [calibration, setCalibration] = useState<CalibrationState>(null);
  const [overrides, setOverrides] = useState<Record<number, number | null>>({});
  const [keyAnswers, setKeyAnswers] = useState<KeyAnswer[] | null>(null);
  const [keyLoading, setKeyLoading] = useState(false);
  const [wrongPositions, setWrongPositions] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const uncertain = useMemo(() => pages.flatMap((page) => page?.detections.filter((detection) => detection.state === "uncertain") ?? []), [pages]);

  const cleanupPageUrl = (index: number) => {
    const page = pages[index];
    if (page?.previewUrl) URL.revokeObjectURL(page.previewUrl);
  };

  const savePage = (index: number, file: File, previewUrl: string, result: OmrPageResult) => {
    setPages((current) => current.map((page, pageIndex) => pageIndex === index ? {
      fileName: file.name,
      previewUrl,
      detections: result.detections,
      markerConfidence: result.markerConfidence,
      codeVerified: result.codeVerified,
    } : page));
    setOverrides((current) => {
      const next = { ...current };
      for (const detection of result.detections) delete next[detection.position];
      return next;
    });
  };

  const errorMessage = (error: unknown) => {
    const code = (error as Error)?.message;
    if (code === "OMR_PORTRAIT_REQUIRED") return copyT("portrait");
    if (code === "OMR_CODE_WRONG_TEST") return copyT("wrongTest");
    if (code === "OMR_CODE_WRONG_PAGE") return copyT("wrongPage");
    if (code === "OMR_CODE_REQUIRED") return copyT("codeRequired");
    if (code === "OMR_OPENCV_UNAVAILABLE" || code === "OMR_OPENCV_LOAD_FAILED") return copyT("engineError");
    return copyT("badImage");
  };

  const readSheet = async (index: number, file: File | null) => {
    if (!file || processingPage !== null) return;
    setProcessingPage(index);
    cleanupPageUrl(index);
    const previewUrl = URL.createObjectURL(file);
    try {
      const result = await processOmrImage(file, index, test.questionCount, { expectedPaperCode: test.paperCode, template: omrTemplate });
      savePage(index, file, previewUrl, result);
      toast.success(copyT("processed"));
    } catch (error) {
      console.error(error);
      if ((error as Error)?.message === "OMR_MANUAL_CORNERS_REQUIRED") {
        setCalibration({ index, file, previewUrl, points: [] });
        toast.error(copyT("badImage"));
      } else {
        URL.revokeObjectURL(previewUrl);
        toast.error(errorMessage(error));
      }
      setPages((current) => current.map((page, pageIndex) => pageIndex === index ? null : page));
    } finally {
      setProcessingPage(null);
    }
  };

  const runCalibration = async () => {
    if (!calibration || calibration.points.length !== 4 || processingPage !== null) {
      if (calibration) toast.error(copyT("fourCorners"));
      return;
    }
    setProcessingPage(calibration.index);
    try {
      const result = await processOmrImage(calibration.file, calibration.index, test.questionCount, {
        expectedPaperCode: test.paperCode,
        cornerRatios: calibration.points,
        template: omrTemplate,
      });
      savePage(calibration.index, calibration.file, calibration.previewUrl, result);
      setCalibration(null);
      toast.success(copyT("processed"));
    } catch (error) {
      console.error(error);
      toast.error(errorMessage(error));
    } finally {
      setProcessingPage(null);
    }
  };

  const closeCalibration = () => {
    if (calibration?.previewUrl) URL.revokeObjectURL(calibration.previewUrl);
    setCalibration(null);
  };

  const chooseManual = async () => {
    setMode("manual");
    if (keyAnswers || keyLoading) return;
    setKeyLoading(true);
    try {
      const response = await fetch(`/api/tests/paper/${test.id}/key`, { cache: "no-store" });
      if (!response.ok) throw new Error("key failed");
      const payload = (await response.json()) as { answers?: KeyAnswer[] };
      setKeyAnswers(payload.answers ?? []);
    } catch {
      toast.error(copyT("keyError"));
    } finally {
      setKeyLoading(false);
    }
  };

  const submitManual = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/tests/paper/${test.id}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "manual_key", wrongPositions: Array.from(wrongPositions), reviewCount: 0 }),
      });
      if (!response.ok) throw new Error("grade failed");
      router.push(`/tests/run/${test.id}`);
      router.refresh();
    } catch {
      toast.error(copyT("gradeError"));
    } finally {
      setSubmitting(false);
    }
  };

  const submitOmr = async () => {
    if (submitting) return;
    if (pages.some((page) => !page)) {
      toast.error(copyT("needPages"));
      return;
    }
    const unresolved = uncertain.filter((item) => !Object.prototype.hasOwnProperty.call(overrides, item.position));
    if (unresolved.length) {
      toast.error(copyT("needConfirm"));
      return;
    }
    const answers = pages.flatMap((page) => page?.detections ?? []).map((detection) => ({
      position: detection.position,
      displayIndex: detection.state === "uncertain" ? overrides[detection.position] ?? null : detection.displayIndex,
    }));
    setSubmitting(true);
    try {
      const response = await fetch(`/api/tests/paper/${test.id}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "omr", answers, reviewCount: uncertain.length }),
      });
      if (!response.ok) throw new Error("grade failed");
      pages.forEach((_, index) => cleanupPageUrl(index));
      router.push(`/tests/run/${test.id}`);
      router.refresh();
    } catch {
      toast.error(copyT("gradeError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background py-8 text-foreground" dir={isArabic ? "rtl" : "ltr"}>
      <section className="container mx-auto max-w-6xl px-4 sm:px-6">
        <Link href={backHref} className="mb-5 inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
          <ChevronRight className="size-4" />
          {copyT("back")}
        </Link>
        <div className="mb-6">
          <h1 className="text-2xl font-black sm:text-3xl">{copyT("title")}</h1>
          <p className="mt-1 text-sm font-bold text-muted-foreground">{test.title}</p>
        </div>

        {mode === "choose" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <button
              type="button"
              disabled={!omrEnabled}
              onClick={() => omrEnabled && setMode("omr")}
              className={cn(
                "group rounded-3xl border border-border bg-card p-6 text-start shadow-sm transition",
                omrEnabled ? "hover:border-brand/40 hover:bg-brand/[0.025]" : "cursor-not-allowed opacity-60",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><ScanLine className="size-6" /></div>
                {!omrEnabled && <span className="rounded-lg bg-muted px-2.5 py-1 text-[10px] font-black text-muted-foreground">{copyT("comingSoon")}</span>}
              </div>
              <h2 className="mt-5 text-xl font-black">{omrEnabled ? copyT("omr") : copyT("camera")}</h2>
              <p className="mt-2 text-sm font-bold leading-7 text-muted-foreground">{copyT("omrBody")}</p>
            </button>
            <button type="button" onClick={() => void chooseManual()} className="group rounded-3xl border border-border bg-card p-6 text-start shadow-sm transition hover:border-brand/40 hover:bg-brand/[0.025]">
              <div className="grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-700 dark:text-violet-300"><KeyRound className="size-6" /></div>
              <h2 className="mt-5 text-xl font-black">{copyT("manual")}</h2>
              <p className="mt-2 text-sm font-bold leading-7 text-muted-foreground">{copyT("manualBody")}</p>
            </button>
          </div>
        )}

        {mode === "omr" && (
          <div className="grid gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setMode("choose")} className="h-10 rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">{copyT("changeMethod")}</button>
              <button type="button" onClick={() => setHelpOpen(true)} className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">{copyT("howToUse")}</button>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <ScanLine className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-black text-foreground">{copyT("photoTipsTitle")}</h2>
                  <ul className="mt-2 grid gap-2 text-xs font-bold leading-6 text-muted-foreground sm:text-sm">
                    {photoTips.map((tip) => (
                      <li key={tip} className="flex items-start gap-2">
                        <Check className="mt-1 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pages.map((page, index) => {
                const from = isMock ? 1 : index * OMR_QUESTIONS_PER_SHEET + 1;
                const to = isMock ? test.questionCount : Math.min(test.questionCount, (index + 1) * OMR_QUESTIONS_PER_SHEET);
                const pageClear = page?.detections.filter((item) => item.state === "clear").length ?? 0;
                const pageBlank = page?.detections.filter((item) => item.state === "blank").length ?? 0;
                const pageUncertain = page?.detections.filter((item) => item.state === "uncertain").length ?? 0;
                return (
                  <article key={index} className="overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="border-b border-border p-4">
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-black">{copyT("sheet")} {n(index + 1)}</h2>
                        <span className="text-[11px] font-bold text-muted-foreground">{copyT("range")} {n(from)}–{n(to)}</span>
                      </div>
                    </div>
                    {page?.previewUrl && (
                      <div className="h-32 overflow-hidden bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element -- blob preview must remain unoptimized for OMR calibration. */}
                        <img src={page.previewUrl} alt="" className="h-full w-full object-cover" />
                      </div>
                    )}
                    <div className="p-4">
                      {page && (
                        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-[10px] font-black">
                          <span className="flex flex-col items-center justify-center rounded-lg bg-emerald-500/10 px-2 py-2 text-emerald-700 dark:text-emerald-300">
                            <span>{copyT("clear")}</span>
                            <span className="mt-0.5 text-sm">{n(pageClear)}</span>
                          </span>
                          <span className="flex flex-col items-center justify-center rounded-lg bg-muted px-2 py-2 text-muted-foreground">
                            <span>{copyT("blank")}</span>
                            <span className="mt-0.5 text-sm">{n(pageBlank)}</span>
                          </span>
                          <span className="flex flex-col items-center justify-center rounded-lg bg-amber-500/10 px-2 py-2 text-amber-700 dark:text-amber-300">
                            <span>{copyT("uncertain")}</span>
                            <span className="mt-0.5 text-sm">{n(pageUncertain)}</span>
                          </span>
                        </div>
                      )}
                      <label className={cn("flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border text-xs font-black transition hover:bg-muted", processingPage === index && "pointer-events-none opacity-60")}>
                        {processingPage === index ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                        {processingPage === index ? copyT("processing") : page ? copyT("replace") : copyT("upload")}
                        <input type="file" accept="image/*" className="hidden" onChange={(event) => void readSheet(index, event.target.files?.[0] ?? null)} />
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>

            {uncertain.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-amber-500/25 bg-card">
                <div className="border-b border-border p-4">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="size-5 text-amber-600" />
                    <div><h2 className="text-sm font-black">{copyT("confirmUncertain")}</h2><p className="mt-0.5 text-xs font-bold text-muted-foreground">{copyT("confirmBody")}</p></div>
                  </div>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  {uncertain.map((item) => (
                    <div key={item.position} className="rounded-xl border border-border bg-background p-3">
                      <p className="mb-2 text-xs font-black">{copyT("question")} {n(item.position + 1)}</p>
                      <div className="flex flex-wrap gap-2">
                        {labels.map((label, index) => (
                          <button key={label} type="button" onClick={() => setOverrides((current) => ({ ...current, [item.position]: index }))} className={cn("grid size-9 place-items-center rounded-lg border text-xs font-black", overrides[item.position] === index ? "border-brand bg-brand text-white" : "border-border hover:bg-muted")}>{label}</button>
                        ))}
                        <button type="button" onClick={() => setOverrides((current) => ({ ...current, [item.position]: null }))} className={cn("h-9 rounded-lg border px-3 text-xs font-black", Object.prototype.hasOwnProperty.call(overrides, item.position) && overrides[item.position] === null ? "border-brand bg-brand text-white" : "border-border hover:bg-muted")}>{copyT("noAnswer")}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="flex justify-end rounded-2xl border border-border bg-card p-4">
              <button type="button" disabled={submitting || processingPage !== null} onClick={() => void submitOmr()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-60">
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                {submitting ? copyT("submitting") : copyT("submitOmr")}
              </button>
            </div>
          </div>
        )}

        {mode === "manual" && (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setMode("choose")} className="h-10 rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">{copyT("changeMethod")}</button>
              <button type="button" onClick={() => setHelpOpen(true)} className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-black transition hover:bg-muted">{copyT("howToUse")}</button>
            </div>
            {keyLoading || !keyAnswers ? (
              <div className="grid min-h-64 place-items-center rounded-2xl border border-border bg-card">
                <div className="flex items-center gap-2 text-sm font-black text-muted-foreground"><Loader2 className="size-5 animate-spin" />{copyT("keyLoad")}</div>
              </div>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
                  <div><h2 className="text-sm font-black">{copyT("manual")}</h2><p className="mt-1 text-xs font-bold text-muted-foreground">{copyT("markWrong")}</p></div>
                  <span className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-black text-destructive">{copyT("wrongSelected")}: {n(wrongPositions.size)}</span>
                </div>
                <div className="grid grid-cols-4 gap-2 p-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                  {keyAnswers.map((answer) => {
                    const wrong = wrongPositions.has(answer.position);
                    return (
                      <button key={answer.position} type="button" onClick={() => setWrongPositions((current) => {
                        const next = new Set(current);
                        if (next.has(answer.position)) next.delete(answer.position);
                        else next.add(answer.position);
                        return next;
                      })} className={cn("rounded-xl border p-2 text-center transition", wrong ? "border-destructive bg-destructive/10 text-destructive" : "border-border hover:border-brand/30 hover:bg-brand/5")}>
                        <span className="block text-[10px] font-bold opacity-70">{n(answer.position + 1)}</span>
                        <span className="mt-1 block text-base font-black">{labels[answer.correctDisplayIndex]}</span>
                        {wrong && <X className="mx-auto mt-1 size-3.5" />}
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-end border-t border-border p-4">
                  <button type="button" disabled={submitting} onClick={() => void submitManual()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-60">
                    {submitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    {submitting ? copyT("submitting") : copyT("submit")}
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </section>


      {mode !== "choose" && (
        <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
          <DialogContent className="max-w-lg" dir={isArabic ? "rtl" : "ltr"} showClose closeLabel={copyT("close")}>
            <DialogHeader>
              <div className="min-w-0">
                <DialogTitle>{copyT("howToUseTitle")}</DialogTitle>
                <p className="mt-1 text-xs font-bold text-muted-foreground">{mode === "omr" ? copyT("omr") : copyT("manual")}</p>
              </div>
            </DialogHeader>
            <DialogBody>
              <ol className="grid gap-3">
                {(mode === "omr" ? omrUsageSteps : manualUsageSteps).map((step, index) => (
                  <li key={step} className="flex items-start gap-3 rounded-xl bg-muted/30 p-3 text-sm font-bold leading-7 text-foreground">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand text-xs font-black text-white tabular-nums">{n(index + 1)}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </DialogBody>
            <DialogFooter>
              <button type="button" onClick={() => setHelpOpen(false)} className="h-10 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover">{copyT("close")}</button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}


      {calibration && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" dir={isArabic ? "rtl" : "ltr"}>
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
            <div className="border-b border-border p-4 sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div><h2 className="text-lg font-black">{copyT("calibrateTitle")}</h2><p className="mt-1 text-xs font-bold leading-6 text-muted-foreground">{copyT("calibrateBody")}</p></div>
                <button type="button" onClick={closeCalibration} className="grid size-9 shrink-0 place-items-center rounded-lg border border-border hover:bg-muted"><X className="size-4" /></button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-muted/60 p-4 text-center">
              <div className="relative mx-auto inline-block max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element -- exact blob dimensions are required for click calibration. */}
                <img
                  src={calibration.previewUrl}
                  alt=""
                  className="max-h-[62vh] max-w-full cursor-crosshair select-none rounded-lg object-contain shadow-lg"
                  onClick={(event) => {
                    if (calibration.points.length >= 4) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const point = { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
                    setCalibration((current) => current ? { ...current, points: [...current.points, point] } : current);
                  }}
                />
                {calibration.points.map((point, index) => (
                  <span key={`${point.x}-${point.y}-${index}`} className="pointer-events-none absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-brand text-[10px] font-black text-white shadow-lg" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}>{index + 1}</span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <div className="flex items-center gap-3 text-xs font-black text-muted-foreground">
                <span>{copyT("selectedCorners")}: {n(calibration.points.length)}/{n(4)}</span>
                {calibration.points.length > 0 && <button type="button" onClick={() => setCalibration((current) => current ? { ...current, points: [] } : current)} className="text-brand hover:underline">{copyT("resetCorners")}</button>}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={closeCalibration} className="h-10 rounded-xl border border-border px-4 text-sm font-black hover:bg-muted">{copyT("cancel")}</button>
                <button type="button" disabled={calibration.points.length !== 4 || processingPage !== null} onClick={() => void runCalibration()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-50">
                  {processingPage !== null && <Loader2 className="size-4 animate-spin" />}{copyT("continueReading")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
