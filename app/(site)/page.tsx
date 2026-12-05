import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  BrainCircuit,
  ClipboardCheck,
  Wrench,
} from "lucide-react";

import { getPageMetadata, getSiteUrl } from "@/lib/seo";
import { siteConfig } from "@/lib/site-config";
import { getCurrentUser } from "@/lib/auth";
import { getSelectedCourse } from "@/lib/courses";
import StorePage from "@/app/(site)/store/page";

export async function generateMetadata() {
  return getPageMetadata({ page: "home", path: "/" });
}

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) return <StorePage />;
  if (!user.isAdmin && user.permissions === "0") {
    const { selectedCourse } = await getSelectedCourse(user);
    if (!selectedCourse) return <StorePage />;
  }

  const [t, seoT, locale] = await Promise.all([
    getTranslations("Home"),
    getTranslations("Seo"),
    getLocale(),
  ]);

  const siteUrl = getSiteUrl();
  const language = locale === "ar" ? "ar" : "en";
  const telegramUrl = siteConfig.social.telegram;

  const coreContent = [
    {
      id: "foundation-files",
      title: t("foundationTitle"),
      description: t("foundationDescription"),
    },
    {
      id: "collections-files",
      title: t("collectionsTitle"),
      description: t("collectionsDescription"),
    },
    {
      id: "standardized-files",
      title: t("standardizedTitle"),
      description: t("standardizedDescription"),
    },
    {
      id: "predictions-files",
      title: t("predictionsTitle"),
      description: t("predictionsDescription"),
    },
  ];

  const platformFeatures = [
    {
      icon: ClipboardCheck,
      title: t("testsTitle"),
      description: t("testsDescription"),
      href: "/tests/training",
    },
    {
      icon: BrainCircuit,
      title: t("explanationsTitle"),
      description: t("explanationsDescription"),
      href: "/lessons",
    },
    {
      icon: Wrench,
      title: t("toolsTitle"),
      description: t("toolsDescription"),
      href: "/tools",
    },
  ];

  const sameAs = [
    siteConfig.social.telegram,
    siteConfig.social.whatsapp,
    siteConfig.social.x,
    siteConfig.social.snapchat,
  ].filter((value): value is string => Boolean(value));

  const organizationId = new URL("/#organization", siteUrl).toString();
  const websiteId = new URL("/#website", siteUrl).toString();
  const webPageId = new URL("/#webpage", siteUrl).toString();
  const ogImage = new URL("/brand/og-home.png", siteUrl).toString();
  const logoImage = new URL("/brand/logo-icon-512.png", siteUrl).toString();

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "EducationalOrganization",
        "@id": organizationId,
        name: seoT("site.name"),
        alternateName: [seoT("site.alternateName"), "منصة غشام", "أ. غشام"],
        url: siteUrl.toString(),
        description: seoT("site.description"),
        logo: {
          "@type": "ImageObject",
          url: logoImage,
          contentUrl: logoImage,
          width: 512,
          height: 512,
        },
        image: ogImage,
        sameAs,
        knowsAbout: [
          "اختبار التحصيلي",
          "رياضيات التحصيلي",
          "فيزياء التحصيلي",
          "كيمياء التحصيلي",
          "أحياء التحصيلي",
          "كتب التأسيس",
          "كتب التجميعات",
          "الاختبارات المحاكية",
        ],
      },
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: siteUrl.toString(),
        name: seoT("site.name"),
        alternateName: seoT("site.alternateName"),
        description: seoT("site.description"),
        inLanguage: ["ar", "en"],
        publisher: { "@id": organizationId },
      },
      {
        "@type": "WebPage",
        "@id": webPageId,
        url: siteUrl.toString(),
        name: seoT("site.name"),
        description: seoT("home.description"),
        isPartOf: { "@id": websiteId },
        about: { "@id": organizationId },
        inLanguage: language,
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: ogImage,
          width: 1200,
          height: 630,
        },
        mainEntity: {
          "@type": "ItemList",
          name: t("contentTitle"),
          itemListElement: coreContent.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            item: {
              "@type": "CreativeWork",
              name: item.title,
              description: item.description,
              inLanguage: language,
            },
          })),
        },
      },
    ],
  };

  return (
    <main className="min-h-screen bg-background text-foreground antialiased selection:bg-brand/20 selection:text-brand">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />

      <section className="border-b border-border/40 bg-gradient-to-bl from-brand/10 via-background to-muted/30 py-12 sm:py-14 lg:py-16 dark:from-brand/10 dark:via-background dark:to-muted/10">
        <div className="container mx-auto grid max-w-7xl items-center gap-8 px-5 lg:grid-cols-[1.1fr_0.9fr] lg:px-8">
          <div className="max-w-3xl text-start">
            <h1 className="text-3xl font-black leading-[1.3] tracking-tight sm:text-4xl lg:text-[2.75rem]">
              {t("title")}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-muted-foreground sm:text-lg">
              {t("description")}
            </p>
          </div>

          {telegramUrl && (
            <div className="rounded-3xl border border-[#229ED9]/20 bg-card p-6 sm:p-7">
              <div>
                <h2 className="text-xl font-black leading-snug sm:text-2xl">{t("telegramChannel")}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("telegramDescription")}</p>
              </div>

              <div className="mt-6 grid gap-3">
                {[
                  t("dailyCollections"),
                  t("studentDiscussions"),
                  t("freeDownloads"),
                ].map((item) => (
                  <div key={item} className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/25 px-4 py-3 text-sm font-bold">
                    <span className="size-2 shrink-0 rounded-full bg-[#229ED9]" aria-hidden="true" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 flex min-h-11 w-full items-center justify-center rounded-xl bg-[#229ED9] px-5 text-sm font-black text-white transition hover:bg-[#1689bd]"
              >
                {t("joinTelegramChannel")}
              </a>
            </div>
          )}
        </div>
      </section>

      <section id="platform-content" className="container mx-auto max-w-7xl scroll-mt-28 px-5 py-16 lg:px-8 lg:py-20">
        <div className="mb-10 text-center">
          <p className="text-s font-black text-brand">{t("contentEyebrow")}</p>
          <h2 className="mt-2 text-3xl font-black sm:text-4xl">{t("contentTitle")}</h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {coreContent.map((item, index) => (
            <article key={item.id} id={item.id} className="scroll-mt-28 rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="mb-4">
                <span dir="ltr" className="inline-grid size-10 place-items-center rounded-xl bg-brand/10 text-base font-black text-brand ring-1 ring-brand/15">
                  {index + 1}
                </span>
              </div>
              <h3 className="text-xl font-black">{item.title}</h3>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-border/40">
        <div className="container mx-auto max-w-7xl px-5 py-16 lg:px-8">
          <div className="mb-9 text-center">
            <p className="text-s font-black text-brand">{t("platformEyebrow")}</p>
            <h2 className="mt-2 text-3xl font-black sm:text-4xl">{t("platformTitle")}</h2>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {platformFeatures.map((feature) => {
              const Icon = feature.icon;
              return (
                <Link key={feature.href} href={feature.href} className="group rounded-2xl border border-border bg-card p-6 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md">
                  <div className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-black">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{feature.description}</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
