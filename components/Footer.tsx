import Link from "next/link";
import { ExternalLink, Ghost, MessageCircle, Send, ShieldCheck, FileText, Scale, Cookie } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { siteConfig } from "@/lib/site-config";

const socialIconClass = "h-4 w-4";

export default async function Footer() {
  const t = await getTranslations("Footer");

  const socialLinks = [
    {
      label: "Telegram",
      href: siteConfig.social.telegram,
      icon: <Send className={socialIconClass} aria-hidden="true" />,
    },
    {
      label: "WhatsApp",
      href: siteConfig.social.whatsapp,
      icon: <MessageCircle className={socialIconClass} aria-hidden="true" />,
    },
    {
      label: "X",
      href: siteConfig.social.x,
      icon: <span aria-hidden="true" className="text-sm font-black leading-none">𝕏</span>,
    },
    {
      label: "Snapchat",
      href: siteConfig.social.snapchat,
      icon: <Ghost className={socialIconClass} aria-hidden="true" />,
    },
  ];

  return (
    <footer className="mt-auto border-t border-border/50 bg-card text-card-foreground">
      <div className="container mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-2">
            <h2 className="text-base font-black text-foreground">{t("platformTitle")}</h2>
            <p className="max-w-md text-xs leading-6 text-muted-foreground">{t("description")}</p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("platformLinks")}</p>
            <ul className="space-y-2 text-xs font-medium text-muted-foreground">
              <li><Link href="/books" className="transition-colors hover:text-brand">{t("books")}</Link></li>
              <li><Link href="/#services" className="transition-colors hover:text-brand">{t("services")}</Link></li>
              <li>
                <a href={siteConfig.storeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 transition-colors hover:text-brand">
                  {t("store")} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("policies")}</p>
            <ul className="space-y-2 text-xs font-medium text-muted-foreground">
              <li>
                <Link href="/terms" className="inline-flex items-center gap-1.5 transition-colors hover:text-brand">
                  <Scale className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("terms")}</span>
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="inline-flex items-center gap-1.5 transition-colors hover:text-brand">
                  <ShieldCheck className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("privacy")}</span>
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="inline-flex items-center gap-1.5 transition-colors hover:text-brand">
                  <FileText className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("refund")}</span>
                </Link>
              </li>
              <li>
                <Link href="/cookie-policy" className="inline-flex items-center gap-1.5 transition-colors hover:text-brand">
                  <Cookie className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                  <span>{t("cookies")}</span>
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("contactUs")}</p>
            <div className="flex flex-wrap gap-2.5">
              {socialLinks.map((item) =>
                item.href ? (
                  <a
                    key={item.label}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.label}
                    title={item.label}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-background text-foreground transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:text-brand"
                  >
                    {item.icon}
                  </a>
                ) : (
                  <span
                    key={item.label}
                    aria-label={`${item.label} — ${t("socialNotConfigured")}`}
                    title={`${item.label} — ${t("socialNotConfigured")}`}
                    className="flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-xl border border-border/40 bg-muted/30 text-muted-foreground opacity-60"
                  >
                    {item.icon}
                  </span>
                ),
              )}
            </div>
            {siteConfig.supportEmail && (
              <a href={`mailto:${siteConfig.supportEmail}`} className="block text-xs font-medium text-muted-foreground transition-colors hover:text-brand">
                {siteConfig.supportEmail}
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border/40 bg-muted/40 py-6 text-xs text-muted-foreground">
        <div className="container mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-center sm:flex-row sm:text-start">
          <p>© {new Date().getFullYear()} {t("copyright")}.</p>
        </div>
      </div>
    </footer>
  );
}
