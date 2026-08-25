"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Download, ExternalLink, LoaderCircle } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { PDFDocument } from "pdf-lib";

import {
  buildOmrQrPayload,
  OMR_ARUCO_MARKER_IDS,
  OMR_COLUMN_CENTERS,
  OMR_MARKER_CENTERS,
  OMR_OPTION_OFFSETS,
  OMR_QUESTIONS_PER_SHEET,
  OMR_ROW_GAP,
  OMR_ROW_START_Y,
} from "@/components/tests/paper/omr-client";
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

type QuestionPage = {
  first: PaperQuestion[];
  second: PaperQuestion[];
};

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MAX_COLUMN_QUESTIONS = 4;
const COLUMN_HEIGHT_BUDGET = 760;

function estimateQuestionHeight(question: PaperQuestion) {
  const promptLines = Math.max(1, Math.ceil(question.prompt.trim().length / 54));
  const optionLines = question.options.reduce((sum, option) => sum + Math.max(1, Math.ceil(option.trim().length / 38)), 0);
  const imageHeight = question.imageUrl ? 105 : 0;
  return 50 + promptLines * 22 + optionLines * 18 + imageHeight;
}

function paginateQuestions(questions: PaperQuestion[]): QuestionPage[] {
  const pages: QuestionPage[] = [];
  let first: PaperQuestion[] = [];
  let second: PaperQuestion[] = [];
  let firstHeight = 0;
  let secondHeight = 0;
  let column: 0 | 1 = 0;

  const flush = () => {
    if (!first.length && !second.length) return;
    pages.push({ first, second });
    first = [];
    second = [];
    firstHeight = 0;
    secondHeight = 0;
    column = 0;
  };

  for (const question of questions) {
    const estimated = Math.min(COLUMN_HEIGHT_BUDGET, estimateQuestionHeight(question));
    const target = column === 0 ? first : second;
    const used = column === 0 ? firstHeight : secondHeight;
    const cannotFit = target.length >= MAX_COLUMN_QUESTIONS || (target.length > 0 && used + estimated > COLUMN_HEIGHT_BUDGET);

    if (cannotFit && column === 0) column = 1;
    else if (cannotFit) flush();

    if (column === 0) {
      first.push(question);
      firstHeight += estimated;
    } else {
      second.push(question);
      secondHeight += estimated;
    }
  }

  flush();
  return pages;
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

function canvasToBlob(canvas: HTMLCanvasElement, type: "image/jpeg" | "image/png", quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("CANVAS_EXPORT_FAILED")), type, quality);
  });
}

export default function PaperTestPrint({
  test,
  locale,
  renderOnly = false,
  autoDownload = false,
}: {
  test: PaperTestData;
  locale: string;
  renderOnly?: boolean;
  autoDownload?: boolean;
}) {
  const isArabic = locale.toLowerCase().startsWith("ar");
  const answerLabels = isArabic ? ["أ", "ب", "ج", "د"] : ["A", "B", "C", "D"];
  const copy = isArabic ? {
    history: "سجل الاختبارات",
    download: "تحميل PDF",
    openPdf: "فتح PDF",
    preparing: "جاري التجهيز",
    paperTest: "اختبار ورقي",
    count: "عدد الأسئلة",
    questions: "سؤال",
    subjects: "المواد",
    multiple: "مواد متعددة",
    created: "تاريخ الإنشاء",
    createdFor: "أُنشئ لـ",
    sheet: "ورقة التظليل",
    sheetDesc: "ظلّل دائرة واحدة فقط لكل سؤال بقلم واضح.",
    image: "صورة السؤال",
    logo: "غشام",
    failed: "تعذر تجهيز ملف PDF. حاول مرة أخرى.",
  } : {
    history: "Test history",
    download: "Download PDF",
    openPdf: "Open PDF",
    preparing: "Preparing",
    paperTest: "Paper test",
    count: "Questions",
    questions: "questions",
    subjects: "Subjects",
    multiple: "Multiple subjects",
    created: "Created",
    createdFor: "Created for",
    sheet: "Answer sheet",
    sheetDesc: "Fill exactly one bubble per question with a clear mark.",
    image: "Question image",
    logo: "Ghasham",
    failed: "Could not generate the PDF. Please try again.",
  };

  const pages = useMemo(() => paginateQuestions(test.questions), [test.questions]);
  const sheetCount = Math.max(1, Math.ceil(test.questionCount / OMR_QUESTIONS_PER_SHEET));
  const totalPdfPages = 1 + pages.length + sheetCount;
  const date = new Intl.DateTimeFormat(isArabic ? "ar-SA-u-ca-gregory" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(test.createdAt));

  const documentRef = useRef<HTMLDivElement>(null);
  const autoStarted = useRef(false);
  const cachedPdf = useRef<Blob | null>(null);
  const [pdfBusy, setPdfBusy] = useState<"download" | "open" | null>(null);
  const [progress, setProgress] = useState(0);

  async function buildPdfBlob() {
    if (cachedPdf.current) return cachedPdf.current;
    const root = documentRef.current;
    if (!root) throw new Error("PAPER_DOCUMENT_MISSING");

    if (document.fonts?.ready) await document.fonts.ready;
    await waitForKatex();
    await waitForImages(root);

    const { default: html2canvas } = await import("html2canvas-pro");
    const pdf = await PDFDocument.create();
    const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-paper-sheet]"));

    for (let index = 0; index < sheets.length; index += 1) {
      const sheet = sheets[index]!;
      const isOmr = sheet.dataset.paperKind === "omr";
      const rect = sheet.getBoundingClientRect();
      const scale = isOmr ? 2.05 : sheets.length > 24 ? 1.25 : 1.4;

      const canvas = await html2canvas(sheet, {
        backgroundColor: "#ffffff",
        scale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        scrollX: 0,
        scrollY: -window.scrollY,
        windowWidth: document.documentElement.clientWidth,
        windowHeight: document.documentElement.clientHeight,
        onclone: (clonedDocument) => {
          clonedDocument.documentElement.style.background = "#ffffff";
          clonedDocument.body.style.background = "#ffffff";
          const clonedSheet = clonedDocument.querySelector<HTMLElement>(`[data-paper-capture-id="${sheet.dataset.paperCaptureId}"]`);
          if (clonedSheet) {
            clonedSheet.style.boxShadow = "none";
            clonedSheet.style.margin = "0";
          }
        },
      });

      const blob = isOmr
        ? await canvasToBlob(canvas, "image/png")
        : await canvasToBlob(canvas, "image/jpeg", 0.9);
      const bytes = await blob.arrayBuffer();
      const image = isOmr ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      const page = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
      page.drawImage(image, { x: 0, y: 0, width: A4_WIDTH, height: A4_HEIGHT });

      canvas.width = 1;
      canvas.height = 1;
      setProgress(index + 1);
      if (index % 3 === 2) await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/pdf" });
    cachedPdf.current = blob;
    return blob;
  }

  async function runPdf(mode: "download" | "open") {
    if (pdfBusy) return;
    setPdfBusy(mode);
    setProgress(0);
    try {
      const blob = await buildPdfBlob();
      const url = URL.createObjectURL(blob);
      if (mode === "open") {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = safePdfName(test.title);
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      console.error("Paper PDF generation failed", error);
      window.alert(copy.failed);
    } finally {
      setPdfBusy(null);
      setProgress(0);
    }
  }

  useEffect(() => {
    cachedPdf.current = null;
  }, [test.id, test.title, test.questionCount]);

  useEffect(() => {
    if (!autoDownload || autoStarted.current) return;
    autoStarted.current = true;
    const timer = window.setTimeout(() => void runPdf("download"), 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoDownload]);

  const busyLabel = pdfBusy ? `${copy.preparing} ${progress}/${totalPdfPages}` : null;

  return (
    <main className={renderOnly ? "min-h-dvh bg-white p-0 text-slate-950" : "min-h-dvh bg-slate-100 py-5 text-slate-950 dark:bg-slate-950"} dir={isArabic ? "rtl" : "ltr"}>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        .paper-sheet { width: 210mm; height: 297mm; min-height: 297mm; max-height: 297mm; box-sizing: border-box; overflow: hidden; contain: layout paint; }
        .paper-question { break-inside: avoid; page-break-inside: avoid; }
        .paper-sheet .katex { direction: ltr !important; unicode-bidi: isolate !important; }
        .paper-sheet .katex-display { direction: ltr !important; text-align: start; }
      `}</style>

      {!renderOnly && (
        <div className="paper-controls sticky top-3 z-30 mx-auto mb-4 flex w-[min(210mm,calc(100%_-_24px))] items-center justify-between gap-3 rounded-2xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur">
          <Link href="/tests/training/history" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black text-foreground transition hover:bg-muted">
            <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
            {copy.history}
          </Link>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void runPdf("open")} disabled={pdfBusy !== null} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black text-foreground transition hover:bg-muted disabled:cursor-wait disabled:opacity-60">
              {pdfBusy === "open" ? <LoaderCircle className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
              {pdfBusy === "open" ? busyLabel : copy.openPdf}
            </button>
            <button type="button" onClick={() => void runPdf("download")} disabled={pdfBusy !== null} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-60">
              {pdfBusy === "download" ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
              {pdfBusy === "download" ? busyLabel : copy.download}
            </button>
          </div>
        </div>
      )}

      <div ref={documentRef} data-paper-document>
        <section data-paper-sheet data-paper-kind="cover" data-paper-capture-id="cover" className="paper-sheet mx-auto flex flex-col bg-white p-[18mm] shadow-xl">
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

        {pages.map((page, pageIndex) => (
          <section
            data-paper-sheet
            data-paper-kind="questions"
            data-paper-capture-id={`questions-${pageIndex}`}
            key={pageIndex}
            className="paper-sheet mx-auto mt-5 flex flex-col bg-white px-[14mm] py-[10mm] shadow-xl"
          >
            <PaperHeader title={test.title} isArabic={isArabic} logoLabel={copy.logo} />
            <div className="mt-4 grid min-h-0 flex-1 grid-cols-2 gap-x-7" dir={isArabic ? "rtl" : "ltr"}>
              <div className={isArabic ? "grid content-start gap-4 border-l border-slate-200 pl-5" : "grid content-start gap-4 border-r border-slate-200 pr-5"}>
                {page.first.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
              </div>
              <div className={isArabic ? "grid content-start gap-4 pr-1" : "grid content-start gap-4 pl-1"}>
                {page.second.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copy.image} />)}
              </div>
            </div>
            <PaperFooter page={pageIndex + 1} />
          </section>
        ))}

        {Array.from({ length: sheetCount }).map((_, sheetIndex) => (
          <BubbleAnswerSheet
            key={`answer-sheet-${sheetIndex}`}
            testId={test.id}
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
  return <footer className="mt-3 border-t border-slate-200 pt-2 text-center text-xs font-black text-slate-400">{page}</footer>;
}

function PrintedQuestion({ question, answerLabels, imageLabel }: { question: PaperQuestion; answerLabels: string[]; imageLabel: string }) {
  return (
    <article className="paper-question text-[13px]">
      <div className="flex items-start gap-2 font-black leading-6">
        <span className="shrink-0">{question.position + 1}.</span>
        <LatexText text={question.prompt} />
      </div>
      {question.imageUrl && <Image src={question.imageUrl} alt={`${imageLabel} ${question.position + 1}`} width={280} height={180} unoptimized className="mx-auto mt-1.5 max-h-20 w-auto max-w-full object-contain" />}
      <div className="mt-2 grid gap-1.5">
        {question.options.map((option, index) => (
          <div key={index} className="flex items-start gap-2 leading-5">
            <span className="grid size-5 shrink-0 place-items-center rounded-full border border-slate-400 text-[10px] font-black">{answerLabels[index]}</span>
            <LatexText text={option} className="pt-px font-bold" />
          </div>
        ))}
      </div>
    </article>
  );
}

function BubbleAnswerSheet({
  testId, testTitle, sheetIndex, questionCount, isArabic, labels, title, description, pageNumber,
}: {
  testId: string; testTitle: string; sheetIndex: number; questionCount: number; isArabic: boolean; labels: string[]; title: string; description: string; pageNumber: number;
}) {
  const start = sheetIndex * OMR_QUESTIONS_PER_SHEET;
  const localCount = Math.max(0, Math.min(OMR_QUESTIONS_PER_SHEET, questionCount - start));
  const end = start + localCount;
  const pctX = (value: number) => `${(value / 1000) * 100}%`;
  const pctY = (value: number) => `${(value / 1414) * 100}%`;

  return (
    <section
      data-paper-sheet
      data-paper-kind="omr"
      data-paper-capture-id={`omr-${sheetIndex}`}
      className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl"
      dir="ltr"
    >
      {OMR_MARKER_CENTERS.map(([x, y], index) => (
        <img
          key={OMR_ARUCO_MARKER_IDS[index]}
          src={`/omr/aruco-${OMR_ARUCO_MARKER_IDS[index]}.svg`}
          alt=""
          aria-hidden
          className="absolute z-20 block bg-white object-contain"
          style={{ left: pctX(x), top: pctY(y), width: "11mm", height: "11mm", transform: "translate(-50%, -50%)" }}
        />
      ))}

      <div className="absolute left-1/2 top-[2.1%] -translate-x-1/2">
        <Image src="https://ghasham1.cc/assets/logo-Chx_waP3.avif" alt="Ghasham" width={88} height={40} className="h-8 w-auto object-contain" />
      </div>

      <div className="absolute left-1/2 top-[5.25%] w-[64%] -translate-x-1/2 text-center" dir={isArabic ? "rtl" : "ltr"}>
        <p className="text-[14px] font-black leading-none text-slate-950">{title} {sheetIndex + 1}</p>
        <p className="mt-1 truncate text-[8px] font-bold leading-none text-slate-600">{testTitle}</p>
      </div>

      <div className="absolute left-1/2 top-[8.25%] -translate-x-1/2 rounded-[2mm] border border-slate-200 bg-white p-[1mm]">
        <QRCodeSVG
          value={buildOmrQrPayload(testId, sheetIndex, questionCount)}
          size={64}
          level="Q"
          bgColor="#ffffff"
          fgColor="#000000"
          marginSize={3}
        />
      </div>

      <div className="absolute left-1/2 top-[16.25%] flex w-[72%] -translate-x-1/2 items-center justify-center gap-2 text-center" dir={isArabic ? "rtl" : "ltr"}>
        <p className="whitespace-nowrap text-[7.5px] font-bold leading-none text-slate-500">{description}</p>
        <span className="text-[7px] font-black text-slate-300">•</span>
        <p className="whitespace-nowrap text-[7px] font-black leading-none text-slate-400">{start + 1}–{end}</p>
      </div>

      {OMR_COLUMN_CENTERS.map((center, columnIndex) => (
        <div key={`labels-${columnIndex}`}>
          {OMR_OPTION_OFFSETS.map((offset, optionIndex) => (
            <span
              key={optionIndex}
              className="absolute -translate-x-1/2 text-[6px] font-black leading-none text-black"
              style={{ left: pctX(center + offset), top: pctY(OMR_ROW_START_Y - 28) }}
            >
              {labels[optionIndex]}
            </span>
          ))}
        </div>
      ))}

      {Array.from({ length: localCount }).map((_, local) => {
        const column = Math.floor(local / 25);
        const row = local % 25;
        const cy = OMR_ROW_START_Y + row * OMR_ROW_GAP;
        const globalPosition = start + local;
        const center = OMR_COLUMN_CENTERS[column]!;
        return (
          <div key={globalPosition}>
            <span className="absolute w-[8mm] -translate-x-full -translate-y-1/2 pe-1 text-end text-[8px] font-black tabular-nums leading-none text-slate-950" style={{ left: pctX(center - 66), top: pctY(cy) }}>{globalPosition + 1}</span>
            {OMR_OPTION_OFFSETS.map((offset, optionIndex) => (
              <span
                key={optionIndex}
                aria-hidden
                className="absolute size-[4.6mm] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.3px] border-black bg-white"
                style={{ left: pctX(center + offset), top: pctY(cy) }}
              />
            ))}
          </div>
        );
      })}

      <div className="absolute bottom-[2.2%] left-1/2 -translate-x-1/2 text-[7px] font-bold text-slate-400">{pageNumber}</div>
    </section>
  );
}
