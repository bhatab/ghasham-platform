"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createAppNotification, type CreateNotificationResult } from "@/actions/admin/notifications";
import { AdminScheduleField } from "@/components/admin/AdminScheduleField";
import { AdminSelectField } from "@/components/admin/AdminSelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/Input";
import StableButtonContent from "@/components/ui/StableButtonContent";
import { Textarea } from "@/components/ui/Textarea";

type Recipient = { id: string; name: string };
const label = "grid gap-2 text-sm font-bold";

export function AdminNotificationForm({ recipients, activeStudentCount }: { recipients: Recipient[]; activeStudentCount: number }) {
  const t = useTranslations("AdminNotifications");
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CreateNotificationResult | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !event.currentTarget.reportValidity()) return;
    const data = new FormData(event.currentTarget);
    setResult(null);
    startTransition(async () => {
      try {
        const response = await createAppNotification(data);
        setResult(response);
        if (response.ok) {
          setFormKey((value) => value + 1);
          router.refresh();
        }
      } catch {
        setResult({ ok: false, error: "SAVE_FAILED" });
      }
    });
  };

  const message = result?.ok
    ? result.mode === "scheduled" ? t("savedScheduled") : t("savedImmediate")
    : result?.error === "INVALID_SCHEDULE" ? t("invalidSchedule")
      : result?.error === "PAST_SCHEDULE" ? t("pastSchedule")
        : result?.error === "INVALID_TARGET" ? t("invalidTarget")
          : result?.error === "INVALID_CONTENT" ? t("invalidContent")
            : result ? t("saveFailed") : "";

  return <div className="grid gap-4">
    <form key={formKey} onSubmit={submit} aria-busy={pending} className="grid gap-4 sm:grid-cols-2">
      <label className={label}>{t("titleAr")}<Input name="titleAr" required maxLength={180} disabled={pending} /></label>
      <label className={label}>{t("titleEn")}<Input name="titleEn" required maxLength={180} dir="ltr" disabled={pending} /></label>
      <label className={`${label} sm:col-span-2`}>{t("bodyAr")}<Textarea name="bodyAr" required maxLength={5000} rows={4} disabled={pending} /></label>
      <label className={`${label} sm:col-span-2`}>{t("bodyEn")}<Textarea name="bodyEn" required maxLength={5000} rows={4} dir="ltr" disabled={pending} /></label>
      <AdminSelectField name="targetUserId" label={t("recipient")} defaultValue="all" options={[{ value: "all", label: `${t("allStudents")} (${activeStudentCount})` }, ...recipients.map((user) => ({ value: user.id, label: user.name }))]} disabled={pending} className="sm:col-span-2" />
      <AdminScheduleField />
      <Button type="submit" color="brand" disabled={pending} className="sm:col-span-2"><StableButtonContent loading={pending}>{t("send")}</StableButtonContent></Button>
      {pending && <p role="status" className="sm:col-span-2 text-sm font-bold text-muted-foreground">{t("saving")}</p>}
    </form>
    {message && <p role={result?.ok ? "status" : "alert"} className={`rounded-xl border px-4 py-3 text-sm font-bold ${result?.ok ? "border-success/25 bg-success/5 text-success" : "border-destructive/25 bg-destructive/5 text-destructive"}`}>{message}</p>}
  </div>;
}
