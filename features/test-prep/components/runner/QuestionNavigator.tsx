"use client";

import { ChevronDown, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type RefObject, type UIEventHandler } from "react";

import { RunnerStat } from "@/features/test-prep/components/runner/RunnerStat";
import type { LocalAnswer } from "@/features/test-prep/components/runner/types";
import { cn } from "@/lib/utils";

export function QuestionNavigator({
  questionIds,
  positionOffset = 0,
  finishLabel,
  currentPosition,
  answers,
  flags,
  answerLabels,
  answeredCount,
  unansweredCount,
  flaggedCount,
  listRef,
  canScroll,
  atStart,
  atEnd,
  savingExit,
  finishing,
  onListScroll,
  onMove,
  onScrollList,
  onSaveExit,
  saveExitLabel,
  showSaveExitIcon = true,
  onFinish,
  timeLabel,
  timeValue,
}: {
  questionIds: string[];
  positionOffset?: number;
  finishLabel?: string;
  currentPosition: number;
  answers: Record<string, LocalAnswer>;
  flags: Record<string, boolean>;
  answerLabels: string[];
  answeredCount: number;
  unansweredCount: number;
  flaggedCount: number;
  listRef: RefObject<HTMLDivElement | null>;
  canScroll: boolean;
  atStart: boolean;
  atEnd: boolean;
  savingExit: boolean;
  finishing: boolean;
  onListScroll: UIEventHandler<HTMLDivElement>;
  onMove: (position: number) => void;
  onScrollList: (direction: "up" | "down") => void;
  onSaveExit: () => void;
  saveExitLabel?: string;
  showSaveExitIcon?: boolean;
  onFinish: () => void;
  timeLabel?: string;
  timeValue?: string;
}) {
  const t = useTranslations("TestPrep.ui.runner");
  const [listOpen, setListOpen] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const update = () => setListOpen(desktop.matches);
    update();
    desktop.addEventListener("change", update);
    return () => desktop.removeEventListener("change", update);
  }, []);

  return (
    <aside className="order-first h-max rounded-3xl border border-border bg-card p-3 shadow-sm sm:p-5 lg:order-last lg:sticky lg:top-[84px]">
      <h2 className="mb-2 hidden text-base text-center font-black sm:block">{t("panel")}</h2>
      {timeLabel && timeValue && <div className="mb-2 rounded-xl border border-border bg-background px-3 py-2 text-center sm:hidden"><span className="text-xs font-bold text-muted-foreground">{timeLabel}</span><span className="ms-2 text-sm font-black tabular-nums">{timeValue}</span></div>}
      <div className="grid grid-cols-4 gap-1.5 sm:mt-4 sm:gap-2">
        <RunnerStat label={t("total")} value={String(questionIds.length)} centered />
        <RunnerStat label={t("answeredShort")} value={String(answeredCount)} centered />
        <RunnerStat label={t("leftShort")} value={String(unansweredCount)} centered />
        <RunnerStat label={t("flaggedShort")} value={String(flaggedCount)} centered />
      </div>

      <div className="my-3 h-px bg-border sm:my-4" />
      <button type="button" aria-expanded={listOpen} onClick={() => setListOpen((value) => !value)} className="flex w-full items-center justify-between text-sm font-black">
        <span>{t("questionList")}</span><ChevronDown className={`size-4 transition-transform ${listOpen ? "rotate-180" : ""}`} />
      </button>
      {listOpen && <div className="relative mt-3">
        {canScroll && !atStart && (
          <button type="button" onClick={() => onScrollList("up")} className="absolute inset-x-0 top-0 z-10 flex h-11 items-start justify-center bg-gradient-to-b from-card via-card/95 to-transparent pt-1">
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] font-black text-muted-foreground"><ChevronDown className="size-3 rotate-180" />{t("moreAbove")}</span>
          </button>
        )}
        <div ref={listRef} onScroll={onListScroll} className="flex max-h-[320px] flex-wrap content-start gap-2 overflow-y-auto py-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {questionIds.map((id, index) => {
            const position = positionOffset + index;
            const answer = answers[id];
            const answered = Boolean(answer);
            const flagged = Boolean(flags[id]);
            const active = position === currentPosition;
            const answerLetter = answer ? answerLabels[answer.selectedDisplayIndex] : null;
            const title = answerLetter
              ? `${t("questionList")} ${position + 1} · ${t("yourAnswer")} ${answerLetter}`
              : `${t("questionList")} ${position + 1} · ${t("noAnswer")}`;

            return (
              <button
                data-question-index={position}
                key={id}
                type="button"
                onClick={() => onMove(position)}
                title={title}
                className={cn(
                  "relative grid size-8 shrink-0 place-items-center rounded-lg border text-[11px] font-black tabular-nums transition",
                  flagged
                    ? cn("border-amber-500 bg-amber-500 text-white hover:bg-amber-600", active ? "ring-2 ring-brand ring-offset-2 ring-offset-card" : "ring-2 ring-amber-500/15")
                    : active
                      ? "border-brand bg-brand text-white ring-2 ring-brand/15"
                      : answered
                        ? "border-brand/25 bg-brand/10 text-brand hover:bg-brand/15"
                        : "border-border bg-background text-muted-foreground hover:bg-muted",
                )}
              >
                <span>{position + 1}</span>
                {answerLetter && <span className={cn("absolute bottom-0.5 start-1 text-[8px] font-black", flagged || active ? "text-white/85" : "text-brand/70")}>{answerLetter}</span>}
              </button>
            );
          })}
        </div>
        {canScroll && !atEnd && (
          <button type="button" onClick={() => onScrollList("down")} className="absolute inset-x-0 bottom-0 z-10 flex h-11 items-end justify-center bg-gradient-to-t from-card via-card/95 to-transparent pb-1">
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[10px] font-black text-muted-foreground">{t("moreBelow")} <ChevronDown className="size-3" /></span>
          </button>
        )}
      </div>}
      <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-border pt-3 text-[10px] font-bold text-muted-foreground sm:mt-5 sm:grid sm:justify-start sm:gap-2 sm:text-xs sm:pt-0 sm:border-0">
        <Legend dot="bg-brand" label={t("answeredLegendShort")} />
        <Legend dot="bg-muted-foreground/30" label={t("unansweredLegendShort")} />
        <Legend dot="bg-amber-500" label={t("flaggedLegendShort")} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 sm:mt-5 sm:grid-cols-1 sm:pt-4">
        <button type="button" disabled={savingExit || finishing} onClick={onSaveExit} className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-xl border border-border px-1 text-xs font-black text-foreground transition hover:bg-muted disabled:opacity-60 sm:gap-2 sm:text-sm">{showSaveExitIcon ? <Save className="size-4" /> : null}<span className="truncate">{saveExitLabel ?? t("saveShort")}</span></button>
        <button type="button" disabled={finishing || savingExit} onClick={onFinish} className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-destructive/30 px-1 text-xs font-black text-destructive transition hover:bg-destructive/10 disabled:opacity-60 sm:text-sm"><span className="truncate">{finishLabel ?? t("finishShort")}</span></button>
      </div>
    </aside>
  );
}

function Legend({ dot, label }: { dot: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={cn("size-2 shrink-0 rounded-full", dot)} />{label}</span>;
}
