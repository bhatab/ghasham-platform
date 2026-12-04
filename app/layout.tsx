import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { Agentation } from "agentation";

import "./globals.css";
import { getCurrentUser } from "@/lib/auth";
import { getTokenExpiry } from "@/lib/jwt";
import { getSiteUrl } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { ThemeProvider } from "@/components/themeProvider";
import SessionRefresh from "@/components/auth/SessionRefresh";
import { ToastProvider } from "@/components/ui/Toast";
import { EnglishNumericInputs } from "@/components/auth/EnglishNumericInputs";

const tajawal = localFont({
  src: [
    { path: "../public/fonts/tajawal/Tajawal-Regular.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/tajawal/Tajawal-Medium.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/tajawal/Tajawal-Bold.ttf", weight: "700", style: "normal" },
    { path: "../public/fonts/tajawal/Tajawal-ExtraBold.ttf", weight: "800", style: "normal" },
  ],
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
  const keywords = t("site.keywords")
    .split(",")
    .map((keyword) => keyword.trim())
    .filter(Boolean);
  const ogImage = new URL("/brand/og-home.png", siteUrl).toString();

  return {
    metadataBase: siteUrl,
    applicationName: siteName,
    title: {
      default: siteName,
      template: `%s | ${siteName}`,
    },
    description,
    keywords,
    authors: [{ name: siteName, url: siteUrl.toString() }],
    creator: siteName,
    publisher: siteName,
    category: "education",
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/icon.png", type: "image/png", sizes: "512x512" },
      ],
      apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
      shortcut: ["/favicon.ico"],
    },
    openGraph: {
      type: "website",
      locale: locale === "ar" ? "ar_SA" : "en_US",
      siteName,
      title: siteName,
      description,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: t("site.ogAlt"),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description,
      images: [ogImage],
    },
    verification:
      siteConfig.searchVerification.google || siteConfig.searchVerification.bing
        ? {
            google: siteConfig.searchVerification.google,
            other: siteConfig.searchVerification.bing
              ? { "msvalidate.01": siteConfig.searchVerification.bing }
              : undefined,
          }
        : undefined,
    formatDetection: {
      telephone: false,
      address: false,
      email: false,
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
              <SessionRefresh
                enabled={hasRefreshToken}
                accessExpiresAt={accessExpiresAt}
                refreshImmediately={!accessToken || !user}
                serverAuthenticated={Boolean(user)}
              />
              <EnglishNumericInputs />
              {children}
            </ToastProvider>
          </ThemeProvider>
        </NextIntlClientProvider>

        {process.env.NODE_ENV === "development" && <Agentation />}
      </body>
    </html>
  );
}
