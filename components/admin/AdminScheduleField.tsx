"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { AdminDateField } from "@/components/admin/AdminDateField";
import { AdminSelectField } from "@/components/admin/AdminSelectField";

const twoDigits = (value: number) => String(value).padStart(2, "0");
const hours = Array.from({ length: 24 }, (_, value) => ({ value: twoDigits(value), label: twoDigits(value) }));
const minutes = Array.from({ length: 60 }, (_, value) => ({ value: twoDigits(value), label: twoDigits(value) }));

export function AdminScheduleField() {
  const t = useTranslations("AdminNotifications");
  const locale = useLocale();
  const [date, setDate] = useState("");

  return <fieldset className="grid gap-3 rounded-xl border border-border p-4 sm:col-span-2">
    <legend className="px-1 text-sm font-black">{t("schedule")}</legend>
    <p className="text-xs text-muted-foreground">{t("scheduleHint")}</p>
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]">
      <AdminDateField name="scheduleDate" label={t("scheduleDate")} locale={locale} onValueChange={setDate} />
      {date && <>
        <AdminSelectField name="scheduleHour" label={t("scheduleHour")} defaultValue="09" options={hours} />
        <AdminSelectField name="scheduleMinute" label={t("scheduleMinute")} defaultValue="00" options={minutes} />
      </>}
    </div>
    <p className="text-xs font-bold text-brand">{t("riyadhTime")}</p>
  </fieldset>;
}
