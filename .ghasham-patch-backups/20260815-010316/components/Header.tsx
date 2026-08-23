"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import {
  BookCopy,
  ChevronDown,
  Home,
  LogOut,
  Menu,
  Monitor,
  MonitorSmartphone,
  Moon,
  ShieldCheck,
  Store,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";

import { logout } from "@/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";

export default function Header({ user }: { user: CurrentUser | null }) {
  const { theme, setTheme } = useTheme();
  const locale = useLocale();
  const t = useTranslations("Header");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const storeUrl = process.env.NEXT_PUBLIC_STORE_URL ?? "https://ghasham1.com";

  const displayName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ");
  const initials =
    [user?.firstName?.[0], user?.lastName?.[0]].filter(Boolean).join("") || "؟";

  const selectLanguage = (nextLocale: "ar" | "en") => {
    document.cookie = `locale=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
    setAccountMenuOpen(false);
    startTransition(() => router.refresh());
  };

  const selectTheme = (nextTheme: "light" | "dark" | "system") => {
    document.cookie = `theme=${nextTheme}; path=/; max-age=31536000; samesite=lax`;
    setTheme(nextTheme);
    setAccountMenuOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setAccountMenuOpen(false);
    router.replace("/");
    router.refresh();
  };

  const navClass = (active: boolean) =>
    `rounded-lg px-3 py-2 transition-colors hover:bg-muted ${active ? "bg-muted text-brand" : ""}`;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/85 backdrop-blur-md">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-8">
        <Link href="/" aria-label={t("brandName")}>
          <Image
            src="https://ghasham1.cc/assets/logo-Chx_waP3.avif"
            alt={t("logoAlt")}
            width={100}
            height={44}
            className="h-auto w-auto rounded-lg object-cover"
            priority
          />
        </Link>

        <nav className="hidden items-center gap-1 text-sm font-semibold lg:flex" aria-label={t("mainNavigation")}>
          <Link href="/" className={navClass(pathname === "/")} aria-current={pathname === "/" ? "page" : undefined}>
            {t("home")}
          </Link>
          <Link href="/books" className={navClass(pathname === "/books")} aria-current={pathname === "/books" ? "page" : undefined}>
            {t("books")}
          </Link>
          <Link href="/#services" className={navClass(false)}>
            {t("services")}
          </Link>
          <a href={storeUrl} target="_blank" rel="noopener noreferrer" className={navClass(false)}>
            {t("store")}
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="rounded-xl p-2.5 text-foreground transition-colors hover:bg-muted lg:hidden"
            aria-label={mobileOpen ? t("closeMenu") : t("openMenu")}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {user ? (
            <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-xl p-1.5 outline-none transition-colors hover:bg-muted">
                <Avatar className="h-9 w-9 border border-brand/30">
                  <AvatarImage src={user.avatar ?? "/avatar.svg"} alt={displayName || t("profile")} />
                  <AvatarFallback className="bg-brand font-bold text-white">{initials}</AvatarFallback>
                </Avatar>
                <div className="hidden flex-col text-start sm:flex">
                  <span className="text-xs font-medium text-muted-foreground">{t("welcome")}</span>
                  <span className="text-xs font-bold text-foreground">{displayName || user.phone}</span>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </DropdownMenuTrigger>

              <DropdownMenuContent dir={locale === "ar" ? "rtl" : "ltr"} align="end" className="w-60 p-2">
                <DropdownMenuItem onSelect={() => router.push("/profile")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/profile" ? "bg-accent text-accent-foreground" : ""}`}>
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <span>{t("profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/my-content")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/my-content" ? "bg-accent text-accent-foreground" : ""}`}>
                  <BookCopy className="h-4 w-4 text-muted-foreground" />
                  <span>{t("learningContent")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/devices")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/devices" ? "bg-accent text-accent-foreground" : ""}`}>
                  <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
                  <span>{t("manageDevices")}</span>
                </DropdownMenuItem>
                {(user.isAdmin || user.permissions !== "0") && (
                  <DropdownMenuItem onSelect={() => router.push("/admin")} className="flex items-center gap-2 rounded-lg p-2">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span>{t("adminPanel")}</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <span className="mb-2 block text-xs font-semibold text-muted-foreground">{t("appearance")}</span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl border border-border/40 bg-muted/10 p-1">
                    {([
                      ["light", Sun, "lightTheme"],
                      ["dark", Moon, "darkTheme"],
                      ["system", Monitor, "systemTheme"],
                    ] as const).map(([value, Icon, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => selectTheme(value)}
                        aria-label={t(label)}
                        aria-pressed={theme === value}
                        className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/30 aria-pressed:bg-muted/40"
                      >
                        <Icon className="h-4 w-4" />
                        <span className="text-[11px] font-medium">{t(label)}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="px-2 py-1.5">
                  <span className="mb-2 block text-xs font-semibold text-muted-foreground">{t("language")}</span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-border/40 bg-muted/10 p-1">
                    <button type="button" onClick={() => selectLanguage("ar")} disabled={isPending} aria-pressed={locale === "ar"} className="rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/30 aria-pressed:bg-muted/40 disabled:opacity-50">
                      العربية
                    </button>
                    <button type="button" onClick={() => selectLanguage("en")} disabled={isPending} aria-pressed={locale === "en"} className="rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/30 aria-pressed:bg-muted/40 disabled:opacity-50">
                      English
                    </button>
                  </div>
                </div>

                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} disabled={isPending} className="flex items-center gap-2 rounded-lg p-2 text-destructive focus:bg-destructive/10">
                  <LogOut className="h-4 w-4" />
                  <span>{t("logout")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link href="/login" className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-colors hover:bg-brand-hover">
              {t("login")}
            </Link>
          )}
        </div>
      </div>

      {mobileOpen && (
        <nav className="border-t border-border/50 bg-background lg:hidden" aria-label={t("mobileNavigation")}>
          <div className="container mx-auto grid gap-1 px-4 py-3 text-sm font-semibold">
            <Link href="/" onClick={() => setMobileOpen(false)} className={navClass(pathname === "/")}>
              <span className="inline-flex items-center gap-2"><Home className="h-4 w-4" />{t("home")}</span>
            </Link>
            <Link href="/books" onClick={() => setMobileOpen(false)} className={navClass(pathname === "/books")}>
              <span className="inline-flex items-center gap-2"><BookCopy className="h-4 w-4" />{t("books")}</span>
            </Link>
            <Link href="/#services" onClick={() => setMobileOpen(false)} className={navClass(false)}>
              {t("services")}
            </Link>
            <a href={storeUrl} target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className={navClass(false)}>
              <span className="inline-flex items-center gap-2"><Store className="h-4 w-4" />{t("store")}</span>
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
