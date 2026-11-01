"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export function AdminToggleField({
  name,
  label,
  defaultChecked = false,
  description,
  className,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  description?: string;
  className?: string;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <div className={cn("flex items-center justify-between gap-4 rounded-2xl border border-border bg-background p-4", className)}>
      <div className="min-w-0">
        <p className="text-sm font-black text-foreground">{label}</p>
        {description ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      </div>
      <input type="hidden" name={name} value={checked ? "true" : "false"} />
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => setChecked((value) => !value)}
        className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${checked ? "justify-end bg-brand" : "justify-start bg-muted"}`}
      >
        <span className="grid size-5 place-items-center rounded-full bg-white shadow-sm">
          <span className={`size-2 rounded-full transition-colors ${checked ? "bg-brand" : "bg-border"}`} />
        </span>
      </button>
    </div>
  );
}
