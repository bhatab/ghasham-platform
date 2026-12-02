"use client";

import type { ChangeEvent } from "react";
import Image from "next/image";
import { useLocale } from "next-intl";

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

const countryNames: Record<PhoneCountry, { ar: string; en: string }> = {
  SA: { ar: "السعودية", en: "Saudi Arabia" }, AE: { ar: "الإمارات", en: "United Arab Emirates" },
  KW: { ar: "الكويت", en: "Kuwait" }, BH: { ar: "البحرين", en: "Bahrain" },
  OM: { ar: "عُمان", en: "Oman" }, QA: { ar: "قطر", en: "Qatar" },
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
  const locale = useLocale();
  const handleNumberChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(normalizePhoneDigits(event.target.value));
  };

  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-bold text-foreground">{label}</legend>
      <div dir="ltr" className="auth-phone-field">
        <label className="sr-only" htmlFor={`${id}-country`}>{countryLabel}</label>
        <div className="flex min-w-0 items-center gap-1 border-e border-border bg-muted/40 ps-2 pe-1">
          <Image src={`/flags/${country.toLowerCase()}.svg`} alt="" aria-hidden="true" width={22} height={16} unoptimized className="h-4 w-[22px] shrink-0 rounded-[2px] object-cover shadow-sm" />
          <select
            id={`${id}-country`}
            value={country}
            onChange={(event) => onCountryChange(event.target.value as PhoneCountry)}
            disabled={disabled}
            className="h-12 min-w-0 flex-1 bg-transparent text-xs font-bold text-foreground outline-none disabled:opacity-60"
          >
            {(Object.keys(dialCodes) as PhoneCountry[]).map((code) => <option key={code} value={code}>{countryNames[code][locale === "en" ? "en" : "ar"]} {dialCodes[code]}</option>)}
          </select>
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
