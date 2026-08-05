"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { refreshSession } from "@/actions/auth";

const REFRESH_INTERVAL = 10 * 60 * 1000;

export default function SessionRefresh() {
  const router = useRouter();

  useEffect(() => {
    let isRefreshing = false;

    const refreshAccessToken = async () => {
      if (isRefreshing || document.visibilityState === "hidden") return;
      isRefreshing = true;

      try {
        const result = await refreshSession();
        if (result.refreshed) router.refresh();
      } finally {
        isRefreshing = false;
      }
    };

    void refreshAccessToken();
    const intervalId = window.setInterval(refreshAccessToken, REFRESH_INTERVAL);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshAccessToken();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [router]);

  return null;
}
