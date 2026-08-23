"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { refreshSession } from "@/actions/auth";

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

export default function SessionRefresh({
  initialDelayMs,
}: {
  initialDelayMs: number | null;
}) {
  const router = useRouter();

  useEffect(() => {
    if (initialDelayMs === null) return;

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const refresh = async () => {
      try {
        const result = await refreshSession();
        if (!cancelled && (result.refreshed || result.invalidated)) router.refresh();
      } catch {
        // A transient network/server failure can be retried on the next interval.
      }
    };

    const timeoutId = setTimeout(() => {
      void refresh();
      intervalId = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
    }, initialDelayMs);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [initialDelayMs, router]);

  return null;
}
