"use client";

// Server PDF renderer opens this page with ?serverPdf=1.
// The route hides .paper-controls before page.pdf(); user viewport is irrelevant.

import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Download, LoaderCircle } from "lucide-react";
import { PDFDocument } from "pdf-lib";

import {
  getOmrColumnCenter,
  encodeOmrPaperCode,
  OMR_ARUCO_MARKER_IDS,
  OMR_CODE_CELL_GAP,
  OMR_CODE_CELL_START_X,
  OMR_CODE_CELL_Y,
  OMR_MOCK_W6_CODE_CELL_Y,
  OMR_MARKER_CENTERS,
  OMR_OPTION_OFFSETS,
  OMR_QUESTIONS_PER_SHEET,
  OMR_ROW_GAP,
  OMR_ROW_START_Y,
} from "@/components/tests/paper/omr-client";
import { useTranslations } from "next-intl";
import LatexText from "@/components/math/LatexText";
import { MOCK_TEST_DURATION_SECONDS, MOCK_TEST_SECTION_COUNT, MOCK_TEST_SECTION_QUESTIONS } from "@/features/test-prep/model/mock-test-contract";
import { formatList, getDateLocale, isArabicLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";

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
  paperCode: number;
  generationMode: string;
  durationSeconds: number | null;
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

const markerRasterCache = new Map<string, string>();

async function rasterizeMarkerForCapture(source: string) {
  const absolute = new URL(source, window.location.href).toString();
  const cached = markerRasterCache.get(absolute);
  if (cached) return cached;

  const response = await fetch(absolute, { cache: "force-cache" });
  if (!response.ok) throw new Error(`OMR_MARKER_LOAD_FAILED:${response.status}`);
  const svgText = await response.text();
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new window.Image();
    image.decoding = "sync";
    const loaded = new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("OMR_MARKER_DECODE_FAILED"));
    });
    image.src = objectUrl;
    await loaded;

    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("OMR_MARKER_CANVAS_FAILED");
    context.imageSmoothingEnabled = false;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    canvas.width = 1;
    canvas.height = 1;
    markerRasterCache.set(absolute, dataUrl);
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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
  const isArabic = isArabicLocale(locale);
  const commonT = useTranslations("TestPrep.ui.common");
  const copyT = useTranslations("TestPrep.ui.paperPrint");
  const answerLabels = commonT.raw("answerLabels") as string[];

  const isMock = test.generationMode === "mock";
  const pages = useMemo(() => paginateQuestions(test.questions), [test.questions]);
  const mockSections = useMemo(() => {
    let pageNumber = 0;
    return Array.from({ length: MOCK_TEST_SECTION_COUNT }, (_, sectionIndex) => ({
      sectionIndex,
      pages: paginateQuestions(test.questions.slice(
        sectionIndex * MOCK_TEST_SECTION_QUESTIONS,
        (sectionIndex + 1) * MOCK_TEST_SECTION_QUESTIONS,
      )).map((page) => ({
        ...page,
        pageNumber: ++pageNumber,
      })),
    }));
  }, [test.questions]);
  const mockQuestionPageCount = mockSections.reduce((sum, section) => sum + section.pages.length, 0);
  const sheetCount = Math.max(1, Math.ceil(test.questionCount / OMR_QUESTIONS_PER_SHEET));
  const totalPdfPages = isMock ? 1 + 4 + MOCK_TEST_SECTION_COUNT + mockQuestionPageCount : 1 + pages.length + sheetCount;
  const date = new Intl.DateTimeFormat(getDateLocale(locale), {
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

    // html2canvas can intermittently omit SVG files used by the ArUco markers.
    // Rasterize only those four markers in-memory before capture; the visible
    // document is restored immediately after the PDF has been generated.
    const markerImages = Array.from(root.querySelectorAll<HTMLImageElement>("img[data-omr-marker]"));
    const markerOriginalSources = new Map<HTMLImageElement, string>();
    await Promise.all(markerImages.map(async (image) => {
      const source = image.getAttribute("src");
      if (!source) return;
      markerOriginalSources.set(image, source);
      image.src = await rasterizeMarkerForCapture(source);
    }));
    await waitForImages(root);

    const { default: html2canvas } = await import("html2canvas-pro");
    const pdf = await PDFDocument.create();
    const sheets = Array.from(root.querySelectorAll<HTMLElement>("[data-paper-sheet]"));

    try {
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
        imageTimeout: 15_000,
        removeContainer: true,
        foreignObjectRendering: false,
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
    } finally {
      markerOriginalSources.forEach((source, image) => {
        image.src = source;
      });
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/pdf" });
    cachedPdf.current = blob;
    return blob;
  }

  function isMobilePdfTarget() {
    return (
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      window.matchMedia("(max-width: 767px)").matches
    );
  }

  async function trySharePdf(blob: Blob) {
    if (
      !isMobilePdfTarget() ||
      typeof navigator.share !== "function"
    ) {
      return false;
    }

    const file = new File(
      [blob],
      safePdfName(test.title),
      { type: "application/pdf" },
    );

    if (
      typeof navigator.canShare === "function" &&
      !navigator.canShare({ files: [file] })
    ) {
      return false;
    }

    try {
      await navigator.share({
        files: [file],
        title: test.title,
      });
      return true;
    } catch (error) {
      if (
        error instanceof DOMException &&
        error.name === "AbortError"
      ) {
        // The user intentionally closed the native share sheet.
        return true;
      }

      return false;
    }
  }

  async function runPdf(
    mode: "download" | "open",
    allowNativeShare = false,
  ) {
    if (pdfBusy) return;

    // Keep the old generator referenced only so the existing large
    // component can be migrated safely without changing unrelated print UI.
    // It is never executed by the new server-PDF path.
    void buildPdfBlob;

    setPdfBusy(mode);
    setProgress(15);

    try {
      const response = await fetch(
        `/api/tests/paper/${encodeURIComponent(test.id)}/pdf`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      setProgress(75);

      if (!response.ok) {
        throw new Error(
          `PAPER_PDF_HTTP_${response.status}`,
        );
      }

      const blob =
        await response.blob();

      setProgress(100);

      if (
        mode === "download" &&
        allowNativeShare &&
        await trySharePdf(blob)
      ) {
        return;
      }

      const url =
        URL.createObjectURL(blob);

      if (
        mode === "open" ||
        isMobilePdfTarget()
      ) {
        window.location.assign(url);
      } else {
        const anchor =
          document.createElement("a");

        anchor.href = url;
        anchor.download =
          safePdfName(test.title);
        anchor.style.display = "none";

        document.body.appendChild(
          anchor,
        );
        anchor.click();
        anchor.remove();
      }

      window.setTimeout(
        () =>
          URL.revokeObjectURL(url),
        isMobilePdfTarget()
          ? 300_000
          : 60_000,
      );
    } catch (error) {
      console.error(
        "Server paper PDF download failed",
        error,
      );

      window.alert(copyT("failed"));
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

  const busyLabel = pdfBusy ? `${copyT("preparing")} ${progress}/${totalPdfPages}` : null;

  return (
    <main className={renderOnly ? "min-h-dvh bg-white p-0 text-slate-950" : "min-h-dvh bg-slate-100 py-5 text-slate-950 dark:bg-slate-950"} dir={isArabic ? "rtl" : "ltr"}>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        .paper-sheet { width: 210mm; height: 296.5mm; min-height: 296.5mm; max-height: 296.5mm; box-sizing: border-box; overflow: hidden; isolation: isolate; }
        .paper-question { break-inside: avoid; page-break-inside: avoid; }
        .paper-sheet .katex { direction: ltr !important; unicode-bidi: isolate !important; }
        .paper-sheet .katex-display { direction: ltr !important; text-align: start; }
        .paper-document-preview { -webkit-overflow-scrolling: touch; }
      `}</style>

      {!renderOnly && (
        <div className="paper-controls sticky top-2 z-30 mx-auto mb-4 flex w-[min(210mm,calc(100%_-_16px))] flex-col gap-2 rounded-2xl border border-border bg-background/95 p-2.5 shadow-lg backdrop-blur sm:top-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-3">
          <Link href={isMock ? "/tests/mock" : "/tests/training/history"} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-black text-foreground transition hover:bg-muted sm:w-auto">
            <ArrowRight className="size-4 rtl:rotate-0 ltr:rotate-180" />
            {copyT("history")}
          </Link>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button type="button" onClick={() => void runPdf("download", true)} disabled={pdfBusy !== null} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-60 sm:w-auto">
              {pdfBusy === "download" ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
              {pdfBusy === "download" ? busyLabel : copyT("download")}
            </button>
          </div>
        </div>
      )}

      <div
        ref={documentRef}
        data-paper-document
        className="paper-document-preview w-full overflow-x-hidden overscroll-x-contain px-0 pb-0 sm:px-0"
      >
        <section data-paper-sheet data-paper-kind="cover" data-paper-capture-id="cover" className="paper-sheet relative mx-auto flex flex-col bg-white p-0 shadow-xl">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Image src="/brand/logo.svg" alt={copyT("logo")} width={180} height={84} priority className="h-20 w-auto object-contain" />
            <p className="mt-8 text-lg font-black text-slate-500">{copyT(isMock ? "mockPaperTest" : "paperTest")}</p>
            <h1 className="mt-3 max-w-[150mm] text-3xl font-black leading-relaxed">{test.title}</h1>
            <div className="mt-10 grid w-full max-w-[150mm] grid-cols-2 gap-3 text-start">
              <CoverStat label={copyT("count")} value={`${test.questionCount} ${copyT("questions")}`} />
              {isMock ? (
                <CoverStat label={copyT("duration")} value={`${Math.round((test.durationSeconds ?? MOCK_TEST_DURATION_SECONDS) / 60)} ${copyT("minutes")}`} />
              ) : (
                <CoverStat label={copyT("subjects")} value={formatList(test.subjectNames, locale) || copyT("multiple")} />
              )}
            </div>
            <p className="mt-8 text-sm font-bold text-slate-500">{copyT("created")}: {date}</p>
          </div>
          <p className="absolute inset-x-[18mm] bottom-[18mm] text-center text-sm font-black text-slate-600">{copyT("createdFor")}: {test.studentName}</p>
        </section>

        {isMock ? (
          <>
            {[3, 4, 5].map((asset) => (
              <MockAssetPage key={`mock-static-${asset}`} src={`/test-paper/mock/w${asset}.jpeg`} captureId={`mock-w${asset}`} />
            ))}
            <MockW6AnswerSheet paperCode={test.paperCode} />

            {mockSections.map((section) => (
              <Fragment key={`mock-section-${section.sectionIndex}`}>
                <MockAssetPage
                  src={`/test-paper/mock/${section.sectionIndex + 1}c.jpg`}
                  captureId={`mock-section-cover-${section.sectionIndex + 1}`}
                />
                {section.pages.map((page) => (
                  <section
                    data-paper-sheet
                    data-paper-kind="questions"
                    data-paper-capture-id={`mock-questions-${section.sectionIndex + 1}-${page.pageNumber}`}
                    key={`mock-questions-${section.sectionIndex + 1}-${page.pageNumber}`}
                    className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl"
                  >
                    <Image
                      src={`/test-paper/mock/${section.sectionIndex + 1}t.jpg`}
                      alt=""
                      fill
                      sizes="210mm"
                      priority={section.sectionIndex === 0}
                      className="pointer-events-none absolute inset-0 z-0 h-full w-full object-fill"
                    />
                    <div className="absolute inset-x-[8mm] bottom-[16mm] top-[31mm] z-10 grid grid-cols-2 gap-x-[9mm]" dir={isArabic ? "rtl" : "ltr"}>
                      <div className="grid content-start gap-3 overflow-hidden">
                        {page.first.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copyT("image")} />)}
                      </div>
                      <div className="grid content-start gap-3 overflow-hidden">
                        {page.second.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copyT("image")} />)}
                      </div>
                    </div>
                    <MockPageNumber page={page.pageNumber} />
                    <PaperWatermark />
                  </section>
                ))}
              </Fragment>
            ))}
          </>
        ) : (
          <>
            {pages.map((page, pageIndex) => (
              <section
                data-paper-sheet
                data-paper-kind="questions"
                data-paper-capture-id={`questions-${pageIndex}`}
                key={pageIndex}
                className="paper-sheet relative mx-auto mt-5 flex flex-col bg-white px-[14mm] py-[10mm] shadow-xl"
              >
                <PaperHeader title={test.title} isArabic={isArabic} logoLabel={copyT("logo")} />
                <div className="mt-4 grid min-h-0 flex-1 grid-cols-2 gap-x-7" dir={isArabic ? "rtl" : "ltr"}>
                  <div className={isArabic ? "grid content-start gap-4 border-l border-slate-200 pl-5" : "grid content-start gap-4 border-r border-slate-200 pr-5"}>
                    {page.first.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copyT("image")} />)}
                  </div>
                  <div className={isArabic ? "grid content-start gap-4 pr-1" : "grid content-start gap-4 pl-1"}>
                    {page.second.map((question) => <PrintedQuestion key={question.id} question={question} answerLabels={answerLabels} imageLabel={copyT("image")} />)}
                  </div>
                </div>
                <PaperFooter page={pageIndex + 1} />
                <PaperWatermark />
              </section>
            ))}

            {Array.from({ length: sheetCount }).map((_, sheetIndex) => (
              <BubbleAnswerSheet
                key={`answer-sheet-${sheetIndex}`}
                paperCode={test.paperCode}
                testTitle={test.title}
                sheetIndex={sheetIndex}
                questionCount={test.questionCount}
                isArabic={isArabic}
                labels={answerLabels}
                title={copyT("sheet")}
                description={copyT("sheetDesc")}
              />
            ))}
          </>
        )}
      </div>
    </main>
  );
}

function MockW6AnswerSheet({ paperCode }: { paperCode: number }) {
  const pctX = (value: number) => `${(value / 1000) * 100}%`;
  const pctY = (value: number) => `${(value / 1414) * 100}%`;
  const encodedPaperCode = encodeOmrPaperCode(paperCode, 0);

  return (
    <section
      data-paper-sheet
      data-paper-kind="mock-w6-omr"
      data-paper-capture-id="mock-w6"
      className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl"
      dir="ltr"
    >
      <Image src="/test-paper/mock/w6.jpeg" alt="" fill sizes="210mm" className="absolute inset-0 h-full w-full object-fill" />
      {OMR_MARKER_CENTERS.map(([x, y], index) => (
        // eslint-disable-next-line @next/next/no-img-element -- exact unoptimized geometry is required by the OMR detector.
        <img
          key={`mock-w6-marker-${OMR_ARUCO_MARKER_IDS[index]}`}
          data-omr-marker
          src={`/omr/aruco-${OMR_ARUCO_MARKER_IDS[index]}.svg`}
          alt=""
          aria-hidden
          className="absolute z-20 block bg-white object-contain p-[0.6mm]"
          style={{ left: pctX(x), top: pctY(y), width: "10mm", height: "10mm", transform: "translate(-50%, -50%)" }}
        />
      ))}
      {encodedPaperCode.map((filled, index) => (
        <span
          key={`mock-w6-paper-code-bit-${index}`}
          data-paper-code-bit={index}
          aria-hidden
          className={cn(
            "absolute z-20 size-[3.1mm] -translate-x-1/2 -translate-y-1/2 border-[0.8px] border-black",
            filled ? "bg-black" : "bg-white",
          )}
          style={{
            left: pctX(OMR_CODE_CELL_START_X + index * OMR_CODE_CELL_GAP),
            top: pctY(OMR_MOCK_W6_CODE_CELL_Y),
          }}
        />
      ))}
    </section>
  );
}

function MockAssetPage({ src, captureId }: { src: string; captureId: string }) {
  return (
    <section
      data-paper-sheet
      data-paper-kind="mock-static"
      data-paper-capture-id={captureId}
      className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl"
    >
      <Image src={src} alt="" fill sizes="210mm" className="h-full w-full object-fill" />
    </section>
  );
}

function PaperWatermark() {
  return (
    <Image
      src="/test-paper/mock/watermark.jpg"
      alt=""
      fill
      sizes="210mm"
      aria-hidden
      className="pointer-events-none absolute inset-0 z-30 h-full w-full object-fill"
      style={{ mixBlendMode: "multiply" }}
    />
  );
}

function MockPageNumber({ page }: { page: number }) {
  return (
    <div className="absolute bottom-[6mm] left-1/2 z-20 grid min-h-[8mm] min-w-[8mm] -translate-x-1/2 place-items-center rounded-[2mm] border border-slate-900 bg-white px-[2mm] text-[10px] font-black leading-none text-slate-950">
      {page}
    </div>
  );
}

function CoverStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-200 p-4"><p className="text-xs font-black text-slate-500">{label}</p><p className="mt-1 text-base font-black text-slate-900">{value}</p></div>;
}

function PaperHeader({ title, isArabic, logoLabel }: { title: string; isArabic: boolean; logoLabel: string }) {
  return (
    <header className="flex h-12 items-center justify-between gap-5 border-b border-slate-300 pb-3" dir={isArabic ? "rtl" : "ltr"}>
      <Image src="/brand/logo.svg" alt={logoLabel} width={90} height={42} className="h-9 w-auto object-contain" />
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
  paperCode, testTitle, sheetIndex, questionCount, isArabic, labels, title, description,
}: {
  paperCode: number; testTitle: string; sheetIndex: number; questionCount: number; isArabic: boolean; labels: string[]; title: string; description: string;
}) {
  const start = sheetIndex * OMR_QUESTIONS_PER_SHEET;
  const localCount = Math.max(0, Math.min(OMR_QUESTIONS_PER_SHEET, questionCount - start));
  const activeColumnCount = Math.max(1, Math.ceil(localCount / 25));
  const activeColumnCenters =
    Array.from(
      { length: activeColumnCount },
      (_, columnIndex) =>
        getOmrColumnCenter(
          columnIndex,
          localCount,
        ),
    );
  const pctX = (value: number) => `${(value / 1000) * 100}%`;
  const pctY = (value: number) => `${(value / 1414) * 100}%`;
  const encodedPaperCode = encodeOmrPaperCode(paperCode, sheetIndex);

  return (
    <section
      data-paper-sheet
      data-paper-kind="omr"
      data-paper-capture-id={`omr-${sheetIndex}`}
      className="paper-sheet relative mx-auto mt-5 overflow-hidden bg-white shadow-xl"
      dir="ltr"
    >
      {OMR_MARKER_CENTERS.map(([x, y], index) => (
        // eslint-disable-next-line @next/next/no-img-element -- OMR marker SVGs require exact, unoptimized print geometry.
        <img
          key={OMR_ARUCO_MARKER_IDS[index]}
          data-omr-marker
          src={`/omr/aruco-${OMR_ARUCO_MARKER_IDS[index]}.svg`}
          alt=""
          aria-hidden
          className="absolute z-20 block bg-white object-contain"
          style={{ left: pctX(x), top: pctY(y), width: "11mm", height: "11mm", transform: "translate(-50%, -50%)" }}
        />
      ))}

      <div className="absolute left-1/2 top-[2.1%] -translate-x-1/2">
        <Image src="/brand/logo.svg" alt="Ghasham" width={88} height={40} className="h-8 w-auto object-contain" />
      </div>

      <div className="absolute left-1/2 top-[5.25%] w-[64%] -translate-x-1/2 text-center" dir={isArabic ? "rtl" : "ltr"}>
        <p className="text-[14px] font-black leading-none text-slate-950">{title} {sheetIndex + 1}</p>
        <p className="mt-1 truncate text-[8px] font-bold leading-none text-slate-600">{testTitle}</p>
      </div>

      {encodedPaperCode.map((filled, index) => (
        <span
          key={`paper-code-bit-${index}`}
          data-paper-code-bit={index}
          aria-hidden
          className={cn(
            "absolute size-[3.1mm] -translate-x-1/2 -translate-y-1/2 border-[0.8px] border-black",
            filled ? "bg-black" : "bg-white",
          )}
          style={{
            left: pctX(OMR_CODE_CELL_START_X + index * OMR_CODE_CELL_GAP),
            top: pctY(OMR_CODE_CELL_Y),
          }}
        />
      ))}

      <div
        className="absolute left-1/2 top-[12.8%] flex w-[84%] -translate-x-1/2 items-center justify-center text-center"
        dir={isArabic ? "rtl" : "ltr"}
      >
        <p className="whitespace-pre-line text-[7.2px] font-bold leading-[1.55] text-slate-600">
          {description}
        </p>
      </div>

      {activeColumnCenters.map((center, columnIndex) => (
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
        const center =
          getOmrColumnCenter(
            column,
            localCount,
          );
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

    </section>
  );
}
