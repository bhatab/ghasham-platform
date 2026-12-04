"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { refreshSession } from "@/actions/auth";
import { shouldRefreshTreeAfterSessionAction } from "@/features/auth/model/session-reconciliation";
import { announceSessionChange, SESSION_CHANGE_KEY } from "@/lib/browser/session-transition";

const REFRESH_INTERVAL_MS = 12 * 60 * 1000;
const REFRESH_LEAD_TIME_MS = 2 * 60 * 1000;
const MAX_INITIAL_REFRESH_DELAY_MS = 12 * 60 * 1000;

export default function SessionRefresh({
  enabled,
  accessExpiresAt,
  refreshImmediately,
  serverAuthenticated,
}: {
  enabled: boolean;
  accessExpiresAt: number | null;
  refreshImmediately: boolean;
  serverAuthenticated: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let refreshPromise: Promise<void> | null = null;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let lastResumeAt = 0;

    const refresh = () => {
      if (!refreshPromise) {
        refreshPromise = (async () => {
          try {
            const result = await refreshSession();
            if (cancelled) return;
            if (result.invalidated) announceSessionChange();
            if (shouldRefreshTreeAfterSessionAction(result, serverAuthenticated)) router.refresh();
          } catch {
            // Keep the rendered state on a transient refresh failure.
          }
        })().finally(() => { refreshPromise = null; });
      }
      return refreshPromise;
    };

    const syncTree = () => {
      void (async () => {
        if (refreshPromise) await refreshPromise;
        if (!cancelled) router.refresh();
      })();
    };
    const onResume = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastResumeAt < 1000) return;
      lastResumeAt = Date.now();
      syncTree();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_KEY) syncTree();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) syncTree();
    };

    window.addEventListener("focus", onResume);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onResume);

    if (enabled) {
      const initialDelayMs = refreshImmediately
        ? 0
        : accessExpiresAt
          ? Math.min(Math.max(accessExpiresAt - Date.now() - REFRESH_LEAD_TIME_MS, 0), MAX_INITIAL_REFRESH_DELAY_MS)
          : 0;
      timeoutId = setTimeout(() => {
        void refresh();
        intervalId = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);
      }, initialDelayMs);
    }

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener("focus", onResume);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [accessExpiresAt, enabled, refreshImmediately, router, serverAuthenticated]);

  return null;
}
