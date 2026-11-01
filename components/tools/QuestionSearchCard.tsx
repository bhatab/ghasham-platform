"use client";

import Image from "next/image";
import { Eye, EyeOff, Share2, Video } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import LatexText from "@/components/math/LatexText";
import QuestionExplanationModal from "@/components/tests/QuestionExplanationModal";
import StableButtonContent from "@/components/ui/StableButtonContent";
import ExportBrandHeader from "@/components/ui/ExportBrandHeader";
import { useToast } from "@/components/ui/Toast";

type Question = {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctOption: number;
  subject: "math" | "physics" | "chemistry" | "biology";
  curriculumName: string;
  sectionTitle: string;
  lessonTitle: string;
  imageUrl: string | null;
  hasExplanation: boolean;
  bestMatch: boolean;
};

async function waitForImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll("img"));
  await Promise.all(images.map((image) => image.complete
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      })));
  if (document.fonts?.ready) await document.fonts.ready;
}

export default function QuestionSearchCard({ question }: { question: Question }) {
  const t = useTranslations("Tools.questionSearch");
  const commonT = useTranslations("TestPrep.ui.common");
  const toast = useToast();
  const answerLabels = commonT.raw("answerLabels") as string[];
  const [revealed, setRevealed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [explanationOpen, setExplanationOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    setExporting(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const root = exportRef.current;
      if (!root) throw new Error("EXPORT_NOT_READY");
      await waitForImages(root);
      const { default: html2canvas } = await import("html2canvas-pro");
      const rect = root.getBoundingClientRect();
      const canvas = await html2canvas(root, {
        backgroundColor: "#f8fafc",
        scale: 1.6,
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 10_000,
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        scrollX: 0,
        scrollY: -window.scrollY,
      });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 0.96));
      if (!blob) throw new Error("EXPORT_FAILED");
      const file = new File([blob], `ghasham-question-${question.id}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (navigator.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await navigator.share({ files: [file], title: t("shareTitle") });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      if ((error as DOMException)?.name !== "AbortError") toast.error(t("shareError"));
    } finally {
      setExporting(false);
      setSharing(false);
    }
  };

  const subjectLabel = t(`subjects.${question.subject}`);
  return (
    <>
      <article className="rounded-2xl border border-border bg-background p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] font-bold text-muted-foreground">
            {question.bestMatch && <span className="rounded-lg bg-emerald-500/10 px-2 py-1 font-black text-emerald-700 dark:text-emerald-300">{t("bestMatch")}</span>}
            <span>{subjectLabel}</span><span>•</span><span>{question.sectionTitle}</span><span>•</span><span>{question.lessonTitle}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setRevealed((value) => !value)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[11px] font-black transition hover:bg-muted">
              {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
              {revealed ? t("hideAnswer") : t("showAnswer")}
            </button>
            <button type="button" disabled={!question.hasExplanation} onClick={() => setExplanationOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[11px] font-black transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45">
              <Video className="size-3.5" />{t("explain")}
            </button>
            <button type="button" disabled={sharing} onClick={() => void share()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[11px] font-black transition hover:bg-muted disabled:opacity-60">
              <StableButtonContent loading={sharing} loaderClassName="h-4 w-auto"><Share2 className="size-3.5" />{t("share")}</StableButtonContent>
            </button>
          </div>
        </div>

        <div className={question.imageUrl ? "grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_180px]" : ""}>
          <LatexText text={question.prompt} className="text-sm font-black leading-8 sm:text-base" />
          {question.imageUrl && <Image src={question.imageUrl} alt="" width={360} height={260} unoptimized className="max-h-36 w-full rounded-xl border border-border bg-muted/20 object-contain p-2" />}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {question.options.map((option, index) => {
            const correct = revealed && index === question.correctOption;
            return (
              <div key={index} className={correct ? "flex min-h-11 items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-sm font-bold text-emerald-800 dark:text-emerald-200" : "flex min-h-11 items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-bold"}>
                <span className={correct ? "grid size-6 shrink-0 place-items-center rounded-md bg-emerald-500/15 text-[11px] font-black text-emerald-700 dark:text-emerald-200" : "grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[11px] font-black text-muted-foreground"}>{answerLabels[index]}</span>
                <LatexText text={option} className="min-w-0 flex-1 leading-6" />
              </div>
            );
          })}
        </div>
      </article>

      {exporting && (
        <div ref={exportRef} dir="rtl" className="fixed left-[-20000px] top-0 w-[900px] bg-slate-50 p-10 text-slate-950" aria-hidden="true">
          <div className="mb-7 flex justify-center">
            <ExportBrandHeader label={t("brandName")} />
          </div>
          <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className={question.imageUrl ? "grid items-start gap-5 grid-cols-[minmax(0,1fr)_220px]" : ""}>
              <LatexText text={question.prompt} className="text-xl font-black leading-9" />
              {question.imageUrl && <Image src={question.imageUrl} alt="" width={440} height={320} unoptimized loading="eager" className="h-44 w-full rounded-2xl border border-slate-200 object-contain p-2" />}
            </div>
            <div className="mt-6 grid gap-3 grid-cols-2">
              {question.options.map((option, index) => (
                <div key={index} className="flex min-h-16 items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-start">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-xs font-black text-slate-500">{answerLabels[index]}</span>
                  <LatexText text={option} className="pt-1 text-base font-bold leading-7" />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <QuestionExplanationModal open={explanationOpen} onOpenChange={setExplanationOpen} questionId={question.id} />
    </>
  );
}
