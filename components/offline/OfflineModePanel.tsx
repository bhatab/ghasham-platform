"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CloudDownload, HardDrive, Scale, Sparkles, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/Toast";

import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { getOrCreateDeviceId, getModePreference, getOfflineStorageUsage, listRecords, readAttempts, readSettings, removeRecords, removeSetting, saveBook, saveModePreference, saveQuestions, saveSetting, type OfflineAttempt, type OfflineQuestion, type OfflineVideoInfo } from "@/features/test-prep/client/offline-store";
import { downloadVideoForOffline, removeOfflineVideo, type OfflineVideoDownload } from "@/features/test-prep/client/offline-videos";
type ManifestBook = { id: string; title: string; subject: string; version: string; sizeBytes: number | null; downloadUrl: string };
type QuestionVersion = { id: string; version: string; sizeBytes: number };
type ManifestSection = { key: string; subject: string; groupId: string; title: string; curriculumIds: string[]; questionVersions: QuestionVersion[]; estimatedBytes: number };
type ManifestVideo = OfflineVideoDownload & { estimatedBytes: number | null };
type OfflineManifest = { course: { id: string; title: string }; books: ManifestBook[]; sections: ManifestSection[]; videos: { enabled: boolean; items: ManifestVideo[] } };
type SectionPreference = Pick<ManifestSection, "key" | "subject" | "groupId" | "title" | "curriculumIds" | "estimatedBytes"> & { questionCount: number; installedQuestionVersions: Record<string, string> };
type StorageEstimate = { usage: number | null; quota: number | null; localBytes: number };
type Profile = "storage" | "balanced" | "quality";
type DisplaySection = Pick<SectionPreference, "key" | "subject" | "groupId" | "title" | "curriculumIds" | "estimatedBytes"> & {
  questionCount?: number;
  questionVersions?: QuestionVersion[];
};
type QuestionGroup = { id: string; title: string; sections: DisplaySection[] };
type VideoGroup = { id: string; subject: string; curriculumTitle: string; sectionTitle: string; instructorId: string; instructorName: string; videos: ManifestVideo[] };

function formatBytes(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value)} ${units[unit]}`;
}

async function cacheOfflineAppShell() {
  if (!("serviceWorker" in navigator)) return [] as string[];
  const registration = await navigator.serviceWorker.ready.catch(() => null);
  const worker = navigator.serviceWorker.controller ?? registration?.active;
  if (!worker) return [] as string[];
  return new Promise<string[]>((resolve) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      resolve([]);
    }, 45_000);
    channel.port1.onmessage = (event: MessageEvent<{ type?: string; cachedPaths?: string[] }>) => {
      if (event.data?.type !== "CACHE_OFFLINE_APP_COMPLETE") return;
      window.clearTimeout(timeout);
      channel.port1.close();
      resolve(event.data.cachedPaths ?? []);
    };
    worker.postMessage({ type: "CACHE_OFFLINE_APP" }, [channel.port2]);
  });
}

export function OfflineModePanel({ locale, userId }: { locale: string; userId: string }) {
  const t = useTranslations("Offline");
  const toast = useToast();
  const lessonT = useTranslations("Lessons");
  const [manifest, setManifest] = useState<OfflineManifest | null>(null);
  const [profile, setProfile] = useState<Profile>("balanced");
  const [deviceId, setDeviceId] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [online, setOnline] = useState(true);
  const [records, setRecords] = useState<Awaited<ReturnType<typeof listRecords>>>([]);
  const [attempts, setAttempts] = useState<OfflineAttempt[]>([]);
  const [installedSections, setInstalledSections] = useState<SectionPreference[]>([]);
  const [installedVideos, setInstalledVideos] = useState<OfflineVideoInfo[]>([]);
  const [estimate, setEstimate] = useState<StorageEstimate>({ usage: null, quota: null, localBytes: 0 });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [progressGroupId, setProgressGroupId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; action: () => Promise<void> } | null>(null);
  const [ownerMismatch, setOwnerMismatch] = useState(false);

  const refreshLocal = useCallback(async () => {
    const preference = await getModePreference();
    if (preference?.ownerUserId && preference.ownerUserId !== userId) {
      setOwnerMismatch(true);
      setEnabled(false);
      setRecords([]);
      setAttempts([]);
      setInstalledSections([]);
      return;
    }
    setOwnerMismatch(false);
    const [currentRecords, currentAttempts, localSections, localVideos, localBytes, storage] = await Promise.all([
      listRecords(), readAttempts(), readSettings<SectionPreference>("offline-section:"), readSettings<OfflineVideoInfo>("offline-video:"), getOfflineStorageUsage(),
      navigator.storage?.estimate?.().catch(() => undefined),
    ]);
    setProfile(preference?.storageProfile ?? "balanced");
    setEnabled(preference?.enabled ?? false);
    setDeviceId(preference?.deviceId ?? "");
    setRecords(currentRecords);
    setAttempts(currentAttempts);
    setInstalledSections(localSections);
    setInstalledVideos(localVideos);
    setEstimate({ usage: storage?.usage ?? null, quota: storage?.quota ?? null, localBytes });
  }, [userId]);

  const refreshManifest = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const response = await fetch("/api/offline/manifest", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        if (response.status === 403) toast.error(t("offlineNoCourse"));
        else setMessage(t("manifestUnavailable"));
        return;
      }
      const next = await response.json() as OfflineManifest;
      setManifest(next);
      const [storage, localBytes] = await Promise.all([
        navigator.storage?.estimate?.().catch(() => undefined), getOfflineStorageUsage(),
      ]);
      setEstimate({ usage: storage?.usage ?? null, quota: storage?.quota ?? null, localBytes });
      const preference = await getModePreference();
      if (!preference) setProfile(recommendProfile(next, storage?.quota ?? 0, storage?.usage ?? 0));
    } catch { /* Locally downloaded content remains available while offline. */ }
  }, [t, toast]);

  const refreshAll = useCallback(async () => {
    setOnline(navigator.onLine);
    await Promise.all([refreshLocal(), refreshManifest()]);
  }, [refreshLocal, refreshManifest]);

  useEffect(() => {
    void Promise.resolve().then(refreshAll);
    const onOnline = () => { setOnline(true); void refreshAll(); };
    const onOffline = () => setOnline(false);
    const onFocus = () => { if (navigator.onLine) void refreshAll(); else void refreshLocal(); };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshAll, refreshLocal]);

  const totalEstimatedBytes = useMemo(() => manifest
    ? Math.ceil((manifest.books.reduce((sum, book) => sum + (book.sizeBytes ?? 0), 0) + manifest.sections.reduce((sum, section) => sum + section.estimatedBytes, 0) + manifest.videos.items.reduce((sum, video) => sum + (video.estimatedBytes ?? 0), 0)) * 1.4)
    : 0, [manifest]);
  const availableBrowserBytes = estimate.quota !== null && estimate.usage !== null ? Math.max(0, estimate.quota - estimate.usage) : null;
  const recommendation: Profile = availableBrowserBytes === null
    ? "balanced"
    : availableBrowserBytes >= totalEstimatedBytes * 1.5 ? "quality"
      : availableBrowserBytes >= totalEstimatedBytes * 0.8 ? "balanced" : "storage";

  const saveProfile = async (value: Profile) => {
    setProfile(value);
    const id = deviceId || await getOrCreateDeviceId();
    setDeviceId(id);
    await saveModePreference({ enabled, storageProfile: value, deviceId: id, ownerUserId: userId });
  };

  const enableOfflineMode = async () => {
    if (!online || !manifest || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const id = deviceId || await getOrCreateDeviceId();
      setDeviceId(id);
      await saveModePreference({ enabled: false, storageProfile: profile, deviceId: id, ownerUserId: userId });
      const books = manifest.books.filter((book) => Boolean(book.downloadUrl));
      setProgress({ current: 0, total: books.length });
      for (let index = 0; index < books.length; index += 1) {
        const book = books[index]!;
        const existing = records.find((record) => record.id === `book:${book.id}` && record.version === book.version);
        if (!existing) {
          const response = await fetch(book.downloadUrl, { credentials: "same-origin", cache: "no-store" });
          if (!response.ok) throw new Error("BOOK_DOWNLOAD_FAILED");
          await saveBook(manifest.course.id, book.id, book.version, book.title, await response.arrayBuffer());
        }
        setProgress({ current: index + 1, total: books.length });
      }
      await navigator.storage?.persist?.().catch(() => false);
      await saveModePreference({ enabled: true, storageProfile: profile, deviceId: id, ownerUserId: userId });
      setEnabled(true);
      const cachedPaths = await cacheOfflineAppShell();
      toast.success(cachedPaths.includes("/tests/training") ? t("offlineSetupComplete") : t("offlineCachePartial"));
      setMessage("");
      await refreshAll();
    } catch {
      setMessage(t("enableFailed"));
      await refreshLocal();
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  const downloadQuestionGroup = async (group: QuestionGroup) => {
    if (!online || !manifest || busy || !enabled) return;
    setBusy(true);
    setMessage("");
    setProgressGroupId(group.id);
    try {
      const pending = group.sections.flatMap((section) => {
        const existing = records.filter((record) => record.kind === "question" && record.groupId === section.key);
        const latest = new Map<string, string>();
        for (const record of existing) {
          const previous = latest.get(record.resourceId ?? "");
          if (!previous || (record.version ?? "") > previous) latest.set(record.resourceId ?? "", record.version ?? "");
        }
        return (section.questionVersions ?? []).filter((question) => latest.get(question.id) !== question.version)
          .map((question) => ({ section, question }));
      });
      let completed = 0;
      setProgress({ current: 0, total: pending.length });
      const batchSize = 20;
      for (const section of group.sections) {
        if (!("questionVersions" in section)) continue;
        const existing = records.filter((record) => record.kind === "question" && record.groupId === section.key);
        const latest = new Map<string, string>();
        for (const record of existing) {
          const previous = latest.get(record.resourceId ?? "");
          if (!previous || (record.version ?? "") > previous) latest.set(record.resourceId ?? "", record.version ?? "");
        }
        const versions = section.questionVersions ?? [];
        const changed = versions.filter((question) => latest.get(question.id) !== question.version);
        for (let offset = 0; offset < changed.length; offset += batchSize) {
          const batch = changed.slice(offset, offset + batchSize);
          const response = await fetch("/api/offline/questions", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sectionKey: section.key, curriculumIds: section.curriculumIds, questionIds: batch.map((question) => question.id) }),
          });
          if (!response.ok) throw new Error("QUESTION_DOWNLOAD_FAILED");
          const payload = await response.json() as { questions: OfflineQuestion[] };
          if (payload.questions.length !== batch.length) throw new Error("QUESTION_BATCH_INCOMPLETE");
          await saveQuestions(manifest.course.id, section.key, payload.questions);
          completed += batch.length;
          setProgress({ current: completed, total: pending.length });
        }
        const currentIds = new Set(versions.map((question) => question.id));
        const attemptPins = attempts.filter((attempt) => attempt.status === "active")
          .flatMap((attempt) => attempt.questions.filter((item) => (item.sectionKey ?? attempt.sectionKey) === section.key).map((item) => `${item.questionId}:${item.questionVersion}`));
        const pinned = new Set(attemptPins);
        await saveSetting(`offline-section:${section.key}`, {
          key: section.key,
          subject: section.subject,
          groupId: section.groupId,
          title: section.title,
          curriculumIds: section.curriculumIds,
          estimatedBytes: section.estimatedBytes,
          questionCount: versions.length,
          installedQuestionVersions: Object.fromEntries(versions.map((question) => [question.id, question.version])),
        } satisfies SectionPreference);
        const obsolete = existing.filter((record) => !currentIds.has(record.resourceId ?? "") || latest.get(record.resourceId ?? "") !== record.version)
          .filter((record) => !pinned.has(`${record.resourceId}:${record.version}`));
        if (obsolete.length) await removeRecords(obsolete.map((record) => record.id));
      }
      await refreshLocal();
    } catch {
      setMessage(t("refreshFailed"));
      await refreshLocal();
    } finally {
      setProgress(null);
      setProgressGroupId(null);
      setBusy(false);
    }
  };

  const removeQuestionGroup = async (group: QuestionGroup) => {
    const keys = new Set(group.sections.map((section) => section.key));
    if (attempts.some((attempt) => attempt.status === "active" && attempt.questions.some((item) => keys.has(item.sectionKey ?? attempt.sectionKey)))) {
      setMessage(t("offlineAttemptsCannotMove"));
      return;
    }
    const ids = records.filter((record) => record.kind === "question" && keys.has(record.groupId ?? "")).map((record) => record.id);
    await removeRecords(ids);
    for (const key of keys) await removeSetting(`offline-section:${key}`);
    await refreshLocal();
  };

  const removeAllQuestionGroups = async (groups: QuestionGroup[]) => {
    const removableGroups = groups.filter((group) => !attempts.some((attempt) => attempt.status === "active" && attempt.questions.some((item) => group.sections.some((section) => section.key === (item.sectionKey ?? attempt.sectionKey)))));
    const removableKeys = new Set(removableGroups.flatMap((group) => group.sections.map((section) => section.key)));
    const removable = records.filter((record) => record.kind === "question" && removableKeys.has(record.groupId ?? "")).map((record) => record.id);
    await removeRecords(removable);
    for (const section of installedSections) if (removableKeys.has(section.key)) await removeSetting(`offline-section:${section.key}`);
    await refreshLocal();
  };

  const disableOfflineMode = async () => {
    await saveModePreference({ enabled: false, storageProfile: profile, deviceId: deviceId || await getOrCreateDeviceId(), ownerUserId: userId });
    const activePins = new Set(attempts.filter((attempt) => attempt.status === "active").flatMap((attempt) => attempt.questions.map((item) => `${item.sectionKey ?? attempt.sectionKey}:${item.questionId}:${item.questionVersion}`)));
    const removable = records.filter((record) => record.kind === "book" || record.kind === "video" || (record.kind === "question" && !activePins.has(`${record.groupId}:${record.resourceId}:${record.version}`)));
    await removeRecords(removable.map((record) => record.id));
    await Promise.all(installedVideos.map((video) => removeOfflineVideo(video.videoId)));
    for (const section of installedSections) await removeSetting(`offline-section:${section.key}`);
    setEnabled(false);
    const removedIds = new Set(removable.map((record) => record.id));
    setRecords((current) => current.filter((record) => !removedIds.has(record.id)));
    setInstalledSections([]);
    setInstalledVideos([]);
    toast.success(t("offlineModeDisabled"));
    await refreshLocal();
  };

  const displaySections: DisplaySection[] = manifest?.sections.length
    ? manifest.sections
    : installedSections;
  const questionGroups = useMemo(() => {
    const grouped = new Map<string, QuestionGroup>();
    for (const section of displaySections) {
      const group = grouped.get(section.groupId) ?? { id: section.groupId, title: section.title, sections: [] };
      group.sections.push(section);
      grouped.set(section.groupId, group);
    }
    return Array.from(grouped.values())
      .filter((group) => group.sections.some((section) => (section.questionVersions?.length ?? section.questionCount ?? 0) > 0))
      .sort((a, b) => a.title.localeCompare(b.title, locale));
  }, [displaySections, locale]);
  const allQuestionGroupsCurrent = questionGroups.length > 0 && questionGroups.every((group) => group.sections.length > 0 && group.sections.every((section) => {
    const versions = section.questionVersions ?? [];
    return versions.length > 0 && versions.every((question) => records.some((record) => record.kind === "question" && record.groupId === section.key && record.resourceId === question.id && record.version === question.version));
  }));
  const availableProfiles: Array<{ id: Profile; label: string }> = [
    { id: "storage", label: t("prioritizeStorage") },
    { id: "balanced", label: t("balanced") },
    { id: "quality", label: t("prioritizeQuality") },
  ];
  const ProfileIcons = { storage: HardDrive, balanced: Scale, quality: Sparkles } as const;
  const usedQuestionBytes = (group: QuestionGroup) => {
    const keys = new Set(group.sections.map((section) => section.key));
    return records.filter((record) => record.kind === "question" && keys.has(record.groupId ?? ""))
      .reduce((sum, record) => sum + record.ciphertext.byteLength + record.iv.byteLength, 0);
  };

  const downloadAllQuestionGroups = async () => {
    for (const group of questionGroups) await downloadQuestionGroup(group);
  };

  const videoItems = useMemo(() => {
    const current = manifest?.videos.items ?? [];
    const byId = new Map(current.map((video) => [video.videoId, video]));
    for (const video of installedVideos) if (!byId.has(video.videoId)) byId.set(video.videoId, { ...video, estimatedBytes: video.sizeBytes, playbackUrl: undefined });
    return Array.from(byId.values());
  }, [installedVideos, manifest]);
  const videoGroups = useMemo(() => {
    const grouped = new Map<string, VideoGroup>();
    const subjectLabels: Record<string, string> = {
      math: lessonT("math"), physics: lessonT("physics"), chemistry: lessonT("chemistry"), biology: lessonT("biology"),
    };
    for (const video of videoItems) {
      const rawSubject = video.subject ?? t("otherSubject");
      const id = [rawSubject, video.curriculumTitle, video.sectionTitle, video.instructorId].join("::");
      const group = grouped.get(id) ?? {
        id, subject: subjectLabels[rawSubject] ?? rawSubject, curriculumTitle: video.curriculumTitle ?? t("otherCurriculum"),
        sectionTitle: video.sectionTitle ?? t("otherSection"), instructorId: video.instructorId ?? video.instructorName,
        instructorName: video.instructorName, videos: [],
      };
      group.videos.push(video);
      grouped.set(id, group);
    }
    return Array.from(grouped.values());
  }, [lessonT, t, videoItems]);
  const videoIsCurrent = (video: ManifestVideo) => {
    const info = installedVideos.find((item) => item.videoId === video.videoId && item.version === video.version);
    return Boolean(info && records.filter((record) => record.kind === "video" && record.resourceId === video.videoId && record.version === video.version).length === info.chunkCount);
  };
  const operateVideoGroup = async (group: VideoGroup) => {
    if (busy) return;
    const allInstalled = group.videos.every(videoIsCurrent);
    if (allInstalled || (!online && group.videos.some((video) => installedVideos.some((item) => item.videoId === video.videoId)))) {
      for (const video of group.videos) if (installedVideos.some((item) => item.videoId === video.videoId)) await removeOfflineVideo(video.videoId);
      toast.success(t("videosRemoved"));
      await refreshLocal();
      return;
    }
    if (!online || !enabled) { toast.error(t("videoDownloadRequiresInternet")); return; }
    setBusy(true);
    setProgressGroupId(group.id);
    setProgress({ current: 0, total: group.videos.length });
    try {
      let completed = 0;
      for (const video of group.videos) {
        if (videoIsCurrent(video)) { completed += 1; setProgress({ current: completed, total: group.videos.length }); continue; }
        await downloadVideoForOffline({ ...video, courseId: video.courseId || manifest?.course.id || "" }, (downloaded, total) => {
          const videoPercent = total ? Math.min(99, Math.floor(downloaded / total * 100)) : 0;
          setProgress({ current: completed * 100 + videoPercent, total: group.videos.length * 100 });
        });
        completed += 1;
        setProgress({ current: completed * 100, total: group.videos.length * 100 });
      }
      toast.success(t("videosDownloaded"));
      await refreshLocal();
    } catch (error) {
      toast.error(error instanceof Error && error.message === "VIDEO_DOWNLOAD_NOT_SUPPORTED" ? t("videoDownloadUnavailable") : t("videoDownloadFailed"));
      await refreshLocal();
    } finally { setProgress(null); setProgressGroupId(null); setBusy(false); }
  };

  const storagePercent = estimate.quota && estimate.usage !== null
    ? Math.min(100, Math.round(estimate.usage / estimate.quota * 100))
    : 0;
  const askConfirmation = (message: string, action: () => Promise<void>) => setConfirmDialog({ message, action });

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t("title")}</h1>
        {enabled && <span className="rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-black text-emerald-700">{t("statusOn")}</span>}
      </header>

      {!online && <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm font-semibold"><WifiOff className="mt-0.5 size-4 shrink-0" />{t("noInternet")}</div>}
      {message && <div role="status" className="rounded-xl border border-border bg-card p-3 text-sm font-semibold">{message}</div>}
      {ownerMismatch && <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm font-semibold leading-6">{t("offlineOtherAccount")}</div>}

      {!enabled && !ownerMismatch && (
        <section className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
          <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><CloudDownload className="size-5" /></span><h2 className="text-lg font-black">{t("initialTitle")}</h2></div>
          <div className="grid gap-2 sm:grid-cols-3">
            {availableProfiles.map((item) => {
              const Icon = ProfileIcons[item.id];
              return <button key={item.id} type="button" onClick={() => void saveProfile(item.id)} aria-pressed={profile === item.id} className="min-h-16 rounded-xl border border-border p-3 text-center text-sm font-bold transition hover:border-brand/40 hover:bg-brand/5 aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand">
                <span className="flex items-center justify-center gap-2"><Icon className="size-4" />{item.label}</span>
                {recommendation === item.id && <span className="mt-1 block text-center text-xs text-brand">{t("recommendation")}</span>}
              </button>;
            })}
          </div>
          <button type="button" onClick={() => void enableOfflineMode()} disabled={!online || !manifest || busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-50">
            <CloudDownload className="size-4" />{t("enableMode")}
          </button>
          {busy && progress && <ProgressBar progress={progress} label={t("preparing")} />}
        </section>
      )}

      {enabled && !ownerMismatch && (
        <div className="space-y-5">
          <StorageMeter usedBytes={estimate.usage ?? estimate.localBytes} availableBytes={availableBrowserBytes} percent={storagePercent} usedLabel={t("storageUsed")} availableLabel={t("storageAvailable")} />
          <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="space-y-3">
              <h2 className="text-center text-sm font-bold">{t("storageProfileTitle")}</h2>
              <div role="group" aria-label={t("storageProfileTitle")} className="grid gap-2 sm:grid-cols-3">
                {availableProfiles.map((item) => {
                  const Icon = ProfileIcons[item.id];
                  return <button key={item.id} type="button" onClick={() => void saveProfile(item.id)} aria-pressed={profile === item.id} className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-background p-3 text-center text-xs font-bold transition hover:border-brand/40 hover:bg-brand/5 aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand">
                    <span className="flex items-center gap-1.5"><Icon className="size-4" />{item.label}</span>
                    {recommendation === item.id && <span className="text-[10px] font-semibold text-brand">{t("recommendation")}</span>}
                  </button>;
                })}
              </div>
            </div>
            <div className="flex justify-end border-t border-border pt-4">
              <button type="button" disabled={busy} onClick={() => askConfirmation(t("disableConfirm"), disableOfflineMode)} className="min-h-11 w-full rounded-xl border border-destructive/30 px-4 py-2 text-sm font-bold text-destructive transition hover:bg-destructive/5 disabled:opacity-50 sm:w-auto">{t("disableMode")}</button>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-black">{t("questions")}</h2>
              {questionGroups.length > 0 && <button type="button" disabled={!online || busy} onClick={() => allQuestionGroupsCurrent ? askConfirmation(t("removeQuestionGroupsConfirm"), () => removeAllQuestionGroups(questionGroups)) : void downloadAllQuestionGroups()} className="min-h-10 rounded-xl border border-border px-4 py-2 text-xs font-black disabled:opacity-50">{allQuestionGroupsCurrent ? t("removeAll") : t("downloadAll")}</button>}
            </div>
            {questionGroups.length > 0 ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {questionGroups.map((group) => {
                const keys = new Set(group.sections.map((section) => section.key));
                const groupRecords = records.filter((record) => record.kind === "question" && keys.has(record.groupId ?? ""));
                const hasDownload = groupRecords.length > 0;
                const groupCurrent = online && group.sections.length > 0 && group.sections.every((section) => {
                  const versions = section.questionVersions ?? [];
                  return versions.length > 0 && versions.every((question) => groupRecords.some((record) => record.groupId === section.key && record.resourceId === question.id && record.version === question.version));
                });
                const usedBytes = usedQuestionBytes(group);
                const groupBusy = busy && progressGroupId === group.id;
                const buttonLabel = groupCurrent ? t("remove") : hasDownload ? t("downloadUpdate") : t("downloadQuestions");
                return <article key={group.id} className="flex min-h-48 flex-col rounded-2xl border border-border bg-background p-4 shadow-sm">
                  <div className="min-h-14 text-center">
                    <h3 className="text-base font-black">{group.title}</h3>
                    <p className="mt-1 text-center text-xs text-muted-foreground">{usedBytes > 0 ? <>{t("groupStorageUsed")} <bdi dir="ltr" className="font-semibold text-foreground">{formatBytes(usedBytes)}</bdi></> : t("noStorageUsed")}</p>
                  </div>
                  <div className="mt-auto min-h-12 pt-3">
                    {groupBusy && progress ? <ProgressBar progress={progress} label="" /> : <button type="button" disabled={busy || (!online && !hasDownload) || (!hasDownload && group.sections.every((section) => !(section.questionVersions?.length)))} onClick={() => groupCurrent || (!online && hasDownload) ? askConfirmation(t("deleteConfirm"), () => removeQuestionGroup(group)) : void downloadQuestionGroup(group)} className="min-h-10 w-full rounded-xl bg-brand px-3 py-2 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50">{!online && hasDownload ? t("remove") : buttonLabel}</button>}
                  </div>
                </article>;
              })}
            </div> : <p className="mt-4 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{online ? t("noQuestionGroups") : t("offlineNoQuestions")}</p>}
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <h2 className="text-lg font-black">{t("videos")}</h2>
            {videoGroups.length ? <div className="mt-3 space-y-2">{Array.from(new Set(videoGroups.map((group) => group.subject))).map((subject) => {
              const subjectGroups = videoGroups.filter((group) => group.subject === subject);
              const curricula = Array.from(new Set(subjectGroups.map((group) => group.curriculumTitle)));
              return <details key={subject} className="rounded-xl border border-border bg-background p-3" open>
                <summary className="cursor-pointer list-none font-black">{subject}</summary>
                <div className="mt-3 space-y-2">{curricula.map((curriculum) => <details key={curriculum} className="rounded-xl border border-border p-3" open>
                  <summary className="cursor-pointer list-none text-sm font-bold">{curriculum}</summary>
                  <div className="mt-3 space-y-3">{Array.from(new Set(subjectGroups.filter((group) => group.curriculumTitle === curriculum).map((group) => group.sectionTitle))).map((section) => <div key={section}>
                    <h3 className="mb-2 text-xs font-black text-muted-foreground">{section}</h3>
                    <div className="grid gap-2 sm:grid-cols-2">{subjectGroups.filter((group) => group.curriculumTitle === curriculum && group.sectionTitle === section).map((group) => {
                      const currentCount = group.videos.filter(videoIsCurrent).length;
                      const allCurrent = currentCount === group.videos.length;
                      const hasInstalled = group.videos.some((video) => installedVideos.some((item) => item.videoId === video.videoId));
                      const bytes = group.videos.reduce((sum, video) => sum + (installedVideos.find((item) => item.videoId === video.videoId)?.sizeBytes ?? video.estimatedBytes ?? 0), 0);
                      const groupBusy = busy && progressGroupId === group.id;
                      return <article key={group.id} className="flex items-center gap-3 rounded-xl border border-border p-3">
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{group.instructorName}</p><p className="text-xs text-muted-foreground">{t("videoCount", { count: group.videos.length })} · <bdi dir="ltr">{bytes ? formatBytes(bytes) : t("notDownloaded")}</bdi></p></div>
                        <div className="w-28 shrink-0">{groupBusy && progress ? <ProgressBar progress={progress} label={t("downloadingVideos")}/> : <button type="button" disabled={busy || (!online && !hasInstalled)} onClick={() => allCurrent || (!online && hasInstalled) ? askConfirmation(t("removeVideosConfirm"), () => operateVideoGroup(group)) : void operateVideoGroup(group)} className={`min-h-9 w-full rounded-lg px-3 py-2 text-xs font-black ${allCurrent || (!online && hasInstalled) ? "border border-destructive/30 text-destructive" : "bg-brand text-white"} disabled:opacity-50`}>{allCurrent || (!online && hasInstalled) ? t("removeVideos") : currentCount ? t("downloadUpdate") : t("downloadVideos")}</button>}</div>
                      </article>;
                    })}</div>
                  </div>)}</div>
                </details>)}</div>
              </details>;
            })}</div> : <p className="mt-3 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">{online ? t("noVideos") : t("offlineNoVideos")}</p>}
          </section>
        </div>
      )}
      <Dialog open={Boolean(confirmDialog)} onOpenChange={(open) => { if (!open) setConfirmDialog(null); }}>
        <DialogContent className="max-w-md" dir={locale === "ar" ? "rtl" : "ltr"} overlayClassName="backdrop-blur-sm" showClose closeLabel={t("cancel")}>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-destructive/10 text-destructive"><AlertTriangle className="size-5" /></span>
              <DialogTitle>{t("confirmTitle")}</DialogTitle>
            </div>
          </DialogHeader>
          <DialogBody>
            <div className="rounded-2xl border border-destructive/15 bg-destructive/5 p-4 text-sm leading-6 text-foreground">{confirmDialog?.message}</div>
          </DialogBody>
          <DialogFooter>
            <button type="button" onClick={() => setConfirmDialog(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground hover:bg-muted">{t("cancel")}</button>
            <button type="button" onClick={() => { const action = confirmDialog?.action; setConfirmDialog(null); if (action) void action(); }} className="rounded-xl bg-destructive px-4 py-2.5 text-sm font-bold text-white">{t("confirmDelete")}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function ProgressBar({ progress, label }: { progress: { current: number; total: number }; label: string }) {
  const percent = progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 100;
  return <div className="flex h-10 flex-col justify-center gap-1.5" role="progressbar" aria-label={label || undefined} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-[width] duration-150" style={{ width: `${percent}%` }} /></div>
    <bdi dir="ltr" className="text-end text-[10px] font-bold tabular-nums text-muted-foreground">{percent}%</bdi>
  </div>;
}

function StorageMeter({ usedBytes, availableBytes, percent, usedLabel, availableLabel }: { usedBytes: number; availableBytes: number | null; percent: number; usedLabel: string; availableLabel: string }) {
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" aria-label={availableLabel}>
    <div className="flex items-end justify-between gap-4">
      <div className="text-center"><p className="text-xs font-semibold text-muted-foreground">{usedLabel}</p><bdi dir="ltr" className="mt-1 block text-center text-sm font-black tabular-nums">{formatBytes(usedBytes)}</bdi></div>
      <div className="text-center"><p className="text-xs font-semibold text-muted-foreground">{availableLabel}</p><bdi dir="ltr" className="mt-1 block text-center text-sm font-black tabular-nums">{formatBytes(availableBytes)}</bdi></div>
    </div>
    <div dir="rtl" className="mt-4 h-3 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
    </div>
    <div dir="rtl" className="mt-1 flex h-4 justify-start">
      <div className="flex justify-end" style={{ width: `${percent}%` }}><bdi dir="ltr" className="text-[10px] font-bold tabular-nums text-muted-foreground">{percent}%</bdi></div>
    </div>
  </section>;
}

function recommendProfile(manifest: OfflineManifest, quota: number, usage: number): Profile {
  const total = (manifest.books.reduce((sum, book) => sum + (book.sizeBytes ?? 0), 0) + manifest.sections.reduce((sum, section) => sum + section.estimatedBytes, 0)) * 1.4;
  const available = Math.max(0, quota - usage);
  return available >= total * 1.5 ? "quality" : available >= total * 0.8 ? "balanced" : "storage";
}
