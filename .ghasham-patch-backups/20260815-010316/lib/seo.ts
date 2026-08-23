import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

const DEFAULT_SITE_URL = "https://ghasham1.cc";

export function getSiteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  try {
    return new URL(configured || DEFAULT_SITE_URL);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

type SeoPage =
  | "books"
  | "login"
  | "signup"
  | "profile"
  | "devices"
  | "myContent";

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
  | "courseBooksTitle"
  | "courseStudentsTitle";

export async function getAdminMetadata(titleKey: AdminTitleKey): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return {
    title: t(titleKey),
    robots: { index: false, follow: false, noarchive: true },
  };
}
