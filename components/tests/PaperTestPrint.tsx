"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Download, Loader2 } from "lucide-react";

import { OMR_COLUMN_CENTERS, OMR_MARKER_CENTERS, OMR_OPTION_OFFSETS, OMR_QUESTIONS_PER_SHEET, OMR_ROW_GAP, OMR_ROW_START_Y } from "@/components/tests/paper/omr-client";
import { PDFDocument } from "pdf-lib";

import LatexText from "@/components/math/LatexText";

type PaperQuestion = {
  id: string;
  position: number;
  prompt: string;
  options: string[];
  imageUrl: string | null;
};

type PaperTestData = {
  id: string;
  title: string;
  questionCount: number;
  subjectNames: string[];
  studentName: string;
  createdAt: string;
  questions: PaperQuestion[];
};

const QUESTIONS_PER_PAGE = 6;
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

function safePdfName(value: string) {
  const cleaned = value.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${cleaned || "test"}.pdf`;
}


async function waitForKatex() {
  const startedAt = Date.now();
  while (!window.katex && Date.now() - startedAt < 5_000) {
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
}

async function waitForImages(container: HTMLElement) {
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(images.map((image) => {
    if (image.complete) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => resolve();
      image.addEventListener("load", done, { once: true });
      image.addEventListener("error", done, { once: true });
    });
  }));
}

export default function PaperTestPrint({
  test,
  locale,
  autoDownload = false,
}: {
  test: PaperTestData;
  locale: string;
  autoDownload?: boolean;
}) {
  const isArabic = locale.toLowerCase().startsWith("ar");
  const answerLabels = isArabic ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
  const copy = isArabic ? {
    history: "سجل الاختبارات",
    download: "تحميل PDF",
    preparing: "جاري تجهيز PDF...",
    paperTest: "اختبار ورقي",
    count: "عدد الأسئلة",
    questions: "سؤال",
    subjects: "المواد",
    multiple: "مواد متعددة",
    created: "تاريخ الإنشاء",
    createdFor: "أُنشئ لـ",
    sheet: "ورقة التظليل",
    sheetDesc: "ظلّل دائرة واحدة فقط لكل سؤال بقلم واضح. كل صفحة تستوعب ١٠٠ سؤال.",
    image: "صورة السؤال",
    logo: "غشام",
    failed: "تعذر تنزيل الملف تلقائيًا. سيتم فتح PDF في تبويب جديد.",
  } : {
    history: "Test history",
    download: "Download PDF",
    preparing: "Preparing PDF...",
    paperTest: "Paper test",
    count: "Questions",
    questions: "questions",
    subjects: "Subjects",
    multiple: "Multiple subjects",
    created: "Created",
    createdFor: "Created for",
    sheet: "Answer sheet",
    sheetDesc: "Fill exactly one bubble per question with a clear mark. Each sheet holds 100 questions.",
    image: "Question image",
    logo: "Ghasham",
    failed: "Automatic download was blocked. The PDF will open in a new tab.",
  };

  const pages = chunks(test.questions, QUESTIONS_PER_PAGE);
  const date = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(test.createdAt));

  const sheetsRootRef = useRef<HTMLDivElement>(null);
  const autoTriggeredRef = useRef(false);
  const [generating, setGenerating] = useState(false);

  const generatePdf = async () => {
    if (generating || !sheetsRootRef.current) return;
    setGenerating(true);
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      await waitForKatex();
      await waitForImages(sheetsRootRef.current);

      const { default: html2canvas } = await import("html2canvas-pro");
      const pdf = await PDFDocument.create();
      const sheets = Array.from(sheetsRootRef.current.querySelectorAll<HTMLElement>("[data-paper-sheet]"));

      for (const sheet of sheets) {
        const canvas = await html2canvas(sheet, {
          backgroundColor: "#ffffff",
          scale: 1.6,
          useCORS: true,
          allowTaint: false,
          logging: false,
          windowWidth: sheet.scrollWidth,
          windowHeight: sheet.scrollHeight,
        });

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((value) => value ? resolve(value) : reject(new Error("CANVAS_EXPORT_FAILED")), "image/jpeg", 0.94);
        });
        const image = await pdf.embedJpg(await blob.arrayBuffer());
        const page = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
        page.drawImage(image, { x: 0, y: 0, width: A4_WIDTH, height: A4_HEIGHT });
      }

      const bytes = await pdf.save();
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const pdfBlob = new Blob([buffer], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);

      const anchor = document.createElement("a");
      const supportsDownload = "download" in anchor;
      if (supportsDownload) {
        anchor.href = url;
        anchor.download = safePdfName(test.title);
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }

      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      console.error("Paper PDF generation failed", error);
      const sheet = sheetsRootRef.current?.querySelector<HTMLElement>("[data-paper-sheet]");
      if (sheet) {
        alert(copy.failed);
      }
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (!autoDownload || autoTriggeredRef.current) return;
    autoTriggeredRef.current = true;
    const timer = window.setTimeout(() => void generatePdf(), 350);
    return () => window.clearTimeout(timer);
    // generatePdf intentionally runs once for the auto-download entry route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDownload]);

  return (
    <main className="min-h-dvh bg-slate-100 py-5 text-slate-950 dark:bg-slate-950" dir={isArabic ? "rtl" : "ltr"}>
      <style>{`
        .paper-sheet { width: 210mm; min-height: 297mm; }
        .paper-question { break-inside: avoid; page-break-inside: avoid; }
        .paper-sheet .katex { direction: ltr !important; unicode-bidi: isolate !important; }
        .paper-sheet .katex-display { direction: ltr !important; text-align: start; }
      `}</style>

      <div className="sticky top-3 z-30 mx-auto mb-4 flex w-[min(210mm,calc(100%_-_24px))] items-center justify-between gap-3 rounded-2xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Link href="/tests/training/history" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black text-foreground transition hover:bg-muted">
          <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
          {copy.history}
        </Link>
        <button type="button" disabled={generating} onClick={() => void generatePdf()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-70">
          {generating ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
          {generating ? copy.preparing : copy.download}
        </button>
      </div>

      <div ref={sheetsRootRef}>
        <section data-paper-sheet className="paper-sheet mx-auto flex flex-col bg-white p-[18mm] shadow-xl">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt={copy.logo} width={180} height={84} priority className="h-20 w-auto object-contain" />
            <p className="mt-8 text-lg font-black text-slate-500">{copy.paperTest}</p>
            <h1 className="mt-3 max-w-[150mm] text-3xl font-black leading-relaxed">{test.title}</h1>
            <div className="mt-10 grid w-full max-w-[150mm] grid-cols-2 gap-3 text-start">
              <CoverStat label={copy.count} value={`${test.questionCount} ${copy.questions}`} />
              <CoverStat label={copy.subjects} value={test.subjectNames.join(isArabic ? "، " : ", ") || copy.multiple} />
            </div>
            <p className="mt-8 text-sm font-bold text-slate-500">{copy.created}: {date}</p>
          </div>
          <p className="text-center text-sm font-black text-slate-600">{copy.createdFor}: {test.studentName}</p>
        </section>

        {pages.map((pageQuestions, pageIndex) => {
          const midpoint = Math.ceil(pageQuestions.length / 2);
          const rightColumn = pageQuestions.slice(0, midpoint);
          const leftColumn = pageQuestions.slice(midpoint);
          return (
            <section data-paper-sheet key={pageIndex} className="paper-sheet mx-auto mt-5 flex flex-col bg-white px-[14mm] py-[10mm] shadow-xl">
              <PaperHeader title={test.title} isArabic={isArabic} logoLabel={copy.logo} />
              <div className="mt-5 grid flex-1 grid-cols-2 gap-x-8" dir={isArabic ? "rtl" : "ltr"}>
                <div className={isArabic ? "grid content-start gap-6 border-l border-slate-200 pl-5" : "grid content-start gap-6 border-r border-slate-200 pr-5"}>
                  {rightColumn.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
                </div>
                <div className={isArabic ? "grid content-start gap-6 pr-1" : "grid content-start gap-6 pl-1"}>
                  {leftColumn.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
                </div>
              </div>
              <PaperFooter page={pageIndex + 1} />
            </section>
          );
        })}

        {Array.from({ length: Math.max(1, Math.ceil(test.questionCount / OMR_QUESTIONS_PER_SHEET)) }).map((_, sheetIndex) => (
          <BubbleAnswerSheet
            key={`answer-sheet-${sheetIndex}`}
            testTitle={test.title}
            sheetIndex={sheetIndex}
            questionCount={test.questionCount}
            isArabic={isArabic}
            labels={answerLabels}
            title={copy.sheet}
            description={copy.sheetDesc}
            pageNumber={pages.length + sheetIndex + 1}
          />
        ))}
      </div>
    </main>
  );
}

function CoverStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-200 p-4"><p className="text-xs font-black text-slate-500">{label}</p><p className="mt-1 text-base font-black text-slate-900">{value}</p></div>;
}

function PaperHeader({ title, isArabic, logoLabel }: { title: string; isArabic: boolean; logoLabel: string }) {
  return (
    <header className="flex h-12 items-center justify-between gap-5 border-b border-slate-300 pb-3" dir={isArabic ? "rtl" : "ltr"}>
      <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt={logoLabel} width={90} height={42} className="h-9 w-auto object-contain" />
      <p className="max-w-[120mm] truncate text-sm font-black text-slate-700">{title}</p>
    </header>
  );
}

function PaperFooter({ page }: { page: number }) {
  return <footer className="mt-5 border-t border-slate-200 pt-3 text-center text-xs font-black text-slate-400">{page}</footer>;
}

function PrintedQuestion({ question, answerLabels, imageLabel }: { question: PaperQuestion; answerLabels: string[]; imageLabel: string }) {
  return (
    <article className="paper-question text-sm">
      <div className="flex items-start gap-2 font-black leading-7">
        <span className="shrink-0">{question.position + 1}.</span>
        <LatexText text={question.prompt} />
      </div>
      {question.imageUrl && <Image src={question.imageUrl} alt={`${imageLabel} ${question.position + 1}`} width={280} height={180} unoptimized className="mx-auto mt-2 max-h-24 w-auto max-w-full object-contain" />}
      <div className="mt-3 grid gap-2">
        {question.options.map((option, index) => (
          <div key={index} className="flex items-start gap-2 leading-6">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border border-slate-400 text-[11px] font-black">{answerLabels[index]}</span>
            <LatexText text={option} className="pt-0.5 font-bold" />
          </div>
        ))}
      </div>
    </article>
  );
}

function BubbleAnswerSheet({
  testTitle, sheetIndex, questionCount, isArabic, labels, title, description, pageNumber,
}: {
  testTitle: string; sheetIndex: number; questionCount: number; isArabic: boolean; labels: string[]; title: string; description: string; pageNumber: number;
}) {
  const start = sheetIndex * OMR_QUESTIONS_PER_SHEET;
  const localCount = Math.max(0, Math.min(OMR_QUESTIONS_PER_SHEET, questionCount - start));
  const pctX = (value: number) => `${(value / 1000) * 100}%`;
  const pctY = (value: number) => `${(value / 1414) * 100}%`;
  return (
    <section data-paper-sheet className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl" dir="ltr">
      {OMR_MARKER_CENTERS.map(([x, y], index) => (
        <span key={index} aria-hidden className="absolute z-10 block bg-black" style={{ left: pctX(x), top: pctY(y), width: "7.4mm", height: "7.4mm", transform: "translate(-50%, -50%)" }} />
      ))}
      <div className="absolute left-1/2 top-[5.2%] w-[70%] -translate-x-1/2 text-center" dir={isArabic ? "rtl" : "ltr"}>
        <p className="text-[15px] font-black text-slate-950">{title} {sheetIndex + 1}</p>
        <p className="mt-1 truncate text-[9px] font-bold text-slate-600">{testTitle}</p>
        <p className="mt-1 text-[8px] font-bold text-slate-500">{description}</p>
      </div>
      {Array.from({ length: localCount }).map((_, local) => {
        const column = Math.floor(local / 25);
        const row = local % 25;
        const cy = OMR_ROW_START_Y + row * OMR_ROW_GAP;
        const globalPosition = start + local;
        const center = OMR_COLUMN_CENTERS[column]!;
        return (
          <div key={globalPosition}>
            <span className="absolute w-[8mm] -translate-x-full -translate-y-1/2 pe-1 text-end text-[8px] font-black tabular-nums text-slate-950" style={{ left: pctX(center - 72), top: pctY(cy) }}>{globalPosition + 1}</span>
            {OMR_OPTION_OFFSETS.map((offset, optionIndex) => (
              <span key={optionIndex}>
                <span aria-hidden className="absolute size-[4.8mm] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.2px] border-black bg-white" style={{ left: pctX(center + offset), top: pctY(cy) }} />
                <span className="absolute -translate-x-1/2 text-[5.5px] font-black text-black" style={{ left: pctX(center + offset), top: pctY(cy + 15) }}>{labels[optionIndex]}</span>
              </span>
            ))}
          </div>
        );
      })}
      <div className="absolute bottom-[3.2%] left-1/2 -translate-x-1/2 text-[7px] font-bold text-slate-400">{pageNumber}</div>
    </section>
  );
}
