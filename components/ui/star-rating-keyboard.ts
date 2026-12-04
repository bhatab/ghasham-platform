export function nextStarRatingValue(current: number, key: string, rtl: boolean): number | null {
  if (key === "Home") return 1;
  if (key === "End") return 5;
  const direction = key === "ArrowUp" ? 1
    : key === "ArrowDown" ? -1
      : key === "ArrowRight" ? (rtl ? -1 : 1)
        : key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
  if (!direction) return null;
  return Math.min(5, Math.max(1, current + direction));
}
