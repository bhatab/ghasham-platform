import { Bell, Plus } from "lucide-react";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminNotificationForm } from "@/components/admin/AdminNotificationForm";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";

export async function generateMetadata() { return getAdminMetadata("notifications"); }
type Params = { q?: string; status?: string };
export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{ q = "", status = "all" }, t, locale, users, activeStudentCount, scheduledCount, recent] = await Promise.all([
    searchParams,
    getTranslations("AdminNotifications"),
    getLocale(),
    prisma.user.findMany({ where: { isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], take: 1000, select: { id: true, firstName: true, lastName: true, phone: true } }),
    prisma.user.count({ where: { isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null } }),
    prisma.appNotification.count({ where: { sentAt: null, scheduledAt: { gt: new Date() } } }),
    prisma.appNotification.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { id: true, titleAr: true, titleEn: true, bodyAr: true, bodyEn: true, targetUserId: true, scheduledAt: true, sentAt: true, _count: { select: { recipients: true } } } }),
  ]);
  const pushCounts = recent.length ? await prisma.notificationRecipient.groupBy({ by: ["notificationId"], where: { notificationId: { in: recent.map((item) => item.id) }, pushSentAt: { not: null } }, _count: { _all: true } }) : [];
  const pushCountById = new Map(pushCounts.map((row) => [row.notificationId, row._count._all]));
  const userMap = new Map(users.map((user) => [user.id, user]));
  const normalized = q.trim().toLocaleLowerCase().slice(0, 80);
  const filtered = recent.filter((item) => {
    const target = item.targetUserId ? userMap.get(item.targetUserId) : null;
    const matches = !normalized || [item.titleAr, item.titleEn, item.bodyAr, item.bodyEn, target?.firstName, target?.lastName, target?.phone].some((value) => value?.toLocaleLowerCase().includes(normalized));
    const stage = item.sentAt ? "sent" : item.scheduledAt > new Date() ? "scheduled" : "pending";
    return matches && (status === "all" || status === stage);
  });
  const date = (value: Date) => new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(value);
  return <div className="space-y-6">
    <PageHeader title={t("title")} description={t("description")} actions={<AdminModal title={t("new")} size="lg" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4" />{t("new")}</Button>}><AdminNotificationForm activeStudentCount={activeStudentCount} recipients={users.map((user) => ({ id: user.id, name: `${[user.firstName, user.lastName].filter(Boolean).join(" ") || user.phone} · ${user.phone}` }))} /></AdminModal>} />
    <section className="grid gap-3 sm:grid-cols-3">{[[t("activeStudents"), activeStudentCount], [t("scheduledCount"), scheduledCount], [t("recentCount"), recent.length]].map(([title, value]) => <article key={title} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs font-bold text-muted-foreground">{title}</p><p className="mt-2 text-2xl font-black tabular-nums">{value}</p></article>)}</section>
    <AdminListFilters query={q} placeholder={t("search")} filters={[{ name: "status", label: t("status"), value: status, options: [{ value: "all", label: t("allStatuses") }, { value: "pending", label: t("pendingDispatch") }, { value: "scheduled", label: t("scheduled") }, { value: "sent", label: t("sentInApp") }] }]} />
    <section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-3 md:grid"><span>{t("notification")}</span><span>{t("recipient")}</span><span>{t("schedule")}</span><span>{t("status")}</span></div><div className="admin-data-table-body divide-y divide-border">{filtered.map((item) => {
      const target = item.targetUserId ? userMap.get(item.targetUserId) : null;
      const pushCount = pushCountById.get(item.id) ?? 0;
      return <article key={item.id} className="admin-data-table-row grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-4 md:items-center"><div data-label={t("notification")} className="min-w-0"><p className="font-black">{locale === "ar" ? item.titleAr : item.titleEn}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{locale === "ar" ? item.bodyAr : item.bodyEn}</p></div><div data-label={t("recipient")} className="text-sm">{target ? `${target.firstName ?? ""} ${target.lastName ?? ""} · ${target.phone}` : item.targetUserId ? t("oneStudent") : t("allStudents")}<p className="text-xs text-muted-foreground">{t("recipientCount", { count: item._count.recipients })}</p></div><p data-label={t("schedule")} className="text-sm">{date(item.scheduledAt)} · {t("riyadhTime")}</p><div data-label={t("status")} className="flex flex-wrap gap-1.5"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${item.sentAt ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700"}`}><Bell className="size-3" />{item.sentAt ? t("sentInAppCount", { count: item._count.recipients }) : item.scheduledAt <= new Date() ? t("pendingDispatch") : t("scheduled")}</span>{item.sentAt && <span className="inline-flex items-center rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{pushCount ? t("browserPushCount", { sent: pushCount, total: item._count.recipients }) : t("browserPushNone")}</span>}</div></article>;
    })}{!filtered.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section>
  </div>;
}
