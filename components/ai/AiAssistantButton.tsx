import { Bot } from "lucide-react";

interface AiAssistantButtonProps {
  assistantName: string;
  askLabel: string;
  onClick: () => void;
  disabled?: boolean;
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
export function AiAssistantButton({ assistantName, askLabel, onClick, disabled = false }: AiAssistantButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${askLabel} ${assistantName}`}
      className="ai-assistant-button inline-flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs font-black transition hover:bg-muted disabled:opacity-50"
    >
      <Bot className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
      <span>{askLabel}</span>
      <AiAssistantName assistantName={assistantName} />
    </button>
  );
}
