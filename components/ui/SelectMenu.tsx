"use client";

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { isArabicLocale } from "@/i18n/format";
import { cn } from "@/lib/utils";

export type SelectMenuOption<T extends string = string> = {
  value: T;
  label: string;
  disabled?: boolean;
  dir?: "ltr" | "rtl";
};

export default function SelectMenu<T extends string>({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  disabled = false,
  className,
  triggerClassName,
  contentClassName,
  ariaLabel,
}: {
  id?: string;
  value: T;
  onValueChange: (value: T) => void;
  options: SelectMenuOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  contentClassName?: string;
  ariaLabel?: string;
}) {
  const locale = useLocale();
  const sharedT = useTranslations("Shared");
  const rtl = isArabicLocale(locale);
  const selected = options.find((option) => option.value === value);

  return (
    <DropdownMenu dir={rtl ? "rtl" : "ltr"}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          id={id}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            "inline-flex h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 text-start text-sm font-bold text-foreground outline-none transition hover:bg-muted/35 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/10 disabled:cursor-not-allowed disabled:opacity-50",
            className,
            triggerClassName,
          )}
        >
          <span dir={selected?.dir} className="min-w-0 flex-1 truncate">{selected?.label ?? placeholder ?? sharedT("selectPlaceholder")}</span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent dir={rtl ? "rtl" : "ltr"} align="start" className={cn("min-w-44", contentClassName)}>
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onValueChange(next as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value} disabled={option.disabled} className="cursor-pointer">
              <span dir={option.dir} className="min-w-0 flex-1 truncate text-start">{option.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
