"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import {
  BookCopy,
  Bell,
  BookOpen,
  CalendarDays,
  CloudDownload,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardCheck,
  FileCode,
  LogOut,
  Languages,
  Menu,
  Monitor,
  MonitorSmartphone,
  Moon,
  ShoppingBag,
  Wrench,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from "lucide-react";

import { logout } from "@/actions/auth";
import { updatePreferredLocale } from "@/actions/preferences";
import type { CurrentUser } from "@/lib/auth";
import { setClientCookie } from "@/lib/browser/cookies";
import { navigateAfterSessionChange } from "@/lib/browser/session-transition";
import { OfflineAwareLink } from "@/components/OfflineAwareLink";
import { getAddressingGender } from "@/i18n/gender";
import { Avatar } from "@/components/ui/avatar";
import { LoginLink } from "@/components/auth/LoginLink";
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
  books: "/books",
  lessons: "/lessons",
  plans: "/plans",
  tools: "/tools",
  freeContent: "/free-content",
  trainingTests: "/tests/training",
  mockTests: "/tests/mock",
  competition: "/competition",
} as const;

export default function Header({ user, hasActiveCourse = false, isTeacher = false }: { user: CurrentUser | null; hasActiveCourse?: boolean; isTeacher?: boolean }) {
  const { theme, setTheme } = useTheme();
  const locale = useLocale();
  const t = useTranslations("Header");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [mobileTestsOpen, setMobileTestsOpen] = useState(false);
  const [mobilePublicNavOpen, setMobilePublicNavOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [pendingLocale, setPendingLocale] = useState<"ar" | "en" | null>(null);
  const [logoutPending, setLogoutPending] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const mobilePublicNavRef = useRef<HTMLElement>(null);
  const mobilePublicToggleRef = useRef<HTMLButtonElement>(null);
  const mobileTestsMenuRef = useRef<HTMLDivElement>(null);
  const toolsActive = pathname === futureLinks.tools || pathname.startsWith(`${futureLinks.tools}/`);
  const freeContentActive = pathname === futureLinks.freeContent || pathname.startsWith(`${futureLinks.freeContent}/`);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  const welcomeLabel = t("welcomeAddress", {
    gender: getAddressingGender(user?.gender),
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    const refreshUnreadCount = () => void fetch("/api/notifications?count=1", { cache: "no-store" })
      .then((response) => response.ok ? response.json() as Promise<{ unreadCount?: number }> : null)
      .then((data) => { if (active && data) setUnreadCount(Number(data.unreadCount) || 0); })
      .catch(() => undefined);
    refreshUnreadCount();
    window.addEventListener("notifications:refresh", refreshUnreadCount);
    const timer = window.setInterval(refreshUnreadCount, 60_000);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("notifications:refresh", refreshUnreadCount); };
  }, [user]);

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
    try {
      navigator.serviceWorker?.controller?.postMessage({ type: "PURGE_PRIVATE_SHELLS" });
      await logout();
      setAccountMenuOpen(false);
      navigateAfterSessionChange("/");
    } finally {
      setLogoutPending(false);
    }
  };

  const desktopNavClass = (active = false) =>
    `relative whitespace-nowrap rounded-lg px-3.5 py-2 font-semibold transition-all duration-200 after:absolute after:inset-x-3 after:-bottom-[10px] after:h-0.5 after:origin-center after:rounded-full after:bg-brand after:transition-transform after:duration-200 ${
      active
        ? "bg-brand/10 text-brand shadow-sm ring-1 ring-brand/15 after:scale-x-100"
        : "text-foreground hover:bg-muted hover:text-brand after:scale-x-0"
    }`;

  const closeMobileTests = () => setMobileTestsOpen(false);
  useEffect(() => {
    if (!mobilePublicNavOpen && !mobileTestsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (mobilePublicNavOpen && !mobilePublicNavRef.current?.contains(target) && !mobilePublicToggleRef.current?.contains(target)) setMobilePublicNavOpen(false);
      if (mobileTestsOpen && !mobileTestsMenuRef.current?.contains(target) && !(target instanceof Element && target.closest("[data-mobile-tests-trigger='true']"))) setMobileTestsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { setMobilePublicNavOpen(false); setMobileTestsOpen(false); } };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [mobilePublicNavOpen, mobileTestsOpen]);
  const navigateStudentRoute = (href: string) => {
    if (navigator.onLine) router.push(href);
    else window.location.assign(href);
  };

  const openOfflineMode = () => {
    setAccountMenuOpen(false);
    if (navigator.onLine) router.push("/offline");
    // A document navigation lets the service worker return its cached offline shell.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    else window.location.assign("/offline");
  };

  return (
    <>
    <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-background/85 backdrop-blur-md">
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:h-20 md:px-8">
        <OfflineAwareLink href="/" aria-label={t("brandName")} data-tour="brand" className="relative block h-11 w-24 shrink-0">
          <Image src="/brand/logo.svg" alt={t("logoAlt")} fill sizes="96px" className="object-contain dark:hidden" priority />
          <Image src="/brand/logo-white.svg" alt={t("logoAlt")} fill sizes="96px" className="hidden object-contain dark:block" priority />
        </OfflineAwareLink>

        <nav className="hidden items-center gap-2 text-sm lg:flex xl:gap-3" aria-label={t("mainNavigation")}>
          {user && hasActiveCourse ? <>
          <OfflineAwareLink href={futureLinks.books} data-tour="books" className={desktopNavClass(pathname === "/books")} aria-current={pathname === "/books" ? "page" : undefined}>{t("books")}</OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.lessons} data-tour="lessons" className={desktopNavClass(pathname.startsWith("/lessons"))} aria-current={pathname.startsWith("/lessons") ? "page" : undefined}>{t("lessons")}</OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.plans} data-tour="plans" className={desktopNavClass(pathname === futureLinks.plans)}>{t("plans")}</OfflineAwareLink>
          <DropdownMenu>
            <DropdownMenuTrigger data-tour="tests" className={`${desktopNavClass(pathname.startsWith("/tests"))} flex items-center gap-1 outline-none`}>
              <span>{t("tests")}</span>
              <ChevronDown className="h-4 w-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent dir={locale === "ar" ? "rtl" : "ltr"} align="start" className="w-56 p-2">
              <DropdownMenuItem onSelect={() => navigateStudentRoute(futureLinks.trainingTests)} className="flex items-center gap-3 rounded-lg p-2.5">
                <ClipboardCheck className="h-4 w-4 text-physics" />
                <span>{t("trainingTests")}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigateStudentRoute(futureLinks.mockTests)} className="flex items-center gap-3 rounded-lg p-2.5">
                <FileCode className="h-4 w-4 text-chemistry" />
                <span>{t("simulatedTests")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <OfflineAwareLink href={futureLinks.competition} className={desktopNavClass(pathname.startsWith("/competition"))} aria-current={pathname.startsWith("/competition") ? "page" : undefined}>{t("competition")}</OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.tools} className={desktopNavClass(toolsActive)} aria-current={toolsActive ? "page" : undefined}>{t("tools")}</OfflineAwareLink>
          </> : <>
            <Link href="/store" className={desktopNavClass(pathname === "/store" || pathname.startsWith("/store/"))} aria-current={pathname === "/store" || pathname.startsWith("/store/") ? "page" : undefined}>{t("shop")}</Link>
            <Link href={futureLinks.freeContent} className={desktopNavClass(freeContentActive)} aria-current={freeContentActive ? "page" : undefined}>{t("freeContent")}</Link>
          </>}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {!user && <button type="button" onClick={() => selectLanguage(locale === "ar" ? "en" : "ar")} disabled={isPending} aria-label={locale === "ar" ? t("englishLanguage") : t("arabicLanguage")} title={locale === "ar" ? t("englishLanguage") : t("arabicLanguage")} className="inline-grid size-10 place-items-center rounded-xl border border-border text-foreground transition hover:bg-muted disabled:opacity-60"><Languages className="size-4"/></button>}
          {(!user || !hasActiveCourse) && <button ref={mobilePublicToggleRef} type="button" aria-label={t("mainNavigation")} aria-expanded={mobilePublicNavOpen} onClick={() => setMobilePublicNavOpen((open) => !open)} className="grid size-10 place-items-center rounded-xl border border-border text-foreground lg:hidden"><Menu className="size-5" /></button>}
          {user ? (
            <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
              <DropdownMenuTrigger data-tour="account" className="flex items-center gap-2 rounded-xl p-1.5 outline-none transition-colors hover:bg-muted">
                <Avatar className="relative h-9 w-9 overflow-visible border border-brand/30">
                  <span className="absolute inset-0 overflow-hidden rounded-full"><AvataaarsAvatar avatar={user.avatar} alt={displayName || t("profile")} /></span>
                  {unreadCount > 0 && <span aria-hidden="true" className="absolute -end-1 -top-1 z-10 grid min-h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[9px] font-black leading-none text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}
                </Avatar>
                <div className="hidden flex-col text-start sm:flex">
                  <span className="text-xs font-medium text-muted-foreground">{welcomeLabel}</span>
                  <span className="text-xs font-bold text-foreground">{displayName || user.phone}</span>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </DropdownMenuTrigger>

              <DropdownMenuContent dir={locale === "ar" ? "rtl" : "ltr"} align="end" className="w-60 p-2">
                <DropdownMenuItem onSelect={() => navigateStudentRoute("/profile")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/profile" ? "bg-accent text-accent-foreground" : ""}`}>
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <span>{t("profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigateStudentRoute("/notifications")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname.startsWith("/notifications") ? "bg-accent text-accent-foreground" : ""}`}>
                  <span className="relative"><Bell className="h-4 w-4 text-muted-foreground" />{unreadCount > 0 && <span aria-hidden="true" className="absolute -end-2 -top-2 grid size-3.5 place-items-center rounded-full bg-destructive text-[8px] font-black leading-none text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>}</span>
                  <span>{t("notifications")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/my-content")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/my-content" ? "bg-accent text-accent-foreground" : ""}`}>
                  <BookCopy className="h-4 w-4 text-muted-foreground" />
                  <span>{t("learningContent")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/my-orders")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname.startsWith("/my-orders") ? "bg-accent text-accent-foreground" : ""}`}>
                  <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                  <span>{locale === "ar" ? "طلباتي" : "My orders"}</span>
                </DropdownMenuItem>
                {!hasActiveCourse && <DropdownMenuItem onSelect={() => router.push("/store")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/store" || pathname.startsWith("/store/") ? "bg-accent text-accent-foreground" : ""}`}>
                  <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                  <span>{t("shop")}</span>
                </DropdownMenuItem>}
                <DropdownMenuItem onSelect={openOfflineMode} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/offline" ? "bg-accent text-accent-foreground" : ""}`}>
                  <CloudDownload className="h-4 w-4 text-muted-foreground" />
                  <span>{t("offlineMode")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/devices")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname === "/devices" ? "bg-accent text-accent-foreground" : ""}`}>
                  <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
                  <span>{t("manageDevices")}</span>
                </DropdownMenuItem>
                {isTeacher && <DropdownMenuItem onSelect={() => router.push("/teacher")} className={`flex items-center gap-2 rounded-lg p-2 ${pathname.startsWith("/teacher") ? "bg-accent text-accent-foreground" : ""}`}>
                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                  <span>{t("teacherPortal")}</span>
                </DropdownMenuItem>}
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
            <LoginLink className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-brand/20 transition-colors hover:bg-brand-hover">
              {t("login")}
            </LoginLink>
          )}
        </div>
      </div>

    </header>
      {(!user || !hasActiveCourse) && <nav ref={mobilePublicNavRef} className={`fixed inset-x-0 top-16 z-50 origin-top border-b border-border bg-background p-3 shadow-xl transition duration-200 ease-out md:top-20 lg:hidden ${mobilePublicNavOpen ? "translate-y-0 scale-y-100 opacity-100" : "pointer-events-none -translate-y-2 scale-y-95 opacity-0"}`} aria-label={t("mainNavigation")} aria-hidden={!mobilePublicNavOpen}>
        <Link href="/store" tabIndex={mobilePublicNavOpen ? 0 : -1} onClick={() => setMobilePublicNavOpen(false)} aria-current={pathname === "/store" || pathname.startsWith("/store/") ? "page" : undefined} className={`flex min-h-12 items-center rounded-xl px-4 text-sm font-bold hover:bg-muted ${(pathname === "/store" || pathname.startsWith("/store/")) ? "bg-brand/10 text-brand" : ""}`}>{t("shop")}</Link>
        <OfflineAwareLink href={futureLinks.freeContent} tabIndex={mobilePublicNavOpen ? 0 : -1} onClick={() => setMobilePublicNavOpen(false)} className={`flex min-h-12 items-center rounded-xl px-4 text-sm font-bold hover:bg-muted ${freeContentActive ? "bg-brand/10 text-brand" : ""}`}>{t("freeContent")}</OfflineAwareLink>
      </nav>}
      {user && hasActiveCourse && <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border/70 bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur lg:hidden" aria-label={t("mobileNavigation")}>
        <div ref={mobileTestsMenuRef} aria-hidden={!mobileTestsOpen} className={`absolute inset-x-3 bottom-full mb-2 grid gap-1 rounded-2xl border border-border bg-background p-2 shadow-xl transition duration-200 ease-out ${mobileTestsOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}>
          <button type="button" tabIndex={mobileTestsOpen ? 0 : -1} onClick={() => { closeMobileTests(); navigateStudentRoute(futureLinks.trainingTests); }} className="flex items-center gap-3 rounded-xl px-3 py-3 text-start text-sm font-bold hover:bg-muted"><ClipboardCheck className="size-4 text-physics" />{t("trainingTests")}</button>
          <button type="button" tabIndex={mobileTestsOpen ? 0 : -1} onClick={() => { closeMobileTests(); navigateStudentRoute(futureLinks.mockTests); }} className="flex items-center gap-3 rounded-xl px-3 py-3 text-start text-sm font-bold hover:bg-muted"><FileCode className="size-4 text-chemistry" />{t("simulatedTests")}</button>
        </div>
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-6 items-center px-1">
          <OfflineAwareLink href={futureLinks.books} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${pathname === "/books" ? "text-brand" : "text-muted-foreground"}`}><BookCopy className="size-5" /><span className="truncate">{t("books")}</span></OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.lessons} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${pathname.startsWith("/lessons") ? "text-brand" : "text-muted-foreground"}`}><BookOpen className="size-5" /><span className="truncate">{t("lessons")}</span></OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.plans} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${pathname.startsWith("/plans") ? "text-brand" : "text-muted-foreground"}`}><CalendarDays className="size-5" /><span className="truncate">{t("plans")}</span></OfflineAwareLink>
          <button data-mobile-tests-trigger="true" type="button" onClick={() => setMobileTestsOpen((open) => !open)} aria-haspopup="menu" aria-expanded={mobileTestsOpen} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${pathname.startsWith("/tests") || mobileTestsOpen ? "text-brand" : "text-muted-foreground"}`}><ClipboardCheck className="size-5" /><span className="truncate">{t("tests")}</span></button>
          <OfflineAwareLink href={futureLinks.competition} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${pathname.startsWith("/competition") ? "text-brand" : "text-muted-foreground"}`}><ChartNoAxesCombined className="size-5" /><span className="truncate">{t("competition")}</span></OfflineAwareLink>
          <OfflineAwareLink href={futureLinks.tools} className={`flex min-w-0 flex-col items-center gap-1 rounded-xl py-1 text-center text-[10px] font-bold leading-3 ${toolsActive ? "text-brand" : "text-muted-foreground"}`}><Wrench className="size-5" /><span className="truncate">{t("tools")}</span></OfflineAwareLink>
        </div>
      </nav>}
    </>
  );
}
