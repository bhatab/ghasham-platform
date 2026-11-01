"use client";

import { useRef, useState, type DragEvent } from "react";
import { CheckCircle2, FileText, UploadCloud } from "lucide-react";
import { useTranslations } from "next-intl";

const MAX_MB = 20;

export function BookFilePicker({ required, label }: { required: boolean; label: string }) {
  const t = useTranslations("Admin");
  const inputRef = useRef<HTMLInputElement>(null);
  const [info, setInfo] = useState<{ name: string; size: string } | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const inspectFile = (file: File | null) => {
    setError("");
    if (!file) { setInfo(null); return; }
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const sizeMb = file.size / 1024 / 1024;
    setInfo({ name: file.name, size: `${sizeMb.toFixed(2)} MB` });
    let message = "";
    if (extension !== "pdf" || (file.type && file.type !== "application/pdf" && file.type !== "application/octet-stream")) message = t("pdfOnly");
    else if (sizeMb > MAX_MB) message = t("fileTooLarge", { max: MAX_MB });
    setError(message);
    inputRef.current?.setCustomValidity(message);
  };

  const acceptDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (!file || !inputRef.current) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    inputRef.current.files = transfer.files;
    inspectFile(file);
  };

  return (
    <div className="grid min-w-0 gap-2 text-sm font-bold">
      <span>{label}</span>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDragging(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
        onDrop={acceptDrop}
        className={`group flex min-h-28 w-full flex-col items-center justify-center rounded-2xl border border-dashed px-5 py-6 text-center transition ${dragging ? "border-brand bg-brand/[0.07] ring-2 ring-brand/10" : "border-border bg-muted/20 hover:border-brand/45 hover:bg-brand/[0.04]"}`}
      >
        <span className="grid size-10 place-items-center rounded-2xl bg-brand/10 text-brand transition group-hover:scale-105"><UploadCloud className="size-5" /></span>
        <span className="mt-3 text-sm font-black text-foreground">{t("chooseOrDropPdfFile")}</span>
        <span className="mt-1 text-xs font-medium text-muted-foreground">{t("pdfUploadLimit", { max: MAX_MB })}</span>
      </button>
      <input ref={inputRef} name="file" type="file" required={required} accept="application/pdf,.pdf" className="sr-only" onChange={(event) => inspectFile(event.currentTarget.files?.[0] ?? null)} />
      {info && <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><FileText className="size-4" /></span><span className="min-w-0 flex-1 text-start"><span className="block truncate text-xs font-black text-foreground">{info.name}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">{info.size}</span></span>{!error && <CheckCircle2 className="size-5 shrink-0 text-success" />}</div>}
      {error && <span className="rounded-lg bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">{error}</span>}
    </div>
  );
}
