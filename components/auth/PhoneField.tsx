"use client";

import type { ChangeEvent } from "react";

import { normalizePhoneDigits } from "@/lib/phone-digits";

export type PhoneCountry = "SA" | "AE" | "KW";

const dialCodes: Record<PhoneCountry, string> = {
  SA: "+966",
  AE: "+971",
  KW: "+965",
};

export function toInternationalPhone(country: PhoneCountry, localNumber: string) {
  const digits = localNumber.replace(/\D/g, "").replace(/^0+/, "");
  return `${dialCodes[country]}${digits}`;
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

  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-bold text-foreground">{label}</legend>
      <div dir="ltr" className="auth-phone-field">
        <label className="sr-only" htmlFor={`${id}-country`}>{countryLabel}</label>
        <select
          id={`${id}-country`}
          value={country}
          onChange={(event) => onCountryChange(event.target.value as PhoneCountry)}
          disabled={disabled}
          className="px-3 text-sm font-bold text-foreground outline-none disabled:opacity-60"
        >
          <option value="SA">🇸🇦 +966</option>
          <option value="AE">🇦🇪 +971</option>
          <option value="KW">🇰🇼 +965</option>
        </select>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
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
