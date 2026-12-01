"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function OfflineServiceWorker({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled || !("serviceWorker" in navigator)) return;
    let disposed = false;
    void navigator.serviceWorker.register("/service-worker.js", { scope: "/", updateViaCache: "none" })
      .then(async () => {
        await navigator.serviceWorker.ready;
        if (!disposed) (navigator.serviceWorker.controller ?? (await navigator.serviceWorker.ready).active)?.postMessage({ type: "CACHE_OFFLINE_APP" });
      if (!disposed) {
        router.prefetch("/offline");
        router.prefetch("/books");
        router.prefetch("/tools/study-timer");
        router.prefetch("/tools/weighted-grade");
      }
      })
      .catch(() => undefined);
    return () => { disposed = true; };
  }, [enabled, router]);

  return null;
}
