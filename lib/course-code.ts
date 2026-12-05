export type CourseNameTranslationKey =
  | "bundleFor"
  | "saat"
  | "tahsili"
  | "early"
  | "course";

export type CourseNameTranslator = (key: CourseNameTranslationKey) => string;

export interface ParsedCourseShortCode {
  language: "ar" | "en";
  isEarly: boolean;
  year: string;
}

/** Parses the canonical course code: exam + session + four-digit year. */
export function parseCourseShortCode(
  shortCode: string,
): ParsedCourseShortCode | null {
  const match = /^([ea])([en])(\d{4})$/i.exec(shortCode.trim());
  if (!match) return null;

  return {
    language: match[1].toLowerCase() === "e" ? "en" : "ar",
    isEarly: match[2].toLowerCase() === "e",
    year: match[3],
  };
}

/** Produces the localized display name exclusively from the canonical code. */
export function getCourseDisplayName(
  shortCode: string,
  translate: CourseNameTranslator,
): string {
  const parsed = parseCourseShortCode(shortCode);
  if (!parsed) return translate("course");

  const early = parsed.isEarly ? ` ${translate("early")}` : "";
  return `${translate("bundleFor")} ${translate(parsed.language === "en" ? "saat" : "tahsili")}${early} ${parsed.year}`;
}
