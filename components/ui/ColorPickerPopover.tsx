"use client";

import { useState } from "react";
import { Palette } from "lucide-react";
import { Popover as PopoverPrimitive } from "radix-ui";

const COLORS = [
  "#e11d48", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6",
  "#8b5cf6", "#d946ef", "#111827", "#ffffff",
];

export function ColorPickerPopover({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);

  return <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
    <PopoverPrimitive.Trigger asChild>
      <button type="button" title={label} aria-label={label} className="relative grid size-9 place-items-center rounded-xl border border-border bg-background transition hover:bg-muted">
        <Palette className="size-4" />
        <span className="absolute bottom-1 end-1 size-2.5 rounded-full border border-background" style={{ backgroundColor: value }} />
      </button>
    </PopoverPrimitive.Trigger>
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content sideOffset={8} align="center" collisionPadding={12} className="z-[140] w-48 rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
        <div className="grid grid-cols-5 gap-2">
          {COLORS.map((color) => <button key={color} type="button" aria-label={`${label} ${color}`} aria-pressed={value === color} onClick={() => { onChange(color); setOpen(false); }} className={`grid size-7 place-items-center rounded-full border transition ${value === color ? "border-foreground ring-2 ring-brand/40" : "border-border hover:scale-110"}`} style={{ backgroundColor: color }} />)}
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}
