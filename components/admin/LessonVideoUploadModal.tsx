"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, CircleX, Eye, LoaderCircle, Scissors, UploadCloud, X } from "lucide-react";

import { AdminModal } from "@/components/admin/AdminModal";
import { Button } from "@/components/ui/button";

type Upload = { id: string; fileName: string; fileSize: number; offset: number; chunkSha256?: string[]; state: "uploading" | "processing" | "ready" | "failed"; eventId: string | null };
const CHUNK_SIZE = 8 * 1024 * 1024;
const formatSize = (bytes: number) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
async function jsonResponse(response: Response) {
  const text = await response.text();
  try { return text ? JSON.parse(text) as Record<string, unknown> : {}; }
  catch { throw new Error("INVALID_SERVER_RESPONSE"); }
}

export function LessonVideoUploadModal({ lessonId, instructorId, freeExplanationLessonId, hasVideo = false }: { lessonId?: string; instructorId?: string; freeExplanationLessonId?: string; hasVideo?: boolean }) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [cutStart, setCutStart] = useState(0);
  const [cutEnd, setCutEnd] = useState(0);
  const [cutEnabled, setCutEnabled] = useState(false);
  const uploadTarget = freeExplanationLessonId
    ? `freeExplanationLessonId=${encodeURIComponent(freeExplanationLessonId)}`
    : `lessonId=${encodeURIComponent(lessonId ?? "")}&instructorId=${encodeURIComponent(instructorId ?? "")}`;
  const uploadError = (code: string | undefined) => code === "UPLOAD_STORAGE_UNAVAILABLE" ? t("videoStorageUnavailable") : t("videoUploadFailed");

  const loadExisting = useCallback(async () => {
    const response = await fetch(`/api/admin/lesson-video-uploads?${uploadTarget}`, { cache: "no-store" });
    if (!response.ok) {
      const body = await jsonResponse(response);
      if (body.error === "UPLOAD_STORAGE_UNAVAILABLE") setError(t("videoStorageUnavailable"));
      return;
    }
    const body = await jsonResponse(response) as unknown as { uploads: Upload[] };
    const latest = body.uploads.at(-1) ?? null;
    if (latest) {
      const detail = await fetch(`/api/admin/lesson-video-uploads/${latest.id}`, { cache: "no-store" });
      const restored = detail.ok ? await jsonResponse(detail) as unknown as Upload : latest;
      setUpload(restored); setProgress(restored.fileSize ? Math.floor(restored.offset / restored.fileSize * 100) : 0);
    }
  }, [uploadTarget, t]);

  useEffect(() => {
    const handle = window.setTimeout(() => { void loadExisting(); }, 0);
    return () => window.clearTimeout(handle);
  }, [loadExisting]);

  useEffect(() => {
    if (upload?.state !== "processing") return;
    let active = true;
    const check = async () => {
      const response = await fetch(`/api/admin/lesson-video-uploads/${upload.id}`, { cache: "no-store" }).catch(() => null);
      if (!active || !response) return;
      if (!response.ok) {
        const failure = await jsonResponse(response);
        if (failure.error === "UPLOAD_STORAGE_UNAVAILABLE") setError(t("videoStorageUnavailable"));
        return;
      }
      const body = await response.json() as Upload;
      setUpload(body);
      if (body.state === "failed") setError(t("videoUploadFailed"));
      if (body.state === "ready") router.refresh();
    };
    void check();
    const timer = window.setInterval(() => void check(), 8000);
    return () => { active = false; window.clearInterval(timer); };
  }, [upload?.id, upload?.state, router, t]);

  const sendChunk = (id: string, offset: number, chunk: Blob) => new Promise<{ offset: number; checksum: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let checksum = "";
    xhr.open("PATCH", `/api/admin/lesson-video-uploads/${id}`);
    xhr.setRequestHeader("Upload-Offset", String(offset));
    xhr.setRequestHeader("Content-Type", "application/offset+octet-stream");
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { const parsed = (xhr.responseText ? JSON.parse(xhr.responseText) : {}) as { offset?: number }; resolve({ offset: parsed.offset ?? offset + chunk.size, checksum }); } catch { reject(new Error("INVALID_SERVER_RESPONSE")); }
      } else {
        try { const body = JSON.parse(xhr.responseText) as { error?: string }; reject(new Error(body.error || "UPLOAD_FAILED")); }
        catch { reject(new Error("UPLOAD_FAILED")); }
      }
    };
    xhr.onerror = () => reject(new Error("UPLOAD_CONNECTION_LOST"));
    xhr.onabort = () => reject(new Error("UPLOAD_INTERRUPTED"));
    void chunk.arrayBuffer().then((bytes) => crypto.subtle.digest("SHA-256", bytes)).then((digest) => {
      checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      xhr.setRequestHeader("Upload-Checksum", checksum);
      xhr.send(chunk);
    }).catch(() => reject(new Error("UPLOAD_CHECKSUM_FAILED")));
  });

  const resumeWith = async (selectedFile: File, session: Upload) => {
    if (selectedFile.name !== session.fileName || selectedFile.size !== session.fileSize) { setError(t("sameFileToResume")); return; }
    setBusy(true); setError("");
    let offset = session.offset;
    try {
      const savedChunks = session.chunkSha256 ?? [];
      for (let index = 0; index < savedChunks.length; index += 1) {
        const start = index * CHUNK_SIZE;
        const bytes = await selectedFile.slice(start, Math.min(start + CHUNK_SIZE, session.offset)).arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
        if (actual !== savedChunks[index]) throw new Error("UPLOAD_FILE_MISMATCH");
      }
      while (offset < selectedFile.size) {
        const chunk = selectedFile.slice(offset, Math.min(offset + CHUNK_SIZE, selectedFile.size));
        const result = await sendChunk(session.id, offset, chunk);
        offset = result.offset;
        setProgress(Math.floor(offset / selectedFile.size * 100));
        setUpload((current) => current ? { ...current, offset, chunkSha256: [...(current.chunkSha256 ?? []), result.checksum] } : current);
      }
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "UPLOAD_FILE_MISMATCH" ? t("sameFileToResume") : uploadError(cause instanceof Error ? cause.message : undefined));
      const response = await fetch(`/api/admin/lesson-video-uploads/${session.id}`, { cache: "no-store" }).catch(() => null);
      if (response?.ok) setUpload(await jsonResponse(response) as unknown as Upload);
    } finally { setBusy(false); }
  };

  const chooseFile = async (selectedFile: File | null) => {
    if (!selectedFile) return;
    setError("");
    if (!/\.(mp4|mov|m4v|webm)$/i.test(selectedFile.name)) { setError(t("videoFileOnly")); return; }
    if (upload?.state === "uploading") { await resumeWith(selectedFile, upload); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/lesson-video-uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(freeExplanationLessonId ? { freeExplanationLessonId } : { lessonId, instructorId }), fileName: selectedFile.name, fileSize: selectedFile.size }) });
      const body = await jsonResponse(response) as unknown as Upload & { error?: string };
      if (!response.ok) throw new Error(body.error || "UPLOAD_SESSION_FAILED");
      setUpload(body); setProgress(0);
      await resumeWith(selectedFile, body);
    } catch (cause) {
      if (cause instanceof Error && cause.message === "UPLOAD_ALREADY_EXISTS") { await loadExisting(); setError(t("sameFileToResume")); }
      else setError(uploadError(cause instanceof Error ? cause.message : undefined));
    }
    finally { setBusy(false); }
  };

  const complete = async () => {
    if (!upload || upload.offset !== upload.fileSize) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/admin/lesson-video-uploads/${upload.id}/complete`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cutRange: cutEnabled ? { startMs: cutStart, endMs: cutEnd } : null }) });
      const body = await jsonResponse(response) as unknown as Upload & { error?: string };
      if (!response.ok) throw new Error(body.error || "OPENCAST_INGEST_FAILED");
      setUpload(body);
    } catch (cause) { setError(uploadError(cause instanceof Error ? cause.message : undefined)); }
    finally { setBusy(false); }
  };

  const cancel = async () => {
    if (!upload) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/lesson-video-uploads/${upload.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("CANCEL_FAILED");
      setUpload(null); setProgress(0); setPreviewOpen(false);
    } catch { setError(t("videoUploadFailed")); }
    finally { setBusy(false); }
  };

  const acceptDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault(); dragDepth.current = 0; setDragging(false);
    void chooseFile(event.dataTransfer.files?.[0] ?? null);
  };
  const previewSrc = upload ? `/api/admin/lesson-video-uploads/${upload.id}/preview` : "";

  return <AdminModal title={hasVideo ? t("replaceLessonVideo") : t("uploadLessonVideo")} size="lg" autoCloseOnSubmit={false} trigger={<Button type="button" size="sm" variant={hasVideo ? "outline" : "solid"} color="brand"><UploadCloud className="size-4"/>{hasVideo ? t("replaceLessonVideo") : t("uploadLessonVideo")}</Button>}>
    <div className="grid gap-4">
      {(!upload || upload.state === "failed") && <button type="button" onClick={() => inputRef.current?.click()} onDragEnter={(event) => { event.preventDefault(); dragDepth.current += 1; setDragging(true); }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event) => { event.preventDefault(); dragDepth.current -= 1; if (dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }} onDrop={acceptDrop} className={`grid min-h-36 place-items-center rounded-2xl border border-dashed px-5 py-7 text-center transition ${dragging ? "border-brand bg-brand/10" : "border-border bg-muted/20 hover:border-brand/50"}`}>
        <span><UploadCloud className="mx-auto size-8 text-brand"/><span className="mt-3 block text-sm font-black">{t("chooseVideo")}</span><span className="mt-1 block text-xs text-muted-foreground">{t("videoFileLimit")}</span></span>
      </button>}
      <input ref={inputRef} className="sr-only" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" onChange={(event) => { void chooseFile(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ""; }}/>

      {upload && <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-background p-3">
        {upload.state === "processing" ? <LoaderCircle className="size-5 shrink-0 animate-spin text-brand"/> : upload.state === "ready" ? <Check className="size-5 shrink-0 text-emerald-600"/> : upload.state === "failed" ? <CircleX className="size-5 shrink-0 text-destructive"/> : <div className="relative grid size-10 shrink-0 place-items-center"><svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="3"/><circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeDasharray={`${Math.round(progress * 1.07)} 107`} strokeLinecap="round" strokeWidth="3" className="text-brand"/></svg><span className="text-[10px] font-black tabular-nums">{progress}%</span></div>}
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-black">{upload.fileName}</p><p className="mt-0.5 text-xs text-muted-foreground">{formatSize(upload.offset)} / {formatSize(upload.fileSize)} · {upload.state === "processing" ? t("videoProcessingInProgress") : upload.state === "ready" ? t("videoUploadReady") : upload.state === "failed" ? t("videoUploadFailed") : t("videoUploadInProgress")}</p></div>
        <button type="button" aria-label={t("removeQueuedVideo")} disabled={busy || upload.state === "ready"} onClick={() => void cancel()} className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"><X className="size-4"/></button>
      </div>}

      {upload?.state === "uploading" && !busy && upload.offset < upload.fileSize && <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-bold text-muted-foreground">{t("sameFileToResume")}</span><Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>{t("resumeUpload")}</Button></div>}
      {upload?.state === "uploading" && upload.offset === upload.fileSize && <div className="flex flex-wrap items-center justify-between gap-3"><Button type="button" variant="outline" onClick={() => setPreviewOpen((value) => !value)}><Eye className="size-4"/>{t("previewVideo")}</Button><Button type="button" color="brand" disabled={busy} onClick={() => void complete()}>{busy ? <LoaderCircle className="size-4 animate-spin"/> : <UploadCloud className="size-4"/>}{t("saveAndProcessVideo")}</Button></div>}
      {upload?.state === "failed" && <Button type="button" variant="outline" onClick={() => void cancel()}>{t("cancelUpload")}</Button>}
      {upload?.state === "ready" && <div className="rounded-xl bg-emerald-500/10 p-3 text-sm font-bold text-emerald-700 dark:text-emerald-300">{t("videoUploadReady")}</div>}
      {previewOpen && upload && <div className="grid gap-3 overflow-hidden rounded-2xl border border-border bg-background p-3">
        <video key={upload.id} src={previewSrc} controls playsInline className="aspect-video max-h-[55vh] w-full rounded-xl bg-black" onLoadedMetadata={(event) => { const duration = Math.floor(event.currentTarget.duration * 1000); setDurationMs(duration); setCutEnd(duration); }}/>
        <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={cutEnabled} onChange={(event) => setCutEnabled(event.target.checked)} />{t("trimVideo")}</label>
        {cutEnabled && <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-xs font-bold text-muted-foreground">{t("cutStart")}<input type="number" min={0} max={durationMs / 1000} step="0.1" value={(cutStart / 1000).toFixed(1)} onChange={(event) => setCutStart(Math.round(Number(event.target.value) * 1000))} className="rounded-xl border border-border bg-background px-3 py-2 text-foreground" /></label>
          <label className="grid gap-1 text-xs font-bold text-muted-foreground">{t("cutEnd")}<input type="number" min={0.1} max={durationMs / 1000} step="0.1" value={(cutEnd / 1000).toFixed(1)} onChange={(event) => setCutEnd(Math.round(Number(event.target.value) * 1000))} className="rounded-xl border border-border bg-background px-3 py-2 text-foreground" /></label>
          <p className="col-span-2 text-xs text-muted-foreground">{t("cutRangeHint", { duration: (durationMs / 1000).toFixed(1) })}</p>
        </div>}
        <div className="flex justify-end"><Button type="button" size="sm" variant="outline" onClick={() => setPreviewOpen(false)}><Scissors className="size-4"/>{t("finishEditing")}</Button></div>
      </div>}
      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive">{error}</p>}
    </div>
  </AdminModal>;
}
