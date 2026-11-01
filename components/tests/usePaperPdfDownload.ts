"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";

import { useToast } from "@/components/ui/Toast";

const API_PREFIX = "/api/tests/paper/";
const LEGACY_PRINT_PREFIX = "/tests/print/";

export function getPaperTestIdFromHref(href: string) {
  if (href.startsWith(API_PREFIX)) {
    const value = href.slice(API_PREFIX.length).split("/")[0];
    return value ? decodeURIComponent(value) : null;
  }
  if (href.startsWith(LEGACY_PRINT_PREFIX)) {
    const value = href.slice(LEGACY_PRINT_PREFIX.length).split(/[/?#]/)[0];
    return value ? decodeURIComponent(value) : null;
  }
  return null;
}

export function paperDownloadTabHref(testId: string) {
  return `/tests/paper/${encodeURIComponent(testId)}/download`;
}

export function preparePaperDownloadTab() {
  if (typeof window === "undefined") return null;
  const tab = window.open("about:blank", "_blank");
  if (tab) {
    try { tab.opener = null; } catch { /* browser-controlled */ }
    tab.document.title = "…";
  }
  return tab;
}

export function closePreparedPaperDownloadTab(tab: Window | null) {
  try { if (tab && !tab.closed) tab.close(); } catch { /* ignore */ }
}

export function usePaperPdfDownload() {
  const toast = useToast();
  const t = useTranslations("TestPrep.ui.paperDownload");

  return useCallback((testId: string, preparedTab?: Window | null) => {
    if (!testId) return false;
    toast.info(t("started"), t("startedDescription"));
    const href = paperDownloadTabHref(testId);
    if (preparedTab && !preparedTab.closed) {
      preparedTab.location.replace(href);
      return true;
    }
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    return Boolean(opened);
  }, [t, toast]);
}
