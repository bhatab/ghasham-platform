"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { useTheme } from "next-themes";
import { useLocale, useTranslations } from "next-intl";
import { logout } from "@/actions/auth";
import type { CurrentUser } from "@/lib/auth";
import {
  ChevronDown,
  Sun,
  Moon,
  Monitor,
  LogOut,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/DropdownMenu";

export default function AdminHeader({ user }: { user: CurrentUser | null }) {
  const { theme, setTheme } = useTheme();
  const locale = useLocale();
  const t = useTranslations("AdminHeader");
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const isLoggedIn = Boolean(user);
  const displayName = [user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(" ");

  const selectLanguage = (nextLocale: "ar" | "en") => {
    document.cookie = `locale=${nextLocale}; path=/; max-age=31536000`;
    startTransition(() => {
      router.refresh();
    });
  };

  const selectTheme = (nextTheme: "light" | "dark" | "system") => {
    document.cookie = `theme=${nextTheme}; path=/; max-age=31536000`;
    setTheme(nextTheme);
  };

  const handleLogout = async () => {
    await logout();
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur-md transition-colors">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-4 select-none">
          <Link href="/admin" aria-label={t("brandName")}>
            <Image
              src="https://ghasham1.cc/assets/logo-Chx_waP3.avif"
              alt={t("logoAlt")}
              width={100}
              height={44}
              className="rounded-lg object-cover"
              priority
            />
          </Link>
          <span className="h-8 w-px bg-border" aria-hidden="true" />

          <span className="text-sm font-bold text-foreground pointer-events-none ">
            {t("adminPanel")}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {isLoggedIn && user ? (
            <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"}>
              <DropdownMenuTrigger className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-muted transition-colors outline-none">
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
              <DropdownMenuContent align="end" className="w-60 p-2">
                <DropdownMenuItem
                  onSelect={() => router.push("/")}
                  className="flex items-center gap-2 p-2 rounded-lg"
                >
                  <Undo2 className="h-4 w-4 text-muted-foreground" />
                  <span>{t("backToHome")}</span>
                </DropdownMenuItem>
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
    </header>
  );
}
