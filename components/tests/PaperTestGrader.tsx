"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Check, FileCheck2, KeyRound, Loader2, ScanLine, Upload, X } from "lucide-react";

import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { OMR_QUESTIONS_PER_SHEET, type OmrDetection, processOmrImage } from "@/components/tests/paper/omr-client";

type TestData = { id: string; title: string; status: "active" | "completed"; questionCount: number; paperGradingMethod: string | null };
type KeyAnswer = { position: number; correctDisplayIndex: number };
type PageState = { fileName: string; previewUrl: string; detections: OmrDetection[]; markerConfidence: number } | null;

type Mode = "choose" | "omr" | "manual";

export default function PaperTestGrader({ test, locale }: { test: TestData; locale: string }) {
  const router = useRouter();
  const toast = useToast();
  const isArabic = locale.toLowerCase().startsWith("ar");
  const labels = isArabic ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
  const n = (value: number) => new Intl.NumberFormat(isArabic ? "ar-SA-u-nu-arab" : "en-US").format(value);
  const copy = isArabic ? {
    back: "العودة لسجل الاختبارات", title: "تصحيح الاختبار الورقي", choose: "اختر طريقة التصحيح", chooseBody: "يمكنك قراءة ورقة التظليل تلقائيًا على جهازك أو التصحيح بنفسك باستخدام مفتاح الحل.",
    omr: "تصحيح ورقة التظليل", omrBody: "ارفع صورة واضحة لكل صفحة تظليل. المعالجة تتم داخل جهازك والصور لا تُرفع ولا تُحفظ.", manual: "التصحيح بمفتاح الحل", manualBody: "اعرض مفتاح الحل وحدد فقط الأسئلة التي أخطأت فيها.",
    privacy: "خصوصية الورقة", privacyBody: "الصور تبقى في ذاكرة هذا المتصفح أثناء التصحيح فقط. السيرفر يستقبل الإجابات النهائية ولا يستقبل صور الأوراق.",
    sheet: "ورقة التظليل", range: "الأسئلة", upload: "اختيار صورة", replace: "استبدال الصورة", processing: "جاري قراءة الورقة...", clear: "واضحة", blank: "فارغة", uncertain: "تحتاج تأكيد", markers: "ثبات الورقة", badImage: "تعذر قراءة علامات الزوايا. تأكد أن الصفحة كاملة ومصورة بالطول وبإضاءة جيدة.", portrait: "صوّر ورقة التظليل بالطول حتى يمكن قراءتها.",
    confirmUncertain: "تأكيد الإجابات المشكوك فيها", confirmBody: "اختر ما ظللته فعلًا. يمكنك اختيار «بدون إجابة».", noAnswer: "بدون إجابة", question: "السؤال", submitOmr: "اعتماد التصحيح", submit: "اعتماد النتيجة", submitting: "جاري اعتماد النتيجة...", needPages: "ارفع جميع صفحات التظليل أولًا", needConfirm: "أكد كل الإجابات المشكوك فيها أولًا", gradeError: "تعذر اعتماد التصحيح", processed: "تمت قراءة الصفحة على جهازك", keyLoad: "جاري تحميل مفتاح الحل...", keyError: "تعذر تحميل مفتاح الحل", markWrong: "اضغط على رقم السؤال لتحديده كخطأ", wrongSelected: "الأخطاء المحددة", noneWrong: "لم تحدد أي خطأ؛ سيتم احتساب جميع الإجابات صحيحة.", manualNote: "في هذا الوضع يكفي تحديد الأسئلة الخاطئة. لن يدّعي النظام معرفة الخيار الخاطئ الذي اخترته.",
  } : {
    back: "Back to test history", title: "Grade paper test", choose: "Choose grading method", chooseBody: "Read the bubble sheet locally on your device, or grade it yourself with the answer key.",
    omr: "Scan bubble sheet", omrBody: "Upload a clear photo of each answer sheet. Processing happens on your device; images are never uploaded or stored.", manual: "Grade with answer key", manualBody: "View the answer key and mark only the questions you got wrong.",
    privacy: "Sheet privacy", privacyBody: "Images stay in this browser's memory only while grading. The server receives final answers, never the sheet images.",
    sheet: "Answer sheet", range: "Questions", upload: "Choose image", replace: "Replace image", processing: "Reading sheet...", clear: "Clear", blank: "Blank", uncertain: "Needs confirmation", markers: "Sheet alignment", badImage: "Could not read the corner markers. Make sure the full portrait page is visible with good lighting.", portrait: "Capture the answer sheet in portrait orientation.",
    confirmUncertain: "Confirm uncertain answers", confirmBody: "Choose what you actually shaded, or select No answer.", noAnswer: "No answer", question: "Question", submitOmr: "Confirm grading", submit: "Confirm result", submitting: "Saving result...", needPages: "Upload all answer-sheet pages first", needConfirm: "Confirm every uncertain answer first", gradeError: "Could not save grading", processed: "Page read locally on your device", keyLoad: "Loading answer key...", keyError: "Could not load answer key", markWrong: "Tap a question number to mark it wrong", wrongSelected: "Marked wrong", noneWrong: "No mistakes selected; every answer will be counted as correct.", manualNote: "In this mode you only mark wrong questions. The platform will not claim to know which wrong option you selected.",
  };

  const [mode, setMode] = useState<Mode>("choose");
  const sheetCount = Math.max(1, Math.ceil(test.questionCount / OMR_QUESTIONS_PER_SHEET));
  const [pages, setPages] = useState<PageState[]>(() => Array.from({ length: sheetCount }, () => null));
  const [processingPage, setProcessingPage] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<number, number | null>>({});
  const [keyAnswers, setKeyAnswers] = useState<KeyAnswer[] | null>(null);
  const [keyLoading, setKeyLoading] = useState(false);
  const [wrongPositions, setWrongPositions] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const uncertain = useMemo(() => pages.flatMap((page) => page?.detections.filter((detection) => detection.state === "uncertain") ?? []), [pages]);
  const totals = useMemo(() => {
    const all = pages.flatMap((page) => page?.detections ?? []);
    return {
      clear: all.filter((item) => item.state === "clear").length,
      blank: all.filter((item) => item.state === "blank").length,
      uncertain: all.filter((item) => item.state === "uncertain").length,
    };
  }, [pages]);

  const cleanupPageUrl = (index: number) => {
    const page = pages[index];
    if (page?.previewUrl) URL.revokeObjectURL(page.previewUrl);
  };

  const readSheet = async (index: number, file: File | null) => {
    if (!file || processingPage !== null) return;
    setProcessingPage(index);
    cleanupPageUrl(index);
    try {
      const result = await processOmrImage(file, index, test.questionCount);
      const previewUrl = URL.createObjectURL(file);
      setPages((current) => current.map((page, pageIndex) => pageIndex === index ? { fileName: file.name, previewUrl, detections: result.detections, markerConfidence: result.markerConfidence } : page));
      setOverrides((current) => {
        const next = { ...current };
        for (const detection of result.detections) delete next[detection.position];
        return next;
      });
      toast.success(copy.processed);
    } catch (error) {
      console.error(error);
      toast.error((error as Error).message === "OMR_PORTRAIT_REQUIRED" ? copy.portrait : copy.badImage);
      setPages((current) => current.map((page, pageIndex) => pageIndex === index ? null : page));
    } finally {
      setProcessingPage(null);
    }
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
      toast.error(copy.keyError);
    } finally {
      setKeyLoading(false);
    }
  };

  const submitManual = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const response = await fetch(`/api/tests/paper/${test.id}/grade`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "manual_key", wrongPositions: Array.from(wrongPositions), reviewCount: 0 }),
      });
      if (!response.ok) throw new Error("grade failed");
      router.push(`/tests/run/${test.id}`);
      router.refresh();
    } catch { toast.error(copy.gradeError); } finally { setSubmitting(false); }
  };

  const submitOmr = async () => {
    if (submitting) return;
    if (pages.some((page) => !page)) { toast.error(copy.needPages); return; }
    const unresolved = uncertain.filter((item) => !Object.prototype.hasOwnProperty.call(overrides, item.position));
    if (unresolved.length) { toast.error(copy.needConfirm); return; }
    const answers = pages.flatMap((page) => page?.detections ?? []).map((detection) => ({
      position: detection.position,
      displayIndex: detection.state === "uncertain" ? overrides[detection.position] ?? null : detection.displayIndex,
    }));
    setSubmitting(true);
    try {
      const response = await fetch(`/api/tests/paper/${test.id}/grade`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method: "omr", answers, reviewCount: uncertain.length }),
      });
      if (!response.ok) throw new Error("grade failed");
      pages.forEach((_, index) => cleanupPageUrl(index));
      router.push(`/tests/run/${test.id}`);
      router.refresh();
    } catch { toast.error(copy.gradeError); } finally { setSubmitting(false); }
  };

  return (
    <main className="min-h-[calc(100vh-80px)] bg-background py-8 text-foreground" dir={isArabic ? "rtl" : "ltr"}>
      <section className="container mx-auto max-w-6xl px-4 sm:px-6">
        <Link href="/tests/training/history" className="mb-5 inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-black transition hover:bg-muted">
          <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />{copy.back}
        </Link>
        <div className="mb-6">
          <h1 className="text-2xl font-black sm:text-3xl">{copy.title}</h1>
          <p className="mt-1 text-sm font-bold text-muted-foreground">{test.title}</p>
        </div>

        {mode === "choose" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <button type="button" onClick={() => setMode("omr")} className="group rounded-3xl border border-border bg-card p-6 text-start shadow-sm transition hover:border-brand/40 hover:bg-brand/[0.025]">
              <div className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><ScanLine className="size-6" /></div>
              <h2 className="mt-5 text-xl font-black">{copy.omr}</h2><p className="mt-2 text-sm font-bold leading-7 text-muted-foreground">{copy.omrBody}</p>
            </button>
            <button type="button" onClick={() => void chooseManual()} className="group rounded-3xl border border-border bg-card p-6 text-start shadow-sm transition hover:border-brand/40 hover:bg-brand/[0.025]">
              <div className="grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-700 dark:text-violet-300"><KeyRound className="size-6" /></div>
              <h2 className="mt-5 text-xl font-black">{copy.manual}</h2><p className="mt-2 text-sm font-bold leading-7 text-muted-foreground">{copy.manualBody}</p>
            </button>
            <div className="lg:col-span-2 flex gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4 text-emerald-800 dark:text-emerald-200">
              <FileCheck2 className="mt-0.5 size-5 shrink-0" /><div><p className="text-sm font-black">{copy.privacy}</p><p className="mt-1 text-xs font-bold leading-6 opacity-85">{copy.privacyBody}</p></div>
            </div>
          </div>
        )}

        {mode === "omr" && (
          <div className="grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => setMode("choose")} className="h-10 rounded-xl border border-border px-4 text-sm font-black">{copy.choose}</button><p className="text-xs font-bold text-muted-foreground">{copy.privacyBody}</p></div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pages.map((page, index) => {
                const from = index * 100 + 1;
                const to = Math.min(test.questionCount, (index + 1) * 100);
                const pageClear = page?.detections.filter((item) => item.state === "clear").length ?? 0;
                const pageBlank = page?.detections.filter((item) => item.state === "blank").length ?? 0;
                const pageUncertain = page?.detections.filter((item) => item.state === "uncertain").length ?? 0;
                return (
                  <article key={index} className="overflow-hidden rounded-2xl border border-border bg-card">
                    <div className="border-b border-border p-4"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-black">{copy.sheet} {n(index + 1)}</h2><span className="text-[11px] font-bold text-muted-foreground">{copy.range} {n(from)}–{n(to)}</span></div></div>
                    {page?.previewUrl && <div className="h-32 overflow-hidden bg-muted"><img src={page.previewUrl} alt="" className="h-full w-full object-cover" /></div>}
                    <div className="p-4">
                      {page && <div className="mb-3 grid grid-cols-3 gap-2 text-center text-[10px] font-black"><span className="rounded-lg bg-emerald-500/10 px-2 py-2 text-emerald-700 dark:text-emerald-300">{copy.clear} {n(pageClear)}</span><span className="rounded-lg bg-muted px-2 py-2 text-muted-foreground">{copy.blank} {n(pageBlank)}</span><span className="rounded-lg bg-amber-500/10 px-2 py-2 text-amber-700 dark:text-amber-300">{copy.uncertain} {n(pageUncertain)}</span></div>}
                      <label className={cn("flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border text-xs font-black transition hover:bg-muted", processingPage === index && "pointer-events-none opacity-60")}>
                        {processingPage === index ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}{processingPage === index ? copy.processing : page ? copy.replace : copy.upload}
                        <input type="file" accept="image/*" className="hidden" onChange={(event) => void readSheet(index, event.target.files?.[0] ?? null)} />
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>

            {uncertain.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-amber-500/25 bg-card">
                <div className="border-b border-border p-4"><div className="flex items-center gap-2"><AlertTriangle className="size-5 text-amber-600" /><div><h2 className="text-sm font-black">{copy.confirmUncertain}</h2><p className="mt-0.5 text-xs font-bold text-muted-foreground">{copy.confirmBody}</p></div></div></div>
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  {uncertain.map((item) => (
                    <div key={item.position} className="rounded-xl border border-border bg-background p-3">
                      <p className="mb-2 text-xs font-black">{copy.question} {n(item.position + 1)}</p>
                      <div className="flex flex-wrap gap-2">
                        {labels.map((label, index) => <button key={label} type="button" onClick={() => setOverrides((current) => ({ ...current, [item.position]: index }))} className={cn("grid size-9 place-items-center rounded-lg border text-xs font-black", overrides[item.position] === index ? "border-brand bg-brand text-white" : "border-border hover:bg-muted")}>{label}</button>)}
                        <button type="button" onClick={() => setOverrides((current) => ({ ...current, [item.position]: null }))} className={cn("h-9 rounded-lg border px-3 text-xs font-black", Object.prototype.hasOwnProperty.call(overrides, item.position) && overrides[item.position] === null ? "border-brand bg-brand text-white" : "border-border hover:bg-muted")}>{copy.noAnswer}</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap gap-2 text-xs font-black"><span className="rounded-lg bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-300">{copy.clear}: {n(totals.clear)}</span><span className="rounded-lg bg-muted px-3 py-2 text-muted-foreground">{copy.blank}: {n(totals.blank)}</span><span className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-700 dark:text-amber-300">{copy.uncertain}: {n(totals.uncertain)}</span></div>
              <button type="button" disabled={submitting || processingPage !== null} onClick={() => void submitOmr()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-60">{submitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{submitting ? copy.submitting : copy.submitOmr}</button>
            </div>
          </div>
        )}

        {mode === "manual" && (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => setMode("choose")} className="h-10 rounded-xl border border-border px-4 text-sm font-black">{copy.choose}</button><p className="text-xs font-bold text-muted-foreground">{copy.manualNote}</p></div>
            {keyLoading || !keyAnswers ? <div className="grid min-h-64 place-items-center rounded-2xl border border-border bg-card"><div className="flex items-center gap-2 text-sm font-black text-muted-foreground"><Loader2 className="size-5 animate-spin" />{copy.keyLoad}</div></div> : (
              <section className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"><div><h2 className="text-sm font-black">{copy.manual}</h2><p className="mt-1 text-xs font-bold text-muted-foreground">{copy.markWrong}</p></div><span className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-black text-destructive">{copy.wrongSelected}: {n(wrongPositions.size)}</span></div>
                <div className="grid grid-cols-4 gap-2 p-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                  {keyAnswers.map((answer) => {
                    const wrong = wrongPositions.has(answer.position);
                    return <button key={answer.position} type="button" onClick={() => setWrongPositions((current) => { const next = new Set(current); if (next.has(answer.position)) next.delete(answer.position); else next.add(answer.position); return next; })} className={cn("rounded-xl border p-2 text-center transition", wrong ? "border-destructive bg-destructive/10 text-destructive" : "border-border hover:border-brand/30 hover:bg-brand/5")}><span className="block text-[10px] font-bold opacity-70">{n(answer.position + 1)}</span><span className="mt-1 block text-base font-black">{labels[answer.correctDisplayIndex]}</span>{wrong && <X className="mx-auto mt-1 size-3.5" />}</button>;
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4"><p className="text-xs font-bold text-muted-foreground">{wrongPositions.size ? `${copy.wrongSelected}: ${n(wrongPositions.size)}` : copy.noneWrong}</p><button type="button" disabled={submitting} onClick={() => void submitManual()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white disabled:opacity-60">{submitting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{submitting ? copy.submitting : copy.submit}</button></div>
              </section>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
