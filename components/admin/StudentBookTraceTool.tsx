"use client";

import { useActionState, useRef, useState, type DragEvent } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, UploadCloud } from "lucide-react";

import { getDateLocale } from "@/i18n/format";
import { traceStudentBookPdf, type BookTraceResult } from "@/actions/admin/book-trace";
import { Button } from "@/components/ui/button";
import StableButtonContent from "@/components/ui/StableButtonContent";

const initialState: BookTraceResult = { ok: false };

export function StudentBookTraceTool({ labels, locale }: { labels: Record<string, string>; locale: string }) {
  const [state, action, pending] = useActionState(traceStudentBookPdf, initialState);
  const inputRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<{ name: string; size: string } | null>(null);
  const row = state.download;

  const pick = (file?: File) => {
    if (!file || !inputRef.current) return setSelected(null);
    const transfer = new DataTransfer(); transfer.items.add(file); inputRef.current.files = transfer.files;
    setSelected({ name: file.name, size: `${(file.size / 1024 / 1024).toFixed(2)} MB` });
  };
  const handleDrop = (event: DragEvent<HTMLButtonElement>) => { event.preventDefault(); pick(event.dataTransfer.files?.[0]); };
  const statusLabel = row ? row.documentType === "paper_test" ? labels.success : labels[row.status] ?? row.status : "";

  return <div className="grid gap-5">
    <form action={action} className="grid gap-4">
      <div className="grid gap-2 text-sm font-bold">
        <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} className="group flex min-h-32 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/20 px-5 py-6 text-center transition hover:border-brand/45 hover:bg-brand/[0.04]">
          <span className="grid size-10 place-items-center rounded-2xl bg-brand/10 text-brand transition group-hover:scale-105"><UploadCloud className="size-5" /></span>
          <span className="mt-3 text-sm font-black text-foreground">{labels.chooseFile}</span>
          <span className="mt-1 text-xs font-medium text-muted-foreground">{labels.uploadDropHint}</span>
          <span className="mt-1 text-xs font-medium text-muted-foreground">{labels.pdfLimit}</span>
        </button>
        <input ref={inputRef} name="file" type="file" accept="application/pdf,.pdf" required className="sr-only" onChange={(event) => pick(event.target.files?.[0])} />
        {selected && <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><FileText className="size-4" /></span><span className="min-w-0 flex-1 text-start"><span className="block truncate text-xs font-black text-foreground">{selected.name}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">{selected.size}</span></span><CheckCircle2 className="size-5 shrink-0 text-success" /></div>}
      </div>
      <Button type="submit" color="brand" disabled={pending}><StableButtonContent loading={pending}><span>{labels.analyze}</span></StableButtonContent></Button>
    </form>

    {state.error && <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm font-bold text-destructive">{labels[state.error] ?? labels.unknownError}</div>}
    {row && <div className="space-y-4 rounded-2xl border border-border bg-muted/15 p-4 sm:p-5"><dl className="grid gap-3 sm:grid-cols-2"><Item label={labels.documentType} value={row.documentType === "paper_test" ? labels.paperTestDocument : labels.bookDocument} /><Item label={labels.fileName} value={row.fileName} /><Item label={labels.studentName} value={row.studentName} /><Item label={labels.studentNumber} value={row.phone} mono /><Item label={labels.downloadDate} value={new Intl.DateTimeFormat(getDateLocale(locale), { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.createdAt))} /><Item label={labels.downloadStatusLabel} value={statusLabel} /></dl><Button asChild color="brand" className="w-full"><Link href={`/admin/students/${row.studentId}`}>{labels.openStudent}</Link></Button></div>}
  </div>;
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div className="rounded-xl border border-border bg-background/80 p-3"><dt className="text-xs font-bold text-muted-foreground">{label}</dt><dd dir={mono ? "ltr" : undefined} className={`mt-1 break-words font-bold leading-6 text-foreground ${mono ? "font-mono text-xs" : ""}`}>{value}</dd></div>;
}
