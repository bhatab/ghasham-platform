type Mode = "OPEN" | "DATE" | "NEXT_COURSE";
export function storeAccessNotice(mode: Mode, date: Date | null, canExtend: boolean, locale: string): string | null {
  const english = locale !== "ar";
  if (mode === "OPEN") return null;
  if (mode === "NEXT_COURSE") {
    if (english) return `Course access is expected to continue until the next course begins.${canExtend ? " The period may be extended." : ""} Access is ended manually.`;
    return `الإتاحة متوقعة حتى بدء الدورة القادمة.${canExtend ? " وقد يتم تمديد المدة." : ""} إنهاء التفعيل يتم يدوياً.`;
  }
  if (!date) return null;
  const expectedDate = new Intl.DateTimeFormat(english ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { dateStyle: "long", timeZone: "Asia/Riyadh" }).format(date);
  if (english) return `Expected access date: ${expectedDate}.${canExtend ? " The period may be extended." : ""} Access is ended manually.`;
  return `تاريخ الإتاحة المتوقع: ${expectedDate}.${canExtend ? " وقد يتم تمديد المدة." : ""} إنهاء التفعيل يتم يدوياً.`;
}
