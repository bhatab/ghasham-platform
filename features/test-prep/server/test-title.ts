import "server-only";

import { getTranslations } from "next-intl/server";

import { formatList, getDateLocale } from "@/i18n/format";
import type { TestPrepSubjectKey } from "@/features/test-prep/model/content-contract";

const SUBJECT_KEYS: Record<TestPrepSubjectKey, "math" | "physics" | "chemistry" | "biology"> = {
  math: "math",
  physics: "physics",
  chemistry: "chemistry",
  biology: "biology",
};

function normalizedLocale(locale: string): "ar" | "en" {
  return locale.toLowerCase().startsWith("en") ? "en" : "ar";
}

export async function buildAutomaticTrainingTestTitle(
  subjects: TestPrepSubjectKey[],
  locale: string,
  now = new Date(),
): Promise<string> {
  const normalized = normalizedLocale(locale);
  const t = await getTranslations({ locale: normalized, namespace: "TestPrep.autoTitles" });
  const names = subjects.map((subject) => t(`subjects.${SUBJECT_KEYS[subject]}`));
  const subjectText = names.length ? formatList(names, normalized) : t("selectedContent");
  const date = new Intl.DateTimeFormat(getDateLocale(normalized), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  return t("standard", { subjects: subjectText, date });
}

export async function buildQuickTrainingTestTitle({
  mode,
  subject,
  lessonTitle,
  count,
  locale,
}: {
  mode: "count" | "subject" | "errors" | "repeated_mistakes" | "lesson";
  subject: TestPrepSubjectKey | null;
  lessonTitle?: string | null;
  count: number;
  locale: string;
}): Promise<string> {
  const normalized = normalizedLocale(locale);
  const t = await getTranslations({ locale: normalized, namespace: "TestPrep.autoTitles" });

  if (mode === "subject" && subject) {
    return t("subjectPractice", {
      subject: t(`subjects.${SUBJECT_KEYS[subject]}`),
      count,
    });
  }
  if (mode === "lesson" && lessonTitle) return t("lessonPractice", { lesson: lessonTitle, count });
  if (mode === "errors" || mode === "repeated_mistakes") return t("errorReview", { count });
  return t("quick", { count });
}
