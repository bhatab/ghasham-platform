"use client";

import { useState } from "react";

import SelectMenu, { type SelectMenuOption } from "@/components/ui/SelectMenu";
import { cn } from "@/lib/utils";

export function AdminSelectField<T extends string>({
  name,
  label,
  defaultValue,
  options,
  disabled = false,
  className,
}: {
  name: string;
  label: string;
  defaultValue: T;
  options: SelectMenuOption<T>[];
  disabled?: boolean;
  className?: string;
}) {
  const [value, setValue] = useState<T>(defaultValue);

  return (
    <label className={cn("grid gap-2 text-sm font-bold text-foreground", className)}>
      <span>{label}</span>
      <input type="hidden" name={name} value={value} />
      <SelectMenu
        value={value}
        onValueChange={setValue}
        options={options}
        disabled={disabled}
        className="h-[2.625rem] w-full"
        ariaLabel={label}
      />
    </label>
  );
}
