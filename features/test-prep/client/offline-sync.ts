import { readAttempts, removeAttemptAfterSync, type OfflineAttempt } from "@/features/test-prep/client/offline-store";

export async function syncOfflineAttempt(attempt: OfflineAttempt) {
  if (attempt.status !== "completed" || !attempt.completedAt) return { synced: false, reason: "NOT_COMPLETED" };

  const answers = Object.entries(attempt.answers).map(([questionId, answer]) => ({
    questionId,
    selectedDisplayIndex: answer.selectedDisplayIndex,
    answeredAt: answer.answeredAt,
    responseTimeMs: answer.responseTimeMs,
  }));
  const response = await fetch("/api/offline/attempts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify({
      attemptId: attempt.id,
      deviceId: attempt.deviceId,
      courseId: attempt.courseId,
      title: attempt.title,
      subject: attempt.subject,
      groupId: attempt.groupId,
      mode: attempt.mode ?? "training",
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      durationSeconds: attempt.durationSeconds,
      currentPosition: attempt.currentPosition,
      questions: attempt.questions.map(({ questionId, choiceOrder }) => ({ questionId, choiceOrder })),
      answers,
    }),
  });
  if (!response.ok) return { synced: false, reason: response.status === 401 ? "SIGN_IN_REQUIRED" : "SYNC_RETRY_REQUIRED" };

  const payload = await response.json() as { synced?: boolean; test?: { id?: string } };
  if (payload.synced !== true || typeof payload.test?.id !== "string") return { synced: false, reason: "SYNC_RETRY_REQUIRED" };
  await removeAttemptAfterSync(attempt, payload.test.id);
  return { synced: true, reason: "SYNCED" };
}

export async function syncCompletedOfflineAttempts() {
  if (typeof navigator === "undefined" || !navigator.onLine) return;
  const attempts = await readAttempts();
  for (const attempt of attempts) {
    if (attempt.status !== "completed") continue;
    try {
      const result = await syncOfflineAttempt(attempt);
      if (result.reason === "SIGN_IN_REQUIRED") break;
    }
    catch { /* The encrypted local record remains available for a later retry. */ }
  }
}
