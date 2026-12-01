"use client";

import { AlertTriangle, Check, ChevronLeft, ChevronRight, FileUp, LoaderCircle, Search, SkipForward } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminModal } from "@/components/admin/AdminModal";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import SelectMenu from "@/components/ui/SelectMenu";
import { Button } from "@/components/ui/Button";
import { parseQuestionContent, type QuestionContentDocument, type QuestionInlineNode } from "@/features/question-content/model/content";
import { cn } from "@/lib/utils";

type CellRef = { page: number; table: number; row: number; col: number; text: string };
type QuestionCells = CellRef[];
type ReviewQuestion = { prompt: QuestionContentDocument; options: [QuestionContentDocument, QuestionContentDocument, QuestionContentDocument, QuestionContentDocument]; correctOption: number; assets: Map<string, File>; lessonId: string };
type QueuedWordFile = { id: string; file: File; lessonId: string; importedCount?: number };
type Labels = {
  title: string; chooseFile: string; localNotice: string; loading: string; page: string; nextPage: string; previousPage: string;
  skipPage: string; selectAnswers: string; selectKey: string; backToQuestions: string; questionCell: string; answerA: string;
  answerB: string; answerC: string; answerD: string; answerKeyHint: string; selectedCells: string; review: string;
  importQuestions: string; importing: string; imported: string; cancel: string; confirmRemove: string; emptyPage: string;
  invalidDocument: string; invalidKey: string; error: string; question: string; imageConversionError: string; unsupportedContent: string;
  chooseLesson: string; destinationLesson: string; searchLessons: string; noLessons: string; selectedDestination: string;
  distributionMode: string; oneFilePerLesson: string; sharedFile: string; oneFilePerLessonHint: string; sharedFileHint: string; assignedLesson: string; confirmSwitchFile: string; tooManyFiles: string; batchTooLarge: string; nextFile: string;
  addinExportLabel: string; addinExportHint: string; invalidExport: string;
};
type LessonOption = { id: string; label: string; group: string };

const roles = ["questionCell", "answerA", "answerB", "answerC", "answerD"] as const;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const maxDocxBytes = 40 * 1024 * 1024;
const maxBatchBytes = 100 * 1024 * 1024;
const maxBatchFiles = 20;
const maxQuestionCount = 250;
const maxExportBytes = 100 * 1024 * 1024;

type ExportPack = { format: "ghasham-question-pack"; version: 1; questions: Array<{ prompt: unknown; options: unknown[]; correctOption: number; assets?: Record<string, { mimeType: string; base64: string; alt?: string }> }> };

async function readExportPack(file: File, targetLessonId: string): Promise<ReviewQuestion[]> {
  if (file.size <= 0 || file.size > maxExportBytes || !file.name.toLowerCase().endsWith(".gqpack")) throw new Error("INVALID_EXPORT");
  const data = JSON.parse(await file.text()) as ExportPack;
  if (data.format !== "ghasham-question-pack" || data.version !== 1 || !Array.isArray(data.questions) || data.questions.length < 1 || data.questions.length > maxQuestionCount) throw new Error("INVALID_EXPORT");
  let totalBytes = 0;
  return data.questions.map((question) => {
    const prompt = parseQuestionContent(question.prompt);
    const options = question.options?.map(parseQuestionContent);
    if (!prompt || !options || options.length !== 4 || options.some((option) => !option) || !Number.isInteger(question.correctOption) || question.correctOption < 0 || question.correctOption > 3) throw new Error("INVALID_EXPORT");
    const assets = new Map<string, File>();
    for (const [id, asset] of Object.entries(question.assets ?? {})) {
      if (!/^[a-zA-Z0-9_-]{1,191}$/.test(id) || !imageTypes.has(asset.mimeType) || typeof asset.base64 !== "string" || asset.base64.length > 11_200_000) throw new Error("INVALID_EXPORT");
      const bytes = Uint8Array.from(atob(asset.base64), (character) => character.charCodeAt(0));
      totalBytes += bytes.byteLength;
      if (bytes.byteLength > 8 * 1024 * 1024 || totalBytes > maxExportBytes) throw new Error("INVALID_EXPORT");
      assets.set(id, new File([bytes], (asset.alt || `word-image-${id}`).slice(0, 180), { type: asset.mimeType }));
    }
    return { prompt, options: options as ReviewQuestion["options"], correctOption: question.correctOption, assets, lessonId: targetLessonId };
  });
}

function cellKey(cell: CellRef) { return `${cell.page}:${cell.table}:${cell.row}:${cell.col}`; }
function cellIdentity(target: Element | null): CellRef | null {
  const cell = target?.closest<HTMLElement>("td[data-import-cell],th[data-import-cell]");
  if (!cell) return null;
  const page = Number(cell.dataset.pageIndex);
  const table = Number(cell.dataset.tableIndex);
  const row = Number(cell.dataset.rowIndex);
  const col = Number(cell.dataset.colIndex);
  if (![page, table, row, col].every(Number.isInteger)) return null;
  return { page, table, row, col, text: cell.innerText.trim() };
}

function imageFile(blob: Blob, name: string) {
  const type = imageTypes.has(blob.type) ? blob.type : "";
  if (!type || blob.size <= 0 || blob.size > 8 * 1024 * 1024) throw new Error("INVALID_IMAGE");
  return new File([blob], name.slice(0, 180), { type });
}

async function captureNodeAsPng(node: Element, filename: string) {
  const { default: html2canvas } = await import("html2canvas-pro");
  const canvas = await html2canvas(node as HTMLElement, { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: false });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("IMAGE_CONVERSION_FAILED");
  return imageFile(blob, filename.replace(/\.[^.]+$/, "") + ".png");
}

async function cellContent(cellElement: Element, assetFiles: Map<string, File>): Promise<QuestionContentDocument> {
  const nodes: QuestionInlineNode[] = [];
  const addText = (text: string) => {
    if (text) nodes.push({ type: "text", value: text });
  };
  const addVisual = (file: File, alt: string) => {
    const id = crypto.randomUUID();
    assetFiles.set(id, file);
    nodes.push({ type: "image", assetId: id, alt, display: false });
  };
  let imageNo = 0;
  const visit = async (node: Node): Promise<void> => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) addText(child.textContent ?? "");
      else if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === "BR") addText("\n");
      else if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === "LI") {
        const item = child as HTMLElement;
        const list = item.parentElement;
        const index = list ? Array.from(list.children).indexOf(item) + 1 : 1;
        addText(list?.tagName === "OL" ? `${index}. ` : "• ");
        await visit(child);
        addText("\n");
      }
      else if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === "IMG") {
        imageNo += 1;
        const image = child as HTMLImageElement;
        const blob = await fetch(image.currentSrc || image.src).then((response) => {
          if (!response.ok) throw new Error("IMAGE_CONVERSION_FAILED");
          return response.blob();
        });
        const file = blob.type === "image/svg+xml"
          ? await captureNodeAsPng(image, `word-image-${imageNo}.png`)
          : imageFile(blob, image.alt || `word-image-${imageNo}.${blob.type.split("/")[1] ?? "png"}`);
        addVisual(file, image.alt || `Image ${imageNo}`);
      } else if (child.nodeType === Node.ELEMENT_NODE && (((child as Element).namespaceURI === "http://www.w3.org/2000/svg") || (child as Element).tagName.toLowerCase() === "math")) {
        imageNo += 1;
        const file = await captureNodeAsPng(child as Element, `word-figure-${imageNo}.png`);
        addVisual(file, `Word figure ${imageNo}`);
      } else if (child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName === "DIV" && (child as HTMLElement).style.display === "inline-block" && (child as HTMLElement).style.position === "relative") {
        // docx-preview wraps a DrawingML/VML drawing in this positioned inline container.
        imageNo += 1;
        const file = await captureNodeAsPng(child as Element, `word-shape-${imageNo}.png`);
        addVisual(file, `Word shape ${imageNo}`);
      } else if (child.nodeType === Node.ELEMENT_NODE && ["OBJECT", "EMBED", "IFRAME", "CANVAS"].includes((child as Element).tagName)) {
        throw new Error("UNSUPPORTED_EMBEDDED_OBJECT");
      } else {
        await visit(child);
        if (child.nodeType === Node.ELEMENT_NODE && ["P", "DIV", "LI"].includes((child as Element).tagName)) addText("\n");
      }
    }
  };
  await visit(cellElement);
  return { version: 1, nodes };
}

function arabicDigits(value: string) {
  return value.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}

function parseAnswer(value: string) {
  const text = value.normalize("NFKC").toLowerCase().replace(/[\u064B-\u065F\u0670\s.():،]/g, "").replace(/^(?:answer|option|الإجابة|الاختيار)/, "").replace(/^ال/, "");
  const map: Record<string, number> = { a: 0, ا: 0, أ: 0, إ: 0, آ: 0, الف: 0, ألف: 0, b: 1, ب: 1, باء: 1, c: 2, ج: 2, جيم: 2, d: 3, د: 3, دال: 3 };
  return map[text] ?? null;
}

function parseQuestionNumber(value: string) {
  const match = arabicDigits(value).match(/\d+/);
  return match ? Number(match[0]) : null;
}

export function WordQuestionImporter({ lessons, defaultLessonId, labels }: { lessons: LessonOption[]; defaultLessonId?: string; labels: Labels }) {
  const router = useRouter();
  const [distributionMode, setDistributionMode] = useState<"separate" | "shared">("separate");
  const [queuedFiles, setQueuedFiles] = useState<QueuedWordFile[]>([]);
  const [activeFileId, setActiveFileId] = useState("");
  const [lessonId, setLessonId] = useState(defaultLessonId && lessons.some((lesson) => lesson.id === defaultLessonId) ? defaultLessonId : lessons[0]?.id ?? "");
  const [lessonSearch, setLessonSearch] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileLoadKey, setFileLoadKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"questions" | "key" | "review">("questions");
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [questionsByPage, setQuestionsByPage] = useState<Record<number, QuestionCells[]>>({});
  const [answerKeyCells, setAnswerKeyCells] = useState<CellRef[]>([]);
  const [reviewItems, setReviewItems] = useState<ReviewQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStartRef = useRef<CellRef | null>(null);

  const currentPageQuestions = questionsByPage[currentPage] ?? [];
  const currentQuestion = currentPageQuestions.at(-1) ?? [];
  const filteredLessons = useMemo(() => {
    const query = lessonSearch.trim().toLocaleLowerCase();
    return lessons.filter((lesson) => !query || `${lesson.group} ${lesson.label}`.toLocaleLowerCase().includes(query));
  }, [lessons, lessonSearch]);
  const selectedLesson = lessons.find((lesson) => lesson.id === lessonId);
  const activeQueuedFile = queuedFiles.find((item) => item.id === activeFileId);
  const lessonOptions = lessons.map((lesson) => ({ value: lesson.id, label: `${lesson.group} · ${lesson.label}` }));
  const nextRoleIndex = currentQuestion.length < 5 ? currentQuestion.length : 0;
  const allQuestions = useMemo(() => Object.keys(questionsByPage).map(Number).sort((a, b) => a - b).flatMap((page) => questionsByPage[page] ?? []), [questionsByPage]);
  const allQuestionsComplete = allQuestions.length > 0 && allQuestions.every((question) => question.length === 5);

  const applyHighlighting = useCallback(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    for (const cell of Array.from(doc.querySelectorAll<HTMLElement>("[data-import-cell]"))) {
      cell.removeAttribute("data-question-role");
      cell.removeAttribute("data-key-selected");
      const ref = cellIdentity(cell);
      if (!ref) continue;
      const selections = questionsByPage[ref.page] ?? [];
      const selected = selections.flatMap((question) => question.map((item, roleIndex) => ({ item, roleIndex }))).find(({ item }) => cellKey(item) === cellKey(ref));
      if (selected) cell.dataset.questionRole = roles[selected.roleIndex];
      if (answerKeyCells.some((item) => cellKey(item) === cellKey(ref))) cell.dataset.keySelected = "true";
    }
  }, [questionsByPage, answerKeyCells]);

  useEffect(() => { applyHighlighting(); }, [applyHighlighting, pageCount]);

  useEffect(() => {
    iframeRef.current?.contentDocument?.querySelector<HTMLElement>(`.docx-wrapper>section.docx[data-page-index="${currentPage}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [currentPage, pageCount]);

  const onFrameLoad = async () => {
    if (!file) return;
    setLoading(true);
    setError("");
    setPageCount(0);
    setQuestionsByPage({});
    setAnswerKeyCells([]);
    setPhase("questions");
    try {
      const frame = iframeRef.current;
      const doc = frame?.contentDocument;
      if (!frame || !doc) throw new Error("FRAME_NOT_READY");
      const renderer = await import("docx-preview");
      await renderer.renderAsync(file, doc.body, doc.head, {
        breakPages: true,
        ignoreLastRenderedPageBreak: false,
        renderAltChunks: false,
        useBase64URL: true,
        renderHeaders: true,
        renderFooters: true,
      });
      const pages = Array.from(doc.querySelectorAll<HTMLElement>(".docx-wrapper > section.docx"));
      if (!pages.length) throw new Error("NO_PAGES");
      pages.forEach((page, pageIndex) => {
        page.dataset.pageIndex = String(pageIndex);
        Array.from(page.querySelectorAll("table")).forEach((table, tableIndex) => {
          Array.from(table.querySelectorAll("tr")).forEach((row, rowIndex) => {
            Array.from(row.querySelectorAll("td,th")).forEach((cell, colIndex) => {
              const target = cell as HTMLElement;
              target.dataset.importCell = "true";
              target.dataset.pageIndex = String(pageIndex);
              target.dataset.tableIndex = String(tableIndex);
              target.dataset.rowIndex = String(rowIndex);
              target.dataset.colIndex = String(colIndex);
            });
          });
        });
      });
      const style = doc.createElement("style");
      style.textContent = `html,body{margin:0;background:#e5e7eb;color:#111827;font-family:Arial,sans-serif}.docx-wrapper{padding:1rem;gap:1rem}.docx-wrapper>section.docx{margin:0 auto 1rem;box-shadow:0 2px 16px #0002}.docx td[data-import-cell],.docx th[data-import-cell]{cursor:crosshair;transition:outline-color .12s,background-color .12s}.docx td[data-question-role],.docx th[data-question-role]{outline:3px solid #2563eb;outline-offset:-3px;background-color:#dbeafe!important}.docx td[data-key-selected],.docx th[data-key-selected]{outline:3px solid #16a34a;outline-offset:-3px;background-color:#dcfce7!important}.docx td[data-question-role]::after{content:attr(data-question-role);float:right;border-radius:999px;background:#1d4ed8;color:white;padding:1px 5px;font:700 10px Arial}`;
      doc.head.appendChild(style);
      setPageCount(pages.length);
      setCurrentPage(0);
    } catch (caught) {
      setError(caught instanceof Error && caught.message === "NO_PAGES" ? labels.invalidDocument : labels.invalidDocument);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !pageCount) return;
    let dragging = false;
    const onClick = (event: Event) => {
      if (phase !== "questions") return;
      const ref = cellIdentity(event.target as Element | null);
      if (!ref || ref.page !== currentPage) return;
      event.preventDefault();
      const pageList = [...(questionsByPage[currentPage] ?? [])].map((question) => [...question]);
      const existingQuestion = pageList.findIndex((question) => question.some((cell) => cellKey(cell) === cellKey(ref)));
      if (existingQuestion >= 0) {
        const question = pageList[existingQuestion]!;
        const roleIndex = question.findIndex((cell) => cellKey(cell) === cellKey(ref));
        const isLastSelection = existingQuestion === pageList.length - 1 && roleIndex === question.length - 1;
        if (isLastSelection) {
          question.pop();
          if (!question.length) pageList.pop();
        } else {
          if (!window.confirm(labels.confirmRemove)) return;
          pageList.splice(existingQuestion, 1);
        }
      } else {
        let question = pageList.at(-1);
        if (!question || question.length === 5) {
          if (allQuestions.length + 1 > maxQuestionCount) { setError(labels.error); return; }
          question = [];
          pageList.push(question);
        }
        if (question.some((cell) => cellKey(cell) === cellKey(ref))) return;
        question.push(ref);
      }
      setQuestionsByPage((current) => ({ ...current, [currentPage]: pageList }));
    };
    const onPointerDown = (event: PointerEvent) => {
      if (phase !== "key") return;
      const start = cellIdentity(event.target as Element | null);
      if (!start) return;
      dragging = true;
      dragStartRef.current = start;
      event.preventDefault();
      setAnswerKeyCells([start]);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging || !dragStartRef.current) return;
      const end = cellIdentity(event.target as Element | null);
      const start = dragStartRef.current;
      if (!end || end.page !== start.page || end.table !== start.table) return;
      const minRow = Math.min(start.row, end.row); const maxRow = Math.max(start.row, end.row);
      const minCol = Math.min(start.col, end.col); const maxCol = Math.max(start.col, end.col);
      const cells = Array.from(doc.querySelectorAll<HTMLElement>(`[data-import-cell][data-page-index="${start.page}"][data-table-index="${start.table}"]`))
        .map(cellIdentity).filter((item): item is CellRef => Boolean(item && item.row >= minRow && item.row <= maxRow && item.col >= minCol && item.col <= maxCol));
      setAnswerKeyCells(cells);
    };
    const onPointerUp = () => { dragging = false; dragStartRef.current = null; };
    doc.addEventListener("click", onClick);
    doc.addEventListener("pointerdown", onPointerDown);
    doc.addEventListener("pointermove", onPointerMove);
    doc.addEventListener("pointerup", onPointerUp);
    return () => {
      doc.removeEventListener("click", onClick);
      doc.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("pointermove", onPointerMove);
      doc.removeEventListener("pointerup", onPointerUp);
    };
  }, [pageCount, phase, currentPage, questionsByPage, allQuestions.length, labels.confirmRemove, labels.error]);

  const clear = () => {
    setFile(null); setQueuedFiles([]); setActiveFileId(""); setPhase("questions"); setPageCount(0); setQuestionsByPage({}); setAnswerKeyCells([]); setReviewItems([]); setError(""); setSavedCount(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (iframeRef.current?.contentDocument) iframeRef.current.contentDocument.body.replaceChildren();
  };

  const setMode = (mode: "separate" | "shared") => {
    clear();
    setDistributionMode(mode);
  };

  const updateDestination = (nextLessonId: string) => {
    setLessonId(nextLessonId);
    if (distributionMode === "separate" && activeFileId) {
      setQueuedFiles((current) => current.map((item) => item.id === activeFileId ? { ...item, lessonId: nextLessonId } : item));
      setReviewItems((current) => current.map((item) => ({ ...item, lessonId: nextLessonId })));
    }
  };

  const activateQueuedFile = (item: QueuedWordFile, force = false) => {
    const hasSelection = allQuestions.length > 0 || answerKeyCells.length > 0 || phase === "review";
    if (!force && activeFileId !== item.id && hasSelection && !window.confirm(labels.confirmSwitchFile)) return;
    setActiveFileId(item.id);
    setLessonId(item.lessonId);
    setFile(item.file);
    setFileLoadKey((key) => key + 1);
    setPhase("questions");
    setPageCount(0);
    setQuestionsByPage({});
    setAnswerKeyCells([]);
    setReviewItems([]);
    setError("");
    setSavedCount(item.importedCount ?? null);
  };

  const chooseFiles = (selectedFiles: File[]) => {
    setError("");
    if (!selectedFiles.length) return;
    const hasSelection = allQuestions.length > 0 || answerKeyCells.length > 0 || phase === "review";
    if (hasSelection && !window.confirm(labels.confirmSwitchFile)) return;
    if (selectedFiles.some((selected) => !selected.name.toLowerCase().endsWith(".docx") || selected.size > maxDocxBytes)) { setFile(null); setError(labels.invalidDocument); return; }
    if (distributionMode === "shared" && selectedFiles.length !== 1) { setError(labels.tooManyFiles); return; }
    if (distributionMode === "separate" && selectedFiles.length > maxBatchFiles) { setError(labels.tooManyFiles); return; }
    if (selectedFiles.reduce((total, selected) => total + selected.size, 0) > maxBatchBytes) { setError(labels.batchTooLarge); return; }
    if (distributionMode === "shared") {
      setQueuedFiles([]);
      setActiveFileId("");
      setFile(selectedFiles[0] ?? null);
      setFileLoadKey((key) => key + 1);
      setPhase("questions");
      setPageCount(0);
      setQuestionsByPage({});
      setAnswerKeyCells([]);
      setReviewItems([]);
      setSavedCount(null);
      return;
    }
    const queue = selectedFiles.map((selected) => ({ id: crypto.randomUUID(), file: selected, lessonId }));
    setQueuedFiles(queue);
    const first = queue[0];
    if (first) activateQueuedFile(first, true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const skipPage = () => {
    if (currentPageQuestions.length && !window.confirm(labels.confirmRemove)) return;
    if (currentPageQuestions.length) setQuestionsByPage((current) => ({ ...current, [currentPage]: [] }));
    setCurrentPage((page) => Math.min(page + 1, pageCount - 1));
  };

  const answerMap = () => {
    const ref = answerKeyCells[0];
    if (!ref || answerKeyCells.length < 2) return null;
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return null;
    const rowIds = Array.from(new Set(answerKeyCells.map((cell) => cell.row))).sort((a, b) => a - b);
    if (rowIds.length !== 2) return null;
    const cells = new Map(Array.from(doc.querySelectorAll<HTMLElement>(`[data-import-cell][data-page-index="${ref.page}"][data-table-index="${ref.table}"]`)).map((element) => {
      const cell = cellIdentity(element)!;
      return [cellKey(cell), cell] as const;
    }));
    const values = new Map<string, string>();
    for (const cell of cells.values()) {
      const element = doc.querySelector<HTMLElement>(`[data-import-cell][data-page-index="${cell.page}"][data-table-index="${cell.table}"][data-row-index="${cell.row}"][data-col-index="${cell.col}"]`);
      if (element) values.set(cellKey(cell), element.innerText.trim());
    }
    const result = new Map<number, number>();
    const colIds = Array.from(new Set(answerKeyCells.map((cell) => cell.col))).sort((a, b) => a - b);
    for (const col of colIds) {
      const qRef = { ...ref, row: rowIds[0]!, col };
      const aRef = { ...ref, row: rowIds[1]!, col };
      const questionNo = parseQuestionNumber(values.get(cellKey(qRef)) ?? "");
      const correct = parseAnswer(values.get(cellKey(aRef)) ?? "");
      if (questionNo === null || correct === null) return null;
      result.set(questionNo, correct);
    }
    return result;
  };

  const toReview = async () => {
    const key = answerMap();
    if (!key || !allQuestionsComplete) { setError(labels.invalidKey); return; }
    const refs = allQuestions;
    const mapped = refs.map((cells, index) => {
      const number = index + 1;
      const correctOption = key.get(number);
      if (correctOption === undefined) return null;
      return { cells, correctOption };
    });
    if (mapped.some((item) => item === null)) { setError(labels.invalidKey); return; }
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    setSaving(true);
    try {
      const prepared: ReviewQuestion[] = [];
      for (const mapping of mapped) {
        if (!mapping) continue;
        const assets = new Map<string, File>();
        const getElement = (ref: CellRef) => doc.querySelector<HTMLElement>(`[data-import-cell][data-page-index="${ref.page}"][data-table-index="${ref.table}"][data-row-index="${ref.row}"][data-col-index="${ref.col}"]`);
        const [prompt, a, b, c, d] = mapping.cells;
        const promptElement = getElement(prompt!);
        const optionElements = [a, b, c, d].map((ref) => getElement(ref!));
        if (!promptElement || optionElements.some((element) => !element)) throw new Error("INVALID_CELL_REFERENCE");
        prepared.push({
          prompt: await cellContent(promptElement, assets),
          options: await Promise.all(optionElements.map((element) => cellContent(element!, assets))) as ReviewQuestion["options"],
          correctOption: mapping.correctOption,
          assets,
          lessonId,
        });
      }
      setReviewItems(prepared);
      setPhase("review");
      setError("");
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "IMAGE_CONVERSION_FAILED";
      setError(code === "UNSUPPORTED_EMBEDDED_OBJECT" ? labels.unsupportedContent : labels.imageConversionError);
    } finally { setSaving(false); }
  };

  const saveImport = async () => {
    await submitImport(reviewItems, lessonId);
  };

  const submitImport = async (questions: ReviewQuestion[], destinationLessonId: string) => {
    setSaving(true); setError("");
    try {
      const assetFiles = new Map(questions.flatMap((item) => Array.from(item.assets.entries())));
      const items = questions.map(({ prompt, options, correctOption, lessonId: targetLessonId }) => ({ prompt, options, correctOption, lessonId: targetLessonId }));
      const form = new FormData();
      form.set("lessonId", destinationLessonId);
      form.set("items", JSON.stringify(items));
      assetFiles.forEach((asset, id) => form.set(`asset_${id}`, asset));
      const response = await fetch("/api/admin/question-import", { method: "POST", body: form });
      const result = await response.json().catch(() => ({})) as { imported?: number; error?: string };
      if (!response.ok) throw new Error(result.error || "IMPORT_SAVE_FAILED");
      const importedCount = Number(result.imported) || items.length;
      setSavedCount(importedCount);
      if (activeFileId) setQueuedFiles((current) => current.map((item) => item.id === activeFileId ? { ...item, importedCount } : item));
      router.refresh();
      setSaving(false);
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "IMPORT_SAVE_FAILED";
      setError(code === "IMAGE_CONVERSION_FAILED" || code === "INVALID_IMAGE" ? labels.imageConversionError : code === "UNSUPPORTED_EMBEDDED_OBJECT" ? labels.unsupportedContent : labels.error);
      setSaving(false);
    }
  };

  const importExportedPack = async (file: File | undefined) => {
    if (!file) return;
    if (!lessonId) { setError(labels.error); return; }
    setError(""); setSavedCount(null);
    try {
      const prepared = await readExportPack(file, lessonId);
      // The package was already selected and reviewed in the local add-in;
      // choosing it here is the explicit one-click import action.
      await submitImport(prepared, lessonId);
    } catch (caught) {
      setError(caught instanceof Error && caught.message === "INVALID_EXPORT" ? labels.invalidExport : labels.error);
    }
  };

  return (
    <AdminModal title={labels.title} size="xl" trigger={<Button type="button" variant="outline"><FileUp className="size-4" />{labels.title}</Button>}>
      <Card className="mx-auto flex h-[min(68dvh,700px)] min-h-[420px] max-w-[1500px] overflow-hidden max-sm:min-h-[520px] max-sm:flex-col">
      <aside className="flex w-[min(34vw,320px)] shrink-0 flex-col border-e border-border bg-muted/15 max-sm:h-[32%] max-sm:w-full max-sm:border-e-0 max-sm:border-b">
        <div className="border-b border-border p-3 sm:p-4"><h3 className="text-sm font-black sm:text-base">{labels.chooseLesson}</h3><div className="relative mt-3"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground max-sm:hidden" /><Input value={lessonSearch} onChange={(event) => setLessonSearch(event.target.value)} placeholder={labels.searchLessons} aria-label={labels.searchLessons} className="px-3 text-xs sm:ps-9" /></div></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
          {filteredLessons.length === 0 && <p className="p-2 text-xs font-semibold text-muted-foreground">{labels.noLessons}</p>}
          {filteredLessons.map((lesson) => <button key={lesson.id} type="button" onClick={() => updateDestination(lesson.id)} className={cn("mb-1 w-full rounded-xl border px-2.5 py-2.5 text-start transition sm:px-3", lessonId === lesson.id ? "border-brand bg-brand/5 text-brand" : "border-transparent text-foreground hover:border-border hover:bg-background")}><span className="block truncate text-[10px] font-semibold text-muted-foreground max-sm:hidden">{lesson.group}</span><span className="mt-0.5 block text-xs font-bold leading-5">{lesson.label}</span></button>)}
        </div>
        <div className="border-t border-border p-3"><p className="text-[10px] font-semibold text-muted-foreground max-sm:hidden">{labels.destinationLesson}</p><p className="mt-1 line-clamp-2 text-xs font-black text-brand">{selectedLesson?.label ?? "—"}</p></div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-border px-4 py-3 sm:px-5"><h2 className="font-black">{labels.title}</h2><p className="mt-1 text-xs font-medium text-muted-foreground max-sm:line-clamp-2">{labels.localNotice}</p>{selectedLesson && <p className="mt-1 text-xs font-bold text-brand">{labels.selectedDestination.replace("{lesson}", selectedLesson.label)}</p>}</div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
      <section className="grid gap-3"><p className="text-xs font-bold">{labels.distributionMode}</p><div className="grid gap-2 sm:grid-cols-2">{([{ id: "separate", title: labels.oneFilePerLesson, description: labels.oneFilePerLessonHint }, { id: "shared", title: labels.sharedFile, description: labels.sharedFileHint }] as const).map((mode) => <button key={mode.id} type="button" onClick={() => setMode(mode.id)} className={cn("rounded-xl border p-3 text-start transition", distributionMode === mode.id ? "border-brand bg-brand/5 ring-1 ring-brand/10" : "border-border hover:bg-muted/20")}><span className="block text-xs font-black">{mode.title}</span><span className="mt-1 block text-[11px] leading-5 text-muted-foreground">{mode.description}</span></button>)}</div></section>
      <section className="grid gap-3 rounded-xl border border-border bg-muted/15 p-3"><div className="grid gap-2"><label className="text-xs font-bold">{labels.chooseFile}</label><Input ref={fileInputRef} type="file" multiple={distributionMode === "separate"} accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="h-auto py-2 file:me-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-xs file:font-bold" onChange={(event) => chooseFiles(Array.from(event.currentTarget.files ?? []))} /></div><div className="grid gap-1 border-t border-border pt-3"><label className="text-xs font-bold">{labels.addinExportLabel}</label><p className="text-[11px] leading-5 text-muted-foreground">{labels.addinExportHint}</p><Input type="file" accept=".gqpack,application/vnd.ghasham.question-pack+json" className="h-auto py-2 file:me-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-2 file:text-xs file:font-bold" onChange={(event) => { void importExportedPack(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} /></div></section>
      {distributionMode === "separate" && queuedFiles.length > 0 && <Card className="grid gap-2 p-3"><p className="text-xs font-black">{labels.oneFilePerLesson} · {queuedFiles.length}</p>{queuedFiles.map((item) => <div key={item.id} className={cn("grid gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_minmax(180px,0.8fr)] sm:items-center", item.id === activeFileId ? "border-brand bg-brand/5" : "border-border")}><button type="button" disabled={Boolean(item.importedCount)} onClick={() => activateQueuedFile(item)} className="min-w-0 text-start disabled:cursor-default"><span className="block truncate text-xs font-bold">{item.file.name}</span><span className="mt-1 block truncate text-[10px] text-muted-foreground">{item.importedCount ? labels.imported.replace("{count}", String(item.importedCount)) : labels.destinationLesson}</span></button><SelectMenu value={item.lessonId} onValueChange={(value) => { setQueuedFiles((current) => current.map((row) => row.id === item.id ? { ...row, lessonId: value } : row)); if (item.id === activeFileId) updateDestination(value); }} options={lessonOptions} ariaLabel={labels.assignedLesson} className="h-9 text-xs" /></div>)}</Card>}
      {file && <iframe key={fileLoadKey} ref={iframeRef} title={labels.title} sandbox="allow-same-origin" srcDoc="<!doctype html><html><head></head><body></body></html>" onLoad={() => void onFrameLoad()} className="h-[min(70dvh,760px)] w-full rounded-xl border border-border bg-muted" />}
      {loading && <p className="flex items-center gap-2 text-sm font-bold text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{labels.loading}</p>}
      {error && <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm font-bold text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</p>}
      {savedCount !== null && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/5 p-3 text-sm font-bold text-success"><p className="flex items-center gap-2"><Check className="size-4" />{labels.imported.replace("{count}", String(savedCount))}</p>{distributionMode === "separate" && queuedFiles.some((item) => item.id !== activeFileId && !item.importedCount) && <Button type="button" size="sm" variant="outline" onClick={() => { const next = queuedFiles.find((item) => item.id !== activeFileId && !item.importedCount); if (next) activateQueuedFile(next, true); }}>{labels.nextFile}<ChevronRight className="size-4" /></Button>}</div>}
      {pageCount > 0 && phase !== "review" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setCurrentPage((page) => Math.max(0, page - 1))}><ChevronLeft className="size-4" />{labels.previousPage}</Button>
          <span className="me-auto text-xs font-bold text-muted-foreground">{labels.page.replace("{current}", String(currentPage + 1)).replace("{total}", String(pageCount))} · {phase === "questions" ? `${labels.selectAnswers}: ${labels[roles[nextRoleIndex]]}` : labels.answerKeyHint}</span>
          {phase === "questions" && <>
            <Button type="button" variant="ghost" size="sm" onClick={skipPage}><SkipForward className="size-4" />{labels.skipPage}</Button>
            {currentPage < pageCount - 1 ? <Button type="button" variant="outline" size="sm" onClick={() => setCurrentPage((page) => page + 1)} disabled={currentPageQuestions.some((question) => question.length !== 5)}>{labels.nextPage}<ChevronRight className="size-4" /></Button> : <Button type="button" color="brand" size="sm" disabled={!allQuestionsComplete} onClick={() => { setPhase("key"); setError(""); }}>{labels.selectKey}</Button>}
          </>}
          {phase === "key" && <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPhase("questions")}>{labels.backToQuestions}</Button>
            <Button type="button" color="brand" size="sm" onClick={toReview}>{labels.review}<ChevronRight className="size-4" /></Button>
          </>}
        </div>
      )}
      {phase === "key" && <p className="text-xs font-semibold text-muted-foreground">{labels.selectedCells.replace("{count}", String(answerKeyCells.length))}</p>}
      {phase === "review" && (
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-3"><p className="text-sm font-black">{labels.review} · {reviewItems.length}</p><Button type="button" variant="outline" size="sm" onClick={() => setPhase("key")}>{labels.backToQuestions}</Button></div>
          <div className="max-h-[45dvh] space-y-3 overflow-auto">
            {reviewItems.map((item, index) => (
              <article key={index} className="rounded-xl border border-border p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-black text-brand">{labels.question} {index + 1}</p>{distributionMode === "shared" && <div className="min-w-48 flex-1 sm:max-w-sm"><SelectMenu value={item.lessonId} onValueChange={(value) => setReviewItems((current) => current.map((question, questionIndex) => questionIndex === index ? { ...question, lessonId: value } : question))} options={lessonOptions} ariaLabel={labels.assignedLesson} className="h-9 w-full text-xs" /></div>}</div>
                <LocalContentPreview content={item.prompt} assets={item.assets} />
                <div className="mt-2 grid gap-2 sm:grid-cols-2">{item.options.map((content, optionIndex) => <div key={optionIndex} className={cn("rounded-lg border px-2 py-1.5 text-xs font-semibold", item.correctOption === optionIndex ? "border-success/40 bg-success/5" : "border-border")}><span className="me-1 font-black">{String.fromCharCode(65 + optionIndex)}.</span><LocalContentPreview content={content} assets={item.assets} /></div>)}</div>
              </article>
            ))}
          </div>
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={clear}>{labels.cancel}</Button><Button type="button" color="brand" disabled={saving || !lessonId || Boolean(activeQueuedFile?.importedCount)} onClick={() => void saveImport()}>{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}{saving ? labels.importing : labels.importQuestions}</Button></div>
        </div>
      )}
      </div>
      </main>
      </Card>
    </AdminModal>
  );
}

function LocalContentPreview({ content, assets }: { content: QuestionContentDocument; assets: Map<string, File> }) {
  return <div dir="rtl" className="whitespace-pre-wrap text-start">{content.nodes.map((node, index) => {
    if (node.type === "text") return <span key={index}>{node.value}</span>;
    if (node.type === "math") return <span key={index} dir="ltr">{node.source}</span>;
    if (node.type === "list") {
      const ListTag = node.ordered ? "ol" : "ul";
      return <ListTag key={index} style={{ listStyleType: node.ordered ? "decimal" : "disc" }} className={node.ordered ? "my-1 list-decimal space-y-1 ps-6" : "my-1 list-disc space-y-1 ps-6"}>{node.items.map((item, itemIndex) => <li key={itemIndex}><LocalContentPreview content={{ version: 1, nodes: item }} assets={assets} /></li>)}</ListTag>;
    }
    if (node.type === "table") return <div key={index} className="my-2 max-w-full overflow-x-auto"><table className="w-full border-collapse text-xs"><tbody>{node.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.cells.map((cell, cellIndex) => {
      const Cell = cell.header ? "th" : "td";
      return <Cell key={cellIndex} className="border border-border px-2 py-1 align-top"><LocalContentPreview content={{ version: 1, nodes: cell.content }} assets={assets} /></Cell>;
    })}</tr>)}</tbody></table></div>;
    const file = assets.get(node.assetId);
    if (!file) return null;
    return <LocalImage key={index} file={file} alt={node.alt ?? ""} display={node.display === true} />;
  })}</div>;
}

function LocalImage({ file, alt, display }: { file: File; alt: string; display: boolean }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <Image src={url} alt={alt} width={320} height={240} unoptimized className={display ? "my-2 block h-auto max-h-48 max-w-full object-contain" : "inline-block h-[1.4em] max-w-28 align-middle object-contain"} />;
}
