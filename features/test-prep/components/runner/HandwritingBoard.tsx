"use client";

import Image from "next/image";
import { Download, Eraser, LoaderCircle, Palette, PenLine, Redo2, Trash2, Undo2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";

import LatexText from "@/components/math/LatexText";
import { useToast } from "@/components/ui/Toast";
import ExportBrandHeader from "@/components/ui/ExportBrandHeader";
import { cn } from "@/lib/utils";
import { Popover as PopoverPrimitive } from "radix-ui";

type Point = [number, number];
type Stroke = { p: Point[]; w: number; c: string };
type LegacyBoardPayload = { v: 1; strokes: Stroke[] };
type CompactStroke = [colorIndex: number, width: number, points: number[]];
type CompactBoardPayload = { v: 2; s: CompactStroke[] };
type Tool = "pen" | "eraser";

const MAX_POINTS = 12_000;
const MAX_STROKES = 320;
const MAX_SERIALIZED_BYTES = 64_000;
const COORDINATE_SCALE = 1023;
const PEN_COLORS = ["#111827", "#2563eb", "#dc2626", "#16a34a", "#7c3aed"] as const;
const STORAGE_COLORS = [...PEN_COLORS, "#ffffff"] as const;
const ALLOWED_COLORS = new Set<string>(STORAGE_COLORS);

function clampPoint(value: number) {
  return Math.max(0, Math.min(1, value));
}

function parseLegacyBoard(parsed: Partial<LegacyBoardPayload>): Stroke[] {
  if (parsed.v !== 1 || !Array.isArray(parsed.strokes)) return [];
  return parsed.strokes.slice(0, MAX_STROKES).flatMap((stroke) => {
    if (!stroke || !Array.isArray(stroke.p) || typeof stroke.c !== "string" || !ALLOWED_COLORS.has(stroke.c)) return [];
    const width = Number(stroke.w);
    if (!Number.isFinite(width) || width < 1 || width > 40) return [];
    const points = stroke.p.slice(0, MAX_POINTS).flatMap((point) => {
      if (!Array.isArray(point) || point.length !== 2) return [];
      const x = Number(point[0]);
      const y = Number(point[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
      return [[clampPoint(x), clampPoint(y)] as Point];
    });
    return points.length ? [{ p: points, w: width, c: stroke.c } satisfies Stroke] : [];
  });
}

function parseCompactBoard(parsed: Partial<CompactBoardPayload>): Stroke[] {
  if (parsed.v !== 2 || !Array.isArray(parsed.s)) return [];
  let totalPoints = 0;
  return parsed.s.slice(0, MAX_STROKES).flatMap((stroke) => {
    if (!Array.isArray(stroke) || stroke.length !== 3) return [];
    const colorIndex = Number(stroke[0]);
    const width = Number(stroke[1]);
    const encoded = stroke[2];
    if (!Number.isInteger(colorIndex) || colorIndex < 0 || colorIndex >= STORAGE_COLORS.length) return [];
    if (!Number.isFinite(width) || width < 1 || width > 40 || !Array.isArray(encoded) || encoded.length < 2 || encoded.length % 2 !== 0) return [];

    const points: Point[] = [];
    let x = Number(encoded[0]);
    let y = Number(encoded[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
    points.push([clampPoint(x / COORDINATE_SCALE), clampPoint(y / COORDINATE_SCALE)]);
    for (let index = 2; index < encoded.length && totalPoints + points.length < MAX_POINTS; index += 2) {
      const dx = Number(encoded[index]);
      const dy = Number(encoded[index + 1]);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) break;
      x += dx;
      y += dy;
      points.push([clampPoint(x / COORDINATE_SCALE), clampPoint(y / COORDINATE_SCALE)]);
    }
    totalPoints += points.length;
    return points.length ? [{ p: points, w: width, c: STORAGE_COLORS[colorIndex]! } satisfies Stroke] : [];
  });
}

function parseBoard(raw: string): Stroke[] {
  if (!raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as Partial<LegacyBoardPayload> | Partial<CompactBoardPayload>;
    if (parsed.v === 2) return parseCompactBoard(parsed as Partial<CompactBoardPayload>);
    return parseLegacyBoard(parsed as Partial<LegacyBoardPayload>);
  } catch {
    return [];
  }
}

function roundPoint(value: number) {
  return Math.round(value * 10_000) / 10_000;
}

function serializeBoard(strokes: Stroke[]) {
  const compact: CompactStroke[] = strokes.slice(0, MAX_STROKES).map((stroke) => {
    const colorIndex = Math.max(0, STORAGE_COLORS.indexOf(stroke.c as (typeof STORAGE_COLORS)[number]));
    const points: number[] = [];
    let previousX = 0;
    let previousY = 0;
    stroke.p.slice(0, MAX_POINTS).forEach(([normalizedX, normalizedY], index) => {
      const x = Math.round(clampPoint(normalizedX) * COORDINATE_SCALE);
      const y = Math.round(clampPoint(normalizedY) * COORDINATE_SCALE);
      if (index === 0) points.push(x, y);
      else points.push(x - previousX, y - previousY);
      previousX = x;
      previousY = y;
    });
    return [colorIndex, Math.round(stroke.w), points];
  });
  return JSON.stringify({ v: 2, s: compact } satisfies CompactBoardPayload);
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, width: number, height: number) {
  if (!stroke.p.length) return;
  ctx.save();
  ctx.strokeStyle = stroke.c;
  ctx.lineWidth = stroke.w;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  const [firstX, firstY] = stroke.p[0]!;
  ctx.moveTo(firstX * width, firstY * height);
  for (let index = 1; index < stroke.p.length; index += 1) {
    const [x, y] = stroke.p[index]!;
    ctx.lineTo(x * width, y * height);
  }
  if (stroke.p.length === 1) ctx.lineTo(firstX * width + 0.01, firstY * height + 0.01);
  ctx.stroke();
  ctx.restore();
}

function waitForImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>("img"));
  return Promise.all(images.map((image) => {
    if (image.complete && image.naturalWidth > 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => resolve();
      image.addEventListener("load", done, { once: true });
      image.addEventListener("error", done, { once: true });
      window.setTimeout(done, 5_000);
    });
  }));
}

async function waitForExportRender(root: HTMLElement) {
  if (document.fonts?.ready) await document.fonts.ready;

  const hasMath = root.querySelector(".katex") || /\$|\\\(|\\\[/.test(root.textContent ?? "");
  if (hasMath && !(window as Window & { katex?: unknown }).katex) {
    const startedAt = Date.now();
    while (!(window as Window & { katex?: unknown }).katex && Date.now() - startedAt < 5_000) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
  }

  await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
  await waitForImages(root);
}

export function HandwritingBoard({
  testId,
  questionId,
  questionNumber,
  questionPrompt,
  questionOptions,
  questionImageUrl,
  answerLabels,
  open,
  onClose,
  disabled,
  persistence = "server",
}: {
  testId: string;
  questionId: string | null;
  questionNumber: number;
  questionPrompt: string;
  questionOptions: string[];
  questionImageUrl?: string | null;
  answerLabels: string[];
  open: boolean;
  onClose: () => void;
  disabled?: boolean;
  persistence?: "server" | "memory";
}) {
  const t = useTranslations("TestPrep.ui.runnerTools");
  const locale = useLocale();
  const isArabic = !locale.toLowerCase().startsWith("en");
  const toast = useToast();
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [penWidth, setPenWidth] = useState(4);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportNotesUrl, setExportNotesUrl] = useState("");
  const [retryNonce, setRetryNonce] = useState(0);
  const [windowState, setWindowState] = useState({ x: 0, y: 0, size: 520 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const totalPointsRef = useRef(0);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlightRef = useRef(false);
  const saveFailureCountRef = useRef(0);
  const lastSavedRef = useRef(serializeBoard([]));
  const memoryNotesRef = useRef(new Map<string, string>());
  const limitToastShownRef = useRef(false);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextWidth = Math.max(1, Math.round(rect.width * dpr));
    const nextHeight = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
      canvas.width = nextWidth;
      canvas.height = nextHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);
    for (const stroke of strokesRef.current) drawStroke(ctx, stroke, rect.width, rect.height);
  }, []);

  useEffect(() => {
    if (!open || !questionId) return;
    let cancelled = false;
    const request = persistence === "memory"
      ? Promise.resolve({ notes: memoryNotesRef.current.get(questionId) ?? "" })
      : fetch(`/api/tests/training/${encodeURIComponent(testId)}/notes?questionId=${encodeURIComponent(questionId)}`, { cache: "no-store" })
          .then(async (response) => response.ok ? response.json() as Promise<{ notes?: string }> : { notes: "" });
    void request
      .then((payload) => {
        if (cancelled) return;
        const loaded = parseBoard(payload.notes ?? "");
        strokesRef.current = loaded;
        totalPointsRef.current = loaded.reduce((sum, stroke) => sum + stroke.p.length, 0);
        lastSavedRef.current = serializeBoard(loaded);
        setStrokes(loaded);
        setRedoStack([]);
        setDirty(false);
        setLoading(false);
        window.requestAnimationFrame(redraw);
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
          toast.error(t("notesLoadError"));
        }
      });
    return () => { cancelled = true; };
  }, [open, persistence, questionId, redraw, t, testId, toast]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(redraw);
    const canvas = canvasRef.current;
    const observer = canvas && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => redraw()) : null;
    if (canvas && observer) observer.observe(canvas);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [open, redraw]);

  const save = useCallback(async (force = false) => {
    if (!questionId || saveInFlightRef.current) return false;
    const serialized = serializeBoard(strokesRef.current);
    if (!force && serialized === lastSavedRef.current) {
      setDirty(false);
      return true;
    }
    if (new TextEncoder().encode(serialized).length > MAX_SERIALIZED_BYTES) {
      toast.error(t("boardTooLarge"));
      return false;
    }

    if (persistence === "memory") {
      memoryNotesRef.current.set(questionId, serialized);
      lastSavedRef.current = serialized;
      saveFailureCountRef.current = 0;
      setDirty(false);
      return true;
    }

    saveInFlightRef.current = true;
    setSaving(true);
    try {
      const response = await fetch(`/api/tests/training/${encodeURIComponent(testId)}/notes`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, notes: serialized }),
      });
      if (response.status === 413) {
        toast.error(t("boardTooLarge"));
        return false;
      }
      if (!response.ok) throw new Error("save failed");
      lastSavedRef.current = serialized;
      saveFailureCountRef.current = 0;
      setDirty(false);
      return true;
    } catch {
      // Scratch notes must never interrupt the test experience. Keep the local
      // in-memory strokes dirty and retry quietly while this page remains open.
      setDirty(true);
      saveFailureCountRef.current += 1;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      const delay = Math.min(30_000, 1_500 * (2 ** Math.min(saveFailureCountRef.current - 1, 4)));
      retryTimerRef.current = setTimeout(() => setRetryNonce((value) => value + 1), delay);
      return false;
    } finally {
      saveInFlightRef.current = false;
      setSaving(false);
    }
  }, [persistence, questionId, t, testId, toast]);

  useEffect(() => {
    if (!dirty) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => void save(), 900);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [dirty, retryNonce, save, strokes]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
  }, []);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return [
      roundPoint(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))),
      roundPoint(Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))),
    ];
  };

  const beginStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled || loading || event.button !== 0) return;
    if (strokesRef.current.length >= MAX_STROKES || totalPointsRef.current >= MAX_POINTS) {
      if (!limitToastShownRef.current) {
        limitToastShownRef.current = true;
        toast.warning(t("boardLimit"));
      }
      return;
    }
    const point = pointFromEvent(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    currentStrokeRef.current = {
      p: [point],
      w: tool === "eraser" ? Math.max(18, penWidth * 5) : penWidth,
      c: tool === "eraser" ? "#ffffff" : penColor,
    };
  };

  const extendStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = currentStrokeRef.current;
    if (!stroke || totalPointsRef.current + stroke.p.length >= MAX_POINTS) return;
    const point = pointFromEvent(event);
    if (!point) return;
    const previous = stroke.p[stroke.p.length - 1]!;
    const dx = point[0] - previous[0];
    const dy = point[1] - previous[1];
    if ((dx * dx) + (dy * dy) < 0.000004) return;
    stroke.p.push(point);

    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    const ctx = canvas?.getContext("2d");
    if (!canvas || !rect || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStroke(ctx, { ...stroke, p: [previous, point] }, rect.width, rect.height);
  };

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = currentStrokeRef.current;
    if (!stroke) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    currentStrokeRef.current = null;
    const next = [...strokesRef.current, stroke];
    strokesRef.current = next;
    totalPointsRef.current += stroke.p.length;
    setStrokes(next);
    setRedoStack([]);
    setDirty(true);
    window.requestAnimationFrame(redraw);
  };

  const undo = () => {
    const current = strokesRef.current;
    const removed = current[current.length - 1];
    if (!removed) return;
    const next = current.slice(0, -1);
    strokesRef.current = next;
    totalPointsRef.current = Math.max(0, totalPointsRef.current - removed.p.length);
    setStrokes(next);
    setRedoStack((items) => [...items, removed].slice(-50));
    setDirty(true);
    window.requestAnimationFrame(redraw);
  };

  const redo = () => {
    const restored = redoStack[redoStack.length - 1];
    if (!restored || strokesRef.current.length >= MAX_STROKES || totalPointsRef.current + restored.p.length > MAX_POINTS) return;
    const next = [...strokesRef.current, restored];
    strokesRef.current = next;
    totalPointsRef.current += restored.p.length;
    setStrokes(next);
    setRedoStack((items) => items.slice(0, -1));
    setDirty(true);
    window.requestAnimationFrame(redraw);
  };

  const clear = () => {
    if (!strokesRef.current.length) return;
    strokesRef.current = [];
    totalPointsRef.current = 0;
    setStrokes([]);
    setRedoStack([]);
    setDirty(true);
    limitToastShownRef.current = false;
    window.requestAnimationFrame(redraw);
  };

  const startMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const start = windowState;
    const onMove = (moveEvent: PointerEvent) => {
      const renderedSize = Math.min(start.size, window.innerWidth - 24);
      const minX = Math.min(0, -(window.innerWidth - renderedSize - 32));
      const maxY = Math.max(0, window.innerHeight - renderedSize - 92);
      setWindowState((current) => ({
        ...current,
        x: Math.max(minX, Math.min(0, start.x + moveEvent.clientX - startX)),
        y: Math.max(-56, Math.min(maxY, start.y + moveEvent.clientY - startY)),
      }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  };

  const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || window.innerWidth < 640) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const start = windowState;
    const onMove = (moveEvent: PointerEvent) => {
      const maxSize = Math.max(340, Math.min(760, window.innerWidth - 40, window.innerHeight - 96));
      const delta = Math.max(startX - moveEvent.clientX, moveEvent.clientY - startY);
      const size = Math.max(340, Math.min(maxSize, start.size + delta));
      setWindowState((current) => ({ ...current, size }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.requestAnimationFrame(redraw);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  };

  const download = async () => {
    const source = canvasRef.current;
    if (!source || !questionId || exporting) return;
    await save();

    setExportNotesUrl(source.toDataURL("image/png"));
    setExporting(true);
    try {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      const root = exportRef.current;
      if (!root) return;
      await waitForExportRender(root);

      const { default: html2canvas } = await import("html2canvas-pro");
      const rect = root.getBoundingClientRect();
      const rendered = await html2canvas(root, {
        backgroundColor: "#f8fafc",
        scale: 1.5,
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 10_000,
        removeContainer: true,
        foreignObjectRendering: false,
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        scrollX: 0,
        scrollY: -window.scrollY,
      });

      const blob = await new Promise<Blob | null>((resolve) => rendered.toBlob(resolve, "image/png", 0.96));
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ghasham-notes-question-${questionNumber}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
      setExportNotesUrl("");
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[140] bg-transparent" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t("notesTitle")}
        className="absolute right-3 top-20 flex w-[calc(100vw-1.5rem)] max-w-[760px] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl animate-in fade-in zoom-in-95 duration-150 sm:right-5"
        style={{
          width: `min(${windowState.size}px, calc(100vw - 1.5rem))`,
          aspectRatio: "1 / 1",
          transform: `translate(${windowState.x}px, ${windowState.y}px)`,
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button type="button" onClick={() => { void save(true); onClose(); }} className="absolute -top-0 end-1.5 z-30 grid size-9 place-items-center rounded-xl border border-border bg-background shadow-sm transition hover:bg-muted" aria-label={t("close")}><X className="size-4" /></button>

        <div onPointerDown={startMove} className="flex h-9 shrink-0 touch-none cursor-move items-center justify-center border-b border-border bg-muted/35 text-muted-foreground select-none">
          <span className="h-1 w-12 rounded-full bg-muted-foreground/35" />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border p-2 pe-11 sm:p-2.5 sm:pe-12">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <ToolButton active={tool === "pen"} label={t("pen")} onClick={() => setTool("pen")}><PenLine className="size-4" /></ToolButton>
            <ToolButton active={tool === "eraser"} label={t("eraser")} onClick={() => setTool("eraser")}><Eraser className="size-4" /></ToolButton>
          </div>

          <PopoverPrimitive.Root>
            <PopoverPrimitive.Trigger asChild><button type="button" onClick={() => setTool("pen")} className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-2.5 text-xs font-black" aria-label={t("penSize", { size: penWidth })}><span className="size-4 rounded-full bg-foreground" style={{ transform: `scale(${Math.max(.5, penWidth / 5)})` }} />{t("penSize", { size: penWidth })}</button></PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal><PopoverPrimitive.Content sideOffset={8} align="center" collisionPadding={12} className="z-[150] flex gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl">
              {[2, 4, 7].map((width) => <button key={width} type="button" onClick={() => { setTool("pen"); setPenWidth(width); }} className={cn("grid size-9 place-items-center rounded-lg", penWidth === width ? "bg-muted" : "hover:bg-muted")} aria-label={t("penSize", { size: width })}><span className="rounded-full bg-foreground" style={{ width: Math.max(3, width), height: Math.max(3, width) }} /></button>)}
            </PopoverPrimitive.Content></PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>

          <PopoverPrimitive.Root>
            <PopoverPrimitive.Trigger asChild><button type="button" onClick={() => setTool("pen")} className="relative grid size-9 place-items-center rounded-xl border border-border bg-card" aria-label={t("penColor")}><Palette className="size-4" /><span className="absolute size-2.5 translate-x-2 translate-y-2 rounded-full border border-background" style={{ backgroundColor: penColor }} /></button></PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal><PopoverPrimitive.Content sideOffset={8} align="center" collisionPadding={12} className="z-[150] grid grid-cols-5 gap-2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl">
              {PEN_COLORS.map((color) => <button key={color} type="button" onClick={() => { setTool("pen"); setPenColor(color); }} className={cn("size-7 rounded-full border", penColor === color ? "border-foreground ring-2 ring-brand/40" : "border-border")} style={{ backgroundColor: color }} aria-label={`${t("penColor")} ${color}`} />)}
            </PopoverPrimitive.Content></PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>

          <button type="button" onClick={undo} disabled={!strokes.length} className="grid size-9 place-items-center rounded-xl border border-border bg-card transition hover:bg-muted disabled:opacity-40" aria-label={t("undo")}><Undo2 className="size-4" /></button>
          <button type="button" onClick={redo} disabled={!redoStack.length} className="grid size-9 place-items-center rounded-xl border border-border bg-card transition hover:bg-muted disabled:opacity-40" aria-label={t("redo")}><Redo2 className="size-4" /></button>
          <button type="button" onClick={clear} disabled={!strokes.length} className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-destructive disabled:opacity-40" aria-label={t("clearBoard")}><Trash2 className="size-4" /></button>
          <button type="button" onClick={() => void download()} disabled={loading || exporting} aria-label={t("downloadNotes")} title={t("downloadNotes")} className="grid size-9 place-items-center rounded-xl border border-border bg-card transition hover:bg-muted disabled:opacity-45">{exporting ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}</button>
          {saving && <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-label={t("saving")} />}
        </div>

        <div className="relative min-h-0 flex-1 bg-white">
          {loading && <div className="absolute inset-0 z-10 grid place-items-center bg-white/80"><LoaderCircle className="size-5 animate-spin text-muted-foreground" /></div>}
          <canvas
            ref={canvasRef}
            className="block size-full touch-none cursor-crosshair bg-white"
            onPointerDown={beginStroke}
            onPointerMove={extendStroke}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            onContextMenu={(event) => event.preventDefault()}
          />
        </div>

        <button type="button" onPointerDown={startResize} className="absolute bottom-1.5 left-1.5 hidden size-7 cursor-nesw-resize items-center justify-center rounded-lg border border-border bg-background/90 text-muted-foreground shadow-sm sm:flex" aria-label={t("resizeBoard")} title={t("resizeBoard")}>
          <span className="block size-3 border-b-2 border-l-2 border-current" />
        </button>
      </section>

      {exporting && (
        <div
          ref={exportRef}
          data-handwriting-export
          dir={isArabic ? "rtl" : "ltr"}
          className="fixed left-[-20000px] top-0 w-[1500px] bg-slate-50 p-12 text-slate-950"
          style={{ fontFamily: "inherit" }}
          aria-hidden="true"
        >
          <div className="mb-8 flex justify-center">
            <ExportBrandHeader label={t("exportBrandName")} />
          </div>
          <div className="grid grid-cols-2 gap-8" style={{ direction: "ltr" }}>
            <section
              dir={isArabic ? "rtl" : "ltr"}
              className={cn(
                "rounded-3xl border border-slate-200 bg-white p-7 shadow-sm",
                isArabic ? "order-2" : "order-1",
              )}
            >
              <p className="mb-5 text-sm font-black text-slate-500">{t("downloadQuestionTitle", { number: questionNumber })}</p>
              <div className={cn("grid items-start gap-5", questionImageUrl && "grid-cols-[minmax(0,1fr)_220px]")}>
                <div className="text-xl font-black leading-9"><LatexText text={questionPrompt} /></div>
                {questionImageUrl && (
                  <div className="relative w-[220px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50 p-2">
                    <Image
                      src={questionImageUrl}
                      alt=""
                      width={440}
                      height={320}
                      unoptimized
                      loading="eager"
                      className="mx-auto h-40 w-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="mt-6 grid gap-3">
                {questionOptions.map((option, index) => (
                  <div key={index} className="flex min-h-16 w-full items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-start">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-black text-slate-500">
                      {answerLabels[index] ?? String.fromCharCode(65 + index)}
                    </span>
                    <LatexText text={option} className="pt-1 text-base font-bold leading-7" />
                  </div>
                ))}
              </div>
            </section>

            <section
              dir={isArabic ? "rtl" : "ltr"}
              className={cn(
                "flex min-h-[760px] flex-col rounded-3xl border border-slate-200 bg-white p-7 shadow-sm",
                isArabic ? "order-1" : "order-2",
              )}
            >
              <p className="mb-5 text-sm font-black text-slate-500">{t("notes")}</p>
              <div className="grid min-h-0 flex-1 place-items-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-4">
                <div
                  className="aspect-square w-full max-w-[650px] bg-contain bg-center bg-no-repeat"
                  style={{ backgroundImage: exportNotesUrl ? `url(${JSON.stringify(exportNotesUrl)})` : undefined }}
                />
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton({ active, label, onClick, children }: { active: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={cn("grid size-8 place-items-center rounded-lg transition", active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")} aria-label={label} title={label}>{children}</button>;
}
