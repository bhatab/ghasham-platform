import { getTranslations } from "next-intl/server";
import { createAppNotification } from "@/actions/admin/notifications";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";

export async function generateMetadata() {
  const t = await getTranslations("AdminNotifications");
  return { title: t("title") };
}

export default async function AdminNotificationsPage() {
  await requireAdminUser({ isRootAdmin: true });
  const [t, users, recent] = await Promise.all([
    getTranslations("AdminNotifications"),
    prisma.user.findMany({ where: { isActive: true, isAdmin: false }, orderBy: [{ firstName: "asc" }, { lastName: "asc" }], take: 1000, select: { id: true, firstName: true, lastName: true, phone: true } }),
    prisma.appNotification.findMany({ orderBy: { createdAt: "desc" }, take: 30, select: { id: true, titleAr: true, titleEn: true, targetUserId: true, scheduledAt: true, sentAt: true } }),
  ]);
  return <div className="mx-auto max-w-5xl space-y-6"><PageHeader title={t("title")} description={t("description")} /><form action={createAppNotification} className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2"><label className="grid gap-2 text-sm font-bold">{t("titleAr")}<input name="titleAr" required maxLength={180} className="h-11 rounded-xl border border-border bg-background px-3" /></label><label className="grid gap-2 text-sm font-bold">{t("titleEn")}<input name="titleEn" required maxLength={180} className="h-11 rounded-xl border border-border bg-background px-3" /></label><label className="grid gap-2 text-sm font-bold">{t("bodyAr")}<textarea name="bodyAr" required maxLength={5000} rows={3} className="rounded-xl border border-border bg-background p-3" /></label><label className="grid gap-2 text-sm font-bold">{t("bodyEn")}<textarea name="bodyEn" required maxLength={5000} rows={3} className="rounded-xl border border-border bg-background p-3" /></label><label className="grid gap-2 text-sm font-bold">{t("recipient")}<select name="targetUserId" className="h-11 rounded-xl border border-border bg-background px-3"><option value="all">{t("allStudents")}</option>{users.map((user) => <option key={user.id} value={user.id}>{[user.firstName, user.lastName].filter(Boolean).join(" ") || user.phone}</option>)}</select></label><label className="grid gap-2 text-sm font-bold">{t("schedule")}<input name="scheduledAt" type="datetime-local" className="h-11 rounded-xl border border-border bg-background px-3" /></label><div className="sm:col-span-2"><Button type="submit" color="brand">{t("send")}</Button></div></form><section className="rounded-2xl border border-border bg-card p-5"><h2 className="font-black">{t("recent")}</h2><div className="mt-3 divide-y divide-border">{recent.map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-bold">{item.titleAr}</span><span className="text-muted-foreground">{item.sentAt ? t("sent") : t("scheduled")} · {item.scheduledAt.toLocaleString()}</span></div>)}</div></section></div>;
}
