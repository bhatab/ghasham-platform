import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Tajawal } from "next/font/google";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { Agentation } from "agentation";

import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { getTokenExpiry } from "@/lib/jwt";
import { getSiteUrl } from "@/lib/seo";
import { ThemeProvider } from "@/components/themeProvider";
import SessionRefresh from "@/components/auth/SessionRefresh";
import { ToastProvider } from "@/components/ui/Toast";

const tajawal = Tajawal({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700", "800"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const [locale, t] = await Promise.all([
    getLocale(),
    getTranslations("Seo"),
  ]);
  const siteUrl = getSiteUrl();
  const siteName = t("site.name");
  const description = t("site.description");

  return {
    metadataBase: siteUrl,
    applicationName: siteName,
    title: {
      default: siteName,
      template: `%s | ${siteName}`,
    },
    description,
    alternates: {
      canonical: siteUrl.toString(),
    },
    openGraph: {
      type: "website",
      locale: locale === "ar" ? "ar_SA" : "en_US",
      url: siteUrl.toString(),
      siteName,
      title: siteName,
      description,
    },
    twitter: {
      card: "summary",
      title: siteName,
      description,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [messages, locale, cookieStore, user] = await Promise.all([
    getMessages(),
    getLocale(),
    cookies(),
    getCurrentUser(),
  ]);

  const theme = cookieStore.get("theme")?.value;
  const accessToken = cookieStore.get("access_token")?.value;
  const hasRefreshToken = Boolean(cookieStore.get("refresh_token")?.value);
  const accessExpiresAt = accessToken ? getTokenExpiry(accessToken) : null;
  const refreshLeadTimeMs = 2 * 60 * 1000;
  const maxRefreshDelayMs = 10 * 60 * 1000;
  const initialRefreshDelayMs = !hasRefreshToken
    ? null
    : !user
      ? 0
      : accessExpiresAt
        ? Math.min(
            Math.max(accessExpiresAt - Date.now() - refreshLeadTimeMs, 0),
            maxRefreshDelayMs,
          )
        : maxRefreshDelayMs;

  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      suppressHydrationWarning
      className={theme === "dark" ? "dark" : undefined}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/katex@0.18.4/dist/katex.min.css"
          integrity="sha384-u1zONI5gPXUx0UKI62c75/zww972y0v2rSK5ZYlVdS6xEuWDeZWUI66v6t1gvlXJ"
          crossOrigin="anonymous"
        />
        <script
          defer
          src="https://cdn.jsdelivr.net/npm/katex@0.18.4/dist/katex.min.js"
          integrity="sha384-ykMNcWQhhTUb0YV9SPpPUFURHZ+tWmubkakGBP+OgNK/UXdO2gtzglWx0Rj9hnO3"
          crossOrigin="anonymous"
        />
      </head>
      <body className={tajawal.className}>
        <NextIntlClientProvider messages={messages} locale={locale}>
          <ThemeProvider
            attribute="class"
            defaultTheme={theme || "system"}
            enableSystem
            disableTransitionOnChange
          >
            <ToastProvider>
              <SessionRefresh initialDelayMs={initialRefreshDelayMs} />
              {children}
            </ToastProvider>
          </ThemeProvider>
        </NextIntlClientProvider>

        {process.env.NODE_ENV === "development" && <Agentation />}
      </body>
    </html>
  );
}
