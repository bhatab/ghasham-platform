"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { isArabicLocale } from "@/i18n/format";
import { MoreHorizontal } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/DropdownMenu";

export function AdminActionsMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [preserveContent, setPreserveContent] = useState(false);
  const rtl = isArabicLocale(useLocale());

  useEffect(() => {
    const release = () => setPreserveContent(false);
    document.addEventListener("admin-modal-closed", release);
    return () => document.removeEventListener("admin-modal-closed", release);
  }, []);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} dir={rtl ? "rtl" : "ltr"}>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={label} title={label} className={buttonVariants({ variant: "outline", size: "icon-sm" })}>
          <MoreHorizontal className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        keepMounted={preserveContent}
        data-admin-actions-menu-content="true"
        align="end"
        sideOffset={6}
        collisionPadding={12}
        dir={rtl ? "rtl" : "ltr"}
        className="w-60 min-w-60 max-w-[calc(100vw-1.5rem)] p-1.5 text-start [&_*]:text-start"
        onClickCapture={(event) => {
          if ((event.target as HTMLElement).closest("[data-admin-modal-trigger=true]")) {
            setPreserveContent(true);
            setOpen(false);
          }
        }}
        onClick={(event) => { if ((event.target as HTMLElement).closest("[data-admin-modal-trigger=true]")) return; setOpen(false); }}
      >
        <div className="grid gap-1 [&_form]:w-full [&_button]:w-full [&_button]:justify-start [&_button]:whitespace-normal [&_button]:text-start [&_button]:leading-5 [&_a]:w-full [&_a]:justify-start [&_a]:whitespace-normal [&_a]:text-start [&_a]:leading-5">
          {children}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
