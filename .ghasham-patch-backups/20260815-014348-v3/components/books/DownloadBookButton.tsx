"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";

type Props = {
  href: string;
  title: string;
  color: "math" | "physics" | "chemistry" | "biology";
  secondary?: boolean;
};

export function DownloadBookButton({ href, title, color, secondary }: Props) {
  const t = useTranslations("Books");
  const [message, setMessage] = useState<string | null>(null);

  const startDownload = () => {
    const embedded = /Telegram|FBAN|FBAV|Instagram|Line\//i.test(navigator.userAgent);
    setMessage(embedded ? t("openInBrowser") : t("downloadStarted"));

    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "";
    anchor.rel = "noopener";
    if (embedded) anchor.target = "_blank";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    window.setTimeout(() => setMessage(null), 3500);
  };

  return (
    <>
      <Button type="button" color={color} variant={secondary ? "secondary" : "solid"} className="w-full" onClick={startDownload}>
        {title}
      </Button>
      {message && (
        <div role="status" aria-live="polite" className="fixed bottom-5 start-1/2 z-50 -translate-x-1/2 rounded-xl bg-foreground px-4 py-3 text-sm font-bold text-background shadow-xl">
          {message}
        </div>
      )}
    </>
  );
}
