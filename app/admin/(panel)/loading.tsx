import { getTranslations } from "next-intl/server";

export default async function AdminLoading() {
  const t = await getTranslations("Common");
  return (
    <div className="animate-pulse" aria-busy="true" aria-label={t("loading")}>
      <div className="flex items-end justify-between gap-4 border-b border-border pb-6">
        <div className="h-9 w-52 rounded-xl bg-muted" />
        <div className="h-10 w-28 rounded-xl bg-muted/70" />
      </div>
      <div className="mt-6 h-16 rounded-2xl border border-border bg-card" />
      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
        <div className="h-12 border-b border-border bg-muted/40" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-16 border-b border-border/70 last:border-b-0" />
        ))}
      </div>
    </div>
  );
}
