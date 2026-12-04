"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/Card";

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function QuestionImagePicker({ name, label, hint, currentFileName, currentSrc, removeLabel, replaceLabel, errors, maxBytes = MAX_BYTES, acceptedTypes = TYPES, allowRemove = true, required = false }: { name: string; label: string; hint: string; currentFileName?: string | null; currentSrc?: string | null; removeLabel: string; replaceLabel?: string; errors: { invalid: string; tooLarge: string }; maxBytes?: number; acceptedTypes?: readonly string[]; allowRemove?: boolean; required?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const choose = (candidate: File | null) => {
    setError("");
    if (!candidate) return;
    if (!acceptedTypes.includes(candidate.type)) { if (inputRef.current) { inputRef.current.value = ""; inputRef.current.setCustomValidity(errors.invalid); } setFile(null); setPreview(""); setError(errors.invalid); return; }
    if (candidate.size > maxBytes) { if (inputRef.current) { inputRef.current.value = ""; inputRef.current.setCustomValidity(errors.tooLarge); } setFile(null); setPreview(""); setError(errors.tooLarge); return; }
    inputRef.current?.setCustomValidity("");
    setFile(candidate);
    setPreview(URL.createObjectURL(candidate));
    setRemoveExisting(false);
  };

  useEffect(() => {
    const onPastedImage = (event: Event) => {
      const candidate = (event as CustomEvent<unknown>).detail;
      if (!(candidate instanceof File) || !inputRef.current) return;
      const transfer = new DataTransfer();
      transfer.items.add(candidate);
      inputRef.current.files = transfer.files;
      choose(candidate);
    };
    document.addEventListener("question-image-pasted", onPastedImage);
    return () => document.removeEventListener("question-image-pasted", onPastedImage);
  // `choose` intentionally reads the latest localized error strings and upload constraints.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors.invalid, errors.tooLarge, maxBytes, acceptedTypes]);

  const drop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped || !inputRef.current) return;
    const transfer = new DataTransfer();
    transfer.items.add(dropped);
    inputRef.current.files = transfer.files;
    choose(dropped);
  };

  const reset = () => {
    setFile(null);
    setPreview("");
    setError("");
    if (inputRef.current) { inputRef.current.value = ""; inputRef.current.setCustomValidity(""); }
  };

  return (
    <div className="grid gap-2">
      <span className="text-sm font-bold">{label}</span>
      <Card className="grid gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-center sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          {preview || (currentSrc && !removeExisting) ? <Image src={preview || currentSrc || ""} alt="" width={64} height={64} unoptimized className="size-16 shrink-0 rounded-xl border border-border bg-background object-contain" /> : <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><ImagePlus className="size-5" /></span>}
          <div className="min-w-0"><p className="truncate text-xs font-bold">{file?.name ?? (removeExisting ? removeLabel : currentFileName ?? label)}</p><p className="mt-1 text-[11px] font-medium text-muted-foreground">{hint}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <input ref={inputRef} type="file" name={name} accept={acceptedTypes.join(",")} required={required} className="sr-only" onChange={(event) => choose(event.currentTarget.files?.[0] ?? null)} />
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}><UploadCloud className="size-4" />{currentSrc ? replaceLabel ?? label : label}</Button>
          {file && <Button type="button" size="icon-sm" variant="ghost" color="destructive" title={removeLabel} aria-label={removeLabel} onClick={reset}><Trash2 className="size-4" /></Button>}
          {allowRemove && currentFileName && !file && <label className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground"><input type="checkbox" name="removeImage" value="true" checked={removeExisting} onChange={(event) => setRemoveExisting(event.target.checked)} className="accent-brand" />{removeLabel}</label>}
        </div>
        <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => { event.preventDefault(); }} onDrop={drop} className="col-span-full rounded-lg border border-dashed border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:border-brand hover:text-brand">{hint}</button>
        {error && <p className="col-span-full rounded-lg bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">{error}</p>}
      </Card>
    </div>
  );
}
