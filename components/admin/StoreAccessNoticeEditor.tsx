"use client";

import { useState } from "react";
import SelectMenu from "@/components/ui/SelectMenu";
import { AdminDateField } from "@/components/admin/AdminDateField";
import { useLocale, useTranslations } from "next-intl";

type Mode = "OPEN" | "DATE" | "NEXT_COURSE";


export function StoreAccessNoticeEditor({ initialMode, initialDate }: { initialMode: Mode; initialDate: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const t = useTranslations("AdminStore");
  const locale = useLocale();
  const options: Array<{value: Mode; label: string}> = ["OPEN", "DATE", "NEXT_COURSE"].map((value) => ({ value: value as Mode, label: t(`access${value}`) }));
  return <section className="grid gap-3 rounded-xl border border-border p-4 sm:col-span-2">
    <div><h3 className="text-sm font-black">{t("accessHeading")}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{t("accessHint")}</p></div>
    <label className="grid gap-2 text-xs font-bold text-muted-foreground">{t("accessMode")}<SelectMenu value={mode} onValueChange={(value) => setMode(value as Mode)} options={options} ariaLabel={t("accessMode")}/></label>
    <input type="hidden" name="accessEndMode" value={mode}/>
    <div className="grid gap-3 sm:grid-cols-2">
      {mode === "DATE" && <AdminDateField name="accessEndDate" label={t("accessDate")} required defaultValue={initialDate} locale={locale}/>}
      {mode !== "DATE" && <input type="hidden" name="accessEndDate" value=""/>}
      <input type="hidden" name="accessCanBeExtended" value="off" />
    </div>
  </section>;
}
