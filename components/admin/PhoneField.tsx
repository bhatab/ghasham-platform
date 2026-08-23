interface PhoneFieldProps {
  label: string;
  countryLabel: string;
  id: string;
  required?: boolean;
  className?: string;
  defaultCountry?: "SA" | "AE" | "KW";
  defaultValue?: string;
}

export function PhoneField({
  label,
  countryLabel,
  id,
  required = true,
  className,
  defaultCountry = "SA",
  defaultValue,
}: PhoneFieldProps) {
  return (
    <fieldset className={className}>
      <legend className="mb-2 text-sm font-bold text-foreground">{label}</legend>
      <div dir="ltr" className="admin-phone-field">
        <label className="sr-only" htmlFor={`${id}-country`}>{countryLabel}</label>
        <select
          id={`${id}-country`}
          name="phoneCountry"
          defaultValue={defaultCountry}
          className="px-3 text-sm font-bold text-foreground outline-none"
        >
          <option value="SA">🇸🇦 +966</option>
          <option value="AE">🇦🇪 +971</option>
          <option value="KW">🇰🇼 +965</option>
        </select>
        <input
          id={id}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required={required}
          pattern="[0-9]{8,10}"
          placeholder="500000000"
          defaultValue={defaultValue}
          className="min-w-0 px-3 text-start text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
    </fieldset>
  );
}
