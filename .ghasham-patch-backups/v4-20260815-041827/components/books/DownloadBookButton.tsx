"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

type Props = {
  href: string;
  title: string;
  color: "math" | "physics" | "chemistry" | "biology";
  secondary?: boolean;
};

type DownloadErrorCode =
  | "UNAUTHORIZED"
  | "ACCOUNT_INACTIVE"
  | "ACCOUNT_BANNED"
  | "NO_ACCESS"
  | "BOOK_UNAVAILABLE"
  | "NOT_FOUND"
  | "DOWNLOAD_PREPARATION_FAILED";

function isEmbeddedBrowser() {
  const ua = navigator.userAgent;
  return /FBAN|FBAV|Instagram|Line\/|Telegram|Snapchat|MicroMessenger|TikTok|Bytedance|; wv\)|\bwv\b/i.test(ua);
}

function getDownloadName(disposition: string | null, fallback: string) {
  if (!disposition) return fallback;
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.replace(/["']/g, ""));
    } catch {
      return fallback;
    }
  }
  return disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? fallback;
}

export function DownloadBookButton({ href, title, color, secondary }: Props) {
  const t = useTranslations("Books");
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const errorMessage = (code?: DownloadErrorCode) => {
    switch (code) {
      case "ACCOUNT_BANNED":
        return t("downloadAccountBanned");
      case "ACCOUNT_INACTIVE":
        return t("downloadAccountInactive");
      case "NO_ACCESS":
        return t("downloadNoAccess");
      case "UNAUTHORIZED":
        return t("downloadLoginRequired");
      case "BOOK_UNAVAILABLE":
      case "NOT_FOUND":
        return t("downloadUnavailable");
      case "DOWNLOAD_PREPARATION_FAILED":
        return t("downloadPreparationFailed");
      default:
        return t("downloadFailedDescription");
    }
  };

  const startDownload = async () => {
    if (loading) return;

    if (isEmbeddedBrowser() || !("download" in document.createElement("a"))) {
      toast.warning(t("downloadBrowserTitle"), t("downloadBrowserDescription"));
      return;
    }

    setLoading(true);
    toast.info(t("downloadPreparing"), t("downloadPreparingDescription"));

    try {
      const response = await fetch(href, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!response.ok) {
        let code: DownloadErrorCode | undefined;
        try {
          const payload = (await response.json()) as { error?: DownloadErrorCode };
          code = payload.error;
        } catch {
          code = undefined;
        }
        toast.error(t("downloadFailed"), errorMessage(code));
        return;
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error("Empty download response");

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = getDownloadName(
        response.headers.get("content-disposition"),
        `${title}.pdf`,
      );
      anchor.rel = "noopener";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);

      toast.success(t("downloadComplete"), t("downloadCompleteDescription"));
    } catch {
      toast.error(t("downloadFailed"), t("downloadFailedDescription"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      color={color}
      variant={secondary ? "secondary" : "solid"}
      className="w-full justify-between gap-3"
      onClick={startDownload}
      disabled={loading}
      aria-busy={loading}
    >
      <span className="truncate">{title}</span>
      {loading ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Download className="size-4" aria-hidden="true" />
      )}
    </Button>
  );
}
