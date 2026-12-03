"use client";

export function PrintInvoiceButton({ label }: { label: string }) {
  return <button type="button" onClick={() => window.print()} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white print:hidden">{label}</button>;
}
