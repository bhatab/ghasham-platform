"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  label: string;
  holdingLabel: string;
  className?: string;
  durationMs?: number;
  disabled?: boolean;
  showIcon?: boolean;
};

export function HoldToConfirmButton({
  label,
  holdingLabel,
  className,
  durationMs = 1300,
  disabled = false,
  showIcon = true,
}: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };

  const start = (button: HTMLButtonElement) => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      button.form?.requestSubmit();
    }, durationMs);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); start(event.currentTarget); }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onKeyDown={(event) => {
        if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
          event.preventDefault();
          start(event.currentTarget);
        }
      }}
      onKeyUp={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          stop();
        }
      }}
      className={cn(
        "relative isolate inline-flex min-h-11 select-none items-center justify-center gap-2 overflow-hidden rounded-xl border border-destructive/35 bg-destructive px-4 text-sm font-black text-white shadow-sm transition hover:bg-destructive/90 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      aria-label={label}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 z-0 origin-left bg-black/[0.18] rtl:origin-right"
        style={{
          transform: `scaleX(${holding ? 1 : 0})`,
          transitionProperty: "transform",
          transitionDuration: holding ? `${durationMs}ms` : "120ms",
          transitionTimingFunction: holding ? "linear" : "ease-out",
        }}
      />
      {showIcon && <Trash2 className="relative z-10 size-4" aria-hidden="true" />}
      <span className="relative z-10">{holding ? holdingLabel : label}</span>
    </button>
  );
}
