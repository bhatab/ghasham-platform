"use client";

import { useEffect } from "react";
import { normalizePhoneDigits } from "@/lib/phone-digits";

const digitMap: Record<string, string> = {
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
};

/** Keep numeric input in the Latin digit format expected by APIs and forms. */
export function EnglishNumericInputs() {
  useEffect(() => {
    const normalize = (event: Event) => {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
      if (field instanceof HTMLInputElement && !["text", "tel", "number", "search"].includes(field.type)) return;
      const value = field.value;
      const converted = field instanceof HTMLInputElement && field.type === "tel"
        ? normalizePhoneDigits(value, 32)
        : value.replace(/[٠-٩۰-۹]/g, (digit) => digitMap[digit] ?? digit);
      if (converted === value) return;
      const input = field as HTMLInputElement | HTMLTextAreaElement;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      if (input instanceof HTMLInputElement && input.type === "number") {
        // Native number inputs expose localized digits through valueAsNumber;
        // their displayed numeral system is controlled by the browser/locale.
        return;
      }
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set;
      setter?.call(input, converted);
      if (start !== null && end !== null) input.setSelectionRange(start, end);
    };

    document.addEventListener("input", normalize, true);
    return () => document.removeEventListener("input", normalize, true);
  }, []);

  return null;
}
