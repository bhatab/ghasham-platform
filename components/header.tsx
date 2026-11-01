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
  ClipboardCheck,
  FileCode,
  LogOut,
  Menu,
  Monitor,
  MonitorSmartphone,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";

import { logout } from "@/actions/auth";
import { updatePreferredLocale } from "@/actions/preferences";
import type { CurrentUser } from "@/lib/auth";
import { setClientCookie } from "@/lib/browser/cookies";
import { getAddressingGender } from "@/i18n/gender";
import { Avatar } from "@/components/ui/Avatar";
import AvataaarsAvatar from "@/components/avatar/AvataaarsAvatar";
import StableButtonContent from "@/components/ui/StableButtonContent";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";



const futureLinks = {
  lessons: "/lessons",
  plans: "/#plans",
  tools: "/tools",
  freeContent: "/free-content",
  trainingTests: "/tests/training",
  mockTests: "/tests/mock",
  competition: "/competition",
} as const;

export default function Header({ user }: { user: CurrentUser | null }) {
  const { theme, setTheme } = useTheme();
  const locale = useLocale();
  const t = useTranslations("Header");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileTestsOpen, setMobileTestsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [pendingLocale, setPendingLocale] = useState<"ar" | "en" | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const toolsActive = pathname === futureLinks.tools || pathname.startsWith(`${futureLinks.tools}/`);
  const freeContentActive = pathname === futureLinks.freeContent || pathname.startsWith(`${futureLinks.freeContent}/`);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const welcomeLabel = t("welcomeAddress", {
    gender: getAddressingGender(user?.gender),
  });

  const selectLanguage = (nextLocale: "ar" | "en") => {
    setPendingLocale(nextLocale);
    startTransition(async () => {
      await updatePreferredLocale(nextLocale);
      setPendingLocale(null);
      setAccountMenuOpen(false);
      router.refresh();
    });
  };

  const selectTheme = (nextTheme: "light" | "dark" | "system") => {
    setClientCookie("theme", nextTheme);
    setTheme(nextTheme);
    setAccountMenuOpen(false);
  };

  const handleLogout = async () => {
    if (logoutPending) return;
    setLogoutPending(true);
    await logout();
    setAccountMenuOpen(false);
    router.replace("/");
    router.refresh();
  };

  const desktopNavClass = (active = false) =>
    `relative whitespace-nowrap rounded-lg px-3.5 py-2 font-semibold transition-all duration-200 after:absolute after:inset-x-3 after:-bottom-[10px] after:h-0.5 after:origin-center after:rounded-full after:bg-brand after:transition-transform after:duration-200 ${
      active
        ? "bg-brand/10 text-brand shadow-sm ring-1 ring-brand/15 after:scale-x-100"
        : "text-foreground hover:bg-muted hover:text-brand after:scale-x-0"
    }`;

  const mobileNavClass = (active = false) =>
    `rounded-xl px-3.5 py-2.5 font-semibold transition-colors ${
      active
        ? "bg-brand/10 text-brand ring-1 ring-brand/15"
        : "text-foreground hover:bg-muted"
    }`;

  const closeMobileMenu = () => {
    setMobileOpen(false);
    setMobileTestsOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/85 backdrop-blur-md">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-8">
        <Link href="/" aria-label={t("brandName")} data-tour="brand" className="relative block h-11 w-24 shrink-0">
          <Image
            src="/brand/logo.svg"
            alt={t("logoAlt")}
            fill
            sizes="96px"
            className="object-contain"
            priority
          />
        </Link>

        <nav className="hidden items-center gap-2 text-sm lg:flex xl:gap-3" aria-label={t("mainNavigation")}>
          <Link prefetch href="/books" data-tour="books" className={desktopNavClass(pathname === "/books")} aria-current={pathname === "/books" ? "page" : undefined}>
            {t("books")}
          </Link>
          <Link prefetch href={futureLinks.lessons} data-tour="lessons" className={desktopNavClass(pathname.startsWith("/lessons"))} aria-current={pathname.startsWith("/lessons") ? "page" : undefined}>{t("lessons")}</Link>
          <Link href={futureLinks.plans} data-tour="plans" className={desktopNavClass()}>{t("plans")}</Link>

          <DropdownMenu>
            <DropdownMenuTrigger data-tour="tests" className={`${desktopNavClass(pathname.startsWith("/tests"))} flex items-center gap-1 outline-none`}>
              <span>{t("tests")}</span>
              <ChevronDown className="h-4 w-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent dir={locale === "ar" ? "rtl" : "ltr"} align="start" className="w-56 p-2">
              <DropdownMenuItem onSelect={() => router.push(futureLinks.trainingTests)} className="flex items-center gap-3 rounded-lg p-2.5">
                <ClipboardCheck className="h-4 w-4 text-physics" />
                <span>{t("trainingTests")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push(futureLinks.mockTests)} className="flex items-center gap-3 rounded-lg p-2.5">
                <FileCode className="h-4 w-4 text-chemistry" />
                <span>{t("simulatedTests")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Link prefetch href={futureLinks.competition} className={desktopNavClass(pathname.startsWith("/competition"))} aria-current={pathname.startsWith("/competition") ? "page" : undefined}><span className="inline-flex items-center gap-1.5">{t("competition")}</span></Link>
          <Link href={futureLinks.tools} className={desktopNavClass(toolsActive)} aria-current={toolsActive ? "page" : undefined}>{t("tools")}</Link>
          <Link href={futureLinks.freeContent} className={`${desktopNavClass(freeContentActive)} font-bold text-brand`} aria-current={freeContentActive ? "page" : undefined}>{t("freeContent")}</Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="rounded-xl p-2.5 text-foreground transition-colors hover:bg-muted lg:hidden"
            aria-label={mobileOpen ? t("closeMenu") : t("openMenu")}
            aria-expanded={mobileOpen}
            data-tour="mobile-menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {user ? (
            <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
              <DropdownMenuTrigger data-tour="account" className="flex items-center gap-2 rounded-xl p-1.5 outline-none transition-colors hover:bg-muted">
                <Avatar className="h-9 w-9 overflow-hidden border border-brand/30">
                  <AvataaarsAvatar avatar={user.avatar} alt={displayName || t("profile")} />
                </Avatar>
                <div className="hidden flex-col text-start sm:flex">
                  <span className="text-xs font-medium text-muted-foreground">{welcomeLabel}</span>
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
                  <DropdownMenuItem onSelect={() => router.push("/admin")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname.startsWith("/admin") ? "bg-accent text-accent-foreground" : ""}`}>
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
                      <StableButtonContent loading={pendingLocale === "ar"}>{t("arabicLanguage")}</StableButtonContent>
                    </button>
                    <button type="button" onClick={() => selectLanguage("en")} disabled={isPending} aria-pressed={locale === "en"} className="rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/30 aria-pressed:bg-muted/40 disabled:opacity-50">
                      <StableButtonContent loading={pendingLocale === "en"}>{t("englishLanguage")}</StableButtonContent>
                    </button>
                  </div>
                </div>

                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout} disabled={logoutPending || isPending} className="flex items-center gap-2 rounded-lg p-2 text-destructive focus:bg-destructive/10">
                  <StableButtonContent loading={logoutPending}>
                    <LogOut className="h-4 w-4" />
                    <span>{t("logout")}</span>
                  </StableButtonContent>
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
            <Link prefetch href="/books" data-tour-mobile="books" onClick={closeMobileMenu} className={mobileNavClass(pathname === "/books")}>{t("books")}</Link>
            <Link prefetch href={futureLinks.lessons} data-tour-mobile="lessons" onClick={closeMobileMenu} className={mobileNavClass(pathname.startsWith("/lessons"))}>{t("lessons")}</Link>
            <Link href={futureLinks.plans} data-tour-mobile="plans" onClick={closeMobileMenu} className={mobileNavClass()}>{t("plans")}</Link>

            <button
              type="button"
              data-tour-mobile="tests"
              onClick={() => setMobileTestsOpen((open) => !open)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-muted"
              aria-expanded={mobileTestsOpen}
            >
              <span>{t("tests")}</span>
              <ChevronDown className={`h-4 w-4 opacity-70 transition-transform ${mobileTestsOpen ? "rotate-180" : ""}`} />
            </button>

            {mobileTestsOpen && (
              <div className="grid gap-1 border-s-2 border-brand/20 py-1 ps-3">
                <Link href={futureLinks.trainingTests} onClick={closeMobileMenu} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                  <ClipboardCheck className="h-4 w-4 text-physics" />
                  <span>{t("trainingTests")}</span>
                </Link>
                <Link href={futureLinks.mockTests} onClick={closeMobileMenu} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                  <FileCode className="h-4 w-4 text-chemistry" />
                  <span>{t("simulatedTests")}</span>
                </Link>
              </div>
            )}

            <Link prefetch href={futureLinks.competition} onClick={closeMobileMenu} className={mobileNavClass(pathname.startsWith("/competition"))}><span className="flex items-center gap-2">{t("competition")}</span></Link>
            <Link href={futureLinks.tools} onClick={closeMobileMenu} className={mobileNavClass(toolsActive)} aria-current={toolsActive ? "page" : undefined}>{t("tools")}</Link>
            <Link href={futureLinks.freeContent} onClick={closeMobileMenu} className={`${mobileNavClass(freeContentActive)} font-bold text-brand`} aria-current={freeContentActive ? "page" : undefined}>{t("freeContent")}</Link>
          </div>
        </nav>
      )}
    </header>
  );
}
