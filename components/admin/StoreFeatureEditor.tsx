"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";

type Feature = { id: string; ar: string; en: string };
export function StoreFeatureEditor({ initial }: { initial: Array<{ labelAr: string; labelEn: string }> }) {
  const t = useTranslations("AdminStoreProductEditor");
  const [features, setFeatures] = useState<Feature[]>(initial.map((feature, index) => ({ id: `saved-${index}`, ar: feature.labelAr, en: feature.labelEn })));
  const update = (id: string, value: Partial<Feature>) => setFeatures((current) => current.map((feature) => feature.id === id ? { ...feature, ...value } : feature));
  return <section className="grid gap-3 sm:col-span-2"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-black">{t("featuresHeading")}</h3><p className="mt-1 text-xs text-muted-foreground">{t("featuresHint")}</p></div><Button type="button" variant="outline" size="sm" disabled={features.length >= 20} onClick={() => setFeatures((current) => [...current, { id: crypto.randomUUID(), ar: "", en: "" }])}><Plus className="size-4"/>{t("addFeature")}</Button></div>
    {features.map((feature) => <div key={feature.id} className="grid items-end gap-3 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_auto]"><label className="grid gap-2 text-xs font-bold text-muted-foreground">{t("featureAr")}<Input name="featuresAr" value={feature.ar} onChange={(event) => update(feature.id, { ar: event.target.value })} maxLength={180} required/></label><label className="grid gap-2 text-xs font-bold text-muted-foreground">{t("featureEn")}<Input name="featuresEn" value={feature.en} onChange={(event) => update(feature.id, { en: event.target.value })} maxLength={180} dir="ltr" required/></label><Button type="button" variant="outline" color="destructive" size="icon-sm" aria-label={t("deleteFeature")} onClick={() => setFeatures((current) => current.filter((item) => item.id !== feature.id))}><Trash2 className="size-4"/></Button></div>)}
  </section>;
}
