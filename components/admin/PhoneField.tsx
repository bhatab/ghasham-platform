"use client";

import { useState } from "react";

import SelectMenu from "@/components/ui/SelectMenu";
import { normalizePhoneDigits } from "@/lib/phone-digits";
import type { SupportedPhoneCountry } from "@/lib/phone";
import { cn } from "@/lib/utils";

interface PhoneFieldProps {
  label: string;
  countryLabel: string;
  id: string;
  required?: boolean;
  className?: string;
  defaultCountry?: SupportedPhoneCountry;
  defaultValue?: string;
}

const COUNTRY_OPTIONS: Array<{ value: SupportedPhoneCountry; label: string }> = [
  { value: "SA", label: "SA · +966" },
  { value: "AE", label: "AE · +971" },
  { value: "KW", label: "KW · +965" },
  { value: "BH", label: "BH · +973" },
  { value: "OM", label: "OM · +968" },
  { value: "QA", label: "QA · +974" },
];

export function PhoneField({
  label,
  countryLabel,
  id,
  required = true,
  className,
  defaultCountry = "SA",
  defaultValue,
}: PhoneFieldProps) {
  const [country, setCountry] = useState<SupportedPhoneCountry>(defaultCountry);
  const [phone, setPhone] = useState(() => normalizePhoneDigits(defaultValue ?? ""));

  return (
    <fieldset className={cn("grid gap-2", className)}>
      <legend className="text-sm font-bold text-foreground">{label}</legend>
      <input type="hidden" name="phoneCountry" value={country} />
      <div className="grid gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]" dir="ltr">
        <div dir="rtl">
          <SelectMenu
            value={country}
            onValueChange={setCountry}
            options={COUNTRY_OPTIONS}
            className="h-[2.625rem] w-full"
            ariaLabel={countryLabel}
          />
        </div>
        <input
          id={id}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={phone}
          onChange={(event) => setPhone(normalizePhoneDigits(event.target.value))}
          required={required}
          pattern="[0-9]{8,10}"
          placeholder="500000000"
          className="h-[2.625rem] min-w-0 rounded-xl border border-border bg-background px-3 text-start text-sm font-bold text-foreground outline-none transition hover:border-foreground/20 focus:border-brand focus:ring-2 focus:ring-brand/10 placeholder:text-muted-foreground"
        />
      </div>
    </fieldset>
  );
}
