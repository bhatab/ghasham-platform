import { BrandMark } from "@/components/ui/BrandMark";

export default function ExportBrandHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-3 text-slate-950" aria-label={label}>
      <BrandMark className="h-14 w-auto shrink-0 text-slate-950" />
      <span className="text-2xl font-black tracking-tight">{label}</span>
    </div>
  );
}
