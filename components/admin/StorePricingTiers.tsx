"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";

type CourseOption = { id: string; name: string };
type Tier = { id: string; courseId: string; price: string; compareAt: string };
export function StorePricingTiers({ courses, initial }: { courses: CourseOption[]; initial: Array<{ audienceCourseId: string; priceHalalas: number; compareAtHalalas: number | null }> }) {
  const t = useTranslations("AdminStore");
  const [tiers, setTiers] = useState<Tier[]>(initial.map((tier, index) => ({ id: `saved-${index}`, courseId: tier.audienceCourseId, price: (tier.priceHalalas / 100).toFixed(2), compareAt: tier.compareAtHalalas ? (tier.compareAtHalalas / 100).toFixed(2) : "" })));
  const add = () => {
    const next = courses.find((course) => !tiers.some((tier) => tier.courseId === course.id));
    if (next) setTiers((current) => [...current, { id: crypto.randomUUID(), courseId: next.id, price: "", compareAt: "" }]);
  };
  const update = (id: string, patch: Partial<Tier>) => setTiers((current) => current.map((tier) => tier.id === id ? { ...tier, ...patch } : tier));
  return <section className="grid gap-3 rounded-xl border border-border p-4 sm:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-black">{t("tierHeading")}</h3><p className="mt-1 text-xs text-muted-foreground">{t("tierHint")}</p></div><Button type="button" variant="outline" size="sm" disabled={tiers.length >= courses.length} onClick={add}><Plus className="size-4"/>{t("addTier")}</Button></div>
    {tiers.map((tier) => <div key={tier.id} className="grid items-end gap-3 rounded-xl bg-muted/20 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <AdminSelectField name="tierCourseId" label={t("audience")} defaultValue={tier.courseId} onValueChange={(courseId) => update(tier.id, { courseId })} options={courses.filter((course) => course.id === tier.courseId || !tiers.some((other) => other.courseId === course.id)).map((course) => ({ value: course.id, label: course.name }))} />
      <label className="grid gap-2 text-xs font-bold text-muted-foreground">{t("price")}<Input name="tierPrice" type="number" min="0" step="0.01" required value={tier.price} onChange={(event) => update(tier.id, { price: event.target.value })} dir="ltr"/></label>
      <label className="grid gap-2 text-xs font-bold text-muted-foreground">{t("compareAt")}<Input name="tierCompareAtPrice" type="number" min="0" step="0.01" value={tier.compareAt} onChange={(event) => update(tier.id, { compareAt: event.target.value })} dir="ltr"/></label>
      <Button type="button" variant="outline" color="destructive" size="icon-sm" aria-label={t("deleteTier")} onClick={() => setTiers((current) => current.filter((item) => item.id !== tier.id))}><Trash2 className="size-4"/></Button>
    </div>)}
  </section>;
}
