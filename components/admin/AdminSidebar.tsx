"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowRight,
  Ban,
  BellRing,
  BarChart3,
  Bot,
  BookOpen,
  Bug,
  ChevronLeft,
  GraduationCap,
  Gift,
  FileQuestion,
  Flag,
  Home,
  Languages,
  Landmark,
  ListTree,
  LogOut,
  MessageCircleQuestion,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  Trophy,
  Users,
  UsersRound,
  Video,
  X,
} from "lucide-react";

import { isAdminRouteActive } from "@/lib/admin-navigation";
import { logout } from "@/actions/auth";
import { updateAdminPreference } from "@/actions/admin/preferences/write";
import type { CurrentUser } from "@/lib/auth";
import { getCourseDisplayName } from "@/lib/course-code";
import type { PermissionKey } from "@/lib/permissions";
import { usePermissions } from "@/components/admin/PermissionsProvider";
import { BrandLoader } from "@/components/ui/BrandMark";
import { navigateAfterSessionChange } from "@/lib/browser/session-transition";

export interface AdminSidebarCourse {
  id: string;
  shortCode: string;
  isActive: boolean;
}

interface AdminSidebarProps {
  user: CurrentUser;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
  permissions: PermissionKey[] | null;
}

const subscribeToHydration = () => () => undefined;

export default function AdminSidebar({ user }: AdminSidebarProps) {
  const t = useTranslations("Admin");
  const courseT = useTranslations("MyContent");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { canAny } = usePermissions();
  const [open, setOpen] = useState(false);
  const [currentCourse, setCurrentCourse] = useState<AdminSidebarCourse | null>(null);
  const [courses, setCourses] = useState<AdminSidebarCourse[]>([]);
  const [coursesOpen, setCoursesOpen] = useState(false);
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [courseCursor, setCourseCursor] = useState<string | null>(null);
  const themeMounted = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const [pending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<
    "theme" | "locale" | "logout" | null
  >(null);

  const courseMatch = /^\/admin\/courses\/([^/]+)/.exec(pathname);
  const currentCourseId = courseMatch?.[1] ?? null;
  const activeCourse = currentCourseId && currentCourse?.id === currentCourseId ? currentCourse : null;
  useEffect(() => {
    if (!currentCourseId) return;
    const controller = new AbortController();
    void fetch(`/api/admin/sidebar/courses?currentId=${encodeURIComponent(currentCourseId)}`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ currentCourse?: AdminSidebarCourse | null }> : null)
      .then((payload) => setCurrentCourse(payload?.currentCourse ?? null))
      .catch(() => undefined);
    return () => controller.abort();
  }, [currentCourseId]);

  const loadCourses = async (append: boolean) => {
    if (coursesLoading) return;
    setCoursesLoading(true);
    try {
      const query = new URLSearchParams({ list: "1" });
      if (append && courseCursor) query.set("cursor", courseCursor);
      const response = await fetch(`/api/admin/sidebar/courses?${query}`, { cache: "no-store" });
      if (!response.ok) return;
      const payload = await response.json() as { courses?: AdminSidebarCourse[]; nextCursor?: string | null };
      setCourses((current) => append ? [...current, ...(payload.courses ?? [])] : payload.courses ?? []);
      setCourseCursor(payload.nextCursor ?? null);
      setCoursesLoaded(true);
    } catch {
      // The main admin links remain usable when the optional course list is unavailable.
    } finally {
      setCoursesLoading(false);
    }
  };

  const mainItems: NavItem[] = [
    { href: "/admin", label: t("dashboard"), icon: Home, permissions: null },
    {
      href: "/admin/students",
      label: t("students"),
      icon: Users,
      permissions: ["USERS_VIEW", "USERS_CREATE", "USERS_EDIT", "USERS_DELETE"],
    },
    {
      href: "/admin/admins",
      label: t("admins"),
      icon: ShieldCheck,
      permissions: [
        "ADMINS_VIEW",
        "ADMINS_CREATE",
        "ADMINS_EDIT",
        "ADMINS_DELETE",
      ],
    },
    {
      href: "/admin/content",
      label: t("content"),
      icon: GraduationCap,
      permissions: [
        "COURSES_VIEW",
        "COURSES_CREATE",
        "COURSES_EDIT",
        "COURSES_DELETE",
      ],
    },
    { href: "/admin/teachers", label: t("manageInstructors"), icon: UsersRound, permissions: ["COURSES_VIEW", "COURSES_EDIT"] },
    {
      href: "/admin/free-content",
      label: t("freeContent"),
      icon: Gift,
      permissions: [
        "COURSES_VIEW",
        "COURSES_CREATE",
        "COURSES_EDIT",
        "BOOKS_VIEW",
        "BOOKS_CREATE",
        "BOOKS_EDIT",
        "FILES_VIEW",
        "FILES_UPLOAD",
      ],
    },
    { href: "/admin/notifications", label: t("notifications"), icon: BellRing, permissions: ["SETTINGS_VIEW"] },
    { href: "/admin/weighted-universities", label: t("weightedUniversities"), icon: Landmark, permissions: ["SETTINGS_VIEW"] },
    {
      href: "/admin/bans",
      label: t("bannedUsers"),
      icon: Ban,
      permissions: ["BANS_VIEW", "BANS_EDIT"],
    },
    {
      href: "/admin/errors",
      label: t("errors"),
      icon: Bug,
      permissions: ["SETTINGS_VIEW", "ADMIN_DASHBOARD_VIEW"],
    },
    {
      href: "/admin/ai",
      label: t("aiGovernance"),
      icon: Bot,
      permissions: ["SETTINGS_VIEW", "SETTINGS_EDIT"],
    },
    {
      href: "/admin/settings/features",
      label: t("featureFlagsTitle"),
      icon: Flag,
      permissions: ["SETTINGS_VIEW", "SETTINGS_EDIT"],
    },
    {
      href: "/admin/settings",
      label: t("settings"),
      icon: Settings,
      permissions: ["SETTINGS_VIEW", "SETTINGS_EDIT"],
    },
  ];

  const courseItems: NavItem[] = activeCourse
    ? [
        {
          href: `/admin/courses/${activeCourse.id}/stats`,
          label: t("courseStats"),
          icon: BarChart3,
          permissions: ["COURSES_VIEW"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/curricula`,
          label: t("manageCurricula"),
          icon: ListTree,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/lessons`,
          label: t("manageLessons"),
          icon: ListTree,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/books`,
          label: t("manageBooks"),
          icon: BookOpen,
          permissions: [
            "BOOKS_VIEW",
            "BOOKS_CREATE",
            "BOOKS_EDIT",
            "BOOKS_DELETE",
            "FILES_VIEW",
            "FILES_UPLOAD",
            "FILES_DELETE",
          ],
        },
        {
          href: `/admin/courses/${activeCourse.id}/explanations`,
          label: t("manageExplanations"),
          icon: Video,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/instructors`,
          label: t("manageInstructors"),
          icon: UsersRound,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/test-bank`,
          label: t("manageTestBank"),
          icon: FileQuestion,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/questions`,
          label: t("manageStudentQuestions"),
          icon: MessageCircleQuestion,
          permissions: ["COURSES_VIEW", "COURSES_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/students`,
          label: t("manageCourseStudents"),
          icon: Users,
          permissions: ["ENROLLMENTS_VIEW", "ENROLLMENTS_EDIT"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/competition`,
          label: t("competitionManagement"),
          icon: Trophy,
          permissions: ["ADMIN_DASHBOARD_VIEW"],
        },
        {
          href: `/admin/courses/${activeCourse.id}/settings`,
          label: t("courseSettings"),
          icon: Settings,
          permissions: ["COURSES_VIEW", "COURSES_EDIT", "COURSES_DELETE"],
        },
      ]
    : [];

  const storeItems: NavItem[] = [
    { href: "/admin/store", label: t("storeOverview"), icon: BarChart3, permissions: ["COURSES_VIEW"] },
    { href: "/admin/store/coupons", label: t("storeCoupons"), icon: Gift, permissions: ["COURSES_VIEW"] },
    { href: "/admin/store/products", label: t("storeProducts"), icon: Store, permissions: ["COURSES_VIEW"] },
    { href: "/admin/store/orders", label: t("storeOrders"), icon: FileQuestion, permissions: ["COURSES_VIEW"] },
    { href: "/admin/store/reviews", label: t("storeReviews"), icon: MessageCircleQuestion, permissions: ["COURSES_VIEW"] },
    { href: "/admin/store/scores", label: t("storeScores"), icon: Trophy, permissions: ["COURSES_VIEW"] },
  ];

  const isAllowed = (item: NavItem) =>
    !item.permissions || canAny(item.permissions);
  const isActive = (href: string) =>
    isAdminRouteActive(pathname, href, [...mainItems, ...courseItems, ...storeItems].map((item) => item.href));
  const closeMobile = () => setOpen(false);

  const changeLocale = () => {
    const nextLocale = locale === "ar" ? "en" : "ar";
    setPendingAction("locale");
    startTransition(async () => {
      await updateAdminPreference("locale", nextLocale);
      setPendingAction(null);
      router.refresh();
    });
  };

  const changeTheme = () => {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    setPendingAction("theme");
    startTransition(async () => {
      await updateAdminPreference("theme", nextTheme);
      setPendingAction(null);
    });
  };

  const handleLogout = () => {
    setPendingAction("logout");
    startTransition(async () => {
      await logout();
      navigateAfterSessionChange("/login");
    });
  };

  const courseDisplayName = activeCourse
    ? getCourseDisplayName(activeCourse.shortCode, (key) => courseT(key))
    : null;

  return (
    <>
      <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
        <Link href="/admin" className="flex items-center gap-2 font-black">
          <Image
            src="/brand/logo.svg"
            alt={t("logoAlt")}
            width={76}
            height={34}
            className="h-9 w-auto object-contain dark:hidden"
            priority
          />
          <Image
            src="/brand/logo-white.svg"
            alt=""
            width={76}
            height={34}
            className="hidden h-9 w-auto object-contain dark:block"
            priority
          />
          <span>{t("adminPanel")}</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid size-10 place-items-center rounded-xl border border-border bg-card"
          aria-label={t("openMenu")}
        >
          <Menu className="size-5" />
        </button>
      </div>

      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={closeMobile}
          aria-label={t("closeMenu")}
        />
      )}

      <aside
        className={`fixed inset-y-0 z-50 flex h-dvh w-[min(88vw,280px)] shrink-0 flex-col bg-card shadow-2xl transition-transform duration-200 lg:w-[280px] lg:translate-x-0 lg:shadow-none ${locale === "ar" ? "right-0 border-l" : "left-0 border-r"} ${open ? "translate-x-0" : locale === "ar" ? "translate-x-full" : "-translate-x-full"}`}
      >
        <div className="flex h-20 items-center justify-between border-b border-border px-5">
          <Link
            href="/admin"
            onClick={closeMobile}
            className="flex items-center gap-3"
          >
            <Image
              src="/brand/logo.svg"
              alt={t("logoAlt")}
              width={82}
              height={38}
              className="h-10 w-auto object-contain dark:hidden"
              priority
            />
            <Image
              src="/brand/logo-white.svg"
              alt=""
              width={82}
              height={38}
              className="hidden h-10 w-auto object-contain dark:block"
              priority
            />
            <span className="text-sm font-black text-foreground">
              {t("adminPanel")}
            </span>
          </Link>
          <button
            type="button"
            onClick={closeMobile}
            className="grid size-9 place-items-center rounded-xl hover:bg-muted lg:hidden"
            aria-label={t("closeMenu")}
          >
            <X className="size-5" />
          </button>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-4"
          aria-label={t("navLabel")}
        >
          {activeCourse ? (
            <>
              <Link
                href="/admin/content"
                onClick={closeMobile}
                className="mb-4 flex items-center gap-3 rounded-2xl border border-brand/20 bg-brand/5 p-3 text-brand transition hover:bg-brand/10"
              >
                <ArrowRight className="size-5 shrink-0 rtl:rotate-0 ltr:rotate-180" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold">{t("back")}</span>
                  <span className="block truncate text-sm font-black">
                    {courseDisplayName}
                  </span>
                </span>
              </Link>
              <div className="space-y-1">
                {courseItems.filter(isAllowed).map((item) => (
                  <SidebarLink
                    key={item.href}
                    item={item}
                    active={isActive(item.href)}
                    onClick={closeMobile}
                  />
                ))}
              </div>
            </>
          ) : (pathname === "/admin/store" || pathname.startsWith("/admin/store/")) ? (
            <>
              <Link href="/admin" onClick={closeMobile} className="mb-4 flex items-center gap-3 rounded-2xl border border-brand/20 bg-brand/5 p-3 text-brand transition hover:bg-brand/10"><ArrowRight className="size-5 shrink-0 rtl:rotate-0 ltr:rotate-180"/><span className="min-w-0"><span className="block text-xs font-bold">{t("back")}</span><span className="block truncate text-sm font-black">{t("storeManagement")}</span></span></Link>
              <div className="space-y-1">{storeItems.filter(isAllowed).map(item=><SidebarLink key={item.href} item={item} active={isActive(item.href)} onClick={closeMobile}/>)}</div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                {mainItems.filter(isAllowed).map((item) => (
                  <SidebarLink
                    key={item.href}
                    item={item}
                    active={isActive(item.href)}
                    onClick={closeMobile}
                  />
                ))}
              </div>

              {canAny(["COURSES_VIEW"]) && <div className="mt-5 border-t border-border pt-4"><SidebarLink item={{href:"/admin/store",label:t("storeManagement"),icon:Store,permissions:["COURSES_VIEW"]}} active={false} onClick={closeMobile}/></div>}

              {canAny(["COURSES_VIEW"]) && (
                <div className="mt-5 border-t border-border pt-5">
                  <button type="button" onClick={() => { const nextOpen = !coursesOpen; setCoursesOpen(nextOpen); if (nextOpen && !coursesLoaded) void loadCourses(false); }} className="mb-2 flex w-full items-center justify-between px-3 py-2 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                    {t("courses")}<ChevronLeft className={`size-4 transition-transform ${coursesOpen ? "-rotate-90" : ""}`} />
                  </button>
                  {coursesOpen && <>
                  <div className="space-y-1">
                    {courses.map((course) => {
                      const name = getCourseDisplayName(
                        course.shortCode,
                        (key) => courseT(key),
                      );
                      return (
                        <Link
                          key={course.id}
                          href={`/admin/courses/${course.id}/stats`}
                          onClick={closeMobile}
                          title={name}
                          className="group flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground transition hover:bg-muted"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block whitespace-normal break-words text-xs font-bold leading-5">
                              {name}
                            </span>
                          </span>
                          <ChevronLeft className="mt-1 size-4 shrink-0 text-muted-foreground rtl:rotate-0 ltr:rotate-180" />
                        </Link>
                      );
                    })}
                  </div>
                  {coursesLoading && <p className="px-3 py-3 text-xs text-muted-foreground">{t("loadingCourses")}</p>}
                  {!coursesLoading && coursesLoaded && !courses.length && <p className="px-3 py-3 text-xs text-muted-foreground">{t("noCourses")}</p>}
                  {!coursesLoading && courseCursor && <button type="button" onClick={() => void loadCourses(true)} className="mt-2 w-full rounded-xl px-3 py-2 text-start text-xs font-bold text-brand hover:bg-muted">{t("loadMoreCourses")}</button>}
                  </>}
                </div>
              )}
            </>
          )}
        </nav>

        <div className="border-t border-border p-3">
          <div className="rounded-2xl bg-muted/50 p-3">
            <p className="truncate text-sm font-black text-foreground">
              {[user.firstName, user.lastName].filter(Boolean).join(" ") ||
                t("adminPanel")}
            </p>
            <div className="mt-3 grid grid-cols-4 gap-1">
              <Link
                href="/"
                className="grid size-9 place-items-center rounded-lg hover:bg-background"
                title={t("backToHome")}
              >
                <Home className="size-4" />
              </Link>
              <button
                type="button"
                onClick={changeTheme}
                disabled={pending || !themeMounted}
                className="grid size-9 place-items-center rounded-lg hover:bg-background"
                title={t("appearance")}
              >
                {pendingAction === "theme" ? (
                  <BrandLoader className="h-4 w-auto" />
                ) : themeMounted && resolvedTheme === "dark" ? (
                  <Sun className="size-4" />
                ) : (
                  <Moon className="size-4" />
                )}
              </button>
              <button
                type="button"
                onClick={changeLocale}
                disabled={pending}
                className="grid size-9 place-items-center rounded-lg hover:bg-background"
                title={t("language")}
              >
                {pendingAction === "locale" ? (
                  <BrandLoader className="h-4 w-auto" />
                ) : (
                  <Languages className="size-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={pending}
                className="grid size-9 place-items-center rounded-lg text-destructive hover:bg-destructive/10"
                title={t("logout")}
              >
                {pendingAction === "logout" ? (
                  <BrandLoader className="h-4 w-auto" />
                ) : (
                  <LogOut className="size-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

function SidebarLink({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition ${active ? "bg-brand text-white shadow-sm shadow-brand/20" : "text-foreground hover:bg-muted"}`}
    >
      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}
