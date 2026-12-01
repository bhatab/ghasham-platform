"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

interface AdminModalProps {
  title: string;
  trigger: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  autoCloseOnSubmit?: boolean;
  closeOnInteractOutside?: boolean;
}

const subscribeNoop = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const modalSizes = {
  sm: "sm:max-w-[420px]",
  md: "sm:max-w-[560px]",
  lg: "sm:max-w-[800px]",
  xl: "sm:max-w-[1140px]",
} as const;

export function AdminModal({ title, trigger, children, size = "md", autoCloseOnSubmit = true, closeOnInteractOutside = true }: AdminModalProps) {
  const t = useTranslations("Common");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  const portalReady = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);

  const closeModal = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.dataset.closing === "true") return;
    dialog.dataset.closing = "true";
    window.setTimeout(() => {
      dialog.close();
      delete dialog.dataset.closing;
      setIsOpen(false);
      document.dispatchEvent(new CustomEvent("admin-modal-closed"));
    }, 150);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onSuccessfulSubmit = () => closeModal();
    dialog.addEventListener("admin-modal-submit-success", onSuccessfulSubmit);
    return () => dialog.removeEventListener("admin-modal-submit-success", onSuccessfulSubmit);
  }, [closeModal]);

  const openModal = (event?: MouseEvent<HTMLSpanElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const show = () => {
      if (!dialogRef.current || dialogRef.current.open) return;
      delete dialogRef.current.dataset.closing;
      dialogRef.current.showModal();
      setIsOpen(true);
    };
    if (event?.currentTarget.closest("[data-admin-actions-menu-content=true]")) {
      window.setTimeout(show, 0);
      return;
    }
    show();
  };

  const handleSubmitCapture = (event: FormEvent<HTMLDialogElement>) => {
    if (!autoCloseOnSubmit) return;
    const form = event.target as HTMLFormElement;
    if (!(form instanceof HTMLFormElement) || !form.checkValidity()) return;
    window.setTimeout(closeModal, 100);
  };

  const dialog = (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onSubmitCapture={handleSubmitCapture}
      onClick={(event) => {
        if (closeOnInteractOutside && event.target === event.currentTarget) closeModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (closeOnInteractOutside) closeModal();
      }}
      className={cn(
        "admin-modal fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-visible rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px] open:flex open:flex-col sm:max-h-[min(86dvh,820px)]",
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
          className="grid !size-9 !w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
          aria-label={t("close")}
        >
          <X className="size-5" />
        </button>
      </div>
      {isOpen && <div className="admin-modal-body min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>}
    </dialog>
  );

  return (
    <>
      <span className="contents" data-admin-modal-trigger="true" onClick={(event) => openModal(event)}>{trigger}</span>
      {portalReady ? createPortal(dialog, document.body) : null}
    </>
  );
}

