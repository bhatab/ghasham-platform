"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";

export default function OfflineUnavailablePage({ target }: { target: string }) {
  const t = useTranslations("Offline");

  const messageKey = target.startsWith("/books") ? "booksNeedInternet"
    : target.startsWith("/lessons") ? "lessonsNeedInternet"
      : target.startsWith("/tests") ? "testsNeedInternet"
        : target.startsWith("/competition") ? "leaderboardNeedInternet"
          : target.startsWith("/tools") ? "toolsNeedInternet" : "pageNeedInternet";

  return <main className="container mx-auto flex min-h-[calc(100vh-10rem)] max-w-4xl items-center px-5 py-10">
    <section role="status" className="w-full rounded-3xl border border-border bg-card p-7 text-center shadow-sm sm:p-10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300"><WifiOff className="size-6" /></span>
      <h1 className="mt-5 text-xl font-black text-foreground sm:text-2xl">{t(`${messageKey}Title`)}</h1>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{t(`${messageKey}Description`)}</p>
    </section>
  </main>;
}
