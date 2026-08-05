"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import { useLocale, useTranslations } from "next-intl";
import { logout } from "@/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import {
  ChevronDown,
  Laptop,
  FileText,
  FileCode,
  BookCopy,
  Sun,
  Moon,
  Monitor,
  MonitorSmartphone,
  LogOut,
  ShieldCheck,
  User as UserIcon,
  Menu,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/DropdownMenu";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/Avatar";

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

  const isLoggedIn = Boolean(user);
  const displayName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ");
  const initials =
    [user?.firstName?.[0], user?.lastName?.[0]].filter(Boolean).join("") || "؟";

  const selectLanguage = (nextLocale: "ar" | "en") => {
    document.cookie = `locale=${nextLocale}; path=/; max-age=31536000`;
    setAccountMenuOpen(false);
    startTransition(() => {
      router.refresh();
    });
  };

  const selectTheme = (nextTheme: "light" | "dark" | "system") => {
    document.cookie = `theme=${nextTheme}; path=/; max-age=31536000`;
    setTheme(nextTheme);
    setAccountMenuOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setAccountMenuOpen(false);
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur-md transition-colors">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-8">
        <div className="flex items-center">
          <Link href="/" aria-label={t("brandName")}>
            <Image
              src="https://ghasham1.cc/assets/logo-Chx_waP3.avif"
              alt={t("logoAlt")}
              width={100}
              height={44}
              className="rounded-lg object-cover"
              priority
            />
          </Link>
        </div>

        {/* 2. القائمة الرئيسية (Desktop Navigation) */}
        <nav className="hidden lg:flex items-center gap-1 font-semibold text-sm">
          <Link
            href="/books"
            className="rounded-lg px-3 py-2 transition-colors hover:bg-muted"
          >
            {t("books")}
          </Link>

          <a
            href="#"
            className="px-3 py-2 rounded-lg hover:bg-muted transition-colors"
          >
            {t("lessons")}
          </a>

          <a
            href="#"
            className="px-3 py-2 rounded-lg hover:bg-muted transition-colors"
          >
            {t("plans")}
          </a>

          <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
            <DropdownMenuTrigger className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-muted transition-colors outline-none">
              <span>{t("tests")}</span>
              <ChevronDown className="h-4 w-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 space-y-1 p-2">
              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-physics-light hover:text-physics-strong font-medium transition-colors">
                <Laptop className="h-4 w-4 text-physics" />
                <span>{t("onlineTests")}</span>
              </DropdownMenuItem>

              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-chemistry-light hover:text-chemistry-strong font-medium transition-colors">
                <FileCode className="h-4 w-4 text-chemistry" />
                <span>{t("mockTests")}</span>
              </DropdownMenuItem>

              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-math-light hover:text-math-strong font-medium transition-colors">
                <FileText className="h-4 w-4 text-math" />
                <span>{t("paperTests")}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <a
            href="#"
            className="px-3 py-2 rounded-lg hover:bg-muted transition-colors"
          >
            {t("tools")}
          </a>

          <a
            href="#"
            className="px-3 py-2 rounded-lg hover:bg-muted transition-colors text-brand font-bold"
          >
            {t("freeContent")}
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
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
          {isLoggedIn && user ? (
            <DropdownMenu
              open={accountMenuOpen}
              onOpenChange={setAccountMenuOpen}
            >
              <DropdownMenuTrigger className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-muted transition-colors outline-none">
                <Avatar className="h-9 w-9 border border-brand/30">
                  <AvatarImage
                    src={user.avatar ?? "/avatar.svg"}
                    alt={displayName}
                  />
                  <AvatarFallback className="bg-brand text-white font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs text-muted-foreground font-medium text-start">
                    {t("welcome")}
                  </span>
                  <span className="text-xs font-bold text-foreground">
                    {displayName || user.phone}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                dir={locale === "ar" ? "rtl" : "ltr"}
                align="end"
                className="w-60 p-2"
              >
                <DropdownMenuItem
                  onSelect={() => router.push("/profile")}
                  className={`flex items-center gap-2 p-2 rounded-lg ${pathname === "/profile" ? "bg-accent text-accent-foreground" : ""}`}
                >
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <span>{t("profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => router.push("/my-content")}
                  className={`flex items-center gap-2 p-2 rounded-lg ${pathname === "/my-content" ? "bg-accent text-accent-foreground" : ""}`}
                >
                  <BookCopy className="h-4 w-4 text-muted-foreground" />
                  <span>{t("learningContent")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => router.push("/devices")}
                  className={`flex items-center gap-2 p-2 rounded-lg ${pathname === "/devices" ? "bg-accent text-accent-foreground" : ""}`}
                >
                  <MonitorSmartphone className="h-4 w-4 text-muted-foreground" />
                  <span>{t("manageDevices")}</span>
                </DropdownMenuItem>
                {(user.isAdmin || user.permissions !== "0") && (
                  <DropdownMenuItem
                    onSelect={() => router.push("/admin")}
                    className={`flex items-center gap-2 p-2 rounded-lg ${pathname.startsWith("/admin") ? "bg-accent text-accent-foreground" : ""}`}
                  >
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    <span>{t("adminPanel")}</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5">
                  <span className="mb-2 block text-xs font-semibold text-muted-foreground">
                    {t("appearance")}
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/10 border border-border/40 p-1">
                    <button
                      type="button"
                      onClick={() => selectTheme("light")}
                      aria-label={t("lightTheme")}
                      aria-pressed={theme === "light"}
                      className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/20 hover:text-foreground aria-pressed:bg-muted/30 aria-pressed:text-foreground aria-pressed:shadow-sm cursor-pointer"
                    >
                      <Sun className="h-4 w-4 text-amber-500" />
                      <span className="text-[11px] font-medium">
                        {t("lightTheme")}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTheme("dark")}
                      aria-label={t("darkTheme")}
                      aria-pressed={theme === "dark"}
                      className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/20 hover:text-foreground aria-pressed:bg-muted/30 aria-pressed:text-foreground aria-pressed:shadow-sm cursor-pointer"
                    >
                      <Moon className="h-4 w-4 text-slate-500" />
                      <span className="text-[11px] font-medium">
                        {t("darkTheme")}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTheme("system")}
                      aria-label={t("systemTheme")}
                      aria-pressed={theme === "system"}
                      className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/20 hover:text-foreground aria-pressed:bg-muted/30 aria-pressed:text-foreground aria-pressed:shadow-sm cursor-pointer"
                    >
                      <Monitor className="h-4 w-4 text-brand" />
                      <span className="text-[11px] font-medium">
                        {t("systemTheme")}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="px-2 py-1.5">
                  <span className="mb-2 block text-xs font-semibold text-muted-foreground">
                    {t("language")}
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/10 border border-border/40 p-1">
                    <button
                      type="button"
                      onClick={() => selectLanguage("ar")}
                      disabled={isPending}
                      aria-label={t("arabicLanguage")}
                      title={t("arabicLanguage")}
                      aria-pressed={locale === "ar"}
                      className="flex min-w-0 items-center justify-center rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/20 hover:text-foreground aria-pressed:bg-muted/30 aria-pressed:text-foreground aria-pressed:shadow-sm disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                    >
                      العربية
                    </button>
                    <button
                      type="button"
                      onClick={() => selectLanguage("en")}
                      disabled={isPending}
                      aria-label={t("englishLanguage")}
                      title={t("englishLanguage")}
                      aria-pressed={locale === "en"}
                      className="flex min-w-0 items-center justify-center rounded-lg px-2 py-2 text-foreground transition-colors hover:bg-muted/20 hover:text-foreground aria-pressed:bg-muted/30 aria-pressed:text-foreground aria-pressed:shadow-sm disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                    >
                      English
                    </button>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={handleLogout}
                  disabled={isPending}
                  className="flex items-center gap-2 p-2 rounded-lg text-destructive focus:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t("logout")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => router.push("/login")}
              className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-bold shadow-md shadow-brand/20 transition-colors"
            >
              {t("login")}
            </motion.button>
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.nav
            initial={{ height: 0, opacity: 0, y: -8 }}
            animate={{ height: "auto", opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden border-t border-border/50 bg-background lg:hidden"
          >
            <div className="container mx-auto grid gap-1 px-4 py-3 text-sm font-semibold">
              {["files", "lessons", "plans"].map((item) => (
                <a
                  key={item}
                  href={`#${item}`}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 transition-colors hover:bg-muted"
                >
                  {t(item)}
                </a>
              ))}
              <button
                type="button"
                onClick={() => setMobileTestsOpen((open) => !open)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-muted"
                aria-expanded={mobileTestsOpen}
              >
                <span>{t("tests")}</span>
                <motion.span
                  animate={{ rotate: mobileTestsOpen ? 180 : 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <ChevronDown className="h-4 w-4 opacity-70" />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {mobileTestsOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <div className="grid gap-1 border-s-2 border-brand/20 py-1 ps-3">
                      <a
                        href="#online-tests"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <Laptop className="h-4 w-4 text-physics" />
                        <span>{t("onlineTests")}</span>
                      </a>
                      <a
                        href="#mock-tests"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <FileCode className="h-4 w-4 text-chemistry" />
                        <span>{t("mockTests")}</span>
                      </a>
                      <a
                        href="#paper-tests"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <FileText className="h-4 w-4 text-math" />
                        <span>{t("paperTests")}</span>
                      </a>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {["tools", "freeContent"].map((item) => (
                <a
                  key={item}
                  href={`#${item}`}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 transition-colors hover:bg-muted"
                >
                  {t(item)}
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
