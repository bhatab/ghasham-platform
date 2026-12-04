export const SESSION_CHANGE_KEY = "ghasham:session-changed";

export function announceSessionChange(): void {
  try {
    localStorage.setItem(SESSION_CHANGE_KEY, crypto.randomUUID());
  } catch {
    // A private browsing storage failure must not block the session change.
  }
}

export function navigateAfterSessionChange(path: string): void {
  announceSessionChange();
  const destination = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  window.location.replace(new URL(destination, window.location.origin).href);
}
