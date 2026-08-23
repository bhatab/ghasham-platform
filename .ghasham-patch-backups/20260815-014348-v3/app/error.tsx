"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("Errors");

  useEffect(() => {
    if (process.env.NODE_ENV === "development") console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-5 py-16 text-foreground">
      <section className="w-full max-w-xl rounded-3xl border border-border/70 bg-card p-8 text-center shadow-sm sm:p-12">
        <p className="text-sm font-black uppercase tracking-[0.2em] text-destructive">500</p>
        <h1 className="mt-4 text-2xl font-black sm:text-3xl">{t("unexpectedTitle")}</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted-foreground">{t("unexpectedDescription")}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover">{t("tryAgain")}</button>
          <Link href="/" className="rounded-xl border border-border px-5 py-2.5 text-sm font-bold text-foreground transition-colors hover:bg-muted">{t("backHome")}</Link>
        </div>
      </section>
    </main>
  );
}
