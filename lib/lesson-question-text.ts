const URL_OR_CODE = /(https?:\/\/|www\.|(?:[a-z0-9-]+\.)+(?:com|net|org|io|dev|app|sa|me|gg|co)\b|```|`|<\s*\/?\s*[a-z]|javascript:|data:text\/html|\b(?:select|insert|update|delete|drop|alter)\s+\w+\s+(?:from|into|set|table)\b)/i;
const DISALLOWED = /[^\p{Script=Arabic}\p{Script=Latin}\p{N}\s.,،؛;:!?؟()\[\]+\-*/=^%<>√π°'"_]/gu;

export function sanitizeLessonQuestionText(value: string) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(DISALLOWED, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trimStart()
    .slice(0, 700);
}

export function validateLessonQuestionText(value: string) {
  const raw = String(value ?? "").normalize("NFKC");
  if (URL_OR_CODE.test(raw)) return { ok: false as const, reason: "FORBIDDEN_CONTENT" as const };
  const clean = sanitizeLessonQuestionText(raw).trim();
  if (clean.length < 3) return { ok: false as const, reason: "INVALID_CONTENT" as const };
  const meaningful = clean.replace(/[\s.,،؛;:!?؟()\[\]+\-*/=^%<>√π°'"_\d]/g, "");
  if (meaningful.length < 1) return { ok: false as const, reason: "INVALID_CONTENT" as const };
  return { ok: true as const, clean };
}
