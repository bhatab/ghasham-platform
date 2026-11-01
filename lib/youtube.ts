export function parseYoutubeVideoId(value: string): string | null {
  const input = value.trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{6,32}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
    if (url.hostname.includes("youtube.com")) {
      const direct = url.searchParams.get("v");
      if (direct) return direct;
      const parts = url.pathname.split("/").filter(Boolean);
      const marker = parts.findIndex((part) => ["embed", "shorts", "live"].includes(part));
      if (marker >= 0) return parts[marker + 1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}
