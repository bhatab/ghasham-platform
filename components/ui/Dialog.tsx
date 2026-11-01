"use client";

import * as React from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

type DialogContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  titleId: string;
};

const DialogContext = React.createContext<DialogContextValue | null>(null);

type DialogChromeContextValue = {
  showClose: boolean;
  closeLabel?: string;
};

const DialogChromeContext = React.createContext<DialogChromeContextValue>({
  showClose: false,
});

function useDialogContext() {
  const context = React.useContext(DialogContext);

  if (!context) {
    throw new Error("Dialog components must be used inside <Dialog>.");
  }

  return context;
}

type DialogProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
};

export function Dialog({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: DialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] =
    React.useState(defaultOpen);

  const titleId = React.useId();
  const open = controlledOpen ?? uncontrolledOpen;

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      if (controlledOpen === undefined) {
        setUncontrolledOpen(nextOpen);
      }

      onOpenChange?.(nextOpen);
    },
    [controlledOpen, onOpenChange],
  );

  const value = React.useMemo(
    () => ({
      open,
      setOpen,
      titleId,
    }),
    [open, setOpen, titleId],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
    </DialogContext.Provider>
  );
}

type DialogTriggerProps =
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    asChild?: boolean;
  };

export function DialogTrigger({
  asChild = false,
  children,
  onClick,
  ...props
}: DialogTriggerProps) {
  const { setOpen } = useDialogContext();

  if (asChild) {
    return (
      <span
        className="contents"
        onClick={() => setOpen(true)}
      >
        {children}
      </span>
    );
  }

  return (
    <button
      type="button"
      {...props}
      onClick={(event) => {
        onClick?.(event);

        if (!event.defaultPrevented) {
          setOpen(true);
        }
      }}
    >
      {children}
    </button>
  );
}

type DialogCloseProps =
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    asChild?: boolean;
  };

export function DialogClose({
  asChild = false,
  children,
  onClick,
  ...props
}: DialogCloseProps) {
  const { setOpen } = useDialogContext();

  if (asChild) {
    return (
      <span
        className="contents"
        onClick={() => setOpen(false)}
      >
        {children}
      </span>
    );
  }

  return (
    <button
      type="button"
      {...props}
      onClick={(event) => {
        onClick?.(event);

        if (!event.defaultPrevented) {
          setOpen(false);
        }
      }}
    >
      {children}
    </button>
  );
}

type DialogContentProps =
  Omit<React.ComponentProps<"dialog">, "open"> & {
    overlayClassName?: string;
    dir?: "rtl" | "ltr";
    showClose?: boolean;
    closeLabel?: string;
  };

export function DialogContent({
  className,
  overlayClassName,
  dir,
  showClose = false,
  closeLabel,
  children,
  onClick,
  onCancel,
  onClose,
  ...props
}: DialogContentProps) {
  const { open, setOpen, titleId } = useDialogContext();
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const requestedOpenRef = React.useRef(open);

  // Kept only for backwards compatibility with the previous Radix API.
  // Native <dialog> uses the exact same ::backdrop as AdminModal.
  void overlayClassName;

  React.useEffect(() => {
    requestedOpenRef.current = open;
  }, [open]);

  React.useLayoutEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (open) {
      delete dialog.dataset.closing;

      if (!dialog.open) {
        dialog.showModal();
      }

      return;
    }

    if (!dialog.open || dialog.dataset.closing === "true") {
      return;
    }

    dialog.dataset.closing = "true";

    closeTimerRef.current = window.setTimeout(() => {
      if (dialog.open) {
        dialog.close();
      }

      delete dialog.dataset.closing;
      closeTimerRef.current = null;
    }, 150);
  }, [open]);

  React.useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  return (
    <DialogChromeContext.Provider
      value={{ showClose, closeLabel }}
    >
      <dialog
        ref={dialogRef}
        dir={dir}
        aria-labelledby={titleId}
        {...props}
        onClick={(event) => {
          onClick?.(event);

          if (
            !event.defaultPrevented &&
            event.target === event.currentTarget
          ) {
            setOpen(false);
          }
        }}
        onCancel={(event) => {
          onCancel?.(event);

          if (!event.defaultPrevented) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        onClose={(event) => {
          onClose?.(event);

          if (requestedOpenRef.current) {
            setOpen(false);
          }
        }}
        className={cn(
          "admin-modal fixed inset-0 m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-slate-950/55 backdrop:backdrop-blur-[2px] open:flex open:flex-col sm:max-h-[min(86dvh,820px)]",
          className,
        )}
      >
        {children}
      </dialog>
    </DialogChromeContext.Provider>
  );
}

export function DialogHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { setOpen } = useDialogContext();
  const { showClose, closeLabel } =
    React.useContext(DialogChromeContext);

  return (
    <div
      className={cn(
        "flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 sm:px-5",
        className,
      )}
      {...props}
    >
      {children}

      {showClose && (
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
          aria-label={closeLabel}
        >
          <X className="size-5" />
        </button>
      )}
    </div>
  );
}

export function DialogTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  const { titleId } = useDialogContext();

  return (
    <h2
      id={titleId}
      className={cn(
        "min-w-0 flex-1 truncate text-base font-black leading-6 text-card-foreground sm:text-lg",
        className,
      )}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "mt-1 text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function DialogBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "admin-modal-body min-h-0 flex-1 overflow-y-auto p-4 sm:p-5",
        className,
      )}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-3 border-t border-border p-4 sm:p-5",
        className,
      )}
      {...props}
    />
  );
}

