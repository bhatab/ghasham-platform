"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { updateStudentDetails } from "@/actions/admin/users/write";
import { PhoneField } from "@/components/admin/PhoneField";
import { Button } from "@/components/ui/Button";
import SelectMenu from "@/components/ui/SelectMenu";
import type { SupportedPhoneCountry } from "@/lib/phone";

type GenderValue = "male" | "female" | "unspecified";
type LocaleValue = "ar" | "en";

export function StudentProfileEditForm({
  student,
  phoneDefaults,
  labels,
}: {
  student: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    gender: string | null;
    preferredLocale: string;
  };
  phoneDefaults: { country: SupportedPhoneCountry; localNumber: string };
  labels: {
    firstName: string;
    lastName: string;
    phone: string;
    country: string;
    gender: string;
    male: string;
    female: string;
    unspecified: string;
    language: string;
    arabic: string;
    english: string;
    save: string;
    saving: string;
    phoneConflict: string;
    updateFailed: string;
  };
}) {
  const initialGender: GenderValue =
    student.gender === "male" || student.gender === "female" ? student.gender : "unspecified";
  const [gender, setGender] = useState<GenderValue>(initialGender);
  const [locale, setLocale] = useState<LocaleValue>(student.preferredLocale === "en" ? "en" : "ar");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError(null);
    startTransition(async () => {
      const result = await updateStudentDetails(formData);
      if (!result.success) {
        setError(result.error === "PHONE_CONFLICT" ? labels.phoneConflict : labels.updateFailed);
        return;
      }
      router.refresh();
      const dialog = form.closest("dialog") as HTMLDialogElement | null;
      dialog?.close();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <input type="hidden" name="userId" value={student.id} />
      <input type="hidden" name="gender" value={gender === "unspecified" ? "" : gender} />
      <input type="hidden" name="preferredLocale" value={locale} />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold text-foreground">
          {labels.firstName}
          <input
            name="firstName"
            defaultValue={student.firstName ?? ""}
            maxLength={80}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10"
          />
        </label>
        <label className="grid gap-2 text-sm font-bold text-foreground">
          {labels.lastName}
          <input
            name="lastName"
            defaultValue={student.lastName ?? ""}
            maxLength={80}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-medium outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10"
          />
        </label>
      </div>

      <PhoneField
        id="admin-student-phone"
        label={labels.phone}
        countryLabel={labels.country}
        defaultCountry={phoneDefaults.country}
        defaultValue={phoneDefaults.localNumber}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold text-foreground">
          {labels.gender}
          <SelectMenu
            value={gender}
            onValueChange={setGender}
            options={[
              { value: "male", label: labels.male },
              { value: "female", label: labels.female },
              { value: "unspecified", label: labels.unspecified },
            ]}
            className="w-full"
            ariaLabel={labels.gender}
          />
        </label>

        <label className="grid gap-2 text-sm font-bold text-foreground">
          {labels.language}
          <SelectMenu
            value={locale}
            onValueChange={setLocale}
            options={[
              { value: "ar", label: labels.arabic },
              { value: "en", label: labels.english },
            ]}
            className="w-full"
            ariaLabel={labels.language}
          />
        </label>
      </div>

      {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-bold text-destructive">{error}</p>}
      <Button type="submit" color="brand" disabled={isPending} className="mt-1 w-full sm:w-auto sm:justify-self-end">
        {isPending ? labels.saving : labels.save}
      </Button>
    </form>
  );
}
