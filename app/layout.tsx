import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale } from "next-intl/server";
import { Tajawal } from "next/font/google";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/themeProvider";
import SessionRefresh from "@/components/auth/SessionRefresh";
import { getCurrentUser } from "@/lib/auth";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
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
  const user = await getCurrentUser();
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
      {/* تم إضافة flex flex-col هنا لتمكين تمدد flex-1 */}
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
            <Header user={user} />
            <div className="flex-1">{children}</div>
            <Footer />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
