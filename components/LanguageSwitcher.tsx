"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import StableButtonContent from "@/components/ui/StableButtonContent";

export function LanguageSwitcher() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingLocale, setPendingLocale] = useState<"ar" | "en" | null>(null);

  const changeLanguage = (newLocale: "ar" | "en") => {
    document.cookie = `locale=${newLocale}; path=/; max-age=31536000`;
    setPendingLocale(newLocale);
    startTransition(() => {
      router.refresh();
      setPendingLocale(null);
    });
  };

  return (
    <div className="flex gap-4 p-4">
      <button onClick={() => changeLanguage("ar")} disabled={isPending} className="rounded bg-blue-500 px-3 py-1 text-white disabled:opacity-50">
        <StableButtonContent loading={pendingLocale === "ar"}>العربية</StableButtonContent>
      </button>
      <button onClick={() => changeLanguage("en")} disabled={isPending} className="rounded bg-blue-500 px-3 py-1 text-white disabled:opacity-50">
        <StableButtonContent loading={pendingLocale === "en"}>English</StableButtonContent>
      </button>
    </div>
  );
}
