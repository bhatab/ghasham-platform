import { parsePhoneNumber, CountryCode } from "libphonenumber-js";
import { getLocale } from "next-intl/server";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combines multiple class names using clsx and tailwind-merge.
 *
 * @param inputs The class names to combine.
 * @returns The combined class names.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalizes a phone number to E.164 format.
 *
 * @param phone The raw phone number string.
 * @param defaultCountry The default ISO country code (SA, AE, or KW). Defaults to "SA".
 * @returns The phone number in E.164 format, or null if invalid.
 */
export function normalizePhoneE164(
  phone: string,
  defaultCountry: "SA" | "AE" | "KW" | "BH" | "OM" | "QA" = "SA",
): string | null {
  if (!phone) return null;

  let cleaned = phone.trim();

  if (cleaned.startsWith("00")) {
    cleaned = "+" + cleaned.slice(2);
  }

  // Attempt 1
  try {
    const phoneNumber = parsePhoneNumber(
      cleaned,
      cleaned.startsWith("+") ? undefined : (defaultCountry as CountryCode),
    );
    if (phoneNumber && phoneNumber.isValid()) {
      return phoneNumber.format("E.164");
    }
  } catch {}

  // Attempt 2
  if (!cleaned.startsWith("+") && /^\d{10,14}$/.test(cleaned)) {
    try {
      const phoneNumber = parsePhoneNumber("+" + cleaned);
      if (phoneNumber && phoneNumber.isValid()) {
        return phoneNumber.format("E.164");
      }
    } catch {}
  }

  return null;
}

/**
 * Sends a One-Time Password (OTP) to the specified phone number.
 *
 * @param phone The recipient's phone number in E.164 format.
 * @param reason The reason for sending the OTP ("registration", "reset-password").
 * @returns A promise that resolves to true if the OTP was sent successfully, false otherwise.
 */
export async function sendOtpToPhone(
  phone: string,
  reason: "registration" | "reset-password" | "update-phone",
  method: "sms" | "whatsapp" = "sms",
): Promise<boolean> {
  const apiKey = process.env.AUTHENTICA_API_KEY;
  if (!apiKey) {
    return false;
  }

  const locale = await getLocale();

  const localeKey = locale === "en" ? "en" : "ar";
  const smsTemplates: Record<typeof reason, Record<"ar" | "en", number>> = {
    registration: { ar: 11, en: 12 },
    "reset-password": { ar: 13, en: 14 },
    "update-phone": { ar: 15, en: 16 },
  };

  const body: Record<string, string | number> = { method, phone };

  if (method === "sms") {
    body.template_id = smsTemplates[reason][localeKey];
  } else {
    body.template_id = localeKey === "ar" ? 2 : 1;
  }

  try {
    const response = await fetch("https://api.authentica.sa/api/v2/send-otp", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Authorization": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });

    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Verifies a One-Time Password (OTP) for the specified phone number.
 *
 * @param phone The phone number in E.164 format.
 * @param otp The OTP to verify.
 * @returns A promise that resolves to true if the OTP is valid, false otherwise.
 */
export async function verifyOtp(phone: string, otp: string): Promise<boolean> {
  const apiKey = process.env.AUTHENTICA_API_KEY;
  if (!apiKey) {
    return false;
  }

  try {
    const response = await fetch(
      "https://api.authentica.sa/api/v2/verify-otp",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Authorization": apiKey,
        },
        body: JSON.stringify({ phone, otp }),
        signal: AbortSignal.timeout(10_000),
      },
    );

    return response.ok;
  } catch {
    return false;
  }
}
