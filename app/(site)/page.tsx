import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth";
import { getSiteUrl } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import {
  Sparkles,
  Send,
  BookOpen,
  Laptop,
  FileCode,
  FileText,
  Brain,
  CheckCircle2,
  ArrowUpRight,
} from "lucide-react";

export default async function Home() {
  const [t, seoT, user] = await Promise.all([
    getTranslations("Home"),
    getTranslations("Seo"),
    getCurrentUser(),
  ]);
  const telegramUrl = siteConfig.social.telegram;
  const siteUrl = getSiteUrl();
  const studentName = user?.firstName || t("guestName");
  const heroWelcome = user?.gender === "female"
    ? t("heroWelcomeFemale", { name: studentName })
    : user?.gender === "male"
      ? t("heroWelcomeMale", { name: studentName })
      : t("heroWelcomeNeutral", { name: studentName });
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: seoT("site.name"),
    url: siteUrl.toString(),
    description: seoT("site.description"),
  };

  return (
    <main className="min-h-screen bg-background text-foreground antialiased selection:bg-brand/20 selection:text-brand">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* 1. قسم الترحيب الرئيسي (Hero Section) */}
      <section className="relative isolate overflow-hidden border-b border-border/40 py-16 lg:py-24">
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-50 dark:opacity-20 bg-brand/15"></div>

        <div className="container mx-auto grid max-w-7xl items-center gap-12 px-5 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
          <div className="max-w-2xl text-start">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand/10 px-4 py-1.5 text-xs font-bold text-brand dark:bg-brand/20 dark:text-blue-200">
              <Sparkles className="h-4 w-4" />
              <span>{heroWelcome}</span>
            </div>

            <h1 className="text-4xl font-black leading-[1.25] tracking-tight text-foreground sm:text-6xl">
              {t("title")}
            </h1>

            <p className="mt-6 text-base leading-8 text-muted-foreground sm:text-lg">
              {t("description")}
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
            <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-card/90 p-6 shadow-xl backdrop-blur sm:p-8">
              <div className="flex items-center justify-between rounded-2xl bg-[#229ED9]/10 p-4 border border-[#229ED9]/20">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#229ED9] text-white shadow-md shadow-[#229ED9]/30">
                    <Send className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-sm">
                      {t("telegramChannel")}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {t("telegramDescription")}
                    </p>
                  </div>
                </div>
                <a
                  href={telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#229ED9] p-2 text-white transition-transform hover:scale-105 cursor-pointer"
                  aria-label="Telegram"
                >
                  <span className="font-bold text-sm">{t("joinTelegram")}</span>
                  <ArrowUpRight className="h-5 w-5" />
                </a>
              </div>

              <div className="mt-6 space-y-3.5">
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 text-xs font-semibold text-foreground border border-border/40">
                  <CheckCircle2 className="h-4 w-4 text-chemistry shrink-0" />
                  <span>{t("dailyCollections")}</span>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 text-xs font-semibold text-foreground border border-border/40">
                  <CheckCircle2 className="h-4 w-4 text-physics shrink-0" />
                  <span>{t("studentDiscussions")}</span>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 text-xs font-semibold text-foreground border border-border/40">
                  <CheckCircle2 className="h-4 w-4 text-math shrink-0" />
                  <span>{t("freeDownloads")}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. قسم الخدمات وما تقدمه المنصة */}
      <section
        id="services"
        className="container mx-auto max-w-7xl px-5 py-20 lg:px-8"
      >
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-black text-foreground sm:text-4xl">
            {t("servicesTitle")}
          </h2>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base max-w-lg mx-auto">
            {t("servicesDescription")}
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div id="online-tests" className="scroll-mt-28 rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-brand/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Laptop className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("onlineTestsTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("onlineTestsDescription")}
            </p>
          </div>

          <div id="mock-tests" className="scroll-mt-28 rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-physics/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-physics/10 text-physics">
              <FileCode className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("mockCollectionsTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("mockCollectionsDescription")}
            </p>
          </div>

          <div id="paper-tests" className="scroll-mt-28 rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-chemistry/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-chemistry/10 text-chemistry">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("paperFilesTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("paperFilesDescription")}
            </p>
          </div>

          <div id="lessons" className="scroll-mt-28 rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-math/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-math/10 text-math">
              <Brain className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("explanationsTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("explanationsDescription")}
            </p>
          </div>

          <div id="free-content" className="scroll-mt-28 rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-biology/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-biology/10 text-biology">
              <BookOpen className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("freeContentTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("freeContentDescription")}
            </p>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card p-6 transition-all hover:shadow-lg hover:border-[#229ED9]/40">
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#229ED9]/10 text-[#229ED9]">
              <Send className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              {t("telegramCommunityTitle")}
            </h3>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {t("telegramCommunityDescription")}
            </p>
          </div>
        </div>
      </section>

      {/* 3. بنر التلجرام العريض البارز (Call to Action) */}
      <section className="container mx-auto max-w-7xl px-5 py-8 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#229ED9] via-[#1d8cb0] to-brand p-8 text-white shadow-xl lg:p-12">
          <div className="relative z-10 flex flex-col items-center justify-between gap-6 text-center lg:flex-row lg:text-start">
            <div className="max-w-2xl">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur">
                <Send className="h-3.5 w-3.5" />
                <span>{t("joinToday")}</span>
              </div>
              <h2 className="text-2xl font-black sm:text-3xl">
                {t("updatesTitle")}
              </h2>
              <p className="mt-2 text-xs text-white/85 sm:text-sm">
                {t("updatesDescription")}
              </p>
            </div>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2.5 rounded-xl bg-white px-7 py-3.5 text-sm font-bold text-[#229ED9] shadow-md transition-transform hover:scale-105"
            >
              <Send className="h-4 w-4" />
              <span>{t("joinTelegramChannel")}</span>
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
