import { parseCourseShortCode } from "./course-code.ts";

/** Public product names follow the course code instead of an editable label. */
export function getStoreProductTitle(shortCode: string): string | null {
  const parsed = parseCourseShortCode(shortCode);
  if (!parsed) return null;
  if (parsed.language === "en") return `${parsed.isEarly ? "Early " : ""}SAAT ${parsed.year}`;
  return `${parsed.isEarly ? "مبكر" : "اعتيادي"} ${parsed.year}`;
}
