"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";
import StableButtonContent from "@/components/ui/StableButtonContent";

function safeFileName(value: string) {
  const normalized = value.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ");
  return normalized || "paper-test";
}

export default function PaperDownloadTab({ testId, title }: { testId: string; title: string }) {
  const t = useTranslations("TestPrep.ui.paperDownloadPage");
  const printT = useTranslations("TestPrep.ui.paperPrint");
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const download = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/tests/paper/${encodeURIComponent(testId)}/pdf`, { cache: "no-store" });
      if (!response.ok) throw new Error("PAPER_PDF_DOWNLOAD_FAILED");

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeFileName(title)}.pdf`;
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      toast.error(printT("failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh bg-background px-5 py-10">
      <section className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="border-b border-border p-5 text-center sm:p-7">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand"><FileText className="size-6" /></span>
          <h1 className="mt-4 text-xl font-black text-foreground">{t("title")}</h1>
          <p className="mt-2 truncate text-sm font-bold text-muted-foreground">{title}</p>
        </div>
        <div className="p-5 sm:p-7">
          <button
            type="button"
            disabled={loading}
            onClick={() => void download()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-black text-white transition hover:bg-brand-hover disabled:cursor-wait disabled:opacity-70"
          >
            <StableButtonContent loading={loading}>
              <Download className="size-4" />
              {t("downloadAgain")}
            </StableButtonContent>
          </button>
        </div>
      </section>
    </main>
  );
}
