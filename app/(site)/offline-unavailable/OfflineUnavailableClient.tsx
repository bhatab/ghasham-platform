"use client";

import { WifiOff } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";

export default function OfflineUnavailablePage({ target }: { target: string }) {
  const t = useTranslations("Offline");

  const returnToTargetWhenOnline = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const health = await fetch("/api/health", { cache: "no-store" });
      if (!health.ok) return;
      const queryTarget = new URLSearchParams(window.location.search).get("target");
      const safeTarget = normalizeLocalTarget(queryTarget || target);
      if (!safeTarget || safeTarget === "/offline-unavailable") return;
      window.location.replace(safeTarget);
    } catch {
      // Keep the offline notice visible until the platform itself is reachable.
    }
  }, [target]);

  useEffect(() => {
    void returnToTargetWhenOnline();
    window.addEventListener("online", returnToTargetWhenOnline);
    const retryInterval = window.setInterval(returnToTargetWhenOnline, 5000);
    return () => {
      window.removeEventListener("online", returnToTargetWhenOnline);
      window.clearInterval(retryInterval);
    };
  }, [returnToTargetWhenOnline]);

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

function normalizeLocalTarget(value: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
