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
  | "home"
  | "books"
  | "lessons"
  | "login"
  | "signup"
  | "profile"
  | "devices"
  | "myContent"
  | "terms"
  | "privacy"
  | "cookies"
  | "onboarding"
  | "changePassword";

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
  const siteName = t("site.name");
  const canonical = new URL(path, getSiteUrl()).toString();
  const ogImage = new URL("/brand/og-home.png", getSiteUrl()).toString();
  const keywords = t("site.keywords")
    .split(",")
    .map((keyword) => keyword.trim())
    .filter(Boolean);

  return {
    title: page === "home" ? { absolute: siteName } : title,
    description,
    keywords: index ? keywords : undefined,
    alternates: { canonical },
    robots: index
      ? {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        }
      : { index: false, follow: false, noarchive: true },
    openGraph: index
      ? {
          type: "website",
          locale: locale === "ar" ? "ar_SA" : "en_US",
          url: canonical,
          siteName,
          title,
          description,
          images: [
            {
              url: ogImage,
              width: 1200,
              height: 630,
              alt: t("site.ogAlt"),
            },
          ],
        }
      : undefined,
    twitter: index
      ? {
          card: "summary_large_image",
          title,
          description,
          images: [ogImage],
        }
      : undefined,
  };
}


export function getPrivatePageMetadata(title: string): Metadata {
  return {
    title,
    robots: { index: false, follow: false, noarchive: true },
  };
}


type AdminTitleKey =
  | "dashboardTitle"
  | "settingsTitle"
  | "aiGovernanceTitle"
  | "weightedUniversitiesTitle"
  | "studentsTitle"
  | "studentDetailsPage"
  | "pendingStudentDetails"
  | "contentTitle"
  | "storeManagement"
  | "notifications"
  | "adminsTitle"
  | "bannedUsers"
  | "courseSettingsTitle"
  | "courseStatsTitle"
  | "courseLessonsTitle"
  | "courseExplanationsTitle"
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
  | "errorsTitle"
  | "competitionManagement";

export async function getAdminMetadata(titleKey: AdminTitleKey): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return {
    title: t(titleKey),
    robots: { index: false, follow: false, noarchive: true },
  };
}
