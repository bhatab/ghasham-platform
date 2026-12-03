"use client";

import { BellRing, BookOpen, ClipboardCheck } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { OpenCastPlayer } from "@/components/media/OpenCastPlayer";
import SelectMenu from "@/components/ui/SelectMenu";
import { useToast } from "@/components/ui/Toast";
import { OfflineVideoButton } from "@/components/lessons/OfflineVideoButton";
import { Button } from "@/components/ui/button";
import { useLessonWorkspace } from "@/components/lessons/LessonWorkspace";

type VideoOption = { id: string; provider?: string; mediaVideoId?: string | null; durationSeconds?: number | null; startSeconds?: number | null; endSeconds?: number | null; version?: string; instructorId: string; instructorName: string; isDefault: boolean };
type Props = { lessonId: string; courseId?: string; curriculumName: string; sectionName: string; lessonName: string; bookTitle?: string | null; bookPageStart?: number | null; bookPageEnd?: number | null; videos: VideoOption[]; initiallyCompleted: boolean; trackProgress?: boolean; showLessonTest?: boolean; lessonTestAvailable?: boolean };

function revealModeFromCookie() {
  if (typeof document === "undefined") return "after_completion" as const;
  const value = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("training_reveal_mode="))?.split("=")[1];
  return value === "immediate" ? "immediate" as const : "after_completion" as const;
}

export function LessonPlayerPanel(props: Props) {
  const t = useTranslations("Lessons");
  const router = useRouter();
  const toast = useToast();
  const { openBook } = useLessonWorkspace();
  const [creatingTest, setCreatingTest] = useState(false);
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [availabilityRequested, setAvailabilityRequested] = useState(false);
  const trackProgress = props.trackProgress !== false;
  const showLessonTest = props.showLessonTest !== false;
  const lessonTestAvailable = props.lessonTestAvailable !== false;
  const playableVideos = useMemo(() => props.videos.filter((item) => item.provider === "opencast" && item.mediaVideoId), [props.videos]);
  const defaultVideo = useMemo(() => playableVideos.find((item) => item.isDefault) ?? playableVideos[0] ?? null, [playableVideos]);
  const selectedVideo = playableVideos.find((video) => video.id === selectedVideoId) ?? defaultVideo;

  useEffect(() => {
    if (!playableVideos.length) return;
    const frame = window.requestAnimationFrame(() => {
      try {
        const stored = localStorage.getItem(`ghasham:selected-instructor:${props.lessonId}`);
        if (stored && playableVideos.some((video) => video.id === stored)) setSelectedVideoId(stored);
        else if (defaultVideo) setSelectedVideoId(defaultVideo.id);
      } catch { if (defaultVideo) setSelectedVideoId(defaultVideo.id); }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [defaultVideo, playableVideos, props.lessonId]);

  return <div className="space-y-3">
    {selectedVideo?.mediaVideoId ? <OpenCastPlayer
      key={`${selectedVideo.id}:${selectedVideo.startSeconds ?? 0}:${selectedVideo.endSeconds ?? "end"}`}
      videoId={selectedVideo.mediaVideoId}
      offlineVideoId={selectedVideo.id}
      startSeconds={selectedVideo.startSeconds ?? 0}
      endSeconds={selectedVideo.endSeconds ?? null}
      lessonId={props.lessonId}
      resumeKey={selectedVideo.id}
      initiallyCompleted={props.initiallyCompleted}
      trackProgress={trackProgress}
      posterTitle={`${props.curriculumName}${props.sectionName ? ` · ${props.sectionName}` : ""}`}
      posterSubtitle={props.lessonName}
    /> : <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-border bg-card p-6 text-center"><div className="max-w-xl"><Image src="/brand/logo.svg" alt="Ghasham" width={96} height={64} className="mx-auto mb-3 h-12 w-auto opacity-70 sm:h-16"/><p className="line-clamp-2 text-lg font-black sm:text-2xl">{t("videoUnavailable")}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground sm:text-base">{t("videoUnavailableDescription")}</p></div></div>}

    {!playableVideos.length && <Button type="button" variant="outline" disabled={availabilityRequested} onClick={async () => { const response = await fetch("/api/notifications/lesson-availability", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lessonId: props.lessonId }) }).catch(() => null); if (response?.ok) setAvailabilityRequested(true); }}><BellRing className="size-4"/>{availabilityRequested ? t("availabilityAlertSet") : t("notifyWhenAvailable")}</Button>}
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      {playableVideos.length > 0 && <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="text-xs font-black text-muted-foreground">{t("teacher")}</span>
        {playableVideos.length ? <SelectMenu<string> value={selectedVideo?.id ?? ""} onValueChange={(value) => { setSelectedVideoId(value); try { localStorage.setItem(`ghasham:selected-instructor:${props.lessonId}`, value); } catch { /* storage is optional */ } }} options={playableVideos.map((video) => ({ value: video.id, label: video.instructorName }))} placeholder={t("chooseTeacher")} ariaLabel={t("teacher")} className="max-w-xs flex-1 shadow-sm"/> : <span className="text-sm font-bold text-muted-foreground">—</span>}
        {selectedVideo && props.courseId && selectedVideo.version && <OfflineVideoButton video={{ videoId: selectedVideo.id, mediaVideoId: selectedVideo.mediaVideoId ?? undefined, courseId: props.courseId, title: `${props.curriculumName} · ${props.lessonName}`, instructorName: selectedVideo.instructorName, version: selectedVideo.version, subject: props.curriculumName, curriculumTitle: props.curriculumName, sectionTitle: props.sectionName, lessonTitle: props.lessonName }} />}
      </div>}
      <div className="flex w-full items-center gap-2 sm:w-auto">
      {props.bookTitle && <button type="button" onClick={openBook} className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-border px-2 text-xs font-black transition hover:border-brand/40 hover:bg-brand/5 sm:flex-none sm:px-3"><BookOpen className="size-4 shrink-0"/>{t("openBook")}</button>}
      {showLessonTest && <button type="button" disabled={creatingTest || !lessonTestAvailable} title={!lessonTestAvailable ? t("lessonTestNoQuestions") : undefined} onClick={async () => {
        if (creatingTest || !lessonTestAvailable) return;
        setCreatingTest(true);
        try {
          const response = await fetch("/api/tests/training/quick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "lesson", lessonId: props.lessonId, count: 20, revealMode: revealModeFromCookie() }) });
          const payload = (await response.json().catch(() => ({}))) as { href?: string; error?: string };
          if (!response.ok || !payload.href) { if (payload.error === "NO_QUESTIONS_AVAILABLE") router.refresh(); else toast.error(t("lessonTestError")); return; }
          router.push(payload.href);
        } catch { toast.error(t("lessonTestError")); }
        finally { setCreatingTest(false); }
      }} className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-2 text-xs font-black text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 sm:flex-none sm:px-4 sm:text-sm"><ClipboardCheck className="size-4 shrink-0"/>{creatingTest ? t("creatingLessonTest") : t("lessonTest")}</button>}
      </div>
    </div>
  </div>;
}
