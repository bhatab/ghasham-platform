"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";

export default function AnalyticsRepeatedTestButton({ rangeDays, count }: { rangeDays: 7 | 14 | 30 | 60; count: number }) {
  const router = useRouter();
  const toast = useToast();
  const t = useTranslations("Analytics");
  const [loading, setLoading] = useState(false);

  const create = async () => {
    if (loading || count < 1) return;
    setLoading(true);
    try {
      const response = await fetch("/api/tests/training/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "repeated_mistakes", days: rangeDays, count: Math.min(40, count) }),
      });
      const payload = (await response.json().catch(() => ({}))) as { href?: string; error?: string };
      if (!response.ok || !payload.href) {
        if (payload.error === "NO_REPEATED_ERROR_QUESTIONS") toast.warning(t("noRepeatedTestTitle"), t("noRepeatedTestBody"));
        else toast.error(t("testCreateError"));
        return;
      }
      router.push(payload.href);
    } catch {
      toast.error(t("testCreateError"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void create()}
      disabled={loading || count < 1}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Play className="size-4" />
      {loading ? t("creatingTest") : t("testRepeatedMistakes")}
    </button>
  );
}
