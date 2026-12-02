import { normalizePhoneE164 } from "@/lib/utils";
import { normalizePhoneDigits } from "@/lib/phone-digits";

export type SupportedPhoneCountry = "SA" | "AE" | "KW" | "BH" | "OM" | "QA";

export function isSupportedPhoneCountry(
  value: unknown,
): value is SupportedPhoneCountry {
  return value === "SA" || value === "AE" || value === "KW" || value === "BH" || value === "OM" || value === "QA";
}

export function normalizePhoneFromFormData(formData: FormData): string | null {
  const countryValue = String(formData.get("phoneCountry") ?? "SA");
  const country = isSupportedPhoneCountry(countryValue) ? countryValue : "SA";
  return normalizePhoneE164(normalizePhoneDigits(String(formData.get("phone") ?? "")), country);
}

export function getPhoneFieldDefaults(phone: string): {
  country: SupportedPhoneCountry;
  localNumber: string;
} {
  const supported: Array<[SupportedPhoneCountry, string]> = [["SA", "+966"], ["AE", "+971"], ["KW", "+965"], ["BH", "+973"], ["OM", "+968"], ["QA", "+974"]];
  const match = supported.find(([, prefix]) => phone.startsWith(prefix));
  if (!match) return { country: "SA", localNumber: phone.replace(/^\+/, "") };
  return { country: match[0], localNumber: phone.slice(match[1].length) };
}
