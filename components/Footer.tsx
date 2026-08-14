import Link from "next/link";
import { Cookie, Scale, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SiSnapchat, SiTelegram, SiWhatsapp, SiX } from "react-icons/si";

import { siteConfig } from "@/lib/site-config";

export default async function Footer() {
  const t = await getTranslations("Footer");

  const socialLinks = [
    { label: "Telegram", href: siteConfig.social.telegram, icon: SiTelegram, className: "text-[#26A5E4]" },
    { label: "WhatsApp", href: siteConfig.social.whatsapp, icon: SiWhatsapp, className: "text-[#25D366]" },
    { label: "X", href: siteConfig.social.x, icon: SiX, className: "text-foreground" },
    { label: "Snapchat", href: siteConfig.social.snapchat, icon: SiSnapchat, className: "text-[#FFFC00] drop-shadow-[0_0_1px_rgba(0,0,0,.9)]" },
  ];

  return (
    <footer className="mt-auto border-t border-border/50 bg-card text-card-foreground">
      <div className="container mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(220px,.75fr)_minmax(220px,.75fr)]">
          <div className="space-y-4">
            <h2 className="text-base font-black text-foreground">{t("platformTitle")}</h2>
            <p className="max-w-lg text-xs leading-6 text-muted-foreground">{t("description")}</p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("policies")}</p>
            <ul className="space-y-2.5 text-xs font-medium text-muted-foreground">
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
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("contactUs")}</p>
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
                ) : (
                  <span
                    key={item.label}
                    aria-label={`${item.label} — ${t("socialNotConfigured")}`}
                    title={`${item.label} — ${t("socialNotConfigured")}`}
                    className="flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-xl border border-border/40 bg-muted/30 opacity-45 grayscale"
                  >
                    <Icon className={`h-[18px] w-[18px] ${item.className}`} aria-hidden="true" />
                  </span>
                );
              })}
            </div>
            {siteConfig.supportEmail && (
              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className="block break-all text-xs font-medium text-muted-foreground transition-colors hover:text-brand"
              >
                {siteConfig.supportEmail}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border/40 bg-muted/40 py-6 text-xs text-muted-foreground">
        <div className="container mx-auto flex max-w-7xl items-center justify-center px-5 text-center sm:justify-between sm:text-start">
          <p>© {new Date().getFullYear()} {t("copyright")}.</p>
        </div>
      </div>
    </footer>
  );
}
