"use client";

import Image from "next/image";
import { useMemo, useRef, useState, useTransition } from "react";

import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import { Button } from "@/components/ui/Button";
import SelectMenu from "@/components/ui/SelectMenu";

export type CompetitionSnapshotEntry = { rank: number; userId: string; name: string; avatar: string | null; xp: number };

export function CompetitionSnapshot({ entries, labels }: { entries: CompetitionSnapshotEntry[]; labels: { title: string; subtitle: string; topCount: string; save: string; saving: string; xp: string } }) {
  const [count, setCount] = useState("3");
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => entries.slice(0, Number(count)), [entries, count]);

  const saveImage = () => {
    if (!rootRef.current) return;
    startTransition(async () => {
      const { default: html2canvas } = await import("html2canvas-pro");
      const canvas = await html2canvas(rootRef.current!, { scale: 2, backgroundColor: null, useCORS: true, logging: false });
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `ghasham-competition-top-${count}.png`;
      link.click();
    });
  };

  return <section className="rounded-2xl border border-border bg-card p-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-[12rem]"><label className="grid gap-2 text-sm font-bold"><span>{labels.topCount}</span><SelectMenu value={count} onValueChange={setCount} options={["1","3","5","10"].map((value) => ({ value, label: value }))} /></label></div>
      <Button type="button" color="brand" disabled={pending || visible.length === 0} onClick={saveImage}>{pending ? labels.saving : labels.save}</Button>
    </div>
    <div className="mt-5 overflow-x-auto rounded-2xl border border-border bg-background p-3">
      <div ref={rootRef} className="mx-auto min-w-[680px] max-w-[920px] rounded-3xl bg-card p-8" dir="rtl">
        <div className="flex items-center justify-between gap-6 border-b border-border pb-5">
          <div><h3 className="text-2xl font-black text-foreground">{labels.title}</h3><p className="mt-1 text-sm font-bold text-muted-foreground">{labels.subtitle}</p></div>
          <Image src="/brand/logo.svg" alt="" width={160} height={48} className="h-12 w-auto" unoptimized />
        </div>
        <div className="mt-5 grid gap-3">
          {visible.map((entry) => <article key={entry.userId} className={`flex items-center gap-4 rounded-2xl border p-4 ${entry.rank === 1 ? "border-amber-400/50 bg-amber-500/10" : entry.rank === 2 ? "border-slate-400/50 bg-slate-400/10" : entry.rank === 3 ? "border-orange-500/40 bg-orange-500/10" : "border-border bg-background"}`}>
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl text-base font-black ${entry.rank === 1 ? "bg-amber-500 text-white" : entry.rank === 2 ? "bg-slate-500 text-white" : entry.rank === 3 ? "bg-orange-600 text-white" : "bg-muted text-muted-foreground"}`}>{entry.rank}</span>
            <span className="size-12 shrink-0 overflow-hidden rounded-full border border-border bg-muted"><AvataaarsAvatar avatar={entry.avatar} decorative /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-base font-black text-foreground">{entry.name}</p></div>
            <span className="shrink-0 text-lg font-black tabular-nums text-foreground">{new Intl.NumberFormat("en-US").format(entry.xp)} {labels.xp}</span>
          </article>)}
        </div>
      </div>
    </div>
  </section>;
}
