export type PendingAnswerRequest = {
  req_id: string;
  test_id: string;
  question_id: string;
  selected_display_index: number;
  client_answered_at: string;
  response_time_ms: number;
};

const PENDING_KEY = "pending_requests";
const MAX_PENDING_REQUESTS = 5000;

export function readPendingAnswers(): PendingAnswerRequest[] {
  if (typeof window === "undefined") return [];

  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];

    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>;
      const selected = Number(value.selected_display_index);
      const responseTime = Number(value.response_time_ms);
      if (
        typeof value.req_id !== "string" ||
        typeof value.test_id !== "string" ||
        typeof value.question_id !== "string" ||
        typeof value.client_answered_at !== "string" ||
        !Number.isInteger(selected) ||
        selected < 0 ||
        selected > 3 ||
        !Number.isFinite(responseTime)
      ) {
        return [];
      }

      return [{
        req_id: value.req_id,
        test_id: value.test_id,
        question_id: value.question_id,
        selected_display_index: selected,
        client_answered_at: value.client_answered_at,
        response_time_ms: Math.max(0, Math.floor(responseTime)),
      } satisfies PendingAnswerRequest];
    });
  } catch {
    return [];
  }
}

export function writePendingAnswers(items: PendingAnswerRequest[]): boolean {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items.slice(-MAX_PENDING_REQUESTS)));
    return true;
  } catch {
    return false;
  }
}

export function createPendingAnswerRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}
