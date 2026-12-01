"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { LessonPlayerPanel } from "@/components/lessons/LessonPlayerPanel";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/Dialog";

type ExplanationVideo = {
  id: string;
  youtubeVideoId: string | null;
  provider?: string;
  mediaVideoId?: string | null;
  durationSeconds?: number | null;
  startSeconds?: number | null;
  endSeconds?: number | null;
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

  if (!questionId) return null;
  const videos = state.key === key ? state.videos : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl sm:max-h-[94dvh]" showClose closeLabel={t("closeExplanation")}>
        <DialogHeader>
          <DialogTitle>{t("explanation")}</DialogTitle>
        </DialogHeader>
        <DialogBody className="p-3 sm:p-5">
          {open && (videos === null ? (
            <div className="grid min-h-72 place-items-center rounded-2xl border border-border bg-card text-sm font-bold text-muted-foreground">{t("loadingExplanation")}</div>
          ) : videos.length ? (
            <LessonPlayerPanel lessonId={`question-${questionId}`} curriculumName={t("explanation")} sectionName="" lessonName="" videos={videos} initialWatchedSeconds={0} initiallyCompleted={false} trackProgress={false} showLessonTest={false} />
          ) : (
            <div className="grid min-h-72 place-items-center rounded-2xl border border-border bg-card text-sm font-bold text-muted-foreground">{t("explanationUnavailable")}</div>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
