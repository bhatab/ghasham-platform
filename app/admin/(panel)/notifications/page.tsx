import { Bell, Plus } from "lucide-react";
import { createAppNotification } from "@/actions/admin/notifications";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
import { getTranslations } from "next-intl/server";
export async function generateMetadata() { return getAdminMetadata("settingsTitle"); }
const input = "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm";
const label = "grid gap-2 text-sm font-bold";
export default async function AdminNotificationsPage() {
 await requireAdminUser({ isRootAdmin: true });
 const [t, users, recent] = await Promise.all([
  getTranslations("AdminNotifications"),
  prisma.user.findMany({where:{isActive:true,isAdmin:false,permissions:"0",deletionScheduledFor:null},orderBy:[{firstName:"asc"},{lastName:"asc"}],take:1000,select:{id:true,firstName:true,lastName:true,phone:true}}),
  prisma.appNotification.findMany({orderBy:{createdAt:"desc"},take:50,select:{id:true,titleAr:true,titleEn:true,bodyAr:true,targetUserId:true,scheduledAt:true,sentAt:true,_count:{select:{recipients:true}}}}),
 ]);
 const userMap=new Map(users.map(u=>[u.id,u]));
 return <div className="space-y-6"><PageHeader title={t("title")} description={t("description")}/>
  <AdminModal title={t("title")} size="lg" trigger={<Button color="brand"><Plus className="size-4"/>إشعار جديد</Button>}><form action={createAppNotification} className="grid gap-4 sm:grid-cols-2">
   <label className={label}>{t("titleAr")}<input name="titleAr" required maxLength={180} className={input}/></label><label className={label}>{t("titleEn")}<input name="titleEn" required maxLength={180} dir="ltr" className={input}/></label>
   <label className={`${label} sm:col-span-2`}>{t("bodyAr")}<textarea name="bodyAr" required maxLength={5000} rows={4} className={input}/></label><label className={`${label} sm:col-span-2`}>{t("bodyEn")}<textarea name="bodyEn" required maxLength={5000} rows={4} dir="ltr" className={input}/></label>
   <label className={label}>{t("recipient")}<select name="targetUserId" className={input}><option value="all">{t("allStudents")} ({users.length})</option>{users.map(u=><option key={u.id} value={u.id}>{[u.firstName,u.lastName].filter(Boolean).join(" ")||u.phone} · {u.phone}</option>)}</select></label><label className={label}>{t("schedule")}<input name="scheduledAt" type="datetime-local" className={input}/></label><Button type="submit" color="brand" className="sm:col-span-2">{t("send")}</Button>
  </form></AdminModal>
  <section className="grid gap-3 md:grid-cols-2">{recent.map(item=>{const target=item.targetUserId?userMap.get(item.targetUserId):null;return <article key={item.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Bell className="size-5"/></span><div className="min-w-0 flex-1"><h2 className="font-black">{item.titleAr}</h2><p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{item.bodyAr}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${item.sentAt?"bg-success/10 text-success":"bg-amber-500/10 text-amber-700"}`}>{item.sentAt?t("sent"):t("scheduled")}</span></div><div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>{target?`${target.firstName??""} ${target.lastName??""} · ${target.phone}`:t("allStudents")}</span><span>{item._count.recipients} مستلماً</span><span>{item.scheduledAt.toLocaleString("ar-SA",{timeZone:"Asia/Riyadh"})}</span></div></article>})}{recent.length===0&&<p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">لا توجد إشعارات حتى الآن.</p>}</section>
 </div>;
}
