"use client";

import { useCallback, useId, useRef, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

interface AdminModalProps {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  autoCloseOnSubmit?: boolean;
}

const modalSizes = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[560px]",
  lg: "sm:max-w-[800px]",
  xl: "sm:max-w-[1140px]",
} as const;

export function AdminModal({ title, trigger, children, size = "md", autoCloseOnSubmit = true }: AdminModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const closeModal = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.dataset.closing === "true") return;
    dialog.dataset.closing = "true";
    window.setTimeout(() => {
      dialog.close();
      delete dialog.dataset.closing;
    }, 150);
  }, []);

  const openModal = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    delete dialog.dataset.closing;
    dialog.showModal();
  };

  const handleSubmitCapture = (event: FormEvent<HTMLDialogElement>) => {
    if (!autoCloseOnSubmit) return;
    const form = event.target as HTMLFormElement;
    if (!(form instanceof HTMLFormElement) || !form.checkValidity()) return;
    window.setTimeout(closeModal, 100);
  };

  return (
    <>
      <span className="contents" onClick={openModal}>{trigger}</span>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onSubmitCapture={handleSubmitCapture}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        className={cn(
          "admin-modal fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px] open:flex open:flex-col sm:max-h-[min(86dvh,820px)]",
          modalSizes[size],
        )}
      >
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-5">
          <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-black leading-6 text-card-foreground sm:text-lg">
            {title}
          </h2>
          <button
            type="button"
            onClick={closeModal}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="admin-modal-body min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </dialog>
    </>
  );
}
