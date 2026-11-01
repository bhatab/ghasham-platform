"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

import { LessonPlayerPanel } from "@/components/lessons/LessonPlayerPanel";

type ExplanationVideo = {
  id: string;
  youtubeVideoId: string;
  instructorId: string;
  instructorName: string;
  isDefault: boolean;
};

export default function QuestionExplanationModal({
  open,
  onOpenChange,
  testId,
  freeSourceId,
  questionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testId?: string;
  freeSourceId?: string;
  questionId: string | null;
}) {
  const t = useTranslations("TestPrep.ui.runner");
  const [state, setState] = useState<{ key: string; videos: ExplanationVideo[] | null }>({ key: "", videos: null });
  const key = questionId ? `${testId ?? (freeSourceId ? `free:${freeSourceId}` : "tool")}:${questionId}` : "";

  useEffect(() => {
    if (!open || !questionId) return;
    let cancelled = false;
    const endpoint = testId
      ? `/api/tests/training/${encodeURIComponent(testId)}/questions/${encodeURIComponent(questionId)}/explanations`
      : freeSourceId
        ? `/api/free-content/tests/${encodeURIComponent(freeSourceId)}/questions/${encodeURIComponent(questionId)}/explanations`
        : `/api/tools/questions/${encodeURIComponent(questionId)}/explanations`;
    void fetch(endpoint, { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<{ videos?: ExplanationVideo[] }> : { videos: [] })
      .catch(() => ({ videos: [] as ExplanationVideo[] }))
      .then((payload) => {
        if (!cancelled) setState({ key, videos: Array.isArray(payload.videos) ? payload.videos : [] });
      });
    return () => { cancelled = true; };
  }, [freeSourceId, key, open, questionId, testId]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open || !questionId || typeof document === "undefined") return null;
  const videos = state.key === key ? state.videos : null;

  return createPortal(
    <div className="fixed inset-0 z-[260] grid place-items-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-5" role="dialog" aria-modal="true" aria-label={t("explanation")} onClick={() => onOpenChange(false)}>
      <section className="max-h-[94dvh] w-full max-w-5xl overflow-auto rounded-3xl border border-white/10 bg-background p-3 shadow-2xl sm:p-5" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-black sm:text-lg">{t("explanation")}</h2>
          <button type="button" onClick={() => onOpenChange(false)} className="grid size-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={t("closeExplanation")}><X className="size-4" /></button>
        </div>
        {videos === null ? (
          <div className="grid min-h-72 place-items-center rounded-2xl border border-border bg-card text-sm font-bold text-muted-foreground">{t("loadingExplanation")}</div>
        ) : videos.length ? (
          <LessonPlayerPanel lessonId={`question-${questionId}`} curriculumName={t("explanation")} sectionName="" lessonName="" videos={videos} initialWatchedSeconds={0} initiallyCompleted={false} trackProgress={false} showLessonTest={false} />
        ) : (
          <div className="grid min-h-72 place-items-center rounded-2xl border border-border bg-card text-sm font-bold text-muted-foreground">{t("explanationUnavailable")}</div>
        )}
      </section>
    </div>,
    document.body,
  );
}
