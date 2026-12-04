"use client";

import { useState } from "react";
import SelectMenu from "@/components/ui/SelectMenu";

type Mode = "OPEN" | "DATE" | "NEXT_COURSE";
const options = [
  { value: "OPEN", label: "مدة الإتاحة مرنة" },
  { value: "DATE", label: "إظهار تاريخ متوقع" },
  { value: "NEXT_COURSE", label: "الإتاحة حتى انطلاق الدورة القادمة" },
];

export function StoreAccessNoticeEditor({ initialMode, initialDate, canExtend }: { initialMode: Mode; initialDate: string; canExtend: boolean }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  return <section className="grid gap-3 rounded-xl border border-border p-4 sm:col-span-2">
    <div><h3 className="text-sm font-black">عبارة مدة الإتاحة للطالب</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">هذا توضيح عند الشراء فقط. لا يوقف الوصول آلياً؛ إنهاء تفعيل الدورة يبقى يدوياً.</p></div>
    <label className="grid gap-2 text-xs font-bold text-muted-foreground">النص المعروض<SelectMenu value={mode} onValueChange={(value) => setMode(value as Mode)} options={options} ariaLabel="النص المعروض"/></label>
    <input type="hidden" name="accessEndMode" value={mode}/>
    <div className="grid gap-3 sm:grid-cols-2">
      {mode === "DATE" && <label className="grid gap-2 text-xs font-bold text-muted-foreground">التاريخ المتوقع<input name="accessEndDate" type="date" required defaultValue={initialDate} className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/10"/></label>}
      {mode !== "DATE" && <input type="hidden" name="accessEndDate" value=""/>}
      <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" name="accessCanBeExtended" defaultChecked={canExtend} className="size-4 accent-brand"/>قد يتم تمديد المدة</label>
    </div>
  </section>;
}
