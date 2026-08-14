import Link from "next/link";
import { ExternalLink, Send } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function Footer() {
  const t = await getTranslations("Footer");
  const storeUrl = process.env.NEXT_PUBLIC_STORE_URL ?? "https://ghasham1.com";
  const socialLinks = [
    { label: "Telegram", href: process.env.NEXT_PUBLIC_TELEGRAM_URL ?? "https://t.me/ghasham_1" },
    { label: "WhatsApp", href: process.env.NEXT_PUBLIC_WHATSAPP_URL },
    { label: "X", href: process.env.NEXT_PUBLIC_TWITTER_URL },
    { label: "Snapchat", href: process.env.NEXT_PUBLIC_SNAPCHAT_URL },
  ].filter((item): item is { label: string; href: string } => Boolean(item.href));

  return (
    <footer className="mt-auto border-t border-border/50 bg-card text-card-foreground">
      <div className="container mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
        <div className="space-y-4">
          <h2 className="text-base font-black text-foreground">{t("platformTitle")}</h2>
          <p className="max-w-md text-xs leading-6 text-muted-foreground">{t("description")}</p>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("platformLinks")}</p>
          <nav aria-label={t("platformLinks")}>
            <ul className="space-y-2 text-xs font-medium text-muted-foreground">
              <li><Link href="/" className="transition-colors hover:text-brand">{t("home")}</Link></li>
              <li><Link href="/books" className="transition-colors hover:text-brand">{t("books")}</Link></li>
              <li><Link href="/#services" className="transition-colors hover:text-brand">{t("services")}</Link></li>
              <li>
                <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 transition-colors hover:text-brand">
                  {t("store")}<ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-foreground">{t("followUs")}</p>
          <div className="flex flex-wrap gap-2">
            {socialLinks.map((item) => (
              <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-bold text-foreground transition-colors hover:border-brand/40 hover:text-brand">
                {item.label}
                {item.label === "Telegram" ? <Send className="h-3.5 w-3.5" aria-hidden="true" /> : <ExternalLink className="h-3 w-3" aria-hidden="true" />}
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-border/40 bg-muted/40 py-6 text-xs text-muted-foreground">
        <div className="container mx-auto max-w-7xl px-5 text-center sm:text-start lg:px-8">
          <p>© {new Date().getFullYear()} {t("copyright")}.</p>
        </div>
      </div>
    </footer>
  );
}
