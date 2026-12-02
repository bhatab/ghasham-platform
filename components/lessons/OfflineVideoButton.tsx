"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, LoaderCircle, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";
import { getOfflineVideoInfo, type OfflineVideoInfo } from "@/features/test-prep/client/offline-store";
import { downloadVideoForOffline, removeOfflineVideo, type OfflineVideoDownload } from "@/features/test-prep/client/offline-videos";

export function OfflineVideoButton({ video }: { video: OfflineVideoDownload }) {
  const t = useTranslations("Lessons");
  const toast = useToast();
  const [saved, setSaved] = useState<OfflineVideoInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(true);
  const [progress, setProgress] = useState<{ downloaded: number; total: number | null } | null>(null);

  const refresh = useCallback(async () => setSaved(await getOfflineVideoInfo(video.videoId)), [video.videoId]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const frame = window.requestAnimationFrame(() => { setOnline(navigator.onLine); void refresh(); });
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, [refresh, video.version]);
  const installed = Boolean(saved);
  const percent = progress?.total ? Math.min(100, Math.floor(progress.downloaded / progress.total * 100)) : null;

  const run = async () => {
    if (busy) return;
    setBusy(true);
    if (installed) {
      try {
        await removeOfflineVideo(video.videoId);
        setSaved(null);
        toast.success(t("videoRemoved"));
      } catch { toast.error(t("videoOfflineActionFailed")); }
      finally { setBusy(false); }
      return;
    }
    try {
      await downloadVideoForOffline(video, (downloaded, total) => setProgress({ downloaded, total }));
      await refresh();
      toast.success(t("videoDownloaded"));
    } catch (error) {
      const message = error instanceof Error && error.message === "OFFLINE_MODE_DISABLED" ? t("enableOfflineForVideo")
        : error instanceof Error && error.message === "VIDEO_DOWNLOAD_NOT_SUPPORTED" ? t("videoDownloadUnavailable")
          : t("videoOfflineActionFailed");
      toast.error(message);
    } finally { setBusy(false); setProgress(null); }
  };

  return <button type="button" onClick={() => void run()} disabled={busy || (!installed && !online)} aria-busy={busy} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-border bg-background px-3 text-xs font-black transition hover:border-brand/40 hover:bg-brand/5 disabled:cursor-wait disabled:opacity-60" aria-label={installed ? t("removeOfflineVideo") : t("downloadVideo")}>
    {busy ? <><LoaderCircle className="size-4 animate-spin"/>{percent !== null ? `${percent}%` : t("preparingVideoDownload")}</> : installed ? <><Trash2 className="size-4"/>{t("removeOfflineVideo")}</> : <><Download className="size-4"/>{t("downloadVideo")}</>}
  </button>;
}
