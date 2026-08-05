import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale } from "next-intl/server";
import { Tajawal } from "next/font/google";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/themeProvider";
import SessionRefresh from "@/components/auth/SessionRefresh";
import "./globals.css";

const tajawal = Tajawal({
  subsets: ["arabic"],
  weight: ["400", "500", "700", "900"],
  variable: "--font-tajawal",
});

export const metadata: Metadata = {
  title: {
    default: "منصة أ. غشام التعليمية",
    template: "%s | منصة أ. غشام التعليمية",
  },
  description: "منصة أ. غشام التعليمية",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const messages = await getMessages();
  const locale = await getLocale();
  const isArabic = locale === "ar";

  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("theme")?.value || "system";

  return (
    <html
      lang={locale}
      dir={isArabic ? "rtl" : "ltr"}
      className={cn(tajawal.variable, themeCookie === "dark" ? "dark" : "")}
      suppressHydrationWarning
    >
      <body
        className={cn(
          "flex min-h-screen flex-col bg-background text-foreground antialiased font-arabic",
        )}
        suppressHydrationWarning
      >
        <NextIntlClientProvider messages={messages}>
          <SessionRefresh />
          <ThemeProvider
            attribute="class"
            defaultTheme={themeCookie}
            enableSystem
            disableTransitionOnChange
          >
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
