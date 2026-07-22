"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronDown,
  Laptop,
  FileText,
  FileCode,
  Sun,
  Moon,
  Languages,
  LogOut,
  User as UserIcon,
  Menu,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function Header() {
  const { resolvedTheme, setTheme } = useTheme();
  const locale = useLocale();
  const t = useTranslations("Navbar");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileTestsOpen, setMobileTestsOpen] = useState(false);

  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const [user] = useState({
    name: "براء ابوحطب",
    avatar:
      "https://api.dicebear.com/10.x/glyphs/svg?shapeVariant=variant26&seed=k58fc5an",
  });

  const toggleLanguage = () => {
    const nextLocale = locale === "ar" ? "en" : "ar";
    document.cookie = `locale=${nextLocale}; path=/; max-age=31536000`;
    startTransition(() => router.refresh());
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur-md transition-colors">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-8">
        <div className="flex items-center">
          <a href="#" aria-label={t("brandName")}>
            <Image
              src="https://ghasham1.cc/assets/logo-Chx_waP3.avif"
              alt={t("logoAlt")}
              width={100}
              height={44}
              className="object-cover rounded-lg"
            />
          </a>
        </div>

        {/* 2. القائمة الرئيسية (Desktop Navigation) */}
        <nav className="hidden lg:flex items-center gap-1 font-semibold text-sm">
          <a
            href="#"
            className="px-3 py-2 rounded-lg hover:bg-muted transition-colors"
          >
            {t("files")}
          </a>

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

          {/* قائمة الاختبارات المنسدلة */}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-muted transition-colors outline-none">
              <span>{t("tests")}</span>
              <ChevronDown className="h-4 w-4 opacity-70" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              dir={locale === "ar" ? "rtl" : "ltr"}
              align="start"
              className="w-56 space-y-1 p-2"
            >
              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg cursor-pointer hover:bg-physics-light hover:text-physics-strong font-medium transition-colors">
                <Laptop className="h-4 w-4 text-physics" />
                <span>{t("onlineTests")}</span>
              </DropdownMenuItem>

              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg cursor-pointer hover:bg-chemistry-light hover:text-chemistry-strong font-medium transition-colors">
                <FileCode className="h-4 w-4 text-chemistry" />
                <span>{t("mockTests")}</span>
              </DropdownMenuItem>

              <DropdownMenuItem className="flex items-center gap-3 p-2.5 rounded-lg cursor-pointer hover:bg-math-light hover:text-math-strong font-medium transition-colors">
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
          {isLoggedIn ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-muted transition-colors outline-none">
                <Avatar className="h-9 w-9 border border-brand/30">
                  <AvatarImage src={user.avatar} alt={user.name} />
                  <AvatarFallback className="bg-brand text-white font-bold">
                    غ
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs text-muted-foreground font-medium">
                    {t("welcome")}
                  </span>
                  <span className="text-xs font-bold text-foreground">
                    {user.name}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                dir={locale === "ar" ? "rtl" : "ltr"}
                align="end"
                className="w-60 p-2"
              >
                <DropdownMenuItem className="flex items-center gap-2 p-2 rounded-lg cursor-pointer">
                  <UserIcon className="h-4 w-4 text-muted-foreground" />
                  <span>{t("profile")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={toggleTheme}
                  className="flex items-center gap-2 p-2 rounded-lg cursor-pointer"
                >
                  {resolvedTheme === "dark" ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4 text-slate-700" />
                  )}
                  <span>{t("toggleTheme")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={toggleLanguage}
                  disabled={isPending}
                  className="flex items-center gap-2 p-2 rounded-lg cursor-pointer"
                >
                  <Languages className="h-4 w-4 text-brand" />
                  <span>{locale === "ar" ? "English" : "العربية"}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setIsLoggedIn(false)}
                  className="flex items-center gap-2 p-2 rounded-lg cursor-pointer text-destructive focus:bg-destructive/10"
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
              onClick={() => setIsLoggedIn(true)}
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
