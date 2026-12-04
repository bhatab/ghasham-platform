import { getTranslations } from "next-intl/server";
import { saveFeatureFlag } from "@/actions/admin/feature-flags";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { requireAdminUser } from "@/lib/admin";
import { FEATURE_FLAG_CATALOG } from "@/lib/feature-flag-catalog";
import prisma from "@/lib/prisma";
import { getAdminMetadata } from "@/lib/seo";
export async function generateMetadata() { return getAdminMetadata("settingsTitle"); }
export default async function AdminFeatureFlagsPage() {
 const {user,permissions}=await requireAdminUser({anyOf:["SETTINGS_VIEW","SETTINGS_EDIT"]});
 const [t,stored]=await Promise.all([getTranslations("Admin"),prisma.featureFlag.findMany({where:{key:{in:FEATURE_FLAG_CATALOG.map(f=>f.key)}},select:{key:true,status:true,betaPercent:true,variantAPercent:true}})]);
 const flags=new Map(stored.map(f=>[f.key,f]));const canEdit=user.isAdmin||permissions.can("SETTINGS_EDIT");
 const labels={status:t("flagStatus"),off:t("flagOff"),on:t("flagOn"),beta:t("flagBeta"),betaPercent:t("betaPercent"),variantAPercent:t("variantAPercent")};
 return <div className="space-y-6"><PageHeader title={t("featureFlagsTitle")} description="تحكم بالمزايا المتاحة للطلاب. الإيقاف يخفي الميزة، والتجربة تحدد نسبة الطلاب الذين تظهر لهم."/><div className="grid gap-4 md:grid-cols-2">
 {FEATURE_FLAG_CATALOG.map(feature=>{const saved=flags.get(feature.key);return <form action={saveFeatureFlag} key={feature.key} className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm"><input type="hidden" name="key" value={feature.key}/><input type="hidden" name="name" value={feature.name}/><input type="hidden" name="description" value={feature.description}/><div><h2 className="font-black">{feature.name}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{feature.description}</p></div><label className="grid gap-2 text-sm font-bold">{labels.status}<select name="status" defaultValue={saved?.status??"ON"} disabled={!canEdit} className="min-h-11 rounded-xl border border-border bg-background px-3"><option value="OFF">{labels.off}</option><option value="ON">{labels.on}</option><option value="BETA">{labels.beta}</option></select></label><div className="grid grid-cols-2 gap-3"><label className="grid gap-2 text-xs font-bold text-muted-foreground">{labels.betaPercent}<input type="number" name="betaPercent" min={0} max={100} defaultValue={saved?.betaPercent??100} disabled={!canEdit} className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"/></label><label className="grid gap-2 text-xs font-bold text-muted-foreground">{labels.variantAPercent}<input type="number" name="variantAPercent" min={0} max={100} defaultValue={saved?.variantAPercent??50} disabled={!canEdit} className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"/></label></div>{canEdit&&<Button type="submit" variant="outline" className="w-fit">{t("saveFeatureFlag")}</Button>}</form>})}
 </div></div>;
}
