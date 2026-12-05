"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";

import { getModePreference, listRecords } from "@/features/test-prep/client/offline-store";

type Policy = "books" | "lessons" | "leaderboard" | "online-tool" | "profile";

export function OfflinePageGuard({ policy, userId, children }: { policy: Policy; userId: string; children: ReactNode }) {
  const t = useTranslations("Offline");
  const commonT = useTranslations("Common");
  const [online, setOnline] = useState(true);
  const [ready, setReady] = useState(false);
  const [contentAvailable, setContentAvailable] = useState(false);

  const updateAvailability = useCallback(async () => {
    // navigator.onLine only reports whether the device has a network interface.
    // It remains true when the website/container itself is down, which is the
    // common way we simulate offline use during QA. Probe the app origin too.
    let isOnline = false;
    if (navigator.onLine) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
          headers: { "X-Offline-Connectivity-Probe": "1" },
        });
        isOnline = response.ok;
      } catch {
        isOnline = false;
      } finally {
        window.clearTimeout(timeout);
      }
    }
    setOnline(isOnline);
    if (isOnline) {
      setContentAvailable(true);
      setReady(true);
      return;
    }
    if (policy !== "books") {
      setContentAvailable(policy === "profile");
      setReady(true);
      return;
    }
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const recordsPromise = Promise.all([getModePreference(), listRecords()]);
      const timeout = new Promise<null>((resolve) => { timeoutId = setTimeout(() => resolve(null), 5000); });
      const result = await Promise.race([recordsPromise, timeout]);
      setContentAvailable(Boolean(result && result[0]?.enabled && result[0].ownerUserId === userId && result[1].some((record) => record.kind === "book")));
    } catch {
      setContentAvailable(false);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    setReady(true);
  }, [policy, userId]);

  useEffect(() => {
    void Promise.resolve().then(updateAvailability);
    window.addEventListener("online", updateAvailability);
    window.addEventListener("offline", updateAvailability);
    const interval = window.setInterval(updateAvailability, 15000);
    return () => {
      window.removeEventListener("online", updateAvailability);
      window.removeEventListener("offline", updateAvailability);
      window.clearInterval(interval);
    };
  }, [updateAvailability]);

  if (!ready) return <section role="status" aria-busy="true" className="grid min-h-40 place-items-center rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground shadow-sm"><span className="animate-pulse">{commonT("loading")}</span></section>;

  if (online || contentAvailable) {
    return <>
      {!online && policy === "profile" && <OfflineNotice title={t("profileReadOnlyTitle")} description={t("profileReadOnlyDescription")} />}
      <div inert={!online && policy === "profile" ? true : undefined}>{children}</div>
    </>;
  }

  const messageKey = policy === "books" ? "booksNeedInternet" : policy === "lessons" ? "lessonsNeedInternet" : policy === "leaderboard" ? "leaderboardNeedInternet" : "toolsNeedInternet";
  return <OfflineNotice title={t(`${messageKey}Title`)} description={t(`${messageKey}Description`)} />;
}

function OfflineNotice({ title, description }: { title: string; description: string }) {
  return <section className="mx-auto w-full max-w-4xl py-4">
    <section role="status" className="w-full rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300"><WifiOff className="size-6" /></span>
      <h2 className="mt-5 text-xl font-black text-foreground sm:text-2xl">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{description}</p>
    </section>
  </section>;
}
