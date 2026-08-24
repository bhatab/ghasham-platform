import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { siteConfig } from "@/lib/site-config";

export function getSiteUrl() {
  try {
    return new URL(siteConfig.siteUrl);
  } catch {
    return new URL("https://ghasham1.cc");
  }
}

type SeoPage =
  | "books"
  | "lessons"
  | "login"
  | "signup"
  | "profile"
  | "devices"
  | "myContent"
  | "terms"
  | "privacy"
  | "cookies";

export async function getPageMetadata({
  page,
  path,
  index = true,
}: {
  page: SeoPage;
  path: string;
  index?: boolean;
}): Promise<Metadata> {
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("Seo"),
  ]);
  const title = t(`${page}.title`);
  const description = t(`${page}.description`);
  const canonical = new URL(path, getSiteUrl()).toString();

  return {
    title,
    description,
    alternates: { canonical },
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow: false, noarchive: true },
    openGraph: index
      ? {
          type: "website",
          locale: locale === "ar" ? "ar_SA" : "en_US",
          url: canonical,
          title,
          description,
        }
      : undefined,
    twitter: index
      ? {
          card: "summary",
          title,
          description,
        }
      : undefined,
  };
}


type AdminTitleKey =
  | "dashboardTitle"
  | "settingsTitle"
  | "studentsTitle"
  | "contentTitle"
  | "adminsTitle"
  | "bannedUsers"
  | "courseSettingsTitle"
  | "booksTitle"
  | "courseBooksTitle"
  | "courseStudentsTitle"
  | "courseBookDownloadsTitle"
  | "curriculaTitle"
  | "curriculumLessonsTitle"
  | "instructorsTitle"
  | "studentQuestionsTitle"
  | "testQuestionBank"
  | "lessonMediaTitle"
  | "errorsTitle";

export async function getAdminMetadata(titleKey: AdminTitleKey): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return {
    title: t(titleKey),
    robots: { index: false, follow: false, noarchive: true },
  };
}
