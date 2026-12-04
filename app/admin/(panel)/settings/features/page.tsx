import { Flag, Pencil } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { saveFeatureFlag } from "@/actions/admin/feature-flags";
import { AdminModal } from "@/components/admin/AdminModal";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import { requireAdminUser } from "@/lib/admin";
import { FEATURE_FLAG_CATALOG } from "@/lib/feature-flag-catalog";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("settingsTitle"); }
export default async function AdminFeatureFlagsPage() {
 const {user,permissions}=await requireAdminUser({anyOf:["SETTINGS_VIEW","SETTINGS_EDIT"]});
 const [t,stored]=await Promise.all([getTranslations("Admin"),prisma.featureFlag.findMany({where:{key:{in:FEATURE_FLAG_CATALOG.map(f=>f.key)}},select:{key:true,status:true,betaPercent:true,variantAPercent:true}})]);
 const flags=new Map(stored.map(f=>[f.key,f]));const canEdit=user.isAdmin||permissions.can("SETTINGS_EDIT");
 const statusText=(status:string)=>status==="ON"?t("flagOn"):status==="BETA"?t("flagBeta"):t("flagOff");
 return <div className="space-y-6"><PageHeader title={t("featureFlagsTitle")} description="قائمة بأدوات الطلاب. اعرض الحالة الحالية، ثم عدّل الإطلاق من نافذة مستقلة."/><section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
 {FEATURE_FLAG_CATALOG.map(feature=>{const saved=flags.get(feature.key);const status=saved?.status??"ON";return <article key={feature.key} className="rounded-2xl border border-border bg-card p-5 shadow-sm"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Flag className="size-5"/></span><div className="min-w-0 flex-1"><h2 className="font-black">{feature.name}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{feature.description}</p></div></div><div className="mt-4 flex items-center justify-between gap-3"><span className={`rounded-full px-3 py-1.5 text-xs font-black ${status==="ON"?"bg-success/10 text-success":status==="BETA"?"bg-amber-500/10 text-amber-700":"bg-muted text-muted-foreground"}`}>{statusText(status)}</span>{canEdit&&<AdminModal title={`${t("saveFeatureFlag")}: ${feature.name}`} size="md" trigger={<Button variant="outline" size="sm"><Pencil className="size-4"/>تعديل</Button>}><form action={saveFeatureFlag} className="grid gap-4"><input type="hidden" name="key" value={feature.key}/><input type="hidden" name="name" value={feature.name}/><input type="hidden" name="description" value={feature.description}/><label className="grid gap-2 text-sm font-bold">{t("flagStatus")}<select name="status" defaultValue={status} className="min-h-11 rounded-xl border border-border bg-background px-3"><option value="OFF">{t("flagOff")}</option><option value="ON">{t("flagOn")}</option><option value="BETA">{t("flagBeta")}</option></select></label><label className="grid gap-2 text-sm font-bold">{t("betaPercent")}<Input type="number" name="betaPercent" min={0} max={100} defaultValue={saved?.betaPercent??100}/><span className="text-xs font-normal text-muted-foreground">نسبة الطلاب الذين يشملهم الإطلاق التجريبي.</span></label><label className="grid gap-2 text-sm font-bold">{t("variantAPercent")}<Input type="number" name="variantAPercent" min={0} max={100} defaultValue={saved?.variantAPercent??50}/></label><Button type="submit" color="brand">{t("saveFeatureFlag")}</Button></form></AdminModal>}</div></article>})}
 </section></div>;
}
