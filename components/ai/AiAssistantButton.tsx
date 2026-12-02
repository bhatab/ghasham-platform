import { Bot } from "lucide-react";

interface AiAssistantButtonProps {
  assistantName: string;
  askLabel: string;
  onClick: () => void;
  disabled?: boolean;
  compact?: boolean;
}

export function AiAssistantName({ assistantName }: { assistantName: string }) {
  return (
    <span className="ai-assistant-name-wrap align-middle">
      <span className="ai-assistant-name">{assistantName}</span>
      <span className="ai-assistant-name-glimmer" aria-hidden="true">{assistantName}</span>
    </span>
  );
}

/** Shared exam tutor trigger; only the assistant name gets the animated treatment. */
export function AiAssistantButton({ assistantName, askLabel, onClick, disabled = false, compact = false }: AiAssistantButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${askLabel} ${assistantName}`}
      className={`ai-assistant-button inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border border-border px-2 text-xs font-black transition hover:bg-muted disabled:opacity-50 sm:px-3`}
    >
      <Bot className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{askLabel}</span>
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}><AiAssistantName assistantName={assistantName} /></span>
    </button>
  );
}
