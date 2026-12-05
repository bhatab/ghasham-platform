type Mode = "OPEN" | "DATE" | "NEXT_COURSE";
export function storeAccessNotice(mode: Mode, date: Date | null, locale: string): string | null {
  const english = locale !== "ar";
  if (mode === "OPEN") return null;
  if (mode === "NEXT_COURSE") {
    if (english) return "The course remains available until the next course begins.";
    return "تبقى الدورة متوفرة حتى بدء الدورة القادمة.";
  }
  if (!date) return null;
  const expectedDate = new Intl.DateTimeFormat(english ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { dateStyle: "long", timeZone: "Asia/Riyadh" }).format(date);
  if (english) return `The course remains available until ${expectedDate}.`;
  return `تبقى الدورة متوفرة حتى ${expectedDate}.`;
}
