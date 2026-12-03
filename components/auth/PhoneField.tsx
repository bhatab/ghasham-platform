"use client";

import type { ChangeEvent } from "react";

import SelectMenu from "@/components/ui/SelectMenu";
import { normalizePhoneDigits } from "@/lib/phone-digits";

export type PhoneCountry = "SA" | "AE" | "KW" | "BH" | "OM" | "QA";

const dialCodes: Record<PhoneCountry, string> = {
  SA: "+966",
  AE: "+971",
  KW: "+965",
  BH: "+973",
  OM: "+968",
  QA: "+974",
};

export function toInternationalPhone(country: PhoneCountry, localNumber: string) {
  const digits = localNumber.replace(/\D/g, "").replace(/^0+/, "");
  return `${dialCodes[country]}${digits}`;
}

export function getPhoneParts(phone: string): { country: PhoneCountry; localNumber: string } {
  const match = (Object.entries(dialCodes) as Array<[PhoneCountry, string]>).sort((a, b) => b[1].length - a[1].length).find(([, prefix]) => phone.startsWith(prefix));
  return match ? { country: match[0], localNumber: phone.slice(match[1].length) } : { country: "SA", localNumber: phone.replace(/^\+/, "") };
}

interface PhoneFieldProps {
  id: string;
  label: string;
  countryLabel: string;
  placeholder?: string;
  country: PhoneCountry;
  value: string;
  onCountryChange: (country: PhoneCountry) => void;
  onChange: (value: string) => void;
  disabled?: boolean;
  name?: string;
}

export function PhoneField({
  id,
  label,
  countryLabel,
  placeholder = "500000000",
  country,
  value,
  onCountryChange,
  onChange,
  disabled = false,
  name,
}: PhoneFieldProps) {
  const handleNumberChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(normalizePhoneDigits(event.target.value));
  };
  const countryOptions = (Object.keys(dialCodes) as PhoneCountry[]).map((code) => ({
    value: code,
    label: dialCodes[code],
    dir: "ltr" as const,
  }));

  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-bold text-foreground">{label}</legend>
      <div dir="ltr" className="auth-phone-field">
        <label className="sr-only" htmlFor={`${id}-country`}>{countryLabel}</label>
        <div className="min-w-0 bg-muted/40">
          <SelectMenu
            id={`${id}-country`}
            value={country}
            onValueChange={onCountryChange}
            options={countryOptions}
            disabled={disabled}
            ariaLabel={countryLabel}
            className="h-12 w-full min-w-0 rounded-none border-0 bg-transparent px-2 text-sm font-bold shadow-none hover:bg-transparent focus-visible:ring-0"
          />
        </div>
        <input
          id={id}
          type="tel"
          name={name ? `${name}Local` : id}
          inputMode="numeric"
          autoComplete="tel"
          value={value}
          onChange={handleNumberChange}
          placeholder={placeholder}
          required
          disabled={disabled}
          minLength={8}
          maxLength={10}
          pattern="[0-9]{8,10}"
          className="min-w-0 px-3 text-start text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
        />
        {name && <input type="hidden" name={name} value={toInternationalPhone(country, value)} />}
      </div>
    </fieldset>
  );
}
