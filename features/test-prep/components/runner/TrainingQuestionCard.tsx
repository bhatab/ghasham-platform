"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { useTranslations } from "next-intl";

import { QuestionContent } from "@/components/questions/QuestionContent";
import type { TrainingQuestionPayload } from "@/features/test-prep/model/training-test-contract";
import { cn } from "@/lib/utils";
import type { LocalAnswer } from "@/features/test-prep/components/runner/types";

export function TrainingQuestionCard({
  question,
  answer,
  answerLabels,
  revealMode,
  currentPosition,
  questionCount,
  minPosition = 0,
  maxPosition = questionCount - 1,
  finishLabel,
  finishing,
  onSelectAnswer,
  onOpenImage,
  onMove,
  onFinish,
}: {
  question: TrainingQuestionPayload | null | undefined;
  answer: LocalAnswer | undefined;
  answerLabels: string[];
  revealMode: "immediate" | "after_completion";
  currentPosition: number;
  questionCount: number;
  minPosition?: number;
  maxPosition?: number;
  finishLabel?: string;
  finishing: boolean;
  onSelectAnswer: (displayIndex: number) => void;
  onOpenImage: () => void;
  onMove: (position: number) => void;
  onFinish: () => void;
}) {
  const t = useTranslations("TestPrep.ui.runner");

  return (
    <>
      <div className="p-5 sm:p-7">
        {question ? (
          <div className="relative isolate mx-auto max-w-4xl">
            <div className={cn("grid items-start gap-5", question.imageUrl && "sm:grid-cols-[minmax(0,1fr)_220px]") }>
              <div className="text-lg font-black leading-9 sm:text-xl"><QuestionContent content={question.promptContent} fallbackText={question.prompt} /></div>
              {question.imageUrl && (
                <button type="button" onClick={onOpenImage} className="group relative w-full overflow-hidden rounded-2xl border border-border bg-muted/20 p-2 sm:w-[220px]">
                  <Image src={question.imageUrl} alt={t("imageAlt")} width={440} height={320} unoptimized className="mx-auto h-36 w-full object-contain sm:h-40" />
                  <span className="absolute bottom-3 end-3 grid size-8 place-items-center rounded-lg bg-background/90 text-foreground shadow"><Expand className="size-3.5" /></span>
                </button>
              )}
            </div>

            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[22%] z-30 flex justify-center opacity-[0.10] dark:opacity-[0.14]"><Image src="/brand/logo.svg" alt="" width={220} height={100} className="h-auto w-36 object-contain dark:hidden sm:w-48"/><Image src="/brand/logo-white.svg" alt="" width={220} height={100} className="hidden h-auto w-36 object-contain dark:block sm:w-48"/></div>
            <div className="mt-6 grid gap-3">
              {question.options.map((option, index) => {
                const selected = answer?.selectedDisplayIndex === index;
                const feedback = answer?.feedback;
                const isCorrectOption = feedback?.correctDisplayIndex === index;
                const wrongSelected = selected && feedback && !feedback.isCorrect;
                return (
                  <button
                    key={index}
                    type="button"
                    disabled={Boolean(feedback && revealMode === "immediate")}
                    onClick={() => onSelectAnswer(index)}
                    className={cn(
                      "flex min-h-16 w-full items-start gap-3 rounded-2xl border p-4 text-start transition disabled:cursor-default",
                      !feedback && selected && "border-brand bg-brand/5 ring-1 ring-brand/10",
                      !feedback && !selected && "border-border bg-background hover:border-brand/30 hover:bg-muted/20",
                      feedback && isCorrectOption && "border-success/50 bg-success/10",
                      feedback && wrongSelected && "border-destructive/50 bg-destructive/10",
                      feedback && !isCorrectOption && !wrongSelected && "border-border bg-background opacity-75",
                    )}
                  >
                    <span className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg border text-xs font-black",
                      selected ? "border-brand bg-brand text-white" : "border-border bg-card text-muted-foreground",
                      feedback && isCorrectOption && "border-success bg-success text-white",
                      feedback && wrongSelected && "border-destructive bg-destructive text-white",
                    )}>{answerLabels[index]}</span>
                    <QuestionContent content={question.optionsContent?.[index]} fallbackText={option} className="pt-1 text-sm font-bold leading-7 sm:text-base" inline />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid min-h-56 place-items-center"><p className="text-sm font-bold text-muted-foreground">{t("preparing")}</p></div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button type="button" disabled={currentPosition === minPosition} onClick={() => onMove(currentPosition - 1)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-black disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight className="size-4" />{t("previous")}</button>
        {currentPosition === maxPosition ? (
          <button type="button" disabled={finishing} onClick={onFinish} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover disabled:opacity-60">{finishLabel ?? t("finish")}</button>
        ) : (
          <button type="button" onClick={() => onMove(currentPosition + 1)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand-hover">{t("next")}<ChevronLeft className="size-4" /></button>
        )}
      </div>
    </>
  );
}
