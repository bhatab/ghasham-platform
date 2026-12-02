"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { BookOpen, Eraser, LoaderCircle, Minus, Pencil, Plus, X } from "lucide-react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import { useTranslations } from "next-intl";
import { readBook } from "@/features/test-prep/client/offline-store";
import { ColorPickerPopover } from "@/components/ui/ColorPickerPopover";

type Stroke = { id: string; page: number; color: string; points: Array<[number, number]> };

export function LessonBookViewer({
  title, bookId, url, startPage, endPage, onClose, embedded = false, showHeader = true,
}: {
  title: string; bookId: string; url: string; startPage: number | null; endPage: number | null;
  onClose: () => void; embedded?: boolean; showHeader?: boolean;
}) {
  const t = useTranslations("Lessons");
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [pageRatio, setPageRatio] = useState(0.707);
  const [hostWidth, setHostWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [pen, setPen] = useState(false);
  const [eraser, setEraser] = useState(false);
  const [penColor, setPenColor] = useState("#e11d48");
  const [pageInput, setPageInput] = useState("1");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [error, setError] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const activeStroke = useRef<string | null>(null);
  const pointsRef = useRef<Array<[number, number]>>([]);
  const pointers = useRef(new Map<number, [number, number]>());
  const pinchDistance = useRef(0);
  const lastPanPoint = useRef<[number, number] | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRender = useRef<RenderTask | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedTask: PDFDocumentLoadingTask | null = null;
    const load = async () => {
      setLoading(true); setError(false); setDocument(null); setPage(1); setStrokes([]); setZoom(1);
      try {
        GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
        const viewUrl = new URL(url, window.location.origin);
        viewUrl.searchParams.set("view", "1");
        let source: ArrayBuffer;
        try {
          const response = await fetch(viewUrl, { credentials: "same-origin", cache: "no-store" });
          if (!response.ok) throw new Error("BOOK_UNAVAILABLE");
          source = await response.arrayBuffer();
        } catch {
          if (navigator.onLine) throw new Error("BOOK_UNAVAILABLE");
          const local = await readBook(bookId);
          if (!local) throw new Error("BOOK_UNAVAILABLE");
          source = await local.blob.arrayBuffer();
        }
        loadedTask = getDocument({
          data: new Uint8Array(source), useSystemFonts: true, cMapUrl: "/vendor/pdfjs/cmaps/", cMapPacked: true,
          standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
        });
        const original = await loadedTask.promise;
        const firstPage = startPage ?? 1;
        const lastPage = endPage ?? original.numPages;
        if (firstPage < 1 || lastPage < firstPage || lastPage > original.numPages) throw new Error("BOOK_PAGE_RANGE_INVALID");
        const firstSize = (await original.getPage(firstPage)).getViewport({ scale: 1 });
        if (cancelled) { await loadedTask.destroy(); return; }
        setPageRatio(firstSize.height / firstSize.width);
        setPageCount(lastPage - firstPage + 1); setDocument(original);
      } catch { if (!cancelled) setError(true); await loadedTask?.destroy().catch(() => undefined); }
      finally { if (!cancelled) setLoading(false); }
    };
    void load();
    return () => { cancelled = true; activeRender.current?.cancel(); void loadedTask?.destroy(); };
  }, [bookId, endPage, startPage, url]);

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHostWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading, error]);

  useEffect(() => {
    if (!document || !canvasRef.current || !hostWidth) return;
    let cancelled = false;
    activeRender.current?.cancel();
    const render = async () => {
      const pdfPage = await document.getPage((startPage ?? 1) + page - 1);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const width = Math.max(1, Math.min(900, hostWidth - 24) * zoom);
      const scale = width / baseViewport.width;
      const viewport = pdfPage.getViewport({ scale });
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      if (!canvas.getContext("2d", { alpha: false })) throw new Error("CANVAS_UNAVAILABLE");
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      setPageRatio(viewport.height / viewport.width);
      activeRender.current = pdfPage.render({ canvas, viewport, transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0], background: "#ffffff" });
      try { await activeRender.current.promise; } catch (error) { if (!cancelled && !(error instanceof Error && error.name === "RenderingCancelledException")) setError(true); }
    };
    void render().catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; activeRender.current?.cancel(); };
  }, [document, hostWidth, page, startPage, zoom]);

  const beginStroke = (event: ReactPointerEvent<SVGSVGElement>) => {
    if ((!pen && !eraser) || event.button !== 0) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const point: [number, number] = [((event.clientX - rect.left) / rect.width) * 1000, ((event.clientY - rect.top) / rect.height) * 1000];
    if (eraser) {
      const threshold = 25;
      setStrokes((current) => current.filter((stroke) => stroke.page !== page || !stroke.points.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < threshold)));
      return;
    }
    pointsRef.current = [point]; activeStroke.current = `${Date.now()}-${Math.random()}`;
  };
  const moveStroke = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (eraser) {
      if (!event.currentTarget.hasPointerCapture(event.pointerId) || !(event.buttons & 1)) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const [x, y] = [((event.clientX - rect.left) / rect.width) * 1000, ((event.clientY - rect.top) / rect.height) * 1000];
      setStrokes((current) => current.filter((stroke) => stroke.page !== page || !stroke.points.some(([px, py]) => Math.hypot(px - x, py - y) < 25)));
      return;
    }
    if (activeStroke.current === null) return;
    const id = activeStroke.current;
    const rect = event.currentTarget.getBoundingClientRect();
    pointsRef.current.push([((event.clientX - rect.left) / rect.width) * 1000, ((event.clientY - rect.top) / rect.height) * 1000]);
    setStrokes((current) => [...current.filter((stroke) => stroke.id !== id), { id, page, color: penColor, points: [...pointsRef.current] }]);
  };
  const endStroke = () => {
    if (activeStroke.current === null) return;
    const id = activeStroke.current;
    const points = [...pointsRef.current];
    setStrokes((current) => [...current.filter((stroke) => stroke.id !== id), { id, page, color: penColor, points }]);
    pointsRef.current = []; activeStroke.current = null;
  };
  const onPinchPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pen || eraser) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (pointers.current.size === 1) lastPanPoint.current = [event.clientX, event.clientY];
    if (pointers.current.size === 2) {
      const [[ax, ay], [bx, by]] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(ax - bx, ay - by);
    }
  };
  const onPinchPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (pointers.current.size < 2) {
      const previous = lastPanPoint.current;
      if (previous) {
        event.currentTarget.scrollLeft -= event.clientX - previous[0];
        event.currentTarget.scrollTop -= event.clientY - previous[1];
      }
      lastPanPoint.current = [event.clientX, event.clientY];
      return;
    }
    if (!pinchDistance.current) return;
    const [[ax, ay], [bx, by]] = [...pointers.current.values()];
    const distance = Math.hypot(ax - bx, ay - by);
    if (distance > 0) setZoom((current) => Math.max(0.6, Math.min(2.5, current * distance / pinchDistance.current)));
    pinchDistance.current = distance;
  };
  const onPinchPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = 0;
    lastPanPoint.current = pointers.current.size === 1 ? [...pointers.current.values()][0] : null;
  };

  const pageStrokes = strokes.filter((stroke) => stroke.page === page);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setPageInput(String(page)));
    return () => window.cancelAnimationFrame(frame);
  }, [page]);
  const commitPage = () => {
    const next = Number(pageInput);
    if (Number.isInteger(next)) setPage(Math.max(1, Math.min(pageCount || 1, next)));
    else setPageInput(String(page));
  };
  const controls = <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-center gap-2 border-t border-border bg-card px-2 py-2 sm:gap-3 sm:px-4">
    <label dir="rtl" className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><span>{t("pageNumber")}</span><input type="text" inputMode="numeric" pattern="[0-9]*" value={pageInput} onChange={(event) => setPageInput(event.target.value.replace(/[^0-9]/g, ""))} onBlur={commitPage} onKeyDown={(event) => { if (event.key === "Enter") { commitPage(); event.currentTarget.blur(); } }} className="w-16 rounded-lg border border-border bg-background px-2 py-1.5 text-center font-black text-foreground" dir="ltr"/><span dir="ltr" className="whitespace-nowrap"><bdi>{page}</bdi> / <bdi>{pageCount || "—"}</bdi></span></label>
    <span className="mx-1 h-6 w-px bg-border" />
    <button type="button" title={t("zoomOut")} disabled={zoom <= 0.5} onClick={() => setZoom((value) => Math.max(0.5, value - 0.1))} className="grid size-9 place-items-center rounded-xl border border-border hover:bg-muted disabled:opacity-40"><Minus className="size-4"/></button>
    <span className="w-12 text-center text-xs font-black tabular-nums" dir="ltr">{Math.round(zoom * 100)}%</span>
    <button type="button" title={t("zoomIn")} disabled={zoom >= 3.5} onClick={() => setZoom((value) => Math.min(3.5, value + 0.1))} className="grid size-9 place-items-center rounded-xl border border-border hover:bg-muted disabled:opacity-40"><Plus className="size-4"/></button>
    <span className="mx-1 h-6 w-px bg-border" />
    <button type="button" aria-pressed={pen} title={t("penTool")} onClick={() => { setPen((value) => !value); setEraser(false); }} className={`grid size-9 place-items-center rounded-xl border transition ${pen ? "border-brand bg-brand text-white" : "border-border hover:bg-muted"}`}><Pencil className="size-4"/></button>
    <button type="button" aria-pressed={eraser} title={t("eraserTool")} onClick={() => { setEraser((value) => !value); setPen(false); }} className={`grid size-9 place-items-center rounded-xl border transition ${eraser ? "border-brand bg-brand text-white" : "border-border hover:bg-muted"}`}><Eraser className="size-4"/></button>
    <ColorPickerPopover value={penColor} onChange={setPenColor} label={t("penColor")}/>
  </div>;

  return <div className={embedded ? "flex h-full min-h-0 flex-col bg-background" : "fixed inset-0 z-[120] flex animate-in fade-in-0 duration-200 flex-col bg-background"}>
    {showHeader && <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-3 sm:px-5">
      <span className="grid size-9 place-items-center rounded-xl bg-brand/10 text-brand"><BookOpen className="size-4"/></span>
      <h2 className="min-w-0 flex-1 truncate text-sm font-black sm:text-base">{title}</h2>
      <button type="button" onClick={onClose} aria-label={t("closeBook")} className="grid size-9 place-items-center rounded-xl border border-border hover:bg-muted"><X className="size-4"/></button>
    </header>}
    {error ? <div role="alert" className="grid min-h-0 flex-1 place-items-center p-6 text-center text-sm font-bold text-destructive">{t("bookUnavailable")}</div>
      : loading ? <div className="grid min-h-0 flex-1 place-items-center"><LoaderCircle className="size-7 animate-spin text-brand"/><span className="sr-only">{t("bookLoading")}</span></div>
        : <><div ref={hostRef} onPointerDown={onPinchPointerDown} onPointerMove={onPinchPointerMove} onPointerUp={onPinchPointerUp} onPointerCancel={onPinchPointerUp} className="min-h-0 flex-1 touch-none overflow-auto bg-muted/50 p-3 sm:p-6">
          <div className="relative mx-auto overflow-hidden bg-white shadow-lg" style={{ width: hostWidth ? Math.min(900, hostWidth - 24) * zoom : "100%", aspectRatio: `1 / ${pageRatio}` }}>
              <canvas ref={canvasRef} aria-label={`${title} — ${page}`} className="absolute inset-0 block" />
              <svg aria-label={t("penTool")} className={`absolute inset-0 size-full ${pen || eraser ? "touch-none cursor-crosshair" : "pointer-events-none"}`} viewBox="0 0 1000 1000" preserveAspectRatio="none" onPointerDown={beginStroke} onPointerMove={moveStroke} onPointerUp={endStroke} onPointerCancel={endStroke}>
                {pageStrokes.map((stroke) => <polyline key={stroke.id} points={stroke.points.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke={stroke.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
              </svg>
          </div>
        </div>{controls}</>}
  </div>;
}
