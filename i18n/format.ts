export function isArabicLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith("ar");
}

export function getNumberLocale(locale: string): string {
  return isArabicLocale(locale) ? "ar-SA-u-nu-latn" : "en-US-u-nu-latn";
}

export function getDateLocale(locale: string): string {
  return isArabicLocale(locale) ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB-u-nu-latn";
}

export function formatShortDate(value: Date | string, locale: string): string {
  return new Intl.DateTimeFormat(getDateLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(getNumberLocale(locale)).format(value);
}

export function toLatinDigits(value: string | number): string {
  return String(value)
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)));
}
export function formatList(values: string[], locale: string): string {
  return new Intl.ListFormat(isArabicLocale(locale) ? "ar" : "en", {
    style: "long",
    type: "conjunction",
  }).format(values);
}
