"use client";

import { useEffect } from "react";

import { syncCompletedOfflineAttempts } from "@/features/test-prep/client/offline-sync";

export function OfflineAttemptSync({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const sync = () => { void syncCompletedOfflineAttempts(); };
    sync();
    window.addEventListener("online", sync);
    const interval = window.setInterval(sync, 60_000);
    return () => {
      window.removeEventListener("online", sync);
      window.clearInterval(interval);
    };
  }, [enabled]);
  return null;
}
