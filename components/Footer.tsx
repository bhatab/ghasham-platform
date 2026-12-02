import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, Cookie, Scale, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SiSnapchat, SiTelegram, SiWhatsapp, SiX } from "react-icons/si";

import { siteConfig } from "@/lib/site-config";

export default async function Footer() {
  const t = await getTranslations("Footer");

  const socialLinks = [
    { label: "Telegram", href: siteConfig.social.telegram, icon: SiTelegram, className: "text-[#26A5E4]" },
    { label: "WhatsApp", href: siteConfig.social.whatsapp, icon: SiWhatsapp, className: "text-[#25D366]" },
    { label: "X", href: siteConfig.social.x, icon: SiX, className: "text-foreground" },
    { label: "Snapchat", href: siteConfig.social.snapchat, icon: SiSnapchat, className: "text-[#FFFC00] drop-shadow-[0_0_1px_rgba(0,0,0,.5)]" },
  ];

  return (
    <footer className="mt-auto border-t border-border/50 bg-card text-card-foreground">
      <div className="container mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_minmax(180px,.75fr)_minmax(200px,.85fr)]">
          <div className="flex flex-col items-start gap-4">
            <Link href="/" aria-label={t("platformTitle")} className="inline-flex">
              <span className="relative block h-12 w-28">
                <Image src="/brand/logo.svg" alt={t("logoAlt")} fill sizes="112px" className="object-contain dark:hidden" />
                <Image src="/brand/logo-white.svg" alt={t("logoAlt")} fill sizes="112px" className="hidden object-contain dark:block" />
              </span>
            </Link>

            <div className="flex flex-col gap-2">
              <Link href="/about" className="text-xs font-bold text-foreground transition-colors hover:text-brand">{t("about")}</Link>
              <p className="max-w-md text-xs leading-6 text-muted-foreground">{t("aboutDescription")}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold text-foreground">{t("policies")}</p>
            <ul className="flex flex-col gap-2.5 text-xs font-medium text-muted-foreground">
              <li>
                <Link href="/terms" className="inline-flex items-center gap-2 transition-colors hover:text-brand">
                  <Scale className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("terms")}</span>
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="inline-flex items-center gap-2 transition-colors hover:text-brand">
                  <ShieldCheck className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("privacy")}</span>
                </Link>
              </li>
              <li>
                <Link href="/cookie-policy" className="inline-flex items-center gap-2 transition-colors hover:text-brand">
                  <Cookie className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("cookies")}</span>
                </Link>
              </li>
              <li><Link href="/refund-policy" className="inline-flex items-center gap-2 transition-colors hover:text-brand"><Scale className="h-3.5 w-3.5 opacity-70" aria-hidden="true" /><span>{t("refund")}</span></Link></li>
            </ul>
          </div>

          <div className="flex flex-col gap-3 sm:col-span-2 lg:col-span-3 lg:flex-row lg:items-center lg:justify-between lg:border-t lg:border-border/50 lg:pt-5">
            <a href="https://business.sa" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground transition-colors hover:text-brand">
              <BadgeCheck className="size-4 text-brand" aria-hidden="true" />{t("businessCenter")}
            </a>
            <p className="text-xs text-muted-foreground">{t("licensePlaceholder")}</p>
            <p className="text-xs text-muted-foreground">{t("commercialRegisterPlaceholder")}</p>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold text-foreground">{t("contact")}</p>

            <div className="flex flex-wrap gap-2.5">
              {socialLinks.map((item) => {
                const Icon = item.icon;

                return item.href ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    title={item.label}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-background transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-sm"
                  >
                    <Icon className={`h-[18px] w-[18px] ${item.className}`} aria-hidden="true" />
                  </a>
                ) : null;
              })}
            </div>

            {siteConfig.supportEmail && (
              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className="text-xs font-medium text-muted-foreground transition-colors hover:text-brand"
              >
                {siteConfig.supportEmail}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border/40 bg-muted/40 py-5 text-xs text-muted-foreground">
        <div className="container mx-auto flex max-w-7xl items-center justify-center px-5 text-center sm:justify-between sm:text-start">
          <p>© {new Date().getFullYear()} {t("copyright")}.</p>
        </div>
      </div>
    </footer>
  );
}
