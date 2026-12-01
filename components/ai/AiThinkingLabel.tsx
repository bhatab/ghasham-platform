import type { ReactNode } from "react";

/** Shared text treatment for AI loading messages. */
export function AiThinkingLabel({ children }: { children: ReactNode }) {
  return <span className="ai-thinking-shimmer">{children}</span>;
}
