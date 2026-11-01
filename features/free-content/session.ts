import type { FreeTestSession } from "@/features/free-content/types";

export function freeTestSessionKey(sourceId: string, mode: "training" | "mock") {
  return `ghasham:free-test:v1:${sourceId}:${mode}`;
}

export function isFreeTestSession(value: unknown, sourceId: string, mode: "training" | "mock"): value is FreeTestSession {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<FreeTestSession>;
  return row.version === 1
    && row.sourceId === sourceId
    && row.mode === mode
    && typeof row.title === "string"
    && (row.revealMode === "immediate" || row.revealMode === "after_completion")
    && (row.durationSeconds === null || (typeof row.durationSeconds === "number" && Number.isFinite(row.durationSeconds) && row.durationSeconds >= 0))
    && Array.isArray(row.questions)
    && row.questions.length > 0
    && row.questions.length <= 150;
}
