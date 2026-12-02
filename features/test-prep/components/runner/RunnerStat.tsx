export function RunnerStat({ label, value, centered = false }: { label: string; value: string; centered?: boolean }) {
  return (
    <div className={`rounded-xl border border-border bg-background p-2.5 sm:p-3 ${centered ? "text-center" : ""}`}>
      <p className="truncate text-[9px] font-black text-muted-foreground sm:text-[10px]">{label}</p>
      <p className="mt-1 text-sm font-black text-foreground tabular-nums">{value}</p>
    </div>
  );
}
