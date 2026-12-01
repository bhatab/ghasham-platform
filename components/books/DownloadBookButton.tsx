"use client";

import { BookOpen, Download } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";
import { BrandLoader } from "@/components/ui/BrandMark";
import { readBook } from "@/features/test-prep/client/offline-store";

type Subject = "math" | "physics" | "chemistry" | "biology";
type Props = { href: string; title: string; color: Subject; offlineBookId?: string | null };
type DownloadErrorCode = "UNAUTHORIZED" | "ACCOUNT_INACTIVE" | "ACCOUNT_BANNED" | "NO_ACCESS" | "BOOK_UNAVAILABLE" | "NOT_FOUND" | "DOWNLOAD_PREPARATION_FAILED";

const subjectSoft: Record<Subject, string> = {
  math: "bg-math/10 text-math",
  physics: "bg-physics/10 text-physics",
  chemistry: "bg-chemistry/10 text-chemistry",
  biology: "bg-biology/10 text-biology",
};

function isEmbeddedBrowser() {
  return /FBAN|FBAV|Instagram|Line\/|Telegram|Snapchat|MicroMessenger|TikTok|Bytedance|; wv\)|\bwv\b/i.test(navigator.userAgent);
}
function getDownloadName(disposition: string | null, fallback: string) {
  if (!disposition) return fallback;
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) { try { return decodeURIComponent(encoded.replace(/["']/g, "")); } catch { return fallback; } }
  return disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? fallback;
}

export function DownloadBookButton({ href, title, color, offlineBookId }: Props) {
  const t = useTranslations("Books");
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const errorMessage = (code?: DownloadErrorCode) => {
    if (code === "ACCOUNT_BANNED") return t("downloadAccountBanned");
    if (code === "ACCOUNT_INACTIVE") return t("downloadAccountInactive");
    if (code === "NO_ACCESS") return t("downloadNoAccess");
    if (code === "UNAUTHORIZED") return t("downloadLoginRequired");
    if (code === "BOOK_UNAVAILABLE" || code === "NOT_FOUND") return t("downloadUnavailable");
    if (code === "DOWNLOAD_PREPARATION_FAILED") return t("downloadPreparationFailed");
    return t("downloadFailedDescription");
  };

  const startDownload = async () => {
    if (loading) return;
    if (!navigator.onLine && !offlineBookId) {
      toast.error(t("downloadFailed"), t("downloadOfflineUnavailable"));
      return;
    }
    if (!navigator.onLine && offlineBookId) {
      setLoading(true);
      try {
        const saved = await readBook(offlineBookId);
        if (!saved) { toast.error(t("downloadFailed"), t("downloadOfflineUnavailable")); return; }
        const objectUrl = URL.createObjectURL(saved.blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = `${saved.title}.pdf`;
        anchor.rel = "noopener";
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
        toast.success(t("downloadComplete"), t("downloadCompleteDescription"));
      } catch { toast.error(t("downloadFailed"), t("downloadFailedDescription")); }
      finally { setLoading(false); }
      return;
    }
    if (isEmbeddedBrowser() || !("download" in document.createElement("a"))) {
      toast.warning(t("downloadBrowserTitle"), t("downloadBrowserDescription"));
      return;
    }
    setLoading(true);
    toast.info(t("downloadPreparing"), t("downloadPreparingDescription"));
    try {
      const response = await fetch(href, { method: "GET", credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        let code: DownloadErrorCode | undefined;
        try { code = ((await response.json()) as { error?: DownloadErrorCode }).error; } catch { code = undefined; }
        toast.error(t("downloadFailed"), errorMessage(code));
        return;
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("Empty download response");
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = getDownloadName(response.headers.get("content-disposition"), `${title}.pdf`);
      anchor.rel = "noopener";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
      toast.success(t("downloadComplete"), t("downloadCompleteDescription"));
    } catch { toast.error(t("downloadFailed"), t("downloadFailedDescription")); }
    finally { setLoading(false); }
  };

  return (
    <button
      type="button"
      onClick={startDownload}
      disabled={loading}
      aria-busy={loading}
      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background p-3.5 text-start transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-sm disabled:cursor-wait disabled:opacity-70"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${subjectSoft[color]}`}>
          <BookOpen className="size-4" aria-hidden="true" />
        </span>
        <span className="truncate text-sm font-black">{title}</span>
      </span>
      {loading ? <BrandLoader className="h-4 w-auto shrink-0" /> : <Download className="size-4 shrink-0 text-muted-foreground transition group-hover:text-brand" aria-hidden="true" />}
    </button>
  );
}
