"use client";

import { useActionState } from "react";
import Link from "next/link";
import { FileSearch, Upload } from "lucide-react";

import { traceStudentBookPdf, type BookTraceResult } from "@/actions/admin/book-trace";
import { Button } from "@/components/ui/Button";
import StableButtonContent from "@/components/ui/StableButtonContent";

const initialState: BookTraceResult = { ok: false };

export function StudentBookTraceTool({ labels }: { labels: Record<string, string> }) {
  const [state, action, pending] = useActionState(traceStudentBookPdf, initialState);
  const row = state.download;

  return (
    <div className="grid gap-5">
      <div className="rounded-2xl border border-brand/15 bg-brand/5 p-4 text-sm leading-7 text-muted-foreground">{labels.description}</div>
      <form action={action} className="grid gap-4">
        <label className="grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed border-border bg-muted/20 p-7 text-center transition hover:border-brand/40 hover:bg-brand/5">
          <Upload className="size-7 text-brand" />
          <span className="font-black text-foreground">{labels.chooseFile}</span>
          <span className="text-xs text-muted-foreground">PDF · 20 MB max</span>
          <input name="file" type="file" accept="application/pdf,.pdf" required className="sr-only" />
        </label>
        <Button type="submit" color="brand" disabled={pending}><StableButtonContent loading={pending}><FileSearch className="size-4" /><span>{labels.analyze}</span></StableButtonContent></Button>
      </form>

      {state.error && <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm font-bold text-destructive">{labels[state.error] ?? labels.unknownError}</div>}
      {row && (
        <div className="space-y-4 rounded-2xl border border-success/20 bg-success/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold text-success">{labels.matchFound}</p><h3 className="mt-1 text-lg font-black">{row.studentName}</h3></div><Button asChild size="sm" variant="outline"><Link href={`/admin/students?q=${encodeURIComponent(row.phone)}`}>{labels.openStudent}</Link></Button></div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Item label={labels.phone} value={row.phone} mono /><Item label={labels.studentId} value={row.studentId} mono />
            <Item label={labels.book} value={row.bookTitle} /><Item label={labels.curriculum} value={row.curriculumName ?? "—"} />
            <Item label={labels.course} value={row.courseCode} mono /><Item label={labels.downloadId} value={row.id} mono />
            <Item label={labels.ip} value={row.ipAddress ?? "—"} mono /><Item label={labels.status} value={row.status} />
            <Item label={labels.downloadTime} value={new Date(row.createdAt).toLocaleString()} /><Item label={labels.failureCode} value={row.failureCode ?? "—"} mono />
          </dl>
          {row.userAgent && <div><p className="mb-1 text-xs font-bold text-muted-foreground">{labels.userAgent}</p><code dir="ltr" className="block break-all rounded-xl bg-background/80 p-3 text-[11px] leading-6">{row.userAgent}</code></div>}
        </div>
      )}
    </div>
  );
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return <div className="rounded-xl bg-background/75 p-3"><dt className="text-xs font-bold text-muted-foreground">{label}</dt><dd dir={mono ? "ltr" : undefined} className={`mt-1 break-all font-bold text-foreground ${mono ? "font-mono text-xs" : ""}`}>{value}</dd></div>;
}
