type Mode = "OPEN" | "DATE" | "NEXT_COURSE";
export function storeAccessNotice(mode: Mode, date: Date | null, canExtend: boolean, locale: string): string | null {
  const english = locale !== "ar";
  if (mode === "OPEN") return null;
  if (mode === "NEXT_COURSE") {
    if (english) return `This course is planned to remain available until the next course begins.${canExtend ? " The period may be extended." : ""} Access is ended manually by the administration.`;
    return `من المخطط أن تبقى الدورة متاحة حتى بدء الدورة القادمة.${canExtend ? " وقد تُمدد هذه المدة." : ""} تنهي الإدارة الوصول يدوياً.`;
  }
  if (!date) return null;
  const expectedDate = new Intl.DateTimeFormat(english ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { dateStyle: "long", timeZone: "Asia/Riyadh" }).format(date);
  if (english) return `This course is planned to remain available until ${expectedDate}.${canExtend ? " The period may be extended." : ""} Access is ended manually by the administration.`;
  return `من المخطط أن تبقى الدورة متاحة حتى ${expectedDate}.${canExtend ? " وقد تُمدد هذه المدة." : ""} تنهي الإدارة الوصول يدوياً.`;
}
