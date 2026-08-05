"use client";

import Link from "next/link";
import { SiTelegram, SiWhatsapp, SiX, SiSnapchat } from "react-icons/si";
import { ShieldCheck, FileText, Scale } from "lucide-react";
import { useTranslations } from "next-intl";

const SOCIAL_LINKS = {
  telegram: process.env.NEXT_PUBLIC_TELEGRAM_URL || "https://t.me/ghasham_1",
  whatsapp:
    process.env.NEXT_PUBLIC_WHATSAPP_URL || "https://wa.me/966000000000",
  twitter: process.env.NEXT_PUBLIC_TWITTER_URL || "https://x.com",
  snapchat: process.env.NEXT_PUBLIC_SNAPCHAT_URL || "https://snapchat.com",
  store: process.env.NEXT_PUBLIC_STORE_URL || "/store",
};

export default function Footer() {
  const t = useTranslations("Footer");

  return (
    <footer className="mt-auto border-t border-border/50 bg-card text-card-foreground">
      <div className="container mx-auto max-w-7xl px-5 py-12 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-2">
            <h3 className="text-base font-black text-foreground">
              {t("platformTitle")}
            </h3>
            <p className="max-w-sm text-xs leading-6 text-muted-foreground">
              {t("description")}
            </p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">
              {t("quickLinks")}
            </p>
            <ul className="space-y-2 text-xs font-medium text-muted-foreground">
              <li>
                <a
                  href="#services"
                  className="transition-colors hover:text-brand"
                >
                  {t("services")}
                </a>
              </li>
              <li>
                <a href="#tests" className="transition-colors hover:text-brand">
                  {t("onlineTests")}
                </a>
              </li>
              <li>
                <a href="#files" className="transition-colors hover:text-brand">
                  {t("collectionsAndFiles")}
                </a>
              </li>
              <li>
                <Link
                  href={SOCIAL_LINKS.store}
                  className="transition-colors hover:text-brand"
                >
                  {t("store")}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">
              {t("policies")}
            </p>
            <ul className="space-y-2 text-xs font-medium text-muted-foreground">
              <li>
                <Link
                  href="/terms"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-brand"
                >
                  <Scale className="h-3.5 w-3.5 opacity-70" />
                  <span>{t("terms")}</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-brand"
                >
                  <ShieldCheck className="h-3.5 w-3.5 opacity-70" />
                  <span>{t("privacy")}</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/refund-policy"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-brand"
                >
                  <FileText className="h-3.5 w-3.5 opacity-70" />
                  <span>{t("refund")}</span>
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-foreground">
              {t("contactUs")}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={SOCIAL_LINKS.telegram}
                target="_blank"
                rel="noopener noreferrer"
                title="Telegram"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#229ED9]/10 text-[#229ED9] transition-all hover:-translate-y-0.5 hover:bg-[#229ED9] hover:text-white"
              >
                <SiTelegram className="h-4 w-4" />
              </a>

              <a
                href={SOCIAL_LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                title="Whatsapp"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/10 text-[#25D366] transition-all hover:-translate-y-0.5 hover:bg-[#25D366] hover:text-white"
              >
                <SiWhatsapp className="h-4 w-4" />
              </a>

              <a
                href={SOCIAL_LINKS.twitter}
                target="_blank"
                rel="noopener noreferrer"
                title="X (Twitter)"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/10 text-foreground transition-all hover:-translate-y-0.5 hover:bg-foreground hover:text-background"
              >
                <SiX className="h-3.5 w-3.5" />
              </a>

              <a
                href={SOCIAL_LINKS.snapchat}
                target="_blank"
                rel="noopener noreferrer"
                title="Snapchat"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFC00]/20 text-amber-500 transition-all hover:-translate-y-0.5 hover:bg-[#FFFC00] hover:text-black"
              >
                <SiSnapchat className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-border/40 bg-muted/40 py-6 text-xs text-muted-foreground">
        <div className="container mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 text-center sm:flex-row sm:text-start">
          <p>
            © {new Date().getFullYear()} {t("copyright")}.
          </p>
        </div>
      </div>
    </footer>
  );
}
