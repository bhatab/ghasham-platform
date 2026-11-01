"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import { RunnerStat } from "@/features/test-prep/components/runner/RunnerStat";
import { formatElapsedTime } from "@/features/test-prep/components/runner/runner-format";
import { cn } from "@/lib/utils";
import StableButtonContent from "@/components/ui/StableButtonContent";

export function TrainingFinishReview({
  questionCount,
  title,
  subtitle,
  submitLabel,
  unansweredCount,
  flaggedCount,
  remainingSeconds,
  elapsedSeconds,
  unansweredPositions,
  flaggedPositions,
  finishing,
  onReturnToQuestion,
  onBack,
  onSubmit,
}: {
  questionCount: number;
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  unansweredCount: number;
  flaggedCount: number;
  remainingSeconds: number | null;
  elapsedSeconds: number;
  unansweredPositions: number[];
  flaggedPositions: number[];
  finishing: boolean;
  onReturnToQuestion: (position: number) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  const t = useTranslations("TestPrep.ui.runner");

  const reviewQuestionButton = (position: number, tone: "unanswered" | "flagged") => (
    <button
      key={`${tone}-${position}`}
      type="button"
      onClick={() => onReturnToQuestion(position)}
      title={`${t("goToQuestion")} ${position + 1}`}
      className={cn(
        "grid size-11 place-items-center rounded-xl border text-sm font-black tabular-nums transition",
        tone === "flagged"
          ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
          : "border-border bg-background text-foreground hover:border-brand/30 hover:bg-brand/5",
      )}
    >
      {position + 1}
    </button>
  );

  return (
    <main className="min-h-dvh bg-muted/20 px-5 py-8 text-foreground lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">{title ?? t("reviewBeforeSubmit")}</h1>
            {subtitle ? <p className="mt-1 text-sm font-bold text-muted-foreground">{subtitle}</p> : null}
          </div>
        </div>

        <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="grid grid-cols-2 gap-3 border-b border-border p-5 sm:grid-cols-4">
            <RunnerStat label={t("total")} value={String(questionCount)} />
            <RunnerStat label={t("left")} value={String(unansweredCount)} />
            <RunnerStat label={t("flagged")} value={String(flaggedCount)} />
            <RunnerStat label={remainingSeconds !== null ? t("remaining") : t("elapsed")} value={formatElapsedTime(remainingSeconds ?? elapsedSeconds)} />
          </div>

          <div className="grid gap-6 p-5 sm:p-6">
            <ReviewGroup title={t("unansweredQuestions")} count={unansweredCount} empty={t("noUnanswered")} positions={unansweredPositions} renderButton={(position) => reviewQuestionButton(position, "unanswered")} />
            <ReviewGroup title={t("flaggedQuestions")} count={flaggedCount} empty={t("noFlagged")} positions={flaggedPositions} flagged renderButton={(position) => reviewQuestionButton(position, "flagged")} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-5 sm:p-6">
            <button type="button" onClick={onBack} className="h-11 rounded-xl border border-border px-5 text-sm font-black transition hover:bg-muted">{t("backToTest")}</button>
            <button type="button" disabled={finishing} onClick={onSubmit} className="h-11 rounded-xl bg-brand px-6 text-sm font-black text-white transition hover:bg-brand-hover disabled:opacity-60"><StableButtonContent loading={finishing}>{submitLabel ?? t("submitTest")}</StableButtonContent></button>
          </div>
        </section>
      </div>
    </main>
  );
}

function ReviewGroup({
  title,
  count,
  empty,
  positions,
  flagged = false,
  renderButton,
}: {
  title: string;
  count: number;
  empty: string;
  positions: number[];
  flagged?: boolean;
  renderButton: (position: number) => ReactNode;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-black">{title}</h2>
        <span className={flagged ? "rounded-lg bg-amber-500/10 px-2 py-1 text-xs font-black text-amber-700 dark:text-amber-300" : "rounded-lg bg-muted px-2 py-1 text-xs font-black text-muted-foreground"}>{count}</span>
      </div>
      {positions.length ? (
        <div className="flex flex-wrap gap-2">{positions.map(renderButton)}</div>
      ) : (
        <div className={flagged ? "rounded-2xl border border-dashed border-border bg-background p-4 text-sm font-bold text-muted-foreground" : "rounded-2xl border border-dashed border-border bg-background p-4 text-sm font-bold text-emerald-700 dark:text-emerald-300"}>{empty}</div>
      )}
    </div>
  );
}
