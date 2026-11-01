"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { upsertPendingStudent } from "@/actions/admin/access/write";
import { PhoneField } from "@/components/admin/PhoneField";
import { Button } from "@/components/ui/Button";
import type { SupportedPhoneCountry } from "@/lib/phone";

type Content = { id: string; shortCode: string; label: string };
type Student = { phone: string; firstName: string | null; lastName: string | null; selectedCodes: string[]; country: SupportedPhoneCountry; localNumber: string };
type Copy = { firstName: string; lastName: string; phone: string; country: string; allowedContent: string; save: string; unknownCourse: string; success: string; errors: Record<string, string> };

export function PendingStudentFormClient({ contents, student, copy }: { contents: Content[]; student?: Student; copy: Copy }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      setError(null);
      startTransition(async () => {
        const result = await upsertPendingStudent(data);
        if (result.ok) {
          router.refresh();
          form.closest("dialog")?.close();
        } else {
          setError(copy.errors[result.error ?? "FAILED"] ?? copy.errors.FAILED);
        }
      });
    }}>
      {student && <input type="hidden" name="originalPhone" value={student.phone} />}
      <label className="grid gap-2 text-sm font-bold">{copy.firstName}<input name="firstName" required maxLength={80} defaultValue={student?.firstName ?? ""} /></label>
      <label className="grid gap-2 text-sm font-bold">{copy.lastName}<input name="lastName" maxLength={80} defaultValue={student?.lastName ?? ""} /></label>
      <PhoneField id={student ? `pending-phone-${student.phone}` : "pending-phone-new"} label={copy.phone} countryLabel={copy.country} className="sm:col-span-2" defaultCountry={student?.country} defaultValue={student?.localNumber} />
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-bold">{copy.allowedContent}</legend>
        <div className="grid gap-2 rounded-2xl border border-border bg-muted/30 p-3 sm:grid-cols-2">
          {contents.map((content) => <label key={content.id} className="flex cursor-pointer items-center gap-2 rounded-xl bg-background p-3 text-sm font-bold"><input type="checkbox" name="courseIds" value={content.id} defaultChecked={student?.selectedCodes.includes(content.shortCode)} className="size-4 accent-brand" /><span>{content.label || copy.unknownCourse}</span></label>)}
        </div>
      </fieldset>
      {error && <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive">{error}</p>}
      <Button type="submit" color="brand" disabled={pending} className="sm:col-span-2">{copy.save}</Button>
    </form>
  );
}
