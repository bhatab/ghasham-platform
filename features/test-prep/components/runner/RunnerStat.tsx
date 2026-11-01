export function RunnerStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-black text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-black text-foreground tabular-nums">{value}</p>
    </div>
  );
}
