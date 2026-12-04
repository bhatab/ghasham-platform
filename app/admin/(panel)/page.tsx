import Link from "next/link";
import { Activity, BookOpen, CircleDollarSign, GraduationCap, ReceiptText, Users, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { PageHeader } from "@/components/admin/PageHeader";
import { requireAdminUser } from "@/lib/admin";
import { getAdminMetadata } from "@/lib/seo";
import { getCourseDisplayName } from "@/lib/course-code";
import prisma from "@/lib/prisma";

export async function generateMetadata() { return getAdminMetadata("dashboardTitle"); }
const money = (amount: number) => new Intl.NumberFormat("ar-SA", { style: "currency", currency: "SAR", maximumFractionDigits: 0 }).format(amount / 100);

export default async function AdminDashboardPage() {
  const { user, permissions } = await requireAdminUser();
  const t = await getTranslations("Admin");
  const now = new Date();
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000);
  const courseScope: Prisma.AvailableCoursesWhereInput = user.isAdmin ? {} : { activatedCourses: { some: { userId: user.id, isActive: true } } };
  const studentScope: Prisma.UserWhereInput = { isAdmin: false, permissions: "0", ...(user.isAdmin ? {} : { activatedCourses: { some: { course: courseScope, isActive: true } } }) };
  const tasks: Promise<unknown>[] = [
    permissions.can("USERS_VIEW") ? prisma.user.count({ where: { ...studentScope, isActive: true } }) : Promise.resolve(null),
    permissions.can("USERS_VIEW") ? prisma.user.count({ where: { ...studentScope, createdAt: { gte: monthAgo } } }) : Promise.resolve(null),
    permissions.can("COURSES_VIEW") ? prisma.availableCourses.count({ where: { ...courseScope, isActive: true } }) : Promise.resolve(null),
    permissions.can("COURSES_VIEW") ? prisma.activatedCourses.count({ where: { isActive: true, course: courseScope, user: studentScope } }) : Promise.resolve(null),
    permissions.canAny(["BOOKS_VIEW", "FILES_VIEW"]) ? prisma.books.count({ where: { course: courseScope, filePath: { not: null }, curriculumId: { not: null } } }) : Promise.resolve(null),
  ];
  if (user.isAdmin) tasks.push(
    prisma.storeOrder.aggregate({ where: { status: "PAID", paidAt: { gte: monthAgo } }, _sum: { totalHalalas: true }, _count: { id: true } }),
    prisma.storeOrder.count({ where: { status: "PENDING_PAYMENT" } }),
  );
  const values = await Promise.all(tasks);
  const cards: Array<{ label: string; value: string | number; href: string; Icon: LucideIcon }> = [];
  if (values[0] !== null) cards.push({ label: t("dashboardActiveStudents"), value: values[0] as number, href: "/admin/students", Icon: Users });
  if (values[1] !== null) cards.push({ label: t("dashboardNewStudents"), value: values[1] as number, href: "/admin/students", Icon: Activity });
  if (values[2] !== null) cards.push({ label: t("dashboardActiveCourses"), value: values[2] as number, href: "/admin/content", Icon: GraduationCap });
  if (values[3] !== null) cards.push({ label: t("dashboardCourseActivations"), value: values[3] as number, href: "/admin/content", Icon: BookOpen });
  if (values[4] !== null) cards.push({ label: t("dashboardUploadedBooks"), value: values[4] as number, href: "/admin/content", Icon: BookOpen });
  if (user.isAdmin) {
    cards.push({ label: t("dashboardRevenue30d"), value: money((values[5] as { _sum: { totalHalalas: number | null } })._sum.totalHalalas ?? 0), href: "/admin/store/orders", Icon: CircleDollarSign });
    cards.push({ label: t("dashboardPendingOrders"), value: values[6] as number, href: "/admin/store/orders", Icon: ReceiptText });
  }
  const courseQuery = permissions.can("COURSES_VIEW") ? prisma.availableCourses.findMany({ where: courseScope, orderBy: [{ isActive: "desc" }, { endingDate: "desc" }], take: 5, select: { id: true, shortCode: true, isActive: true, startingDate: true, endingDate: true, _count: { select: { activatedCourses: { where: { isActive: true } } } } } }) : Promise.resolve([]);
  const recentOrdersQuery = user.isAdmin ? prisma.storeOrder.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { invoiceNumber: true, productTitle: true, totalHalalas: true, status: true, createdAt: true } }) : Promise.resolve([]);
  const [courseT, courses, recentOrders] = await Promise.all([getTranslations("MyContent"), courseQuery, recentOrdersQuery]);
  return <div className="space-y-6"><PageHeader title={t("dashboardTitle")} description={t("dashboardWelcome", { name: user.firstName || "" })}/>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, href, Icon })=><Link key={label} href={href} className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold text-muted-foreground">{label}</p><span className="grid size-10 place-items-center rounded-xl bg-brand/10 text-brand"><Icon className="size-5"/></span></div><p className="mt-4 text-3xl font-black tabular-nums">{value}</p><p className="mt-2 text-xs font-bold text-brand">{t("dashboardOpen")}</p></Link>)}</section>
    <div className="grid gap-5 xl:grid-cols-2"><section className="rounded-2xl border border-border bg-card p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-black">{t("dashboardCoursesTitle")}</h2><p className="mt-1 text-xs text-muted-foreground">{t("dashboardCoursesDescription")}</p></div><Link href="/admin/content" className="text-xs font-bold text-brand">{t("dashboardAll")}</Link></div><div className="divide-y divide-border">{courses.map(course=><Link key={course.id} href={`/admin/courses/${course.id}/stats`} className="flex items-center justify-between gap-3 py-3"><div><p className="font-bold">{getCourseDisplayName(course.shortCode,(key)=>courseT(key))}</p><p className="mt-1 text-xs text-muted-foreground">{course.startingDate.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn")} – {course.endingDate.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn")}</p></div><span className="text-sm font-black tabular-nums">{course._count.activatedCourses}</span></Link>)}{!courses.length&&<p className="py-8 text-center text-sm text-muted-foreground">{t("dashboardNoCourses")}</p>}</div></section>
      {user.isAdmin&&<section className="rounded-2xl border border-border bg-card p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-black">{t("dashboardRecentOrders")}</h2><p className="mt-1 text-xs text-muted-foreground">{t("dashboardLastFive")}</p></div><Link href="/admin/store/orders" className="text-xs font-bold text-brand">{t("dashboardAll")}</Link></div><div className="divide-y divide-border">{recentOrders.map(order=><div key={order.invoiceNumber} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate font-bold">{order.productTitle}</p><p dir="ltr" className="mt-1 text-start text-xs text-muted-foreground">{order.invoiceNumber} · {order.createdAt.toLocaleDateString("ar-SA")}</p></div><div className="shrink-0 text-end"><p className="font-black">{money(order.totalHalalas)}</p><p className="mt-1 text-xs text-muted-foreground">{order.status}</p></div></div>)}{!recentOrders.length&&<p className="py-8 text-center text-sm text-muted-foreground">{t("dashboardNoOrders")}</p>}</div></section>}</div>
  </div>;
}
