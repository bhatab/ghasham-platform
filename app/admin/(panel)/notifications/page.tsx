import { Bell, Plus } from "lucide-react";
import { createAppNotification } from "@/actions/admin/notifications";
import { AdminListFilters } from "@/components/admin/AdminListFilters";
import { AdminModal } from "@/components/admin/AdminModal";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { AdminValidatedForm } from "@/components/admin/AdminValidatedForm";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getLocale, getTranslations } from "next-intl/server";

export async function generateMetadata() { return getAdminMetadata("notifications"); }
const label = "grid gap-2 text-sm font-bold";
type Params = { q?: string; status?: string };
export default async function AdminNotificationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdminUser({ isRootAdmin: true });
  const [{ q = "", status = "all" }, t, locale, users, recent] = await Promise.all([
    searchParams,
    getTranslations("AdminNotifications"),
    getLocale(),
    prisma.user.findMany({ where: { isActive: true, isAdmin: false, permissions: "0", deletionScheduledFor: null }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], take: 1000, select: { id: true, firstName: true, lastName: true, phone: true } }),
    prisma.appNotification.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { id: true, titleAr: true, titleEn: true, bodyAr: true, bodyEn: true, targetUserId: true, scheduledAt: true, sentAt: true, _count: { select: { recipients: true } } } }),
  ]);
  const userMap = new Map(users.map((user) => [user.id, user]));
  const normalized = q.trim().toLocaleLowerCase().slice(0, 80);
  const filtered = recent.filter((item) => {
    const target = item.targetUserId ? userMap.get(item.targetUserId) : null;
    const matches = !normalized || [item.titleAr, item.titleEn, item.bodyAr, item.bodyEn, target?.firstName, target?.lastName, target?.phone].some((value) => value?.toLocaleLowerCase().includes(normalized));
    return matches && (status === "all" || (status === "sent" ? Boolean(item.sentAt) : !item.sentAt));
  });
  const date = (value: Date) => new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(value);
  return <div className="space-y-6">
    <PageHeader title={t("title")} description={t("description")} actions={<AdminModal title={t("new")} size="lg" autoCloseOnSubmit={false} trigger={<Button color="brand"><Plus className="size-4" />{t("new")}</Button>}><AdminValidatedForm action={createAppNotification} className="grid gap-4 sm:grid-cols-2" successMessage={t("savedSuccessfully")} failureMessage={t("saveFailed")} savingMessage={t("saving")} resetOnSuccess>
      <label className={label}>{t("titleAr")}<Input name="titleAr" required maxLength={180} /></label>
      <label className={label}>{t("titleEn")}<Input name="titleEn" required maxLength={180} dir="ltr" /></label>
      <label className={`${label} sm:col-span-2`}>{t("bodyAr")}<Textarea name="bodyAr" required maxLength={5000} rows={4} /></label>
      <label className={`${label} sm:col-span-2`}>{t("bodyEn")}<Textarea name="bodyEn" required maxLength={5000} rows={4} dir="ltr" /></label>
      <AdminSelectField name="targetUserId" label={t("recipient")} defaultValue="all" options={[{ value: "all", label: `${t("allStudents")} (${users.length})` }, ...users.map((user) => ({ value: user.id, label: `${[user.firstName, user.lastName].filter(Boolean).join(" ") || user.phone} · ${user.phone}` }))]} />
      <label className={label}>{t("schedule")}<Input name="scheduledAt" type="datetime-local" /></label>
      <Button type="submit" color="brand" className="sm:col-span-2">{t("send")}</Button>
    </AdminValidatedForm></AdminModal>} />
    <section className="grid gap-3 sm:grid-cols-3">{[[t("activeStudents"), users.length], [t("scheduledCount"), recent.filter((item) => !item.sentAt).length], [t("recentCount"), recent.length]].map(([title, value]) => <article key={title} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs font-bold text-muted-foreground">{title}</p><p className="mt-2 text-2xl font-black tabular-nums">{value}</p></article>)}</section>
    <AdminListFilters query={q} placeholder={t("search")} filters={[{ name: "status", label: t("status"), value: status, options: [{ value: "all", label: t("allStatuses") }, { value: "sent", label: t("sentInApp") }, { value: "scheduled", label: t("scheduled") }] }]} />
    <section className="admin-data-table"><div className="admin-data-table-header hidden grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-3 md:grid"><span>{t("notification")}</span><span>{t("recipient")}</span><span>{t("schedule")}</span><span>{t("status")}</span></div><div className="admin-data-table-body divide-y divide-border">{filtered.map((item) => {
      const target = item.targetUserId ? userMap.get(item.targetUserId) : null;
      return <article key={item.id} className="admin-data-table-row grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 px-5 py-4 md:items-center"><div data-label={t("notification")} className="min-w-0"><p className="font-black">{locale === "ar" ? item.titleAr : item.titleEn}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{locale === "ar" ? item.bodyAr : item.bodyEn}</p></div><div data-label={t("recipient")} className="text-sm">{target ? `${target.firstName ?? ""} ${target.lastName ?? ""} · ${target.phone}` : t("allStudents")}<p className="text-xs text-muted-foreground">{t("recipientCount", { count: item._count.recipients })}</p></div><p data-label={t("schedule")} className="text-sm">{date(item.scheduledAt)}</p><div data-label={t("status")}><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${item.sentAt ? "bg-success/10 text-success" : "bg-amber-500/10 text-amber-700"}`}><Bell className="size-3" />{item.sentAt ? t("sentInApp") : item.scheduledAt <= new Date() ? t("pendingDispatch") : t("scheduled")}</span></div></article>;
    })}{!filtered.length && <p className="p-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}</div></section>
  </div>;
}
