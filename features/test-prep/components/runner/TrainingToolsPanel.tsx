"use client";

import { Bot, NotebookPen, Send, Square, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { useLocale } from "next-intl";

import { SafeAiMessage, TypingSafeAiMessage } from "@/components/ai/SafeAiMessage";
import { AiAssistantButton, AiAssistantName } from "@/components/ai/AiAssistantButton";
import { AiThinkingLabel } from "@/components/ai/AiThinkingLabel";
import { useVisualViewport } from "@/hooks/useVisualViewport";
import { useAiStatus } from "@/hooks/useAiStatus";
import { isArabicLocale } from "@/i18n/format";
import { HandwritingBoard } from "@/features/test-prep/components/runner/HandwritingBoard";
import type { TrainingQuestionPayload } from "@/features/test-prep/model/training-test-contract";
import { cn } from "@/lib/utils";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; animate?: boolean };
type Panel = "notes" | "coach" | null;

function messageId(role: ChatMessage["role"]) {
  return `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function TrainingToolsPanel({
  testId,
  question,
  questionNumber,
  answerLabels,
  selectedDisplayIndex,
  assistantName,
  disabled,
  questionIdOverride,
  coachEndpoint,
  showCoach = true,
  notesPersistence = "server",
}: {
  testId: string;
  question: TrainingQuestionPayload | null | undefined;
  questionNumber: number;
  answerLabels: string[];
  selectedDisplayIndex?: number | null;
  assistantName: string;
  disabled?: boolean;
  questionIdOverride?: string | null;
  coachEndpoint?: string;
  showCoach?: boolean;
  notesPersistence?: "server" | "memory";
}) {
  const t = useTranslations("TestPrep.ui.runnerTools");
  const locale = useLocale();
  const coachSide = isArabicLocale(locale) ? "left" : "right";
  const questionId = questionIdOverride ?? question?.id ?? null;
  const resolvedCoachEndpoint = coachEndpoint ?? `/api/tests/training/${encodeURIComponent(testId)}/coach`;
  const [panel, setPanel] = useState<Panel>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [coachBusy, setCoachBusy] = useState(false);
  const coachRequestController = useRef<AbortController | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const coachOpen = panel === "coach";
  const coachQuestionRef = useRef(questionId);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const viewport = useVisualViewport(coachOpen);
  const aiStatus = useAiStatus();

  const openCoach = () => {
    if (coachQuestionRef.current !== questionId) {
      coachQuestionRef.current = questionId;
      setMessages([]);
      setMessage("");
      setRemaining(null);
    }
    setPanel("coach");
  };

  const markAnimationDone = useCallback((id: string) => {
    setMessages((current) => current.map((entry) => entry.id === id ? { ...entry, animate: false } : entry));
  }, []);

  const sendMessage = async (prompt?: string) => {
    const clean = (prompt ?? message).trim().slice(0, 650);
    if (!clean || !questionId || coachBusy) return;
    const userEntry: ChatMessage = { id: messageId("user"), role: "user", content: clean };
    const nextMessages = [...messages, userEntry];
    setMessages(nextMessages);
    setMessage("");
    if (composerRef.current) composerRef.current.style.height = "40px";
    setCoachBusy(true);
    const controller = new AbortController();
    coachRequestController.current = controller;
    try {
      const response = await fetch(resolvedCoachEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId,
          selectedDisplayIndex: Number.isInteger(selectedDisplayIndex) ? selectedDisplayIndex : null,
          message: clean,
          history: nextMessages.slice(-5, -1).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => ({}))) as { reply?: string; remaining?: number; error?: string };
      let reply: string;
      if (response.status === 429) reply = payload.error === "AI_LIMIT_REACHED" ? t("monthlyTokenLimit") : t("rateLimited");
      else if (response.status === 503 && payload.error === "AI_NOT_CONFIGURED") reply = t("coachUnavailable", { name: assistantName });
      else if (response.status === 413 && payload.error === "AI_CONTEXT_LIMIT") reply = t("coachContextLimit");
      else if (!response.ok) throw new Error(payload.error || "coach failed");
      else {
        setRemaining(Number.isFinite(payload.remaining) ? Number(payload.remaining) : null);
        reply = payload.reply?.trim() || t("coachUnavailable", { name: assistantName });
      }
      setMessages((current) => [...current, { id: messageId("assistant"), role: "assistant", content: reply, animate: true }]);
    } catch {
      if (controller.signal.aborted) return;
      setMessages((current) => [...current, { id: messageId("assistant"), role: "assistant", content: t("coachUnavailable", { name: assistantName }), animate: true }]);
    } finally {
      if (coachRequestController.current === controller) coachRequestController.current = null;
      setCoachBusy(false);
    }
  };

  const stopCoach = () => coachRequestController.current?.abort();

  return (
    <>
      {showCoach && (
        <AiAssistantButton
          assistantName={assistantName}
          askLabel={t("askCoach")} compact
          onClick={openCoach}
          disabled={disabled || !questionId}
        />
      )}
      <button
        type="button"
        onClick={() => setPanel("notes")}
        disabled={disabled || !questionId}
        className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border border-border px-2 text-xs font-black transition hover:bg-muted disabled:opacity-50 sm:px-3"
      >
        <NotebookPen className="size-4" /><span className="sr-only sm:not-sr-only">{t("notes")}</span>
      </button>

      <HandwritingBoard
        testId={testId}
        questionId={questionId}
        questionNumber={questionNumber}
        questionPrompt={question?.prompt ?? ""}
        questionOptions={question?.options ?? []}
        questionImageUrl={question?.imageUrl ?? null}
        answerLabels={answerLabels}
        open={panel === "notes"}
        onClose={() => setPanel(null)}
        disabled={disabled}
        persistence={notesPersistence}
      />

      <div
        style={coachOpen && viewport.height ? { height: `${viewport.height}px`, top: `${viewport.offsetTop}px`, bottom: "auto" } : undefined}
        className={cn(
          "fixed inset-0 z-[130] transition-colors duration-300",
          coachOpen ? "pointer-events-auto bg-slate-950/40" : "pointer-events-none bg-slate-950/0",
        )}
        role="presentation"
        aria-hidden={!coachOpen}
        onMouseDown={() => setPanel(null)}
      >
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={assistantName}
          className={cn(
            "absolute inset-y-0 w-full max-w-[430px] overflow-hidden border-border bg-background shadow-2xl transition-transform duration-300 ease-out",
            coachSide === "right" ? "right-0 border-s" : "left-0 border-e",
            coachOpen ? "translate-x-0" : coachSide === "right" ? "translate-x-full" : "-translate-x-full",
          )}
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground"><Bot className="size-5" strokeWidth={2.2} /></span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-black"><AiAssistantName assistantName={assistantName} /></h2>
                </div>
              </div>
              <button type="button" onClick={() => setPanel(null)} className="grid size-9 shrink-0 place-items-center rounded-xl border border-border hover:bg-muted" aria-label={t("close")}><X className="size-4" /></button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
              {!messages.length && aiStatus?.enabled !== false && (
                <>
                  <div className="rounded-2xl border border-dashed border-border bg-card p-4 text-sm font-semibold leading-7 text-muted-foreground">{t("coachWelcome", { name: assistantName })}</div>
                  <div className="flex flex-wrap gap-2">
                    {selectedDisplayIndex !== null && selectedDisplayIndex !== undefined && <button type="button" disabled={coachBusy} onClick={() => void sendMessage(t("suggestCheckAnswerPrompt"))} className="rounded-full border border-brand/30 bg-brand/5 px-3 py-2 text-xs font-bold text-brand transition hover:bg-brand/10 disabled:opacity-45">{t("suggestCheckAnswer")}</button>}
                    <button type="button" disabled={coachBusy} onClick={() => void sendMessage(t("suggestHintPrompt"))} className="rounded-full border border-border bg-card px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestHint")}</button>
                    <button type="button" disabled={coachBusy} onClick={() => void sendMessage(t("suggestEliminatePrompt"))} className="rounded-full border border-border bg-card px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestEliminate")}</button>
                    <button type="button" disabled={coachBusy} onClick={() => void sendMessage(t("suggestExplainPrompt"))} className="rounded-full border border-border bg-card px-3 py-2 text-xs font-bold transition hover:bg-muted disabled:opacity-45">{t("suggestExplain")}</button>
                  </div>
                </>
              )}
              {coachOpen && aiStatus?.enabled === false && !messages.some((entry) => entry.role === "assistant" && entry.content === t("coachUnavailable", { name: assistantName })) && (
                <div className="flex justify-start"><div className="max-w-[88%] rounded-2xl border border-border bg-card px-3.5 py-2.5 text-sm font-semibold leading-6"><SafeAiMessage text={t("coachUnavailable", { name: assistantName })} /></div></div>
              )}
              {messages.map((entry) => (
                <div key={entry.id} className={cn("flex", entry.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cn(
                    "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm font-semibold leading-6",
                    entry.role === "user" ? "bg-foreground text-background" : "border border-border bg-card text-foreground",
                  )}>
                    {entry.role === "assistant"
                      ? entry.animate
                        ? <TypingSafeAiMessage text={entry.content} onDone={() => markAnimationDone(entry.id)} />
                        : <SafeAiMessage text={entry.content} />
                      : <span className="whitespace-pre-wrap">{entry.content}</span>}
                  </div>
                </div>
              ))}
              {coachBusy && (
                <div className="flex justify-start"><div className="inline-flex items-center rounded-2xl border border-border bg-card px-3.5 py-2.5 text-xs font-bold text-muted-foreground"><AiThinkingLabel>{t("thinking", { name: assistantName })}</AiThinkingLabel></div></div>
              )}
            </div>

            <div className="border-t border-border p-3 sm:p-4">
              <div className="flex items-end gap-2">
                <textarea
                  ref={composerRef}
                  value={message}
                  disabled={coachBusy}
                  aria-busy={coachBusy}
                  onChange={(event) => {
                    setMessage(event.target.value.slice(0, 650));
                    event.currentTarget.style.height = "40px";
                    event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 96)}px`;
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                  rows={1}
                  maxLength={650}
                  placeholder={t("coachPlaceholder")}
                  className="max-h-24 min-h-10 flex-1 resize-none overflow-y-auto rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold leading-6 outline-none focus:border-brand disabled:cursor-not-allowed disabled:opacity-60"
                />
                {coachBusy ? <button type="button" onClick={stopCoach} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted" aria-label={t("stop")} title={t("stop")}><Square className="size-3.5 fill-current" /></button> : <button type="button" onClick={() => void sendMessage()} disabled={!message.trim() || !questionId} className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted disabled:opacity-45" aria-label={t("send")}><Send className="size-4" /></button>}
              </div>
              {remaining !== null && <div className="mt-2 text-end text-[10px] font-semibold text-muted-foreground">{t("remainingMessages", { count: remaining })}</div>}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
