"use client";

import { useEffect, useState } from "react";

export type AiStatus = { enabled: boolean };

export function useAiStatus(enabled = true) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const controller = new AbortController();
    const refresh = () => {
      fetch("/api/ai/status", { cache: "no-store", signal: controller.signal })
        .then(async (response) => response.ok ? await response.json() as AiStatus : null)
        .then((value) => { if (active && value) setStatus(value); })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [enabled]);
  return status;
}
