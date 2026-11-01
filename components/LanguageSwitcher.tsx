"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import StableButtonContent from "@/components/ui/StableButtonContent";
import { setClientCookie } from "@/lib/browser/cookies";

export function LanguageSwitcher() {
  const router = useRouter();
  const t = useTranslations("Header");
  const [isPending, startTransition] = useTransition();
  const [pendingLocale, setPendingLocale] = useState<"ar" | "en" | null>(null);

  const changeLanguage = (newLocale: "ar" | "en") => {
    setClientCookie("locale", newLocale);
    setPendingLocale(newLocale);
    startTransition(() => {
      router.refresh();
      setPendingLocale(null);
    });
  };

  return (
    <div className="flex gap-4 p-4">
      <button onClick={() => changeLanguage("ar")} disabled={isPending} className="rounded bg-blue-500 px-3 py-1 text-white disabled:opacity-50">
        <StableButtonContent loading={pendingLocale === "ar"}>{t("arabicLanguage")}</StableButtonContent>
      </button>
      <button onClick={() => changeLanguage("en")} disabled={isPending} className="rounded bg-blue-500 px-3 py-1 text-white disabled:opacity-50">
        <StableButtonContent loading={pendingLocale === "en"}>{t("englishLanguage")}</StableButtonContent>
      </button>
    </div>
  );
}
