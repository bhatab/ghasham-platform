"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function LanguageSwitcher() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const changeLanguage = (newLocale: "ar" | "en") => {
    document.cookie = `locale=${newLocale}; path=/; max-age=31536000`;

    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <div className="flex gap-4 p-4">
      <button
        onClick={() => changeLanguage("ar")}
        disabled={isPending}
        className="px-3 py-1 bg-blue-500 text-white rounded disabled:opacity-50"
      >
        العربية
      </button>
      <button
        onClick={() => changeLanguage("en")}
        disabled={isPending}
        className="px-3 py-1 bg-blue-500 text-white rounded disabled:opacity-50"
      >
        English
      </button>
    </div>
  );
}
