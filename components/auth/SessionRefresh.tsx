"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { refreshSession } from "@/actions/auth";

const REFRESH_INTERVAL_MS = 12 * 60 * 1000;
const REFRESH_LEAD_TIME_MS = 2 * 60 * 1000;
const MAX_INITIAL_REFRESH_DELAY_MS = 12 * 60 * 1000;

export default function SessionRefresh({
  enabled,
  accessExpiresAt,
  refreshImmediately,
}: {
  enabled: boolean;
  accessExpiresAt: number | null;
  refreshImmediately: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;

    const initialDelayMs = refreshImmediately
      ? 0
      : accessExpiresAt
        ? Math.min(Math.max(accessExpiresAt - Date.now() - REFRESH_LEAD_TIME_MS, 0), MAX_INITIAL_REFRESH_DELAY_MS)
        : 0;

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const refresh = async () => {
      try {
        const result = await refreshSession();
        if (!cancelled && result.invalidated) router.refresh();
        // A successful access-token refresh only updates httpOnly cookies.
        // Refreshing the entire RSC tree here duplicated auth/database work on
        // every tab and is unnecessary while the current UI is still valid.
      } catch {
        // Keep the current authenticated UI on transient network/server errors.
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
  }, [accessExpiresAt, enabled, refreshImmediately, router]);

  return null;
}
