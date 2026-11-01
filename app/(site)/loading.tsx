import { getTranslations } from "next-intl/server";

export default async function SiteLoading() {
  const t = await getTranslations("Common");
  return (
    <main className="container mx-auto px-4 py-10 md:px-8 md:py-14" aria-busy="true" aria-label={t("loading")}>
      <div className="mx-auto max-w-6xl animate-pulse">
        <div className="h-8 w-44 rounded-xl bg-muted" />
        <div className="mt-4 h-4 w-full max-w-xl rounded-lg bg-muted/70" />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-40 rounded-2xl border border-border/60 bg-card shadow-sm">
              <div className="h-full rounded-2xl bg-muted/35" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
