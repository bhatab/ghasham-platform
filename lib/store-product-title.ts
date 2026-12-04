import { parseCourseShortCode } from "./course-code.ts";

/** Public product names follow the course code instead of an editable label. */
export function getStoreProductTitle(shortCode: string): string {
  const parsed = parseCourseShortCode(shortCode);
  if (!parsed) return shortCode.trim().toUpperCase();
  return `${parsed.examType === "saat" ? "SAAT" : "ITAD"} ${parsed.year}`;
}
